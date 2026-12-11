import { NextResponse } from "next/server";
import { callGemini, type GeminiPart } from "@/lib/gemini";
import { callGroq } from "@/lib/groq";

export const runtime = "nodejs";
export const maxDuration = 300;

const S = (type: string, extra: any = {}) => ({ type, ...extra });
const obj = (properties: Record<string, any>, required: string[] = []) => ({ type: "OBJECT", properties, required });
const arr = (items: any) => ({ type: "ARRAY", items });

const TASKS: Record<string, { prompt: (p: any) => string; schema: any }> = {
  contacts: {
    prompt: (p) => `영화 촬영 현장의 연락처 목록이다. 붙여넣은 글에서 사람마다 이름, 소속 부서, 직책, 전화번호, 이메일, 배역(배우일 때)을 뽑아라.
부서는 반드시 다음 중 하나: 연출부, 제작부, 촬영부, 조명부, 미술부, 분장·의상, 동시녹음, 배우, 기타.
전화번호는 010-0000-0000 형식. 없는 값은 빈 문자열. 지어내지 마라.

---
${p.text}`,
    schema: arr(obj({ name: S("STRING"), dept: S("STRING"), role: S("STRING"), phone: S("STRING"), email: S("STRING"), character: S("STRING") }, ["name", "dept"])),
  },
  locations: {
    prompt: (p) => `영화 로케이션 메모다. 장소마다 이름, 주소, 담당자, 담당자 연락처, 주차, 화장실·전기 같은 시설, 메모를 뽑아라. 없는 값은 빈 문자열. 지어내지 마라.

---
${p.text}`,
    schema: arr(obj({ name: S("STRING"), address: S("STRING"), contact_name: S("STRING"), contact_phone: S("STRING"), parking: S("STRING"), facilities: S("STRING"), note: S("STRING") }, ["name"])),
  },
  cuts: {
    prompt: (p) => `영화 시나리오, 콘티, 또는 샷리스트다. 씬과 컷으로 정리하라.
- scene_no: 씬 번호 (예: "15", "20-1")
- place: 촬영 장소
- dn: 낮이면 "D", 밤이면 "N"
- ie: 실내 "I", 실외 "E"
- summary: 그 씬에서 일어나는 일 한 줄 (예: "다리를 건너 마을을 떠나는 주인공")
- cast: 등장 인물 이름 목록
- props: 필요한 소품·의상 (짧게)
- cuts: 컷 목록. cut_no (1, 2, 3 또는 1A), description (화면 내용 한 줄), shot (FS/MS/BS/CU/KS/INS 등, 모르면 빈 문자열)
원문에 컷 구분이 없으면 씬 내용을 보고 자연스러운 컷 3~5개로 나눠라. 씬 번호와 인물 이름은 원문 그대로 쓴다.

---
${p.text}`,
    schema: arr(obj({
      scene_no: S("STRING"), place: S("STRING"), dn: S("STRING"), ie: S("STRING"), summary: S("STRING"),
      cast: arr(S("STRING")), props: S("STRING"),
      cuts: arr(obj({ cut_no: S("STRING"), description: S("STRING"), shot: S("STRING") }, ["cut_no", "description"])),
    }, ["scene_no", "summary", "cuts"])),
  },
  timetable: {
    prompt: (p) => `너는 경험 많은 한국 영화 조감독이다. 아래는 하루 촬영의 시간표 초안(JSON)과 씬 정보다.
현실적으로 다듬어라: 같은 장소 씬은 붙이고, 해가 지기 전에 D 씬을 끝내고(일몰 ${p.sunset || "모름"}), N 씬은 일몰 뒤로 보내고, 장소가 바뀌면 이동·세팅 줄을 넣고, 중식·석식을 넣어라.
컷이 많은 씬은 시간을 넉넉히, 리허설이 필요하면 리허설 줄을 넣어라. 시간은 HH:MM. 첫 줄은 "현장 집합", 마지막 줄은 "촬영종료".
type은 씬이면 "scene", 그 외는 "note". scene 줄은 받은 scene_id를 그대로 유지하라. 새 씬을 만들지 마라.
note는 그 씬의 짧은 주의사항(예: "20-2>3>4 이동하면서 촬영"), 없으면 빈 문자열.

초안:
${JSON.stringify(p.rows)}

씬:
${JSON.stringify(p.scenes)}`,
    schema: arr(obj({
      start: S("STRING"), end: S("STRING"), type: S("STRING"), text: S("STRING"), scene_id: S("STRING"),
      note: S("STRING"), order: S("STRING"),
    }, ["start", "type", "text"])),
  },
  command: {
    prompt: (p) => `너는 한국 독립영화 현장의 연출부 조수다. 팀원이 입력칸에 쓴 말을 읽고 JSON 하나로만 답한다.

# 1단계: 무엇을 원하는지 먼저 가른다
- 물어보는 말(무엇, 언제, 어디, 누구, 몇 시, 몇 개, 있어?, 알려줘, 뭐였지 등)이면 → answer에 답을 쓴다. actions는 비운다.
- 넣어/추가/바꿔/잡아/정리해 같은 시키는 말이거나, 일정·연락처·장소·씬이 담긴 글이나 파일을 붙여 넣었으면 → actions를 만든다.
- 둘 다 있으면 둘 다 한다.

# 2단계: 물어본 말에 답하기 (answer)
- 아래 "작품 자료"에 있는 것만으로 답한다. 없으면 "앱에 아직 없어요"라고 하고 어디에 넣으면 되는지 한 줄 덧붙인다.
- 짧고 바로 쓸 수 있게: 첫 줄에 누구/무엇의 답인지와 핵심 값을 함께 (예: "정명우 동시녹음 기사님 010-9590-4866"). 여러 개면 줄마다 하나씩. 존댓말, 3~6줄 이내.

# 3단계: 시키는 말을 행동으로 바꾸기 (actions)
행동 종류(type)와 채울 칸:
- add_event: 회의·리딩·리허설·헌팅 같은 일정, 할 일. title, date, start_time, kind(회의/리딩/리허설/헌팅/테스트 촬영/촬영/기타), place, note
- add_person: 연락처. name, dept(연출부/제작부/촬영부/조명부/미술부/분장·의상/동시녹음/배우/기타), role, phone(010-0000-0000 꼴), character(배우의 배역), note
- add_location: 로케이션. name, address, status(후보/확정/불가), contact_name, contact_phone, parking, facilities, note
- update_location: 이미 있는 로케이션 고치기. name(기존 이름 그대로), status, note 등 바뀐 칸만
- add_scene: 씬. scene_no, place, dn(D/N), ie(I/E), summary, cast(이름 목록), props, cuts(cut_no, description)
- add_cut: 이미 있는 씬에 컷 추가. scene_no, cut_no(모르면 빈 값), description
- cut_status: 컷 결과. scene_no, cut_no, status(OK/KEEP/NG), takes(모르면 0)
- availability: 되는 날/안 되는 날. person_name, date, status(가능/불가/미정). 날짜마다 하나씩
- add_shoot_day: 촬영 회차 만들기. date, scene_nos, call_time
값 규칙: 날짜는 YYYY-MM-DD, 시각은 24시간 HH:MM(오후 2시 = 14:00, 저녁 7시 반 = 19:30). 전화번호는 하이픈을 넣는다. 말에 없는 값은 빈 문자열. 지어내지 않는다.
붙여 넣은 글이나 파일은 빠짐없이 나눈다: 대본은 씬마다 add_scene, 명단은 사람마다 add_person, 일정표는 줄마다 add_event.

# 날짜 읽기 (아래 표를 보고 그대로 고른다. 직접 계산하지 않는다)
오늘: ${p.today} (${p.weekday}요일). "나", "저", "내"는 ${p.me || "말하는 사람(이름 모름)"}.
달력: ${p.calendar || ""}
회차: ${(p.days || []).map((d: any) => `${d.day_no}회차(=${d.day_no}일차)=${d.date || "날짜 미정"}`).join(", ") || "없음"}
- "내일", "모레", "이번 주 금요일", "다음 주 화요일", "20일"은 달력 표에서 찾는다.
- "1회차", "1일차", "첫 촬영"은 회차 표의 날짜다. "다음날"은 같은 말 안에 기준 날짜가 있으면 그 다음 날, 없으면 내일이다.

# 질문(questions)은 꼭 필요할 때만
다음일 때만 묻고, 나머지는 가장 그럴듯하게 채운 뒤 reply에 "…로 넣었어요, 다르면 고쳐 주세요"라고 적는다.
- 이름 없이 전화번호만 있음 → 그 사람은 actions에서 빼고 "010-…는 누구 번호인가요?"
- 날짜를 표로도 정할 수 없음 (회차가 없는데 "1일차" 등)
- 시각이 일정의 핵심인데 "오후"처럼 범위만 있음 → "몇 시인가요?" options에 시각 3개
- 같은 이름의 장소·사람이 둘 이상이라 어느 쪽인지 모름
질문은 한 번에 2개까지, 한 문장 존댓말, options는 짧은 답 2~4개(그럴듯한 것 먼저). 장소를 묻지 않는다(장소는 비워 둬도 된다).
"이미 물어본 것"에 있는 내용은 절대 다시 묻지 않는다. 답이 "모름"이면 그 칸을 비우고 넘어간다.

# 예시
말: "내일 3시 촬영팀 회의 잡아줘" → actions:[add_event title "촬영팀 회의", date 내일, start_time "15:00", kind "회의"], questions:[]
말: "1회차 콜타임 몇 시야?" → answer: "1회차(12/21) 콜타임은 아직 정하지 않았어요. 일촬표에서 콜타임을 넣으면 여기서도 보여요.", actions:[]
말: "01012345678 이 번호 저장해줘" → actions:[], questions:[{q:"010-1234-5678은 누구 번호인가요?", options:[]}]
말: "김지수 조명감독 010 1111 2222, 박하늘 배우(민지 역) 010-3333-4444" → add_person 2개, questions:[]

# 작품 자료
씬: ${JSON.stringify(p.scenes || [])}
로케이션: ${JSON.stringify(p.locations || [])}
회차 자세히: ${JSON.stringify(p.dayInfo || p.days || [])}
일정: ${JSON.stringify(p.events || [])}
연락처: ${JSON.stringify(p.people || [])}

# 이미 물어본 것 (다시 묻지 말 것)
${p.asked || "없음"}

reply는 actions에 실제로 든 내용만 한두 문장 존댓말로 요약한다. actions에 없는 장소·시각·사람은 reply에도 쓰지 않는다. 아직 넣지 않았고 사용자가 확인한 뒤 넣는다. 물어본 말에만 답했으면 reply는 빈 문자열.
팀원의 말: ${p.text}`,
    schema: obj({
      reply: S("STRING"),
      answer: S("STRING"),
      questions: arr(obj({ q: S("STRING"), options: arr(S("STRING")) }, ["q"])),
      actions: arr(obj({
        type: S("STRING"), title: S("STRING"), date: S("STRING"), start_time: S("STRING"), kind: S("STRING"), place: S("STRING"),
        name: S("STRING"), dept: S("STRING"), role: S("STRING"), phone: S("STRING"), character: S("STRING"),
        address: S("STRING"), status: S("STRING"), contact_name: S("STRING"), contact_phone: S("STRING"), parking: S("STRING"), facilities: S("STRING"), note: S("STRING"),
        scene_no: S("STRING"), dn: S("STRING"), ie: S("STRING"), summary: S("STRING"), cast: arr(S("STRING")), props: S("STRING"),
        cuts: arr(obj({ cut_no: S("STRING"), description: S("STRING") })), cut_no: S("STRING"), description: S("STRING"), takes: S("INTEGER"),
        person_name: S("STRING"), scene_nos: arr(S("STRING")), call_time: S("STRING"),
      }, ["type"])),
    }, ["reply", "actions"]),
  },
  prep: {
    prompt: (p) => `영화 촬영일의 씬 목록이다. 미술·소품·의상 팀이 준비할 것을 씬마다 한 줄로 정리하라.
형식: "#씬번호 준비물, 준비물" 줄바꿈으로 구분. 씬 정보에 적힌 것만 쓰고, 상식적으로 꼭 필요한 것만 덧붙여라. 마지막 줄에 배우별 의상 순서가 있으면 적어라.

${JSON.stringify(p.scenes)}`,
    schema: obj({ prep: S("STRING") }, ["prep"]),
  },
};

const LIGHT = ["contacts", "locations", "prep"];
/** Tasks whose input can be read piece by piece and whose answers simply add up. */
const SPLITTABLE = ["command", "cuts", "contacts", "locations"];
const PIECE = 4500; // characters per piece: keeps one request inside the free plan's 8K tokens a minute
const MAX_TEXT = 60000;

/** Cuts long text at scene headings first, then at line breaks. */
function splitText(s: string, size = PIECE): string[] {
  if (s.length <= size) return [s];
  const blocks = s.split(/(?=\n\s*(?:S\s*#|#\s*\d|씬\s*\d|\d+\s*\.\s*(?:INT|EXT|내부|외부|실내|실외)))/i)
    .flatMap((b) => (b.length > size ? b.split(/(?<=\n)/) : [b]));
  const out: string[] = [];
  let cur = "";
  for (const b of blocks) {
    if (cur && cur.length + b.length > size) { out.push(cur); cur = ""; }
    cur += b;
    while (cur.length > size) { out.push(cur.slice(0, size)); cur = cur.slice(size); }
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** Text PDFs become plain text (Groq can read them); scanned ones come back empty and go to Gemini as images. */
async function pdfText(b64: string) {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(Buffer.from(b64, "base64")));
    const { text } = await extractText(pdf, { mergePages: true });
    return (Array.isArray(text) ? text.join("\n") : text).trim();
  } catch { return ""; }
}

const fail = (error: string, status = 502) => NextResponse.json({ error }, { status });

/** Whatever the model does, a phone number with no name is turned into a question instead of a contact. */
const norm = (q: string) => String(q || "").replace(/[\s?.,!~"'…]/g, "").slice(0, 14);
function guard(task: string, data: any, payload: any = {}) {
  if (task !== "command" || !data) return data;
  if (!Array.isArray(data.actions)) data = { ...data, actions: [] };
  const asked = new Set<string>((payload.askedList || []).map(norm));
  const questions = (Array.isArray(data.questions) ? [...data.questions] : []).filter((q: any) => q?.q && !asked.has(norm(q.q)));
  const actions = data.actions.filter((a: any) => {
    if (a?.type === "add_person" && !String(a.name || "").trim()) {
      if (a.phone) questions.push({ q: `${a.phone}는 누구 번호인가요? 이름과 역할을 알려 주세요.`, options: [] });
      return false;
    }
    return true;
  });
  for (const a of actions) if (a && a.type !== "cut_status" && !a.takes) delete a.takes;
  // After two rounds of questions, stop asking: put in what is certain and say what was left empty.
  return { ...data, actions, questions: (payload.round || 0) >= 2 ? [] : questions.slice(0, 3) };
}

export async function POST(req: Request) {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!groqKey && !geminiKey) return fail("AI 키가 아직 설정되지 않았어요. 관리자에게 GROQ_API_KEY를 요청하세요.", 503);
  let body: any;
  try { body = await req.json(); } catch { return fail("잘못된 요청", 400); }
  const t = TASKS[body?.task];
  if (!t) return fail("모르는 작업", 400);
  const payload = { ...(body.payload || {}) };
  const tier = LIGHT.includes(body.task) ? "light" : "heavy";
  const deadline = Date.now() + 280_000;

  // Files: PDFs with real text join the text; photos and scanned PDFs need a model that can see.
  const files: { mime: string; data: string; name?: string }[] = (Array.isArray(payload.files) ? payload.files.slice(0, 5) : []).filter((f: any) => f?.data && f?.mime);
  delete payload.files;
  const visual: typeof files = [];
  for (const f of files) {
    if (f.mime === "application/pdf") {
      const txt = await pdfText(f.data);
      if (txt.length >= 80) { payload.text = `${payload.text || ""}\n\n[첨부: ${f.name || "PDF"}]\n${txt}`; continue; }
    }
    visual.push(f);
  }
  if (String(payload.text || "").length > MAX_TEXT) return fail("글이 너무 길어요. 대본은 30~40쪽씩 나눠서 올려 주세요.", 413);

  // Pictures: Gemini reads them along with the text.
  if (visual.length) {
    if (!geminiKey) return fail("사진이나 스캔한 PDF는 아직 읽을 수 없어요. 글자로 된 PDF나 텍스트로 올려 주세요.", 415);
    const parts: GeminiPart[] = [{ text: t.prompt(payload) }, ...visual.map((f) => ({ inline_data: { mime_type: f.mime, data: f.data } }))];
    const r = await callGemini(geminiKey, parts, { schema: t.schema, tier: "heavy" });
    if (r.error) return fail(r.error);
    try { return NextResponse.json({ data: guard(body.task, JSON.parse(r.text!), payload) }); } catch { return fail("AI 답을 읽지 못했어요. 다시 시도해 주세요."); }
  }

  // Text: Groq, piece by piece when it is long.
  if (groqKey) {
    const pieces = SPLITTABLE.includes(body.task) ? splitText(String(payload.text || "")) : [String(payload.text || "")];
    const results: any[] = [];
    let failed = 0, lastErr = "";
    for (const piece of pieces) {
      const r = await callGroq(groqKey, t.prompt({ ...payload, text: piece }), { schema: t.schema, tier, deadline });
      if (r.error) { failed++; lastErr = r.error; if (r.status === 401 || r.status === 403) break; continue; }
      results.push(r.data);
    }
    if (results.length) {
      if (pieces.length === 1) return NextResponse.json({ data: guard(body.task, results[0], payload) });
      const note = failed ? ` 글이 길어 ${pieces.length}번에 나눠 읽었는데, 그중 ${failed}번은 읽지 못했어요. 빠진 부분은 다시 올려 주세요.` : ` 글이 길어 ${pieces.length}번에 나눠 읽었어요.`;
      if (body.task === "command") {
        return NextResponse.json({ data: guard(body.task, { reply: (results.map((x) => x?.reply).find(Boolean) || "정리했어요.") + note, answer: results.map((x) => x?.answer).find(Boolean) || "", actions: results.flatMap((x) => (Array.isArray(x?.actions) ? x.actions : [])), questions: results.flatMap((x) => (Array.isArray(x?.questions) ? x.questions : [])).slice(0, 5) }, payload) });
      }
      return NextResponse.json({ data: results.flatMap((x) => (Array.isArray(x) ? x : [x])), note });
    }
    if (!geminiKey) return fail(lastErr || "AI가 응답하지 않았어요.");
  }

  // Last resort: Gemini for text.
  const r = await callGemini(geminiKey!, [{ text: t.prompt(payload) }], { schema: t.schema, tier });
  if (r.error) return fail(r.error);
  try { return NextResponse.json({ data: guard(body.task, JSON.parse(r.text!), payload) }); } catch { return fail("AI 답을 읽지 못했어요. 다시 시도해 주세요."); }
}
