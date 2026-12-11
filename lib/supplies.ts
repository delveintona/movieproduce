import type { Supply } from "./types";

/** One-tap starters for the supplies list. */
export const SUPPLY_KINDS = ["아침", "점심", "저녁", "물", "간식", "커피"];

/** "점심 12:30, 근처 가상 식당 (제작부 준비)" for group-chat messages. */
export const supplyLine = (s: Supply) =>
  `${s.what}${s.when ? ` ${s.when}` : ""}${s.where ? `, ${s.where}` : ""}${s.who ? ` (${s.who} 준비)` : ""}`;
