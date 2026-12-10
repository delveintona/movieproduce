/**
 * Server-only Gemini call with two tiers.
 * heavy: reading files, scripts → scenes/cuts, timetables, web search. light: short pastes.
 * Each tier tries its models in order and moves on when one is missing, busy or failing.
 */
export type Tier = "heavy" | "light";

const list = (env: string | undefined, fallback: string[]) => (env ? env.split(",").map((s) => s.trim()).filter(Boolean) : fallback);
const MODELS: Record<Tier, string[]> = {
  heavy: list(process.env.GEMINI_MODELS_HEAVY, ["gemini-4-hydrogen", "gemini-3.8-flash"]),
  light: list(process.env.GEMINI_MODELS_LIGHT, ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]),
};
const working: Partial<Record<Tier, string>> = {};

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

export async function callGemini(key: string, parts: GeminiPart[], opts: { schema?: any; search?: boolean; tier?: Tier } = {}) {
  const tier = opts.tier || "heavy";
  // Each tier falls through to the other as a last resort, so a quota on one family does not stop the team.
  const chain = tier === "light" ? [...MODELS.light, ...MODELS.heavy] : [...MODELS.heavy, ...MODELS.light];
  const models = [...new Set([working[tier], ...chain].filter(Boolean) as string[])];
  let last = { status: 0, msg: "" };
  const tries = models.flatMap((m) => [m, m]); // each model gets one quick retry: Google's 503s are usually momentary
  for (let i = 0; i < tries.length; i++) {
    const model = tries[i];
    if (i % 2 === 1 && last.status !== 503) continue;
    if (i % 2 === 1) await new Promise((r) => setTimeout(r, 1200));
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          ...(opts.search ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: opts.schema
            ? { temperature: 0.2, responseMimeType: "application/json", responseSchema: opts.schema }
            : { temperature: 0.1 },
        }),
      });
    } catch (e: any) {
      last = { status: 0, msg: String(e?.message || e) };
      continue;
    }
    if (res.ok) {
      working[tier] = model;
      const j = await res.json();
      return { text: (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("") as string, model };
    }
    last = { status: res.status, msg: (await res.text()).slice(0, 300) };
    console.error("gemini", model, last.status, last.msg);
    if (working[tier] === model) delete working[tier];
    // A bad key will fail on every model; stop there.
    if (res.status === 401 || res.status === 403) break;
  }
  const error = last.status === 429 ? "AI 사용량이 찼어요. 잠시 뒤 다시 해 주세요."
    : last.status === 503 ? "AI 서버가 지금 붐벼요. 1분쯤 뒤 다시 해 주세요."
    : "AI가 응답하지 않았어요. 다시 시도해 주세요.";
  return { error, status: last.status };
}
