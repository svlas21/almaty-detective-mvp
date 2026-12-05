import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { currentUser } from "@/lib/supabaseServer";
import { createSession } from "@/lib/sessions";

export const dynamic = "force-dynamic";

/**
 * POST /api/cases/:caseId/start   body: { restart?: boolean }
 * Кнопки кабинета «Начать», «Продолжить», «Пройти заново», «Купить и начать».
 * - бесплатное дело: покупка на 0 ₸ создаётся сама;
 * - платное без оплаты: 402 { needsPayment: true } (оплату подключим отдельно);
 * - есть незаконченная партия и restart не просили: возвращаем её.
 */
export async function POST(req: NextRequest, { params }: { params: { caseId: string } }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  const { restart } = await req.json().catch(() => ({ restart: false }));

  const db = supabaseAdmin();
  const { data: c } = await db
    .from("cases")
    .select("id, price, start_location_id, is_published")
    .eq("id", params.caseId)
    .maybeSingle();
  if (!c || !c.is_published) return NextResponse.json({ error: "Дело не найдено" }, { status: 404 });
  if (!c.start_location_id) return NextResponse.json({ error: "У дела не задана стартовая локация" }, { status: 500 });

  let { data: purchase } = await db
    .from("purchases")
    .select("id")
    .eq("user_id", user.id)
    .eq("case_id", c.id)
    .eq("status", "paid")
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!purchase) {
    if (c.price > 0) return NextResponse.json({ needsPayment: true, price: c.price }, { status: 402 });
    const { data: created, error } = await db
      .from("purchases")
      .insert({ user_id: user.id, case_id: c.id, status: "paid", amount: 0, paid_at: new Date().toISOString() })
      .select("id")
      .single();
    if (error || !created) return NextResponse.json({ error: "Не удалось взять дело" }, { status: 500 });
    purchase = created;
  }

  if (!restart) {
    const { data: open } = await db
      .from("game_sessions")
      .select("id")
      .eq("purchase_id", purchase.id)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (open) return NextResponse.json({ sessionId: open.id });
  }

  try {
    const sessionId = await createSession(db, purchase.id, c.start_location_id);
    return NextResponse.json({ sessionId });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
