import { NextResponse } from "next/server";

export const runtime = "nodejs";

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
- summary: 그 씬에서 일어나는 일 한 줄 (예: "안개가 깔린 늪을 떠나는 정우")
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
    prompt: (p) => `너는 한국 독립영화 연출팀의 조수다. 팀원이 채팅으로 짧게 말하면, 앱의 어느 칸에 무엇을 넣을지 행동 목록으로 바꿔라.
오늘은 ${p.today} (${p.weekday}요일)이다. "내일", "다음주 화요일", "20일" 같은 말은 오늘 기준으로 YYYY-MM-DD로 바꿔라. 시간은 HH:MM (오후 2시 = 14:00).
말하는 사람 이름: ${p.me || "모름"} ("나", "저"는 이 사람이다).

할 수 있는 행동(type):
- add_event: 회의·리딩·리허설·헌팅·테스트 촬영 같은 일정. title, date, start_time, kind(회의/리딩/리허설/헌팅/테스트 촬영/촬영/기타), place
- add_person: 연락처. name, dept(연출부/제작부/촬영부/조명부/미술부/분장·의상/동시녹음/배우/기타), role, phone(010-0000-0000), character(배우의 배역)
- add_location: 로케이션. name, address, status(후보/확정/불가), contact_name, contact_phone, parking, facilities, note
- update_location: 이미 있는 로케이션 상태나 정보 변경. name(기존 이름), status, note 등
- add_scene: 씬. scene_no, place, dn(D/N), ie(I/E), summary, cast(이름 목록), props, cuts(컷 목록: cut_no, description)
- add_cut: 이미 있는 씬에 컷 추가. scene_no, cut_no(모르면 빈 값), description
- cut_status: 컷 결과. scene_no, cut_no, status(OK/KEEP/NG), takes(숫자, 모르면 0)
- availability: 참석 가능 여부. person_name, date, status(가능/불가/미정). 여러 날이면 날짜마다 하나씩
- add_shoot_day: 촬영 회차(일촬표) 만들기. date, scene_nos(씬 번호 목록), call_time
- note: 위에 맞지 않으면 아무것도 넣지 말고 reply로 물어봐라

지어내지 마라. 말에 없는 값은 빈 값으로 둬라. reply는 무엇을 넣었는지 한두 문장으로, 존댓말로.

지금 있는 씬: ${JSON.stringify(p.scenes || [])}
지금 있는 로케이션: ${JSON.stringify(p.locations || [])}
지금 있는 회차: ${JSON.stringify(p.days || [])}

팀원의 말: ${p.text}`,
    schema: obj({
      reply: S("STRING"),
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

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "AI 키가 아직 설정되지 않았어요. 관리자에게 GEMINI_API_KEY를 요청하세요." }, { status: 503 });
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "잘못된 요청" }, { status: 400 }); }
  const t = TASKS[body?.task];
  if (!t) return NextResponse.json({ error: "모르는 작업" }, { status: 400 });
  const text = t.prompt(body.payload || {});
  if (text.length > 60000) return NextResponse.json({ error: "글이 너무 길어요. 나눠서 붙여 넣어 주세요." }, { status: 413 });

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json", responseSchema: t.schema },
    }),
  });
  if (!res.ok) {
    const msg = await res.text();
    console.error("gemini", res.status, msg.slice(0, 400));
    return NextResponse.json({ error: res.status === 429 ? "AI 사용량이 잠시 찼어요. 1분 뒤 다시 해 주세요." : "AI가 응답하지 않았어요. 다시 시도해 주세요." }, { status: 502 });
  }
  const j = await res.json();
  const out = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
  try {
    return NextResponse.json({ data: JSON.parse(out) });
  } catch {
    return NextResponse.json({ error: "AI 답을 읽지 못했어요. 다시 시도해 주세요." }, { status: 502 });
  }
}
