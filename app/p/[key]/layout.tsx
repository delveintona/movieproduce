"use client";
import { useParams } from "next/navigation";
import { ProjectProvider, useProject } from "@/lib/data";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { copyText, ErrorBox, Skeleton } from "@/components/ui";

function Bar() {
  const { project, key, base } = useProject();
  const share = () => copyText(`${location.origin}/p/${key}`, "연출용 링크를 복사했어요. 이 링크로는 모든 내용을 고칠 수 있어요.");
  const shareActor = () => project.actor_key ? copyText(`${location.origin}/a/${project.actor_key}`, "개인용 링크를 복사했어요. 배우, 촬영팀, 동시녹음 기사님 모두 이 링크로 들어와 팀과 이름을 고르면 돼요.") : null;
  return (
    <header className="topbar">
      <div className="topbar__in">
        <a href="/" className="wordmark" aria-label="콜타임 처음 화면"><Logo small /></a>
        <a href={base} className="topbar__project">{project.name}</a>
        <div className="topbar__share">
          <button className="linkbtn" onClick={share} aria-label="연출용 링크 복사. 모든 내용을 보고 고칠 수 있어요">
            <Icon name="link" size={20} /><span>연출용</span>
          </button>
          <button className="linkbtn" onClick={shareActor} aria-label="개인용 링크 복사. 회차 일정, 로케 위치, 소품, 대본만 볼 수 있어요">
            <Icon name="person" size={20} /><span>개인용</span>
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
