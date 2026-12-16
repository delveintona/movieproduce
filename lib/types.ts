export type Project = { id: string; name: string; access_key: string; actor_key?: string; director?: string | null; producer?: string | null; brief?: Brief | null };

/** The one-page production summary: free text per field, all optional. */
export type Brief = Partial<Record<string, string>>;

export const DEPTS = ["연출부", "제작부", "촬영부", "조명부", "미술부", "분장·의상", "동시녹음", "배우", "기타"] as const;

export type Person = {
  id: string; project_id: string; name: string; dept: string; role?: string | null; phone?: string | null;
  email?: string | null; character?: string | null; note?: string | null; sort: number; can_script?: boolean; can_board?: boolean;
};

export type Location = {
  id: string; project_id: string; name: string; address?: string | null; status: string;
  contact_name?: string | null; contact_phone?: string | null; parking?: string | null; facilities?: string | null; note?: string | null;
  parking_spots?: import("./parking").ParkingSpot[] | null;
  supplies?: Supply[] | null;
  nearby?: import("./nearby").Nearby | null;
};

/** Something prepared for the crew at a location: a meal, water, snacks. */
export type Supply = { what: string; when?: string; where?: string; who?: string };

export type Scene = {
  id: string; project_id: string; scene_no: string; location_id?: string | null; place?: string | null;
  dn: string; ie: string; summary?: string | null; cast_names: string[]; props?: string | null; sort: number;
};

export type Cut = {
  id: string; project_id: string; scene_id: string; cut_no: string; description?: string | null; shot?: string | null;
  kind?: string | null; status: string; takes: number; ok_take?: string | null; note?: string | null; sort: number;
};

export type Row = {
  id: string; start: string; end: string; type: "note" | "scene";
  text: string; scene_id?: string; scene_no?: string; dn?: string; place?: string;
  setup?: string; cuts?: number; cast?: string[]; note?: string; order?: string; day?: string;
};

export type CastCall = { name: string; character?: string; call: string; costume: string; makeup: string; done: string; etc?: string };

export type DayData = {
  title?: string; call_time?: string; shoot_start?: string; wrap?: string;
  assembly?: string; assembly_address?: string; parking?: string;
  sunrise?: string; sunset?: string; weather?: string; rain?: string;
  meals?: { b?: string; l?: string; d?: string };
  scene_ids?: string[];
  rows?: Row[]; cast?: CastCall[];
  staff_ids?: string[];
  /** Staff list shows name and phone only, no job title. */
  staff_plain?: boolean;
  /** The props memo stays with the directing team: left out of the print, the group-chat notice and personal links. */
  prep_private?: boolean;
  prep?: string; props_list?: string; etc?: string; place_info?: string; notice?: string;
  rules?: { perCut: number; move: number; setup: number };
};

export type ShootDay = { id: string; project_id: string; day_no: number; date: string | null; status: string; data: DayData; updated_at?: string };

export type EventItem = { id: string; project_id: string; title: string; date: string; start_time?: string | null; end_time?: string | null; kind: string; place?: string | null; note?: string | null };
export type Avail = { id: string; project_id: string; person_name: string; date: string; status: string; note?: string | null };
export type Comment = { id: string; project_id: string; target: string; author: string; body: string; created_at: string };
