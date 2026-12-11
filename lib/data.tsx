"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { projectClient } from "./supabase";
import type { Project } from "./types";
import { rememberProject } from "./local";

/**
 * Last-seen copy of everything, per production, on this device. Screens paint from it instantly and refresh
 * behind the scenes, so a weak signal on set still shows the call sheet.
 */
const cacheKey = (k: string, t: string) => `mp.c.${k}.${t}`;
const mem = new Map<string, unknown>();
export function readCache<T>(k: string, t: string): T | undefined {
  const id = cacheKey(k, t);
  if (mem.has(id)) return mem.get(id) as T;
  if (typeof window === "undefined") return undefined;
  try { const v = localStorage.getItem(id); if (v) { const p = JSON.parse(v); mem.set(id, p); return p as T; } } catch {}
  return undefined;
}
export function writeCache(k: string, t: string, v: unknown) {
  const id = cacheKey(k, t);
  mem.set(id, v);
  try { localStorage.setItem(id, JSON.stringify(v)); } catch { /* storage full: the memory copy still works */ }
}

/** Default sort per table, shared by the screens and the background warm-up so both fill the same cache entry. */
const ORDERS: [string, { col: string; asc?: boolean }[]][] = [
  ["shoot_days", [{ col: "date" }]], ["shoot_days", [{ col: "day_no" }]], ["scenes", [{ col: "sort" }, { col: "created_at" }]],
  ["cuts", [{ col: "sort" }, { col: "cut_no" }]], ["people", [{ col: "sort" }, { col: "created_at" }]], ["locations", [{ col: "created_at" }]],
  ["events", [{ col: "date" }, { col: "start_time" }]], ["availability", [{ col: "date" }]], ["files", [{ col: "created_at", asc: false }]],
];
const orderSig = (o: { col: string; asc?: boolean }[]) => o.map((x) => `${x.col}${x.asc === false ? "-" : ""}`).join(",");
const tableKey = (table: string, order: { col: string; asc?: boolean }[]) => `${table}|${orderSig(order)}`;

async function fetchRows(db: SupabaseClient, table: string, order: { col: string; asc?: boolean }[]) {
  let q = db.from(table).select("*");
  order.forEach((o) => { q = q.order(o.col, { ascending: o.asc !== false }); });
  return q;
}

function warmTables(db: SupabaseClient, key: string) {
  for (const [table, order] of ORDERS) {
    fetchRows(db, table, order).then(({ data, error }) => { if (!error && data) writeCache(key, tableKey(table, order), data); });
  }
}

type Ctx = { project: Project; db: SupabaseClient; key: string; base: string; rename: (n: string) => Promise<void>; patch: (f: Partial<Project>) => Promise<boolean> };
const ProjectCtx = createContext<Ctx | null>(null);

export function ProjectProvider({ accessKey, children, fallback }: { accessKey: string; children: React.ReactNode; fallback: (state: "loading" | "missing" | "error", retry: () => void) => React.ReactNode }) {
  const db = useMemo(() => projectClient(accessKey), [accessKey]);
  const [project, setProject] = useState<Project | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "error" | "ok">("loading");

  const load = useCallback(async () => {
    const cached = readCache<Project>(accessKey, "project");
    if (cached) { setProject(cached); setState("ok"); } else setState("loading");
    const { data, error } = await db.from("projects").select("*").maybeSingle();
    if (error) { if (!cached) setState("error"); return; }
    if (!data) return setState("missing");
    setProject(data as Project);
    writeCache(accessKey, "project", data);
    rememberProject(accessKey, data.name, data.id);
    setState("ok");
  }, [db, accessKey]);

  useEffect(() => { load(); }, [load]);
  // Once the screen is up, quietly fetch what the other tabs need so they open with data already there.
  useEffect(() => {
    if (state !== "ok") return;
    const idle = (window as any).requestIdleCallback || ((f: () => void) => setTimeout(f, 800));
    const id = idle(() => warmTables(db, accessKey));
    return () => ((window as any).cancelIdleCallback || clearTimeout)(id);
  }, [state, db, accessKey]);

  const rename = async (name: string) => {
    if (!project) return;
    await db.from("projects").update({ name }).eq("id", project.id);
    setProject({ ...project, name });
    rememberProject(accessKey, name, project.id);
  };

  const patch = async (f: Partial<Project>) => {
    if (!project) return false;
    const { error } = await db.from("projects").update(f).eq("id", project.id);
    if (error) return false;
    const next = { ...project, ...f };
    setProject(next); writeCache(accessKey, "project", next);
    return true;
  };

  if (state !== "ok" || !project) return <>{fallback(state === "ok" ? "loading" : state, load)}</>;
  return <ProjectCtx.Provider value={{ project, db, key: accessKey, base: `/p/${accessKey}`, rename, patch }}>{children}</ProjectCtx.Provider>;
}

export function useProject() {
  const c = useContext(ProjectCtx);
  if (!c) throw new Error("ProjectProvider missing");
  return c;
}

/** Rows of one table for the current production, with optimistic writes. */
export function useRows<T extends { id: string }>(table: string, order: { col: string; asc?: boolean }[] = [{ col: "created_at" }]) {
  const { db, project, key } = useProject();
  const orderRef = useRef(order);
  const ck = tableKey(table, order);
  // Paint the last-seen rows on the first frame; the fresh copy replaces them a moment later.
  const [rows, setRowsRaw] = useState<T[]>(() => readCache<T[]>(key, ck) || []);
  const [status, setStatus] = useState<"loading" | "ok" | "error">(() => (readCache<T[]>(key, ck) ? "ok" : "loading"));
  const setRows: React.Dispatch<React.SetStateAction<T[]>> = useCallback((v) => {
    setRowsRaw((prev) => { const next = typeof v === "function" ? (v as (p: T[]) => T[])(prev) : v; writeCache(key, ck, next); return next; });
  }, [key, ck]);

  const reload = useCallback(async () => {
    const { data, error } = await fetchRows(db, table, orderRef.current);
    if (error) { if (!readCache(key, ck)) setStatus("error"); return; }
    setRows((data || []) as T[]);
    setStatus("ok");
  }, [db, table, key, ck, setRows]);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    const on = (e: Event) => { const t = (e as CustomEvent<string[]>).detail; if (!t || t.includes(table)) reload(); };
    window.addEventListener("mp:changed", on);
    return () => window.removeEventListener("mp:changed", on);
  }, [reload, table]);

  const insert = async (vals: Partial<T> | Partial<T>[]) => {
    const list = (Array.isArray(vals) ? vals : [vals]).map((v) => ({ ...v, project_id: project.id }));
    const { data, error } = await db.from(table).insert(list).select("*");
    if (error) throw error;
    setRows((r) => [...r, ...((data || []) as T[])]);
    return (data || []) as T[];
  };
  const update = async (id: string, patch: Partial<T>) => {
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    const { error } = await db.from(table).update(patch as any).eq("id", id);
    if (error) { reload(); throw error; }
  };
  const remove = async (id: string) => {
    const before = rows;
    setRows((r) => r.filter((x) => x.id !== id));
    const { error } = await db.from(table).delete().eq("id", id);
    if (error) { setRows(before); throw error; }
  };
  return { rows, setRows, status, reload, insert, update, remove };
}

/** Calls the server's Gemini route. Returns null and a reason when the key is not set. */
export async function askAI<T = any>(task: string, payload: any): Promise<{ data?: T; error?: string }> {
  try {
    const res = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task, payload }) });
    const j = await res.json();
    if (!res.ok) return { error: j.error || "AI가 응답하지 않았어요" };
    return { data: j.data };
  } catch {
    return { error: "인터넷 연결을 확인해 주세요" };
  }
}

/** Tell every open list that these tables changed (the command bar writes behind their back). */
export const announceChange = (tables: string[]) => window.dispatchEvent(new CustomEvent("mp:changed", { detail: tables }));
