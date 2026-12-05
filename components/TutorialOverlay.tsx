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
  /** игрок занят (читает, осматривает): только рамка на цели и значок, без плашки */
  quiet?: (s: TutorialSnapshot, t: TutorialConfig) => boolean;
  /** короткая надпись на свёрнутой подсказке */
  pill?: (s: TutorialSnapshot, t: TutorialConfig) => string;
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

type Box = { l: number; t: number; r: number; b: number };

/** что нельзя закрывать подсказкой: текст, кнопки, картинки, панорама */
const OBSTACLES = "button, a, input, textarea, select, img, canvas, video, .pnlm-container, .evidence-tag-label, .timer-badge";

function collectObstacles(): Box[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: Box[] = [];
  const push = (r: DOMRect) => {
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return;
    if (r.width * r.height > vw * vh * 0.85) return; // фон во весь экран не в счёт
    out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  };
  document.querySelectorAll<HTMLElement>(OBSTACLES).forEach((el) => {
    if (!el.closest(".tut-root")) push(el.getBoundingClientRect());
  });
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent || !node.textContent.trim()) continue;
    const parent = node.parentElement;
    if (!parent || parent.closest(".tut-root, style, script")) continue;
    range.selectNodeContents(node);
    Array.from(range.getClientRects()).forEach(push);
  }
  return out;
}

const inter = (a: Box, o: Box) => Math.max(0, Math.min(a.r, o.r) - Math.max(a.l, o.l)) * Math.max(0, Math.min(a.b, o.b) - Math.max(a.t, o.t));

/** свободное место для плашки W×H поближе к точке prefer, не на цели */
function freeSpot(sizes: { w: number; h: number }[], prefer: { x: number; y: number }, avoid: Box | null, obst: Box[]) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const M = 12;
  let best = { l: vw - sizes[0].w - 20, t: vh - sizes[0].h - 20, w: sizes[0].w, h: sizes[0].h };
  let bestScore = Infinity;
  for (const { w, h } of sizes) {
    for (let t = M; t <= vh - h - M; t += 20) {
      for (let l = M; l <= vw - w - M; l += 24) {
        const box = { l, t, r: l + w, b: t + h };
        if (avoid && inter(box, avoid) > 0) continue;
        let ov = 0;
        for (const o of obst) ov += inter(box, o);
        const dx = Math.max(box.l - prefer.x, 0, prefer.x - box.r);
        const dy = Math.max(box.t - prefer.y, 0, prefer.y - box.b);
        const score = ov * 4 + Math.hypot(dx, dy);
        if (score < bestScore) {
          bestScore = score;
          best = { l, t, w, h };
        }
      }
    }
  }
  return best;
}

let measureCtx: CanvasRenderingContext2D | null = null;
/** примерная высота плашки с текстом при ширине w */
function panelHeight(text: string, w: number, withActions: boolean) {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  let tw = text.length * 8;
  if (measureCtx) {
    measureCtx.font = "15px system-ui, -apple-system, sans-serif";
    tw = measureCtx.measureText(text).width * 1.08;
  }
  const lines = Math.max(1, Math.ceil(tw / (w - 34)));
  return 30 + 26 + lines * 22 + (withActions ? 46 : 0);
}

/** кнопка «Карта Алматы»: в ГУВД и на месте осмотра у неё разные классы */
const MAP_BTN: Target = { selector: "button", match: "Карта Алматы" };
/** открыта карточка этого человека */
const personOpen = (name: string) => Array.from(document.querySelectorAll("h2")).some((h) => (h.textContent ?? "").includes(name));
/** вкладки «Предъявить улику» / «Передать на экспертизу» в карточке человека */
const EVIDENCE_TABS: Target = { selector: ".dossier-tabs" };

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
      "Это игровые часы. Выезд сдвигает их на 20 минут, а каждая находка, вопрос и показ улики на 5. Звание в конце зависит от числа поездок, так что лишний раз лучше не ездить.",
    done: (s, t) => s.locationId === t.sceneLocationId,
  },
  {
    target: (s, t) => {
      if (s.tab !== "map") return sidebar("Карта");
      if (s.mapView === "location") return MAP_BTN;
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
    quiet: (s) => s.locationPhase === "searching",
    pill: (s) => (s.locationPhase === "searching" ? "Крутите панораму, смотрите на пол" : "Обыскать место"),
    text: (s) =>
      s.locationPhase === "searching"
        ? "Крутите панораму мышью и не забывайте смотреть на пол. Запоминайте всё, что лежит не на своём месте."
        : "Вы на месте. Осмотр длится 40 секунд: нажмите «Обыскать место» и смотрите внимательно.",
    done: (s) => s.locationPhase === "timeout",
  },
  {
    // в списке предметов подсказка свёрнута: под списком появляется карточка находки
    target: () => (findTarget(ASK_YES) ? ASK_YES : null),
    pill: (s, t) => `Найдено ${t.sceneEvidenceIds.filter((id) => s.collectedIds.includes(id)).length} из ${t.sceneEvidenceIds.length}`,
    text: (s, t) => {
      if (findTarget(ASK_YES))
        return "Время вышло. Если осмотрели не всё, что хотели, нажмите «Осмотреть снова». Если всё увидели и готовы собирать улики, нажмите «Да».";
      const n = t.sceneEvidenceIds.filter((id) => s.collectedIds.includes(id)).length;
      return `Отметьте в списке то, что видели, и улики уйдут в папку дела. Если что-то пропустили, нажмите «Осмотреть снова». Найдено: ${n} из ${t.sceneEvidenceIds.length}.`;
    },
    done: (s, t) => t.sceneEvidenceIds.every((id) => s.collectedIds.includes(id)),
  },
  {
    target: () => sidebar("Улики"),
    // пока игрок читает найденное на месте, не мешаем
    quiet: (s) => s.tab === "map",
    pill: () => "Находки в папке «Улики»",
    text: () => "Найденное лежит в папке дела. Откройте её.",
    done: (s, _t, seen) => s.tab === "evidence" || seen.has("tab:evidence"),
  },
  {
    // сначала свидетель: он на месте, с ним можно говорить сразу
    target: (s, t) => {
      if (s.suspectOpen) return personOpen(t.partnerName) ? EVIDENCE_TABS : null;
      if (s.tab === "suspects") return { selector: ".polaroid", match: t.partnerName };
      return sidebar("Подозреваемые");
    },
    quiet: (s) => s.tab === "evidence",
    pill: () => "Поговорите со свидетелем",
    text: (s, t) =>
      s.suspectOpen && personOpen(t.partnerName)
        ? "Свидетеля можно расспросить и предъявить ему любую улику из папки. Выберите вещь и посмотрите, что он о ней скажет."
        : "В ателье ждёт компаньон убитого, Нуржан Тулегенов. Откройте «Подозреваемые»: со свидетелем можно поговорить и предъявить ему улику.",
    done: (s, t) => s.presented.some((x) => x.startsWith(`${t.partnerId}:`)),
  },
  {
    target: (s) => {
      if (s.suspectOpen) return s.tab === "expertise" ? EVIDENCE_TABS : null;
      if (s.tab === "expertise") return null;
      return sidebar("Экспертиза");
    },
    quiet: (s) => s.tab === "suspects",
    pill: () => "Эксперту: улику по его части",
    text: () =>
      "Вещи изучают эксперты, у каждого своя область. Откройте «Экспертизу», выберите эксперта и передайте ему улику по его части. Чужое он не возьмёт, а заключение ляжет в папку.",
    done: (s, t) => s.presented.some((x) => t.expertIds.some((id) => x.startsWith(`${id}:`))),
  },
  {
    manual: true,
    target: () => sidebar("Ежедневник"),
    pill: () => "Ежедневник",
    done: (s, t, seen) => seen.has("tab:log") || s.unlockedLocationIds.includes(t.secondLocationId),
    text: () => "Здесь по часам записано всё, что вы сделали. Если запутаетесь, загляните сюда.",
  },
  {
    ready: (s, t) => s.unlockedLocationIds.includes(t.secondLocationId),
    pill: (s, t) => (s.unlockedLocationIds.includes(t.secondLocationId) ? "Новое место на карте" : "Ищите зацепки у экспертов"),
    waiting: () =>
      "Новые места открываются, когда в деле появляется зацепка. Передавайте экспертам улики и их заключения, сверяйте с тем, что говорят люди.",
    target: (s, t) => {
      if (s.tab !== "map") return sidebar("Карта");
      if (s.mapView === "location") return MAP_BTN;
      return mapTarget(t.secondLocationName);
    },
    text: () => "На карте появилось новое место. Поезжайте туда.",
    done: (s, t) => s.locationId === t.secondLocationId,
  },
  {
    // в гараже игроку ещё работать: не подталкиваем, только значок
    target: () => null,
    pill: () => "Когда хватит улик: «Обвинение»",
    text: () => "Когда доказательств хватит, раскройте дело: выберите, кто убил, и приложите улики.",
    done: (s, _t, seen) => s.tab === "accuse" || seen.has("tab:accuse"),
  },
  {
    center: true,
    ready: (s) => s.finished || !!document.querySelector("section.order"),
    text: () => "Дело №9700 закрыто. Дальше подсказок не будет, следующие дела вы ведёте сами.",
  },
];

function Hole({ rect, round, dim }: { rect: DOMRect; round: boolean; dim?: boolean }) {
  const pad = round ? 12 : 6;
  return (
    <div
      className={`tut-hole${round ? " is-round" : ""}${dim ? " is-dim" : ""}`}
      style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
    />
  );
}

/** hid — подсказка, убранная кнопкой «Далее»: шаг и экран, на котором её убрали */
type Progress = { step: number; off: boolean; seen: string[]; hid?: string };

export default function TutorialOverlay({ sessionId, snapshot }: { sessionId: string; snapshot: TutorialSnapshot }) {
  const tcfg = useCase().tutorial;
  const key = `tutorial:${sessionId}`;
  const [p, setP] = useState<Progress | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [, tick] = useState(0);
  // подсказка без цели свёрнута в значок; номер шага, для которого её развернули
  const [openStep, setOpenStep] = useState<number | null>(null);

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
      if (!st.done) break;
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
    // боковое меню выезжает при наведении: перерисовываемся сразу и после анимации
    let late = 0;
    const onHover = () => {
      upd();
      window.clearTimeout(late);
      late = window.setTimeout(upd, 260);
    };
    const rail = document.querySelector(".sidebar-rail") ?? document.querySelector("nav.sidebar");
    rail?.addEventListener("mouseenter", onHover);
    rail?.addEventListener("mouseleave", onHover);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(late);
      window.removeEventListener("resize", upd);
      window.removeEventListener("scroll", upd, true);
      rail?.removeEventListener("mouseenter", onHover);
      rail?.removeEventListener("mouseleave", onHover);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.step, JSON.stringify(target)]);

  // пока обучение идёт, внизу страницы есть запас, чтобы текст можно было прокрутить выше подсказки
  const active = !!tcfg && !!p && !p.off;
  useEffect(() => {
    if (!active) return;
    document.body.classList.add("tut-pad");
    return () => document.body.classList.remove("tut-pad");
  }, [active]);

  if (!tcfg || !p || p.off || !step) return null;

  const n = p.step + 1;
  const total = STEPS.length;
  const text = isReady ? step.text(snapshot, tcfg) : step.waiting ? step.waiting(snapshot, tcfg) : "";
  if (!text) return null;
  const last = p.step === STEPS.length - 1;
  const next = () => save({ ...p, step: p.step + 1 });
  const close = () => save({ ...p, off: true });
  // финал: закрыть обучение и прокрутить к разбору дела (видео или текст «Как всё было»)
  const showTruth = () => {
    close();
    window.setTimeout(() => {
      document.querySelector(".reveal-video, .debrief")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };
  // новый экран внутри шага (ГУВД, карта, карточка места) считается новой подсказкой
  const hideKey = `${p.step}|${JSON.stringify(target)}`;
  const hide = () => save({ ...p, hid: hideKey });

  const centered = step.center && isReady;
  // меню слева раскрыто (игрок навёл мышь): подсказка к элементу вне меню прячется, чтобы не лечь поверх меню
  const menuOpen = !!document.querySelector(".sidebar-rail:hover, nav.sidebar:hover") ||
    !!document.querySelector("nav.sidebar :focus-visible");
  const targetInMenu = !!findTarget(target)?.closest("nav.sidebar");
  if (!centered && menuOpen && !targetInMenu) return null;
  // игрок нажал «Далее»: до следующего шага подсказки нет
  if (!centered && !step.manual && p.hid === hideKey) return null;
  const highlight = isReady && rect && !centered;
  // затемнение только у окна по центру; остальное время игрок видит сюжет целиком
  const dim = centered;
  const quiet = !centered && (snapshot.suspectOpen || !!step.quiet?.(snapshot, tcfg));
  const round = !!rect && rect.width <= 40 && rect.height <= 40;
  // нечего подсветить (открыт разговор, ждём условия): подсказка не лезет на текст
  const docked = !centered && (!highlight || quiet);
  const expanded = openStep === p.step;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const obst = !centered ? collectObstacles() : [];

  if (docked && !expanded) {
    const label = step.pill?.(snapshot, tcfg) ?? "Подсказка";
    return (
      <div className="tut-root" aria-live="polite">
        <style>{CSS}</style>
        {highlight && rect && <Hole rect={rect} round={round} />}
        <button key={p.step} className="tut-pill" onClick={() => setOpenStep(p.step)} title="Показать подсказку">
          <span className="tut-count">Шаг {n}/{total}</span>
          <span>{label}</span>
        </button>
      </div>
    );
  }

  // плашка там, где под ней нет текста, кнопок и картинок, поближе к цели
  let panelStyle: React.CSSProperties;
  // треугольник на краю плашки, смотрит на подсвеченный элемент
  let arrow: { side: "top" | "bottom" | "left" | "right"; at: number } | null = null;
  const withActions = true; // у каждой плашки есть кнопка «Далее»
  if (centered) {
    panelStyle = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 560 };
  } else {
    const sizes = [340, 460, 600].filter((w) => w <= vw - 24).map((w) => ({ w, h: panelHeight(text, w, withActions) }));
    const pad = 30; // место под треугольник между плашкой и элементом
    const avoid = highlight && rect ? { l: rect.left - pad, t: rect.top - pad, r: rect.right + pad, b: rect.bottom + pad } : null;
    const prefer = highlight && rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: vw, y: vh };
    const spot = sizes.length ? freeSpot(sizes, prefer, avoid, obst) : { l: 12, t: 12, w: vw - 24, h: 0 };
    panelStyle = { left: spot.l, top: spot.t, width: spot.w };
    if (avoid && highlight && rect) {
      const box = { l: spot.l, t: spot.t, r: spot.l + spot.w, b: spot.t + spot.h };
      // с какой стороны плашки лежит элемент
      const gaps = {
        top: box.t - rect.bottom,
        bottom: rect.top - box.b,
        left: box.l - rect.right,
        right: rect.left - box.r,
      };
      const side = (Object.keys(gaps) as (keyof typeof gaps)[]).reduce((m, k) => (gaps[k] > gaps[m] ? k : m), "top");
      const along = side === "top" || side === "bottom" ? prefer.x - box.l : prefer.y - box.t;
      const len = side === "top" || side === "bottom" ? spot.w : spot.h;
      arrow = { side, at: Math.max(18, Math.min(len - 18, along)) };
    }
  }

  return (
    <div className="tut-root" aria-live="polite">
      <style>{CSS}</style>
      {dim && !highlight && <div className="tut-dim" />}
      {highlight && rect && <Hole rect={rect} round={round} dim={!quiet} />}
      <div className={`tut-panel${centered ? " is-center" : ""}`} style={panelStyle} role="dialog" aria-label={`Обучение, шаг ${n} из ${total}`}>
        {arrow && (
          <span
            className={`tut-arrow is-${arrow.side}`}
            style={arrow.side === "top" || arrow.side === "bottom" ? { left: arrow.at } : { top: arrow.at }}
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
        {!centered && !step.manual && (
          <div className="tut-actions">
            <button className="tut-btn" onClick={hide}>
              Далее
            </button>
          </div>
        )}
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
                <button className="tut-btn" onClick={showTruth}>
                  Как всё было
                </button>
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
  outline: 2px solid rgba(214, 120, 60, 0.95);
  transition: left .2s ease, top .2s ease, width .2s ease, height .2s ease;
}
.tut-hole.is-dim { box-shadow: 0 0 0 9999px rgba(4, 5, 8, 0.42); }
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
.tut-arrow.is-top { top: -22px; margin-left: -11px; border-bottom-color: rgba(214, 120, 60, 0.95); }
.tut-arrow.is-bottom { bottom: -22px; margin-left: -11px; border-top-color: rgba(214, 120, 60, 0.95); }
.tut-arrow.is-left { left: -22px; margin-top: -11px; border-right-color: rgba(214, 120, 60, 0.95); }
.tut-arrow.is-right { right: -22px; margin-top: -11px; border-left-color: rgba(214, 120, 60, 0.95); }
@media (prefers-reduced-motion: no-preference) {
  .tut-arrow.is-top { animation: tut-up 1s ease-in-out infinite; }
  .tut-arrow.is-bottom { animation: tut-down 1s ease-in-out infinite; }
  .tut-arrow.is-left { animation: tut-left 1s ease-in-out infinite; }
  .tut-arrow.is-right { animation: tut-right 1s ease-in-out infinite; }
}
@keyframes tut-up { 50% { transform: translateY(-4px); } }
@keyframes tut-down { 50% { transform: translateY(4px); } }
@keyframes tut-left { 50% { transform: translateX(-5px); } }
@keyframes tut-right { 50% { transform: translateX(5px); } }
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
body.tut-pad { padding-bottom: 96px; }
.tut-pill {
  position: fixed; right: 20px; bottom: 20px; pointer-events: auto; white-space: nowrap;
  display: flex; align-items: center; gap: 10px;
  background: #1b1f27; color: #ece6d8; border: 1px solid rgba(214, 120, 60, 0.7);
  border-radius: 999px; padding: 9px 16px; font-size: 14px; cursor: pointer;
  box-shadow: 0 8px 24px rgba(0,0,0,0.45);
}
.tut-pill:hover { border-color: #d6783c; }
@media (prefers-reduced-motion: no-preference) {
  .tut-pill { animation: tut-pill-in 1.4s ease-out 2; }
}
@keyframes tut-pill-in {
  0% { box-shadow: 0 0 0 0 rgba(214, 120, 60, 0.7), 0 8px 24px rgba(0,0,0,0.45); }
  100% { box-shadow: 0 0 0 14px rgba(214, 120, 60, 0), 0 8px 24px rgba(0,0,0,0.45); }
}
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
