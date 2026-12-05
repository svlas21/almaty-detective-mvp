import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { safeNext } from "@/lib/safeNext";
import { LEGAL } from "@/lib/legal";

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

  const admin = supabaseAdmin();

  // Согласие на обработку данных (ст. 8 Закона № 94-V): при регистрации по почте его пишет форма,
  // при первом входе через Google — сюда, с датой и редакцией политики.
  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  if (!meta.consent_at) {
    await admin.auth.admin.updateUserById(data.user.id, {
      user_metadata: { ...meta, consent_at: new Date().toISOString(), consent_version: LEGAL.version },
    });
  }

  // Профиль игрока: id = auth.users.id. Повторный вход ничего не ломает.
  await admin
    .from("profiles")
    .upsert({ id: data.user.id, email: data.user.email ?? "" }, { onConflict: "id" });

  return NextResponse.redirect(new URL(next, base));
}
