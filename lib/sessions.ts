import type { supabaseAdmin } from "@/lib/supabaseAdmin";

type Db = ReturnType<typeof supabaseAdmin>;

/**
 * Новая партия по оплаченной покупке: стартовая локация открыта,
 * люди на ней видны, остальное пусто. Тот же код, что в /api/games/create.
 */
export async function createSession(db: Db, purchaseId: string, startLocationId: string): Promise<string> {
  const { data: session, error } = await db
    .from("game_sessions")
    .insert({ purchase_id: purchaseId, current_location_id: startLocationId, elapsed_minutes: 0, status: "in_progress" })
    .select("id")
    .single();
  if (error || !session) throw new Error("Не удалось создать партию");

  const { data: people } = await db.from("characters").select("id").eq("location_id", startLocationId);
  const { error: stateError } = await db.from("session_state").insert({
    session_id: session.id,
    discovered_locations: [startLocationId],
    discovered_characters: (people ?? []).map((c) => c.id),
    discovered_evidence: [],
    collected_evidence: [],
  });
  if (stateError) throw new Error("Не удалось инициализировать состояние партии");
  return session.id as string;
}
