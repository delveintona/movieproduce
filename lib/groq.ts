/**
 * Server-only Groq call (OpenAI-compatible). Text only.
 * Each model has its own per-minute token budget on the free plan, so a 429 moves to the next model
 * instead of failing; only when every model is out do we wait for the shortest retry-after.
 */
export type Tier = "heavy" | "light";

const list = (env: string | undefined, fallback: string[]) => (env ? env.split(",").map((s) => s.trim()).filter(Boolean) : fallback);
const MODELS: Record<Tier, string[]> = {
  heavy: list(process.env.GROQ_MODELS_HEAVY, ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]),
  light: list(process.env.GROQ_MODELS_LIGHT, ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"]),
};

/** Gemini-style schema (OBJECT/ARRAY/STRING) → a short JSON shape the model can copy. */
function shape(s: any): any {
  if (!s) return "";
  switch (s.type) {
    case "OBJECT": return Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, shape(v)]));
    case "ARRAY": return [shape(s.items)];
    case "NUMBER": case "INTEGER": return 0;
    case "BOOLEAN": return false;
    default: return "";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function callGroq(key: string, prompt: string, opts: { schema?: any; tier?: Tier; deadline?: number } = {}) {
  const tier = opts.tier || "heavy";
  const models = MODELS[tier];
  const deadline = opts.deadline || Date.now() + 120_000;
  const system = opts.schema
    ? `너는 한국 영화 제작 현장을 돕는 조수다. 반드시 JSON 하나만 출력하라. 형식: {"result": ${JSON.stringify(shape(opts.schema))}}. 모르는 값은 빈 문자열, 지어내지 마라.`
    : "너는 한국 영화 제작 현장을 돕는 조수다.";
  let last = { status: 0, msg: "" };

  for (let round = 0; round < 3 && Date.now() < deadline; round++) {
    let wait = Infinity;
    for (const model of models) {
      if (Date.now() > deadline) break;
      const body: any = {
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
        temperature: 0.2,
        max_completion_tokens: tier === "heavy" ? 4096 : 2048,
        ...(opts.schema ? { response_format: { type: "json_object" } } : {}),
      };
      if (model.startsWith("openai/gpt-oss")) body.reasoning_effort = tier === "heavy" ? "medium" : "low";
      let res: Response;
      try {
        res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify(body),
        });
      } catch (e: any) { last = { status: 0, msg: String(e?.message || e) }; continue; }
      if (res.ok) {
        const j = await res.json();
        const text: string = j?.choices?.[0]?.message?.content || "";
        if (!opts.schema) return { text, model };
        try {
          const parsed = JSON.parse(text);
          return { data: parsed && typeof parsed === "object" && "result" in parsed ? parsed.result : parsed, model };
        } catch { last = { status: 422, msg: `bad json from ${model}` }; console.error("groq", model, "bad json"); continue; }
      }
      last = { status: res.status, msg: (await res.text()).slice(0, 300) };
      console.error("groq", model, last.status, last.msg);
      if (res.status === 401 || res.status === 403) return { error: "AI 키가 맞지 않아요. 관리자에게 GROQ_API_KEY를 확인해 달라고 하세요.", status: res.status };
      if (res.status === 429) {
        const ra = Number(res.headers.get("retry-after"));
        wait = Math.min(wait, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 8000);
      }
    }
    if (last.status !== 429 || !Number.isFinite(wait)) break;
    if (Date.now() + wait > deadline) break;
    await sleep(Math.min(wait, 30_000));
  }
  const error = last.status === 429 ? "AI 사용량이 잠시 찼어요. 1분 뒤 다시 해 주세요." : "AI가 응답하지 않았어요. 다시 시도해 주세요.";
  return { error, status: last.status };
}
