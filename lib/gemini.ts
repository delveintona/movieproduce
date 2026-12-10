/** Server-only Gemini call. Google retires model names for new keys, so fall back down a list on 404. */
const FALLBACK = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"];
let working: string | null = null;

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };

export async function callGemini(key: string, parts: GeminiPart[], opts: { schema?: any; search?: boolean } = {}) {
  const models = [...new Set([working, process.env.GEMINI_MODEL, ...FALLBACK].filter(Boolean) as string[])];
  let last = { status: 0, msg: "" };
  for (const model of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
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
    if (res.ok) {
      working = model;
      const j = await res.json();
      return { text: (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("") as string };
    }
    last = { status: res.status, msg: (await res.text()).slice(0, 300) };
    console.error("gemini", model, last.status, last.msg);
    if (res.status !== 404) break;
  }
  return { error: last.status === 429 ? "AI 사용량이 잠시 찼어요. 1분 뒤 다시 해 주세요." : "AI가 응답하지 않았어요. 다시 시도해 주세요.", status: last.status };
}
