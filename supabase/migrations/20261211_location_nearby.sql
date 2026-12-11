alter table public.locations add column if not exists nearby jsonb;

-- Personal link: pass each location's nearby restaurants and convenience stores through.
do $$
declare def text := pg_get_functiondef('public.actor_view(text,text,text)'::regprocedure);
begin
  if position('''nearby''' in def) = 0 then
    def := replace(def, '''supplies'', coalesce(l.supplies, ''[]''::jsonb)', '''supplies'', coalesce(l.supplies, ''[]''::jsonb), ''nearby'', l.nearby');
    execute def;
  end if;
end $$;
