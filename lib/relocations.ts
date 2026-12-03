import { CASES, getCaseConfig } from "@/lib/caseConfig";

/**
 * Перемещения персонажей по ходу дела: после события человек находится в другом
 * месте (там его и допрашивают). Правила — в lib/caseConfig.ts (relocations дела).
 */
export function effectiveLocationId(
  characterId: string,
  baseLocationId: string | null | undefined,
  viewedCalls: string[] | null | undefined,
  collectedEvidence?: string[] | null,
  caseId?: string | null
): string | null {
  const calls = viewedCalls ?? [];
  const ev = collectedEvidence ?? [];
  // без caseId смотрим правила всех дел (id персонажей уникальны между делами)
  const rules = caseId
    ? getCaseConfig(caseId).relocations
    : Object.values(CASES).flatMap((c) => c.relocations);
  const move = rules
    .filter(
      (r) =>
        r.characterId === characterId &&
        ((r.afterCallId && calls.includes(r.afterCallId)) || (r.afterEvidenceId && ev.includes(r.afterEvidenceId)))
    )
    .pop();
  return move ? move.toLocationId : baseLocationId ?? null;
}
