import type { supabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * Ежедневник следователя (session_state.log).
 * Каждая запись получает gm — игровое время в минутах от начала дела
 * (game_sessions.elapsed_minutes на момент действия). По нему ежедневник
 * показывает день и час, а не время на часах игрока.
 */
type Db = ReturnType<typeof supabaseAdmin>;

export async function gameMinutes(db: Db, sessionId: string): Promise<number | null> {
  const { data } = await db.from("game_sessions").select("elapsed_minutes").eq("id", sessionId).single();
  return typeof data?.elapsed_minutes === "number" ? data.elapsed_minutes : null;
}

/**
 * Действие стоит игрового времени (допрос, экспертиза): прибавляет minutes
 * атомарно (supabase/074_add_game_minutes.sql) и возвращает новое время для
 * записи в ежедневнике. minutes = 0 — повтор, время не идёт.
 */
export async function spendMinutes(db: Db, sessionId: string, minutes: number): Promise<number | null> {
  if (minutes <= 0) return gameMinutes(db, sessionId);
  const { data, error } = await db.rpc("add_game_minutes", { p_session: sessionId, p_minutes: minutes });
  return !error && typeof data === "number" ? data : gameMinutes(db, sessionId);
}

/** Ставит игровое время новым записям (если у записи своего gm нет). */
export function stamp<T extends Record<string, unknown>>(entries: T[], gm: number | null): T[] {
  if (gm === null) return entries;
  return entries.map((e) => ("gm" in e ? e : { ...e, gm }));
}
