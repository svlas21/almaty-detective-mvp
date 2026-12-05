import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { safeNext } from "@/lib/safeNext";

export const dynamic = "force-dynamic";

/**
 * GET /auth/callback?code=…&next=…
 * Сюда возвращают Google, письмо подтверждения почты и письмо сброса пароля.
 * Меняем code на сессию, заводим строку в profiles и ведём дальше.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const base = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;

  if (!code) return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(next)}`, base));

  const sb = supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(next)}`, base));
  }

  // Профиль игрока: id = auth.users.id. Повторный вход ничего не ломает.
  await supabaseAdmin()
    .from("profiles")
    .upsert({ id: data.user.id, email: data.user.email ?? "" }, { onConflict: "id" });

  return NextResponse.redirect(new URL(next, base));
}
