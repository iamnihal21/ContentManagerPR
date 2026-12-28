import { NextResponse } from "next/server";
import { ACCESS_COOKIE, accessPassword, accessToken, safeEqual } from "@/lib/access";

// Slows password guessing: ten wrong tries per minute for the whole server.
let failures: number[] = [];

export async function POST(request: Request) {
  const back = (query: string) => new NextResponse(null, { status: 303, headers: { Location: `/unlock${query}` } });
  failures = failures.filter((time) => time > Date.now() - 60_000);
  if (failures.length >= 10) return back("?error=wait");
  const password = String((await request.formData()).get("password") ?? "");
  if (!accessPassword() || !safeEqual(password, accessPassword())) { failures.push(Date.now()); return back("?error=wrong"); }
  const response = new NextResponse(null, { status: 303, headers: { Location: "/posts" } });
  response.cookies.set(ACCESS_COOKIE, accessToken(), { httpOnly: true, sameSite: "lax", secure: new URL(request.url).protocol === "https:", path: "/", maxAge: 7 * 86_400 });
  return response;
}
