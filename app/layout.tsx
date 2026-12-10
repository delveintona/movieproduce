import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui";

export const metadata: Metadata = {
  title: "콜타임",
  description: "영화 현장의 일촬표, 콜타임, 컷 체크, 연락처, 로케이션, 일정을 한곳에서. 일일촬영계획표, 컷 체크, 연락처, 로케이션, 일정을 한곳에서. 작품마다 따로 관리합니다.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f8f5ee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@700&family=Instrument+Sans:wght@400;500&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
