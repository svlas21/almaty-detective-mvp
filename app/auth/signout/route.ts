import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

/** POST /auth/signout — выйти и вернуться на страницу входа. */
export async function POST(req: NextRequest) {
  await supabaseServer().auth.signOut();
  const base = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  return NextResponse.redirect(new URL("/login", base), { status: 303 });
}
