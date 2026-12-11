import { NextResponse, type NextRequest } from "next/server";

/** The app is 콜타임 now: the old movieproduce address forwards to the calltime one, same path. */
const OLD = "movieproduce.vercel.app";
const NEW = "calltime-film.vercel.app";

export function middleware(req: NextRequest) {
  if (req.headers.get("host") !== OLD) return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${NEW}`);
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: ["/((?!_next/|api/).*)"] };
