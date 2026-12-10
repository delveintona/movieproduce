"use client";
import { useParams } from "next/navigation";
import { ProjectProvider, useProject } from "@/lib/data";
import { Icon } from "@/components/Icon";
import { copyText, ErrorBox, Skeleton } from "@/components/ui";

function Bar() {
  const { project, key, base } = useProject();
  const share = () => copyText(`${location.origin}/p/${key}`, "연출팀 링크를 복사했어요. 이 링크는 모든 내용을 고칠 수 있어요.");
  const shareActor = () => project.actor_key ? copyText(`${location.origin}/a/${project.actor_key}`, "배우용 링크를 복사했어요. 배우는 일정과 콜타임만 볼 수 있어요.") : null;
  return (
    <header className="topbar">
      <div className="topbar__in">
        <a href="/" className="wordmark wordmark--sm" aria-label="처음 화면">무비프로듀스</a>
        <a href={base} className="topbar__project">{project.name}</a>
        <div className="topbar__share">
          <button className="btn btn--sm btn--quiet" onClick={share} title="모든 내용을 보고 고칠 수 있는 링크">
            <Icon name="link" size={18} /> <span>연출팀 링크</span>
          </button>
          <button className="btn btn--sm btn--quiet" onClick={shareActor} title="일정, 콜타임, 대본만 보는 링크">
            <Icon name="person" size={18} /> <span>배우용 링크</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const { key } = useParams<{ key: string }>();
  return (
    <ProjectProvider
      accessKey={key}
      fallback={(state, retry) => (
        <main className="page">
          {state === "loading" && <Skeleton rows={5} />}
          {state === "error" && <ErrorBox retry={retry} />}
          {state === "missing" && (
            <div className="empty">
              <h3>이 링크로는 작품을 찾을 수 없어요</h3>
              <p>링크가 잘렸거나 바뀌었을 수 있어요. 링크를 보낸 사람에게 다시 받아 주세요.</p>
              <div className="empty__actions"><a className="btn" href="/">처음 화면으로</a></div>
            </div>
          )}
        </main>
      )}
    >
      <Bar />
      {children}
    </ProjectProvider>
  );
}
