import View from "./View";

// The screen itself is client-side and fetches its own data, so the page shell can be a static file on the CDN:
// built on first visit, then served instantly (and prefetched before a tap).
export const dynamicParams = true;
export function generateStaticParams() { return []; }

export default function Page() { return <View />; }
