-- Meals, water and snacks prepared for each location: [{what, when, where, who}]
alter table public.locations add column if not exists supplies jsonb not null default '[]'::jsonb;

-- Short map links: /m/<code> opens the map for a saved place query.
create table if not exists public.map_links (
  code text primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  query text not null,
  created_at timestamptz not null default now(),
  unique (project_id, query)
);
alter table public.map_links enable row level security;

create or replace function public.make_map_link(p_key text, p_query text)
returns text language plpgsql security definer set search_path = public as $$
declare pid uuid; q text := left(trim(coalesce(p_query, '')), 300); c text;
begin
  select id into pid from projects where access_key = p_key or actor_key = p_key limit 1;
  if pid is null or q = '' then return null; end if;
  select code into c from map_links where project_id = pid and query = q;
  if c is not null then return c; end if;
  loop
    c := array_to_string(array(select substr('abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 56)::int, 1) from generate_series(1, 6)), '');
    begin
      insert into map_links(code, project_id, query) values (c, pid, q);
      return c;
    exception when unique_violation then
      select code into c from map_links where project_id = pid and query = q;
      if c is not null then return c; end if;
    end;
  end loop;
end $$;

create or replace function public.map_link_query(p_code text)
returns text language sql stable security definer set search_path = public as $$
  select query from map_links where code = p_code
$$;

revoke all on function public.make_map_link(text, text) from public;
revoke all on function public.map_link_query(text) from public;
grant execute on function public.make_map_link(text, text) to anon, authenticated;
grant execute on function public.map_link_query(text) to anon, authenticated;

-- Personal link: show what is prepared at each location, and at most two parking spots (the confirmed one first).
create or replace function public.actor_view(p_key text, p_dept text default null, p_name text default null)
 returns json language sql stable security definer set search_path to 'public'
as $function$
  with p as (select id, name from projects where actor_key = p_key),
  me as (select dept, can_script, can_board from people where project_id = (select id from p) and name = trim(coalesce(p_name, '')) limit 1),
  d as (select coalesce((select dept from me), '') as dept),
  open as (select (select dept from d) not in ('', '동시녹음') as ok)
  select case when not exists (select 1 from p) then null else json_build_object(
    'project', (select json_build_object('name', name) from p),
    'me', (select json_build_object('known', true, 'dept', dept, 'script', can_script, 'board', can_board) from me),
    'people', coalesce((select json_agg(json_build_object('name', name, 'dept', dept, 'role', role, 'character', character) order by sort, created_at)
                from people where project_id = (select id from p)), '[]'),
    'days', coalesce((select json_agg(json_build_object(
                'day_no', day_no, 'date', date, 'status', status, 'title', data->'title',
                'call_time', data->'call_time',
                'assembly', case when (select ok from open) or coalesce(data->>'assembly', '') !~ '호텔|숙소|숙박' then data->'assembly' end,
                'assembly_address', case when (select ok from open) or coalesce(data->>'assembly', '') !~ '호텔|숙소|숙박' then data->'assembly_address' end,
                'parking', data->'parking',
                'notice', case when (select ok from open) then data->'notice' end,
                'prep', case when (select dept from d) = '연출부' then data->'prep' end,
                'props_list', coalesce(nullif(data->>'props_list', ''), data->>'prep'),
                'rows', data->'rows', 'cast', data->'cast') order by date nulls last, day_no)
              from shoot_days where project_id = (select id from p)), '[]'),
    'locations', coalesce((select json_agg(json_build_object(
                'name', l.name, 'address', l.address,
                'spot', coalesce((select s from jsonb_array_elements(l.parking_spots) s where (s->>'chosen')::boolean limit 1), l.parking_spots->0),
                'spots', coalesce((select jsonb_agg(s) from (select s from jsonb_array_elements(coalesce(l.parking_spots, '[]'::jsonb)) with ordinality as t(s, i)
                           order by coalesce((s->>'chosen')::boolean, false) desc, i limit 2) x), '[]'::jsonb),
                'supplies', coalesce(l.supplies, '[]'::jsonb)
              ) order by l.created_at)
              from locations l where l.project_id = (select id from p) and l.status <> '불가'), '[]'),
    'scenes', coalesce((select json_agg(json_build_object('scene_no', scene_no, 'place', place, 'props', props, 'cast', cast_names) order by sort)
              from scenes where project_id = (select id from p)), '[]'),
    'files', coalesce((select json_agg(json_build_object('name', f.name, 'path', f.path, 'kind', f.kind, 'mime', f.mime, 'scene_no', f.scene_no, 'created_at', f.created_at) order by f.kind, f.created_at desc)
              from files f where f.project_id = (select id from p)
                and ((f.kind = '대본' and coalesce((select can_script from me), false))
                  or (f.kind = '콘티' and coalesce((select can_board from me), false)))), '[]')
  ) end
$function$;
