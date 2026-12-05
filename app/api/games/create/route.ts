import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { currentUser } from "@/lib/supabaseServer";
import { createSession } from "@/lib/sessions";

/**
 * POST /api/games/create   body: { purchaseId: string }
 * Новая партия по оплаченной покупке игрока. Кабинет пользуется
 * /api/cases/:caseId/start; этот роут оставлен для совместимости.
 */
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });

  const { purchaseId } = await req.json();
  if (!purchaseId) return NextResponse.json({ error: "purchaseId обязателен" }, { status: 400 });

  const db = supabaseAdmin();
  const { data: purchase } = await db
    .from("purchases")
    .select("id, status, case_id, user_id")
    .eq("id", purchaseId)
    .maybeSingle();
  if (!purchase || purchase.user_id !== user.id) return NextResponse.json({ error: "Билет не найден" }, { status: 404 });
  if (purchase.status !== "paid") return NextResponse.json({ error: "Билет ещё не оплачен" }, { status: 402 });

  const { data: caseRecord } = await db.from("cases").select("start_location_id").eq("id", purchase.case_id).single();
  if (!caseRecord?.start_location_id) {
    return NextResponse.json({ error: "У дела не задана стартовая локация" }, { status: 500 });
  }

  try {
    return NextResponse.json({ sessionId: await createSession(db, purchase.id, caseRecord.start_location_id) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
