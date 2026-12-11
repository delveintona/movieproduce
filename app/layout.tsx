import "./globals.css";
import type { Metadata, Viewport } from "next";
import { DM_Mono, Instrument_Sans, Schibsted_Grotesk } from "next/font/google";
import { Toaster } from "@/components/ui";
import { FastNav } from "@/components/FastNav";
import { AppShell } from "@/components/AppShell";
import { Suspense } from "react";

// Latin faces are bundled with the app (no outside request before the first paint).
const display = Schibsted_Grotesk({ subsets: ["latin"], weight: "700", variable: "--nf-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--nf-body", display: "swap" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--nf-mono", display: "swap" });

export const metadata: Metadata = {
  title: "콜타임",
  applicationName: "콜타임",
  appleWebApp: { capable: true, title: "콜타임", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  description: "영화 현장의 일촬표, 콜타임, 컷 체크, 연락처, 로케이션, 일정을 한곳에서. 작품마다 따로 관리합니다.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f8f5ee" };

/** Korean text uses Pretendard, split into small pieces by the CDN. It loads without holding up the first paint. */
const PRETENDARD = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="preconnect" href="https://bcpvcihoxftzinbocmny.supabase.co" crossOrigin="" />
        <link rel="preload" as="style" href={PRETENDARD} />
        <script dangerouslySetInnerHTML={{ __html: `(function(){var l=document.createElement('link');l.rel='stylesheet';l.href='${PRETENDARD}';document.head.appendChild(l);})();` }} />
        <noscript><link rel="stylesheet" href={PRETENDARD} /></noscript>
      </head>
      <body>
        {children}
        <Toaster />
        <FastNav />
        <Suspense fallback={null}><AppShell /></Suspense>
      </body>
    </html>
  );
}
