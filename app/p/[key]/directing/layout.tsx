"use client";
import { usePathname } from "next/navigation";
import { useProject } from "@/lib/data";
import { Icon } from "@/components/Icon";
import { CommandBar } from "@/components/CommandBar";

const TABS = [
  { href: "callsheet", label: "일촬표", icon: "sheet" },
  { href: "cuts", label: "컷 체크", icon: "checklist" },
  { href: "contacts", label: "연락처", icon: "contacts" },
  { href: "locations", label: "로케이션", icon: "pin" },
  { href: "schedule", label: "일정", icon: "calendar" },
  { href: "files", label: "대본·콘티", icon: "clipboard" },
];

export default function DirectingLayout({ children }: { children: React.ReactNode }) {
  const { base } = useProject();
  const path = usePathname();
  return (
    <>
      <nav className="tabs" aria-label="연출팀 메뉴" data-tour="tabs">
        <div className="tabs__in">
          <a className="tabs__team" href={base}><Icon name="back" size={18} /> 연출팀</a>
          {TABS.map((t) => {
            const href = `${base}/directing/${t.href}`;
            const on = path?.startsWith(href);
            return (
              <a key={t.href} href={href} className="tab" aria-current={on ? "page" : undefined}>
                <Icon name={t.icon} size={20} />
                <span>{t.label}</span>
              </a>
            );
          })}
        </div>
      </nav>
      {children}
      <CommandBar />
    </>
  );
}
