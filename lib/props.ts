/**
 * The directing team's prep memo says what to bring and what to check
 * ("포스터(한국에서 출력, 픽업)", "액자는 제작해 오심: 챙겼는지만 확인").
 * Everyone else only needs the names of the props, so strip the notes.
 */
const TODO = /확인|픽업|챙기|챙겼|출력|해야|물어|통화|준비할|가져올/;

export function propNames(memo?: string | null): string {
  if (!memo) return "";
  const names = memo
    .replace(/\([^)]*\)|（[^）]*）/g, "")
    .split(/[,，、\n]|\.\s|\.$/)
    .map((seg) => {
      let s = seg.split(":")[0].trim();
      const topic = s.match(/^(.+?)(?:은|는)\s/);
      if (topic) s = topic[1];
      return s.replace(/^#\S+\s*/, "").trim();
    })
    .filter((s) => s && !TODO.test(s) && s.length <= 30);
  return [...new Set(names)].join(", ");
}
