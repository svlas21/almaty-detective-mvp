/**
 * Настройки дела, которые живут в коде, а не в базе. ВСЁ, что отличает одно дело
 * от другого в интерфейсе (номер на бланках, вопрос обвинения, дата начала игровых
 * часов, перемещения персонажей, эталон выездов), — только здесь.
 *
 * Новое дело = запись в CASES (ключ — cases.id из базы) + SQL-сид + картинки/звук.
 * Инструкция: docs/ENGINE.md (копия в проекте «Детектив стартап»: claude/engine/engine-handbook.md).
 */
export type Relocation = {
  characterId: string;
  toLocationId: string;
  /** после просмотра звонка/сцены (phone_calls.id) */
  afterCallId?: string;
  /** после получения улики (evidence.id) */
  afterEvidenceId?: string;
};

export type CaseConfig = {
  /** номер дела на бланках, штампах, журнале: «9704» */
  number: string;
  /** короткое название без кавычек: «Угоревший» */
  name: string;
  /** кто ведёт дело — шапки бланков: «ГУВД г. Алматы» */
  agency: string;
  /** город для «г. …» в приказе */
  city: string;
  /** игровые часы: дата и время вводной (elapsed_minutes = 0) */
  start: Date;
  /** экран обвинения, вопрос 1 */
  organizerQuestion: string;
  /** эталон выездов для счёта (быстрый путь по гайду) */
  refTrips: number;
  /** где человек оказывается по ходу дела (задержан → в управлении) */
  relocations: Relocation[];
  /** видео «Как всё было» после финала: id ролика YouTube (необязательно) */
  revealVideo?: string;
};

const ALMATY_GUVD = "006a31f4-baeb-5b53-9a87-6a397ba18362";

export const CASES: Record<string, CaseConfig> = {
  // Дело №9704 «Угоревший»
  "029e23c3-01e0-5d19-a0e7-3e0c2446ebab": {
    number: "9704",
    name: "Угоревший",
    agency: "ГУВД г. Алматы",
    city: "Алматы",
    start: new Date(1996, 10, 25, 9, 10),
    organizerQuestion: "Кто организовал похищение и убийство Игоря Сартакова?",
    refTrips: 12,
    revealVideo: "WDBAM9vzL_0",
    relocations: [
      // Фархад — в ГУВД после звонка шефа «Мамаджанов задержан»
      { characterId: "5b4c1ece-ba00-50d6-9113-73e03e05ccd8", toLocationId: ALMATY_GUVD, afterCallId: "a9349cc1-fa86-51b9-9a9b-009f15f0cbde" },
      // Олжас — в ГУВД после своего признания (его задерживают в общежитии)
      { characterId: "ea6167fb-4eea-5e08-ae65-e5fce24e6a6c", toLocationId: ALMATY_GUVD, afterEvidenceId: "0146fe89-1029-5d65-87bb-f750dfe7ad2d" },
    ],
  },
  // Дело №9700 «Проявка» — обучающее (сид: supabase/071_seed_case_9700.sql, tools/export_case_9700.py)
  "f03599bb-505a-51d3-ae5e-a445477488b8": {
    number: "9700",
    name: "Проявка",
    agency: "ГУВД г. Алматы",
    city: "Алматы",
    start: new Date(1996, 7, 24, 9, 30),
    organizerQuestion: "Кто убил фотографа Олега Мельникова?",
    refTrips: 3,
    relocations: [],
  },
};

/** Запасной вариант для дела без записи: нейтральные подписи, без перемещений. */
export const DEFAULT_CASE: CaseConfig = {
  number: "—",
  name: "",
  agency: "ГУВД г. Алматы",
  city: "Алматы",
  start: new Date(1996, 10, 25, 9, 0),
  organizerQuestion: "Кто организовал преступление?",
  refTrips: 12,
  relocations: [],
};

export function getCaseConfig(caseId: string | null | undefined): CaseConfig {
  return (caseId && CASES[caseId]) || DEFAULT_CASE;
}
