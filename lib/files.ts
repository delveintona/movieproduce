"use client";
import type { SupabaseClient } from "@supabase/supabase-js";

export type FileRow = { id: string; project_id: string; kind: string; name: string; path: string; mime?: string | null; size?: number | null; scene_no?: string | null; note?: string | null; created_at: string };

export const BUCKET = "project-files";
export const KINDS = ["대본", "콘티", "기타"] as const;

export async function uploadFile(db: SupabaseClient, projectId: string, file: File, kind: string, sceneNo?: string) {
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${projectId}/${kind === "대본" ? "script" : kind === "콘티" ? "board" : "etc"}/${crypto.randomUUID()}.${ext}`;
  const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (up.error) throw up.error;
  const { data, error } = await db.from("files").insert({ project_id: projectId, kind, name: file.name, path, mime: file.type, size: file.size, scene_no: sceneNo || null }).select("*").single();
  if (error) { await db.storage.from(BUCKET).remove([path]); throw error; }
  return data as FileRow;
}

export async function signedUrls(db: SupabaseClient, paths: string[]) {
  if (!paths.length) return {} as Record<string, string>;
  const { data } = await db.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  const out: Record<string, string> = {};
  (data || []).forEach((d) => { if (d.signedUrl && d.path) out[d.path] = d.signedUrl; });
  return out;
}

export const isImage = (f: FileRow) => (f.mime || "").startsWith("image/");
export const sizeLabel = (n?: number | null) => (!n ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
