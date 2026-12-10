"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { projectClient } from "./supabase";
import type { Project } from "./types";
import { rememberProject } from "./local";

type Ctx = { project: Project; db: SupabaseClient; key: string; base: string; rename: (n: string) => Promise<void> };
const ProjectCtx = createContext<Ctx | null>(null);

export function ProjectProvider({ accessKey, children, fallback }: { accessKey: string; children: React.ReactNode; fallback: (state: "loading" | "missing" | "error", retry: () => void) => React.ReactNode }) {
  const db = projectClient(accessKey);
  const [project, setProject] = useState<Project | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "error" | "ok">("loading");

  const load = useCallback(async () => {
    setState("loading");
    const { data, error } = await db.from("projects").select("*").maybeSingle();
    if (error) return setState("error");
    if (!data) return setState("missing");
    setProject(data as Project);
    rememberProject(accessKey, data.name, data.id);
    setState("ok");
  }, [db, accessKey]);

  useEffect(() => { load(); }, [load]);

  const rename = async (name: string) => {
    if (!project) return;
    await db.from("projects").update({ name }).eq("id", project.id);
    setProject({ ...project, name });
    rememberProject(accessKey, name, project.id);
  };

  if (state !== "ok" || !project) return <>{fallback(state === "ok" ? "loading" : state, load)}</>;
  return <ProjectCtx.Provider value={{ project, db, key: accessKey, base: `/p/${accessKey}`, rename }}>{children}</ProjectCtx.Provider>;
}

export function useProject() {
  const c = useContext(ProjectCtx);
  if (!c) throw new Error("ProjectProvider missing");
  return c;
}

/** Rows of one table for the current production, with optimistic writes. */
export function useRows<T extends { id: string }>(table: string, order: { col: string; asc?: boolean }[] = [{ col: "created_at" }]) {
  const { db, project } = useProject();
  const [rows, setRows] = useState<T[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const orderRef = useRef(order);

  const reload = useCallback(async () => {
    let q = db.from(table).select("*");
    orderRef.current.forEach((o) => { q = q.order(o.col, { ascending: o.asc !== false }); });
    const { data, error } = await q;
    if (error) { setStatus("error"); return; }
    setRows((data || []) as T[]);
    setStatus("ok");
  }, [db, table]);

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
