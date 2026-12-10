"use client";
import { useEffect, useState } from "react";
import { useProject } from "@/lib/data";
import { myName, setMyName } from "@/lib/local";
import type { Comment } from "@/lib/types";
import { Confirm, toast } from "./ui";

export function Comments({ target }: { target: string }) {
  const { db, project } = useProject();
  const [list, setList] = useState<Comment[] | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");

  useEffect(() => {
    setName(myName());
    db.from("comments").select("*").eq("target", target).order("created_at").then(({ data }) => setList((data || []) as Comment[]));
  }, [db, target]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return toast("이름과 의견을 적어 주세요.");
    setMyName(name);
    const { data, error } = await db.from("comments").insert({ project_id: project.id, target, author: name.trim(), body: body.trim() }).select("*").single();
    if (error) return toast("남기지 못했어요. 다시 시도해 주세요.");
    setList((l) => [...(l || []), data as Comment]);
    setBody("");
  };
  const del = async (id: string) => {
    await db.from("comments").delete().eq("id", id);
    setList((l) => (l || []).filter((c) => c.id !== id));
  };

  return (
    <div className="comments">
      {list && list.length === 0 && <p className="muted">아직 의견이 없어요. 고칠 점이 있으면 여기에 남겨 주세요.</p>}
      <ul className="comments__list">
        {(list || []).map((c) => (
          <li key={c.id} className="comment">
            <div className="comment__head"><span className="strong">{c.author}</span><span className="muted mono">{new Date(c.created_at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span><Confirm label="의견 지우기" onYes={() => del(c.id)} /></div>
            <p>{c.body}</p>
          </li>
        ))}
      </ul>
      <form className="comments__form" onSubmit={send}>
        <input className="input" aria-label="이름" placeholder="이름" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" aria-label="의견" placeholder="예: 12-3은 해 지기 전에 찍어야 해요" value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn">남기기</button>
      </form>
    </div>
  );
}
