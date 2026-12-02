"use client";

/**
 * Обучение «Шаг N/12» для учебного дела (caseConfig.tutorial).
 *
 * Экран затемняется, нужный элемент подсвечивается, рядом плашка с короткой
 * подсказкой. Большинство шагов закрываются сами, когда игрок сделал нужное
 * действие (кнопки «Далее» у них нет). Затемнение не перехватывает клики:
 * игрок всегда может нажать что угодно, обучение просто ждёт своего события.
 *
 * Элементы ищутся по DOM (title кнопок бокового меню, title меток карты,
 * классы кнопок экрана локации), поэтому сами экраны игры не меняются.
 * Прогресс хранится в localStorage отдельно для каждой партии.
 */

import { useEffect, useMemo, useState } from "react";
import { useCase } from "@/components/CaseContext";
import type { TutorialConfig } from "@/lib/caseConfig";

export type TutorialSnapshot = {
  tab: string;
  mapView: "map" | "location";
  locationPhase: "hub" | "warning" | "searching" | "timeout";
  locationId: string | null;
  suspectOpen: boolean;
  collectedIds: string[];
  /** «персонаж:улика» — что кому уже показано */
  presented: string[];
  unlockedLocationIds: string[];
  finished: boolean;
};

type Step = {
  /** подсказка у элемента; функция — если текст зависит от состояния */
  text: (s: TutorialSnapshot, t: TutorialConfig) => string;
  /** что подсветить; null — плашка по центру или внизу без подсветки */
  target?: (s: TutorialSnapshot, t: TutorialConfig) => Target | null;
  /** шаг выполнен (для шагов без кнопки «Далее») */
  done?: (s: TutorialSnapshot, t: TutorialConfig, seen: Set<string>) => boolean;
  /** информационный шаг: закрывается кнопкой «Далее» */
  manual?: boolean;
  /** окно по центру */
  center?: boolean;
  /** не затемнять экран (во время осмотра панорамы) */
  noDim?: (s: TutorialSnapshot) => boolean;
  /** показать шаг только когда условие верно; иначе — fallback-подсказка */
  ready?: (s: TutorialSnapshot, t: TutorialConfig) => boolean;
  waiting?: (s: TutorialSnapshot, t: TutorialConfig) => string;
};

type Target = { selector: string; match?: string };

const sidebar = (label: string): Target => ({ selector: "button.sidebar-btn", match: label });

function findTarget(t: Target | null | undefined): HTMLElement | null {
  if (!t) return null;
  const list = Array.from(document.querySelectorAll<HTMLElement>(t.selector));
  const el = t.match
    ? list.find((e) => (e.getAttribute("title") ?? "").includes(t.match!) || (e.textContent ?? "").includes(t.match!))
    : list[0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
}

/** кнопка «Да» на вопросе «Вы заметили какие-либо улики на месте?» */
const ASK_YES: Target = { selector: ".evidence-ask-prompt .people-sheet-search-btn" };
/** кнопка «Выехать на место» в карточке места на карте */
const POPUP: Target = { selector: "button", match: "Выехать на место" };
/** на карте: кнопка в карточке, если она открыта, иначе метка места */
const mapTarget = (name: string): Target => (findTarget(POPUP) ? POPUP : { selector: "button[title]", match: name });

const STEPS: Step[] = [
  {
    center: true,
    manual: true,
    text: () =>
      "Август 1996 года, ГУВД Алматы. Подсказки покажут, куда нажимать: подсвеченный элемент и есть следующий шаг.",
  },
  {
    manual: true,
    target: () => ({ selector: ".game-main > .timer-badge" }),
    text: () =>
      "Это игровые часы. Каждый выезд, осмотр и вопрос сдвигают их вперёд. Звание в конце зависит и от числа поездок, так что лишний раз лучше не ездить.",
  },
  {
    target: (s, t) => {
      if (s.tab !== "map") return sidebar("Карта");
      if (s.mapView === "location") return { selector: ".people-sheet-map-btn" };
      return mapTarget(t.sceneLocationName);
    },
    text: (s) =>
      s.tab === "map" && s.mapView === "map"
        ? findTarget(POPUP)
          ? "Это карточка места. Нажмите «Выехать на место», и вы окажетесь в ателье."
          : "Красная точка на карте означает место, куда можно поехать. Нажмите на мигающую точку, это фотоателье."
        : "Мельникова нашли в фотоателье «Кадр» на Гоголя. Кнопка «Карта Алматы» открывает карту города. На ней отмечены места, куда можно поехать, и там вы выберете, куда отправиться.",
    done: (s, t) => s.mapView === "location" && s.locationId === t.sceneLocationId,
  },
  {
    target: (s) => (s.locationPhase === "searching" ? { selector: ".pnlm-container" } : { selector: ".people-sheet-search-btn" }),
    noDim: (s) => s.locationPhase === "searching",
    text: (s) =>
      s.locationPhase === "searching"
        ? "Крутите панораму мышью и не забывайте смотреть на пол. Запоминайте всё, что лежит не на своём месте."
        : "Вы на месте. Осмотр длится 40 секунд: нажмите «Обыскать место» и смотрите внимательно.",
    done: (s) => s.locationPhase === "timeout",
  },
  {
    target: () => (findTarget(ASK_YES) ? ASK_YES : { selector: ".evidence-cloud" }),
    noDim: () => !findTarget(ASK_YES),
    text: (s, t) => {
      if (findTarget(ASK_YES))
        return "Время вышло. Нажмите «Да»: откроется список того, что могло лежать на месте.";
      const n = t.sceneEvidenceIds.filter((id) => s.collectedIds.includes(id)).length;
      return `Отметьте в списке то, что видели, и улики уйдут в папку дела. Если что-то пропустили, нажмите «Осмотреть снова». Найдено: ${n} из ${t.sceneEvidenceIds.length}.`;
    },
    done: (s, t) => t.sceneEvidenceIds.every((id) => s.collectedIds.includes(id)),
  },
  {
    target: () => sidebar("Улики"),
    text: () => "Найденное лежит в папке дела. Откройте её.",
    done: (s, _t, seen) => s.tab === "evidence" || seen.has("tab:evidence"),
  },
  {
    target: (s) => (s.suspectOpen ? null : sidebar("Экспертиза")),
    text: () => "Вещи изучают эксперты. Откройте судмедэксперта Кана и покажите ему тело Мельникова.",
    done: (s, t) => s.collectedIds.includes(t.firstExpertiseId),
  },
  {
    target: (s) => (s.suspectOpen ? null : sidebar("Подозреваемые")),
    text: () =>
      "Заключение Кана легло в папку, его тоже можно показывать. В ателье ждёт компаньон убитого, Нуржан Тулегенов. Поговорите с ним и покажите записку из ящика стойки.",
    done: (s, t) => s.presented.includes(`${t.partnerId}:${t.noteEvidenceId}`),
  },
  {
    manual: true,
    target: () => sidebar("Ежедневник"),
    text: () => "Здесь по часам записано всё, что вы сделали. Если запутаетесь, загляните сюда.",
  },
  {
    ready: (s, t) => s.unlockedLocationIds.includes(t.secondLocationId),
    waiting: () =>
      "Покажите квитанционную книжку Сеитовой, а то, что она прочтёт, отнесите Абишеву. Он найдёт, где искать клиента.",
    target: (s, t) => {
      if (s.suspectOpen) return null;
      if (s.tab !== "map") return sidebar("Карта");
      if (s.mapView === "location") return { selector: ".people-sheet-map-btn" };
      return mapTarget(t.secondLocationName);
    },
    text: () => "Справка Абишева открыла новое место. Поезжайте туда.",
    done: (s, t) => s.locationId === t.secondLocationId,
  },
  {
    target: (s) => (s.suspectOpen ? null : sidebar("Обвинение")),
    text: () => "Когда доказательств хватит, раскройте дело: выберите, кто убил, и приложите улики.",
    done: (s, _t, seen) => s.tab === "accuse" || seen.has("tab:accuse"),
  },
  {
    center: true,
    ready: (s) => s.finished || !!document.querySelector("section.order"),
    text: () => "Дело №9700 закрыто. Дальше подсказок не будет, следующие дела вы ведёте сами.",
  },
];

type Progress = { step: number; off: boolean; seen: string[] };

export default function TutorialOverlay({ sessionId, snapshot }: { sessionId: string; snapshot: TutorialSnapshot }) {
  const tcfg = useCase().tutorial;
  const key = `tutorial:${sessionId}`;
  const [p, setP] = useState<Progress | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      setP(raw ? { seen: [], ...JSON.parse(raw) } : { step: 0, off: false, seen: [] });
    } catch {
      setP({ step: 0, off: false, seen: [] });
    }
  }, [key]);

  const save = (next: Progress) => {
    setP(next);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  };

  const seen = useMemo(() => new Set(p?.seen ?? []), [p?.seen]);

  // запоминаем открытые вкладки: шаг засчитывается, даже если игрок открыл её раньше
  useEffect(() => {
    if (!p || p.off) return;
    const k = `tab:${snapshot.tab}`;
    if (!seen.has(k)) save({ ...p, seen: [...p.seen, k] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.tab, p?.off]);

  // автоматический переход: пропускаем все шаги, условие которых уже выполнено
  useEffect(() => {
    if (!p || p.off || !tcfg) return;
    let i = p.step;
    while (i < STEPS.length) {
      const st = STEPS[i];
      if (st.manual || !st.done) break;
      if (st.ready && !st.ready(snapshot, tcfg)) break;
      if (!st.done(snapshot, tcfg, seen)) break;
      i++;
    }
    if (i !== p.step) save({ ...p, step: i });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, p?.step, p?.off, seen]);

  const step = p && !p.off && tcfg ? STEPS[p.step] : undefined;
  const isReady = !!step && (!step.ready || step.ready(snapshot, tcfg!));
  const target = step && isReady && step.target ? step.target(snapshot, tcfg!) : null;

  // положение подсвеченного элемента; DOM меняется сам, поэтому опрашиваем
  useEffect(() => {
    if (!step) return;
    const upd = () => {
      const el = findTarget(target);
      setRect(el ? el.getBoundingClientRect() : null);
      tick((n) => n + 1);
    };
    upd();
    const id = window.setInterval(upd, 400);
    window.addEventListener("resize", upd);
    window.addEventListener("scroll", upd, true);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", upd);
      window.removeEventListener("scroll", upd, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.step, JSON.stringify(target)]);

  if (!tcfg || !p || p.off || !step) return null;

  const n = p.step + 1;
  const total = STEPS.length;
  const text = isReady ? step.text(snapshot, tcfg) : step.waiting ? step.waiting(snapshot, tcfg) : "";
  if (!text) return null;
  const last = p.step === STEPS.length - 1;
  const next = () => save({ ...p, step: p.step + 1 });
  const close = () => save({ ...p, off: true });

  const centered = step.center && isReady;
  const highlight = isReady && rect && !centered;
  const noDim = !!step.noDim?.(snapshot);
  const dim = centered || (highlight && !noDim);
  const round = !!rect && rect.width <= 40 && rect.height <= 40;
  let placement: "right" | "below" | "above" | "none" = "none";
  let arrowAt = 0;

  // плашка рядом с элементом: справа от бокового меню, иначе под или над элементом
  let panelStyle: React.CSSProperties;
  const W = 340;
  if (centered) {
    panelStyle = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 560 };
  } else if (highlight && rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (rect.right < 120) {
      const top = Math.max(12, Math.min(vh - 220, cy - 40));
      panelStyle = { left: rect.right + 22, top, width: W };
      placement = "right";
      arrowAt = cy - top;
    } else if (rect.height > vh * 0.5) {
      panelStyle = { left: Math.max(12, Math.min(vw - W - 12, cx - W / 2)), bottom: 20, width: W };
    } else {
      const below = rect.bottom + 22 + 200 < vh;
      const left = Math.max(12, Math.min(vw - W - 12, cx - W / 2));
      panelStyle = { left, ...(below ? { top: rect.bottom + 22 } : { bottom: vh - rect.top + 22 }), width: W };
      placement = below ? "below" : "above";
      arrowAt = Math.max(18, Math.min(W - 18, cx - left));
    }
  } else {
    panelStyle = { left: "50%", bottom: 20, transform: "translateX(-50%)", width: 420 };
  }

  return (
    <div className="tut-root" aria-live="polite">
      <style>{CSS}</style>
      {dim && !highlight && <div className="tut-dim" />}
      {highlight && rect && (
        <div
          className={`tut-hole${noDim ? " is-nodim" : ""}${round ? " is-round" : ""}`}
          style={
            round
              ? { left: rect.left - 12, top: rect.top - 12, width: rect.width + 24, height: rect.height + 24 }
              : { left: rect.left - 6, top: rect.top - 6, width: rect.width + 12, height: rect.height + 12 }
          }
        />
      )}
      <div className={`tut-panel${centered ? " is-center" : ""}`} style={panelStyle} role="dialog" aria-label={`Обучение, шаг ${n} из ${total}`}>
        {highlight && placement !== "none" && (
          <span
            className={`tut-arrow is-${placement}`}
            style={placement === "right" ? { top: arrowAt } : { left: arrowAt }}
            aria-hidden
          />
        )}
        <div className="tut-head">
          <span className="tut-count">
            Шаг {n}/{total}
          </span>
          <button className="tut-x" onClick={close} title="Закрыть обучение" aria-label="Закрыть обучение">
            ×
          </button>
        </div>
        <p className="tut-text">{text}</p>
        {(step.manual || last || p.step === 0) && (
          <div className="tut-actions">
            {p.step === 0 && (
              <button className="tut-btn is-ghost" onClick={close}>
                Пропустить обучение
              </button>
            )}
            {last ? (
              <>
                <button className="tut-btn is-ghost" onClick={close}>
                  Закрыть
                </button>
                <a className="tut-btn" href="/">
                  К списку дел
                </a>
              </>
            ) : (
              step.manual && (
                <button className="tut-btn" onClick={next}>
                  Далее
                </button>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const CSS = `
.tut-root { position: fixed; inset: 0; z-index: 1000; pointer-events: none; }
.tut-dim {
  position: fixed; inset: 0; background: rgba(4, 5, 8, 0.86);
  -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
}
.tut-hole {
  position: fixed; border-radius: 10px;
  box-shadow: 0 0 0 9999px rgba(4, 5, 8, 0.84);
  outline: 2px solid rgba(214, 120, 60, 0.95);
  transition: left .2s ease, top .2s ease, width .2s ease, height .2s ease;
}
.tut-hole.is-nodim { box-shadow: none; }
.tut-hole.is-round { border-radius: 50%; outline: 3px solid rgba(214, 120, 60, 1); }
.tut-hole.is-round::after {
  content: ""; position: absolute; inset: -6px; border-radius: 50%;
  border: 3px solid rgba(214, 120, 60, 0.9);
}
@media (prefers-reduced-motion: no-preference) {
  .tut-hole.is-round::after { animation: tut-ring 1.2s ease-out infinite; }
}
@keyframes tut-ring { 0% { transform: scale(0.9); opacity: 1; } 100% { transform: scale(2.2); opacity: 0; } }
.tut-arrow { position: absolute; width: 0; height: 0; border: 11px solid transparent; }
.tut-arrow.is-right { left: -22px; margin-top: -11px; border-right-color: rgba(214, 120, 60, 0.95); }
.tut-arrow.is-below { top: -22px; margin-left: -11px; border-bottom-color: rgba(214, 120, 60, 0.95); }
.tut-arrow.is-above { bottom: -22px; margin-left: -11px; border-top-color: rgba(214, 120, 60, 0.95); }
@media (prefers-reduced-motion: no-preference) {
  .tut-arrow.is-right { animation: tut-nudge-x 1s ease-in-out infinite; }
  .tut-arrow.is-below, .tut-arrow.is-above { animation: tut-nudge-y 1s ease-in-out infinite; }
}
@keyframes tut-nudge-x { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(-5px); } }
@keyframes tut-nudge-y { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@media (prefers-reduced-motion: no-preference) {
  .tut-hole { animation: tut-pulse 1.6s ease-in-out infinite; }
}
@keyframes tut-pulse {
  0%, 100% { outline-color: rgba(214, 120, 60, 0.95); outline-offset: 0; }
  50% { outline-color: rgba(214, 120, 60, 0.35); outline-offset: 4px; }
}
.tut-panel {
  position: fixed; pointer-events: auto; max-width: calc(100vw - 24px);
  background: #1b1f27; color: #ece6d8; border: 1px solid rgba(214, 120, 60, 0.55);
  border-radius: 10px; padding: 14px 16px 14px; box-shadow: 0 12px 36px rgba(0,0,0,0.45);
  font-size: 15px; line-height: 1.45;
}
.tut-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.tut-count { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #d6783c; font-weight: 700; }
.tut-x { background: none; border: 0; color: #9a948a; font-size: 20px; line-height: 1; cursor: pointer; padding: 0 2px; }
.tut-x:hover { color: #ece6d8; }
.tut-text { margin: 0; }
.tut-panel.is-center { padding: 24px 28px 22px; font-size: 19px; line-height: 1.5; border-width: 2px; box-shadow: 0 24px 64px rgba(0,0,0,0.6); }
.tut-panel.is-center .tut-count { font-size: 14px; }
.tut-panel.is-center .tut-actions { margin-top: 20px; gap: 12px; }
.tut-panel.is-center .tut-btn { font-size: 16px; padding: 10px 20px; }
.tut-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
.tut-btn {
  background: #b5451b; color: #fff; border: 0; border-radius: 6px; padding: 7px 14px;
  font-size: 14px; cursor: pointer; text-decoration: none;
}
.tut-btn:hover { background: #c9541f; }
.tut-btn.is-ghost { background: transparent; color: #b9b2a5; border: 1px solid #3a404c; }
.tut-btn.is-ghost:hover { color: #ece6d8; }
`;
