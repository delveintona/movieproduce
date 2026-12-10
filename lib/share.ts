import { toast } from "@/components/ui";

/** Phone: opens the share sheet (KakaoTalk is in it). Desktop: copies, ready to paste into the 카톡방. */
export async function shareText(title: string, text: string) {
  const nav: any = typeof navigator !== "undefined" ? navigator : null;
  if (nav?.share && /Android|iPhone|iPad|iPod/i.test(nav.userAgent)) {
    try { await nav.share({ title, text }); return; } catch (e: any) { if (e?.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text); toast("복사했어요. 카톡방에 붙여 넣으면 돼요."); }
  catch { toast("복사하지 못했어요"); }
}
