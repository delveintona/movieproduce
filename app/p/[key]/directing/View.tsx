"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/data";
import { Skeleton } from "@/components/ui";

export default function DirectingHome() {
  const { base } = useProject();
  const router = useRouter();
  useEffect(() => { router.replace(`${base}/directing/callsheet`); }, [base, router]);
  return <main className="page"><Skeleton /></main>;
}
