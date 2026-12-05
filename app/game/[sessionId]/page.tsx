"use client";

import { img, panoUrl, preloadImage } from "@/lib/img";

import RichText, { tp } from "@/components/RichText";
import EvidencePhoto from "@/components/EvidencePhoto";
import EvidenceForm from "@/components/EvidenceForm";
import { CaseProvider, useCase } from "@/components/CaseContext";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PanoramaViewer from "@/components/PanoramaViewer";
import EvidenceSearch from "@/components/EvidenceSearch";
import MapView from "@/components/MapView";
import Sidebar, { SidebarTab } from "@/components/Sidebar";
import Loader from "@/components/Loader";
import { byGender } from "@/lib/gender";
import SuspectsList, { SuspectListItem } from "@/components/SuspectsList";
import ExpertsList from "@/components/ExpertsList";
import SuspectDetail from "@/components/SuspectDetail";
import IntroScreen from "@/components/IntroScreen";
import AccusationScreen from "@/components/AccusationScreen";
import PhoneCallOverlay, { PendingCall } from "@/components/PhoneCallOverlay";
import CaseJournal, { type JournalEntry } from "@/components/CaseJournal";
import TypedText, { forgetTyped } from "@/components/TypedText";
import SearchVerdict from "@/components/SearchVerdict";
import { paper, stamp } from "@/lib/sfx";
import HelpGuide from "@/components/HelpGuide";
import TutorialOverlay from "@/components/TutorialOverlay";
import { getEvidenceIcon } from "@/lib/evidenceIcons";

const PLACEHOLDER_PANORAMA = "https://pannellum.org/images/alma.jpg";

interface UnlockedLocation {
  id: string;
  name: string;
  image_url: string | null;
  map_pos_x: number;
  map_pos_y: number;
  preview_image_url: string | null;
  short_description: string | null;
  is_searchable: boolean;
  unlocked: true;
}

interface LockedLocation {
  id: string;
  map_pos_x: number;
  map_pos_y: number;
  unlocked: false;
}

type MapLocation = UnlockedLocation | LockedLocation;

type LogEntry = JournalEntry;

interface CollectedEvidenceItem {
  id: string;
  name: string;
  description: string | null;
  generic_category?: string | null;
  image_url?: string | null;
  kind?: "thing" | "testimony" | "expertise" | "document" | null;
  signer?: { id: string; name: string } | null;
}

// Разделы папки дела и шапки машинописных листов
const EVIDENCE_SECTIONS: { kind: NonNullable<CollectedEvidenceItem["kind"]>; title: string; doc: string }[] = [
  { kind: "thing", title: "Вещественные доказательства", doc: "ПРОТОКОЛ ОСМОТРА" },
  { kind: "testimony", title: "Показания", doc: "ИЗ ПРОТОКОЛА ДОПРОСА" },
  { kind: "expertise", title: "Заключения экспертов", doc: "ЗАКЛЮЧЕНИЕ ЭКСПЕРТА" },
  { kind: "document", title: "Справки и документы", doc: "СПРАВКА" },
];

interface TopicItem {
  id: string;
  label: string;
  subject_character_id: string | null;
}

interface StateResponse {
  caseId?: string;
  session: { elapsed_minutes: number; status: string; intro_seen: boolean };
  location: {
    id: string;
    name: string;
    image_url: string | null;
    short_description: string | null;
    is_searchable: boolean;
    pano_haov?: number | null;
    search_note?: string | null;
    pano_yaw?: number | null;
    pano_pitch?: number | null;
    pano_min_pitch?: number | null;
  } | null;
  allLocations: MapLocation[];
  allSuspects: SuspectListItem[];
  experts: SuspectListItem[];
  motherUnlocked: boolean;
  accusationUnlocked: boolean;
  pendingCall: PendingCall | null;
  topics: TopicItem[];
  mapImageUrl: string | null;
  collectedEvidence: CollectedEvidenceItem[];
  log: LogEntry[];
  viewedReactions?: string[];
}

interface EvidencePoolItem {
  id: string;
  name: string;
}

function formatTime(minutes: number) {
  const h = Math.floor(minutes / 60).toString().padStart(2, "0");
  const m = (minutes % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

/** Пустая локация: после скольких проверенных предметов показать итог «ничего нет». */
const SEARCH_NOTE_AFTER = 3;

export default function GameScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [state, setState] = useState<StateResponse | null>(null);
  const [pool, setPool] = useState<EvidencePoolItem[]>([]);
  const [triedIds, setTriedIds] = useState<Set<string>>(new Set());
  // kind: found — настоящая улика; present — предмет есть, но не улика;
  // miss — такого здесь нет; pending — ждём ответ сервера.
  type ResultKind = "found" | "present" | "miss" | "pending";
  const [lastResult, setLastResult] = useState<{ id?: string; name: string; text: string; relevant: boolean; kind: ResultKind; image?: string | null } | null>(null);
  // предъявленные в этой сессии экрана (до того, как фоном обновится состояние)
  const [presentedLocal, setPresentedLocal] = useState<string[]>([]);
  // с кем уже говорили в этой вкладке — штамп «Опрошен» ставим сразу, не дожидаясь /state
  const [interviewedLocal, setInterviewedLocal] = useState<string[]>([]);
  const markInterviewed = (id: string) => setInterviewedLocal((prev) => (prev.includes(id) ? prev : [...prev, id]));
  const isInterviewed = (p: { id: string; interviewed?: boolean }) => !!p.interviewed || interviewedLocal.includes(p.id);
  // штамп «Опрошен / Не опрошен» — всем фигурантам дела (подозреваемым и свидетелям),
  // кроме экспертов (наши сотрудники) и нарративных персонажей вводной
  const stampable = (p: { is_expert?: boolean; is_case_subject?: boolean }) => !p.is_expert && p.is_case_subject !== false;
  const [resultById, setResultById] = useState<Record<string, ResultKind>>({});
  // Кэш показанных результатов: повторный клик по найденной улике / осмотренному
  // предмету снова открывает его карточку без запроса и без траты времени.
  type ShownResult = { id: string; name: string; text: string; relevant: boolean; kind: ResultKind; image?: string | null };
  const [resultCache, setResultCache] = useState<Record<string, ShownResult>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<SidebarTab>("map");
  const [mapView, setMapView] = useState<"map" | "location">("map");
  const [locationPhase, setLocationPhase] = useState<"hub" | "warning" | "searching" | "timeout">("hub");
  const [secondsLeft, setSecondsLeft] = useState(40);
  const [panoramaReady, setPanoramaReady] = useState(false);
  const [selectedSuspect, setSelectedSuspect] = useState<SuspectListItem | null>(null);
  const [suspectReaction, setSuspectReaction] = useState<{ evidenceName: string; text: string; audio?: string | null } | null>(null);
  const [suspectConfession, setSuspectConfession] = useState<string | null>(null);
  const [presentingEvidenceId, setPresentingEvidenceId] = useState<string | null>(null);
  const [topicAnswer, setTopicAnswer] = useState<{ topicLabel: string; text: string } | null>(null);
  const [askingTopicId, setAskingTopicId] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);
  // Пустая локация (search_note): итог «ничего нет» показываем не сразу,
  // а после ответа «Нет» или когда игрок проверил несколько предметов.
  const [saidNo, setSaidNo] = useState(false);

  async function loadState(options?: { silent?: boolean }) {
    if (!options?.silent) setLoading(true);
    const res = await fetch(`/api/games/${sessionId}/state`);
    let data: StateResponse | null = null;
    if (res.ok) {
      data = await res.json();
      setState(data);
    }
    if (!options?.silent) setLoading(false);
    return data;
  }

  async function loadPool() {
    const res = await fetch(`/api/games/${sessionId}/evidence/pool`);
    if (res.ok) {
      const data = await res.json();
      setPool(data.pool);
    }
  }

  // Панораму текущей локации начинаем грузить сразу, пока игрок читает
  // описание и людей: к нажатию «Обыскать» она уже в кэше браузера.
  useEffect(() => {
    if (state?.location?.image_url) preloadImage(panoUrl(state.location.image_url, state.location.pano_haov));
  }, [state?.location?.image_url, state?.location?.pano_haov]);

  useEffect(() => {
    if (sessionId) {
      loadState();
      loadPool();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  useEffect(() => {
    if (locationPhase !== "searching" || !panoramaReady) return;
    if (secondsLeft <= 0) {
      setLocationPhase("timeout");
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [locationPhase, secondsLeft, panoramaReady]);

  const locationNames: Record<string, string> = Object.fromEntries(
    (state?.allLocations ?? [])
      .map((l) => [l.id, (l as { name?: string | null }).name ?? ""] as [string, string])
      .filter(([, name]) => name)
  );
  const [traveling, setTraveling] = useState(false);

  /** Переезд к человеку прямо из его карточки: экран не меняем, только локацию. */
  async function travelTo(locationId: string) {
    setTraveling(true);
    try {
      await fetch(`/api/games/${sessionId}/travel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId }),
      });
      setTriedIds(new Set());
      setResultById({});
      setResultCache({});
      setLastResult(null);
      await loadState({ silent: true });
    } finally {
      setTraveling(false);
    }
  }

  async function visitLocation(locationId: string) {
    setNavigating(true);
    try {
      if (state?.location?.id !== locationId) {
        await fetch(`/api/games/${sessionId}/travel`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locationId }),
        });
      }
      setTriedIds(new Set());
      setResultById({});
      setResultCache({});
      setLastResult(null);
      // Данные новой локации грузятся ДО переключения экрана — иначе hub
      // на миг рендерится с state.location от предыдущей локации (race
      // condition: экран уже "location", а state ещё старый).
      await loadState({ silent: true });
      await loadPool();
      setMapView("location");
      setLocationPhase("hub");
    } finally {
      setNavigating(false);
    }
  }

  function startSearch() {
    setLastResult(null);
    setSaidNo(false);
    setLocationPhase("searching");
    setSecondsLeft(40);
    setPanoramaReady(false);
  }

  async function guessEvidence(evidenceId: string) {
    const guessedItem = pool.find((p) => p.id === evidenceId);
    // Уже открывали в этом осмотре — просто показываем снова
    const cached = resultCache[evidenceId];
    if (cached) {
      setLastResult(cached);
      return;
    }
    // Улика уже в папке (найдена раньше) — берём текст и фото из папки
    const inFolder = state?.collectedEvidence.find((e) => e.id === evidenceId);
    if (inFolder) {
      const shown: ShownResult = {
        id: evidenceId,
        name: guessedItem?.name ?? inFolder.name,
        text: inFolder.description ?? "",
        relevant: true,
        kind: "found",
        image: inFolder.image_url ?? null,
      };
      setResultCache((prev) => ({ ...prev, [evidenceId]: shown }));
      setLastResult(shown);
      return;
    }
    // Мгновенный отклик: карточка гаснет и сразу видно, что идёт проверка,
    // не дожидаясь ответа сервера.
    setTriedIds((prev) => new Set(prev).add(evidenceId));
    setLastResult({ name: guessedItem?.name ?? "", text: "Проверяем…", relevant: false, kind: "pending" });
    const res = await fetch(`/api/games/${sessionId}/evidence/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evidenceId }),
    });
    if (res.ok) {
      const data = await res.json();
      const kind: ResultKind = data.relevant ? "found" : data.present ? "present" : "miss";
      const shown: ShownResult = {
        id: evidenceId,
        name: guessedItem?.name ?? "",
        text: data.relevant ? data.description : data.message,
        relevant: data.relevant,
        kind,
        image: data.relevant ? data.image_url ?? null : null,
      };
      setLastResult(shown);
      if (kind === "found") stamp();
      else paper();
      if (kind !== "miss") setResultCache((prev) => ({ ...prev, [evidenceId]: shown }));
      setResultById((prev) => ({ ...prev, [evidenceId]: kind }));
      loadState({ silent: true });
    } else {
      // Сервер не ответил — возвращаем карточку, чтобы можно было нажать ещё раз.
      setTriedIds((prev) => {
        const next = new Set(prev);
        next.delete(evidenceId);
        return next;
      });
      setLastResult({ name: guessedItem?.name ?? "", text: "Не удалось проверить. Попробуйте ещё раз.", relevant: false, kind: "miss" });
    }
  }

  async function openSuspect(person: SuspectListItem) {
    // карточку открываем сразу; отметку «просмотрен» и обновление состояния — фоном
    setSuspectReaction(null);
    setSuspectConfession(null);
    setTopicAnswer(null);
    setSelectedSuspect(person);
    fetch(`/api/games/${sessionId}/suspects/${person.id}/view`, { method: "POST" }).then(() =>
      loadState({ silent: true })
    );
  }

  async function completeInterrogation(characterId: string) {
    await fetch(`/api/games/${sessionId}/suspects/${characterId}/interrogated`, { method: "POST" });
    await loadState({ silent: true });
  }

  async function questionViewed(characterId: string, questionIndex: number) {
    markInterviewed(characterId);
    await fetch(`/api/games/${sessionId}/suspects/${characterId}/question-viewed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionIndex }),
    });
    await loadState({ silent: true });
  }

  async function presentEvidenceToSuspect(evidence: CollectedEvidenceItem) {
    if (!selectedSuspect) return;
    setPresentingEvidenceId(evidence.id);
    setSuspectConfession(null);
    setSuspectReaction({ evidenceName: evidence.name, text: "…" });
    const res = await fetch(`/api/games/${sessionId}/suspects/${selectedSuspect.id}/present`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evidenceId: evidence.id }),
    });
    if (res.ok) {
      const data = await res.json();
      setSuspectReaction({ evidenceName: evidence.name, text: data.reaction, audio: data.audio ?? null });
      setPresentedLocal((prev) => [...prev, `${selectedSuspect.id}:${evidence.id}`]);
      markInterviewed(selectedSuspect.id);
      if (data.confession) setSuspectConfession(data.confession);
    }
    // реакцию показываем сразу, состояние партии обновляем фоном
    setPresentingEvidenceId(null);
    if (res.ok) loadState({ silent: true });
  }

  async function askTopic(topic: TopicItem) {
    if (!selectedSuspect) return;
    setAskingTopicId(topic.id);
    setTopicAnswer({ topicLabel: topic.label, text: "…" });
    const res = await fetch(`/api/games/${sessionId}/suspects/${selectedSuspect.id}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicId: topic.id }),
    });
    if (res.ok) {
      const data = await res.json();
      setTopicAnswer({ topicLabel: topic.label, text: data.text });
      markInterviewed(selectedSuspect.id);
    }
    setAskingTopicId(null);
    if (res.ok) loadState({ silent: true });
  }

  async function answerCall(callId: string) {
    await fetch(`/api/games/${sessionId}/calls/${callId}/answer`, { method: "POST" });
  }

  async function closeCall() {
    await loadState({ silent: true });
  }

  async function handleIntroFinish(characterId: string) {
    // новая партия (в т.ч. после «Начать заново») — обучение снова с первого шага
    try {
      window.localStorage.removeItem(`tutorial:${sessionId}`);
      forgetTyped(sessionId); // после сброса реплики снова печатаются со звуком
    } catch {}
    setNavigating(true);
    try {
      await fetch(`/api/games/${sessionId}/intro/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId }),
      });
      await loadState({ silent: true });
      // После брифинга игрок сразу внутри ГУВД (хаб), а не на карте дела —
      // тот же экран, что открывается кнопкой "Выехать на место".
      setMapView("location");
      setLocationPhase("hub");
    } finally {
      setNavigating(false);
    }
  }

  if (loading) return <Loader />;
  if (!state) return <div className="container">Партия не найдена.</div>;

  if (!state.session.intro_seen) {
    if (navigating) {
      return (
        <div className="container">
          <Loader />
        </div>
      );
    }

    const introCharacter = state.allSuspects.find(
      (s) => s.unlocked && s.name === "Азамат Нурланович"
    ) ??
      // Другие дела: персонаж вводной сцены — не фигурант дела (is_case_subject=false)
      // в стартовой локации, см. supabase/005_case_subject_flag.sql.
      state.allSuspects.find((s) => s.unlocked && s.is_case_subject === false);
    return (
      <div className="container">
        {introCharacter && (
          <IntroScreen character={introCharacter} onFinish={() => handleIntroFinish(introCharacter.id)} />
        )}
      </div>
    );
  }

  // Сколько предметов на этой локации уже проверено (кроме найденных улик)
  const checkedHere = Object.values(resultById).filter((k) => k === "present" || k === "miss").length;
  // Эксперт-криминалист подписывает протоколы осмотра
  const criminalist = state?.experts?.find((x: { name?: string }) => /Сеитова/.test(x.name ?? "")) ?? null;
  const searchConcluded = !!state?.location?.search_note && (saidNo || checkedHere >= SEARCH_NOTE_AFTER);

  return (
    <CaseProvider caseId={state.caseId}>
    <div className="game-shell">
      {state.pendingCall && !selectedSuspect && locationPhase !== "searching" && !navigating && (
        <PhoneCallOverlay
          call={state.pendingCall}
          elapsedMinutes={state.session.elapsed_minutes}
          onAnswer={() => answerCall(state.pendingCall!.id)}
          onClose={closeCall}
        />
      )}

      <Sidebar active={tab} onChange={setTab} />

      {!state.pendingCall && (
        <TutorialOverlay
          sessionId={sessionId}
          snapshot={{
            tab,
            mapView,
            locationPhase,
            locationId: state.location?.id ?? null,
            suspectOpen: !!selectedSuspect,
            collectedIds: state.collectedEvidence.map((e) => e.id),
            presented: [...(state.viewedReactions ?? []), ...presentedLocal],
            unlockedLocationIds: state.allLocations.filter((l) => l.unlocked).map((l) => l.id),
            finished: state.session.status === "finished",
          }}
        />
      )}

      <div className="game-main">
        <div className="timer-badge">
          <div className="value">{formatTime(state.session.elapsed_minutes)}</div>
          <div className="label">игрового времени</div>
        </div>

        {navigating ? (
          <Loader />
        ) : selectedSuspect ? (
          <>
            <button
              className="btn"
              style={{ background: "#384050", marginBottom: 16 }}
              onClick={() => setSelectedSuspect(null)}
            >
              ← Назад к списку
            </button>
            <SuspectDetail
              suspect={selectedSuspect}
              collectedEvidence={state.collectedEvidence}
              reaction={suspectReaction}
              confession={suspectConfession}
              presentingId={presentingEvidenceId}
              presentedIds={
                new Set([
                  ...(state.viewedReactions ?? [])
                    .filter((k) => k.startsWith(`${selectedSuspect.id}:`))
                    .map((k) => k.slice(selectedSuspect.id.length + 1)),
                  ...presentedLocal.filter((k) => k.startsWith(`${selectedSuspect.id}:`)).map((k) => k.slice(selectedSuspect.id.length + 1)),
                ])
              }
              onPresent={presentEvidenceToSuspect}
              onInterrogationComplete={completeInterrogation}
              onQuestionViewed={questionViewed}
              topics={state.topics}
              topicAnswer={topicAnswer}
              askingTopicId={askingTopicId}
              onAsk={askTopic}
              onSite={!selectedSuspect.location_id || selectedSuspect.location_id === state.location?.id}
              placeName={selectedSuspect.location_id ? locationNames[selectedSuspect.location_id] : null}
              onTravel={
                selectedSuspect.location_id ? () => travelTo(selectedSuspect.location_id as string) : undefined
              }
              traveling={traveling}
            />
          </>
        ) : (
          <>
        {tab === "map" && mapView === "map" && (
          <div className="card">
            <h2>Карта дела</h2>
            {state.mapImageUrl ? (
              <MapView
                imageUrl={state.mapImageUrl}
              points={state.allLocations.map((l) => ({
                  id: l.id,
                  name: l.unlocked ? l.name : "???",
                  x: l.map_pos_x,
                  y: l.map_pos_y,
                  previewImageUrl: l.unlocked ? l.preview_image_url : null,
                  shortDescription: l.unlocked ? l.short_description : null,
                  unlocked: l.unlocked,
                }))}
                onVisit={visitLocation}
              />
            ) : (
              <p className="muted">Карта дела ещё не загружена.</p>
            )}
          </div>
        )}

        {tab === "map" && mapView === "location" && locationPhase === "hub" && (
          <>
            <div className="card">
              <h2>{tp(state.location?.name)}</h2>
              {state.location?.short_description && (
                <RichText text={state.location.short_description} className="rt-location muted" />
              )}
            </div>

            <div className="people-sheet-tab-row">
              <span className="people-sheet-tab">Место · {tp(state.location?.name)}</span>
            </div>
            <div className="people-sheet-card">
              {(() => {
                // Разыскиваемые (например «Марат») присутствуют по locations_id
                // (учитываются в discovered_characters с момента посещения
                // локации), но недопрашиваемы — protocol/reactions для них не
                // заполнены, допрос по канону невозможен. Их статус уже описан
                // в intro_text локации, отдельная карточка/штамп избыточны —
                // в "Люди здесь" не показываем вовсе.
                const peopleHere = state.allSuspects.filter(
                  (person) =>
                    person.unlocked === true &&
                    person.location_id === state.location?.id &&
                    !person.wanted
                );
                return (
                  <>
                    <div className="people-sheet-header">
                      <span>
                        Люди здесь <span className="people-sheet-count">· {peopleHere.length}</span>
                      </span>
                    </div>

                    {peopleHere.length === 0 ? (
                      <p className="muted">Здесь никого не найдено.</p>
                    ) : (
                      <div className="people-slip-list">
                        {peopleHere.map((person) => {
                          const isValentinaLocked =
                            person.name === "Валентина Сартакова" && !state.motherUnlocked;
                          if (isValentinaLocked) {
                            return (
                              <div key={person.id} className="people-slip people-slip-locked">
                                <div className="people-slip-info">
                                  <p className="people-slip-name">{tp(person.name)}</p>
                                  <p className="people-slip-role">
                                    Вернитесь после разговора с Алией Сартаковой
                                  </p>
                                </div>
                              </div>
                            );
                          }
                          const interviewLabel = person.is_suspect ? "Допросить →" : "Говорить →";
                          return (
                            <div
                              key={person.id}
                              className="people-slip"
                              onClick={() => openSuspect(person)}
                            >
                              <div className="people-slip-photo-wrap">
                                <div className="people-slip-clip" />
                                {person.portrait_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={img(person.portrait_url, { w: 200 })}
                                    loading="lazy"
                                    decoding="async"
                                    alt={person.name ?? ""}
                                    className="people-slip-photo"
                                  />
                                ) : (
                                  <div className="people-slip-photo-fallback">
                                    {(person.name ?? "")
                                      .split(" ")
                                      .filter(Boolean)
                                      .slice(0, 2)
                                      .map((part) => part[0])
                                      .join("")
                                      .toUpperCase()}
                                  </div>
                                )}
                              </div>

                              <div className="people-slip-info">
                                <p className="people-slip-name">{tp(person.name)}</p>
                                {person.role && <p className="people-slip-role">{tp(person.role)}</p>}
                              </div>

                              <div className="people-slip-side">
                                {stampable(person) && isInterviewed(person) && (
                                  <span className="people-slip-stamp people-slip-stamp-interviewed">
                                    {byGender(person.name, "Опрошен", "Опрошена")}
                                  </span>
                                )}
                                {stampable(person) && !isInterviewed(person) && (
                                  <span className="people-slip-stamp people-slip-stamp-not-interviewed">
                                    {byGender(person.name, "Не опрошен", "Не опрошена")}
                                  </span>
                                )}
                                <span className="people-slip-cta">{interviewLabel}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="people-sheet-actions">
                      {/* Дополнительный, заметный вход на "Обвинение" именно
                          на ГУВД — доступен сразу, без каких-либо условий
                          (unlocked-гейт снят с самих /accusation-роутов —
                          честная игра проверяется там, не на уровне доступа
                          к экрану). Сайдбар-вкладка "⚖" ведёт туда же и тоже
                          без disabled-состояния — эта кнопка не единственный
                          путь, просто более заметный на этой локации. */}
                      {state.location?.name === "ГУВД города Алматы" && (
                        <button className="people-sheet-accuse-btn" onClick={() => setTab("accuse")}>
                          ⚖️ Раскрыть дело
                        </button>
                      )}
                      {state.location?.is_searchable && (
                        <button className="people-sheet-search-btn" onClick={startSearch}>
                          🔍 Обыскать место
                        </button>
                      )}
                      <button className="people-sheet-map-btn" onClick={() => setMapView("map")}>
                        🗺 Карта Алматы
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </>
        )}

        {tab === "map" && mapView === "location" && locationPhase === "warning" && (
          <div className="card" style={{ textAlign: "center" }}>
            <h2>⏱ У вас есть 40 секунд на осмотр места преступления</h2>
            <p className="muted">Действуйте быстро и внимательно.</p>
            <div style={{ marginTop: 16, display: "flex", gap: 12, justifyContent: "center" }}>
              <button className="btn" onClick={startSearch}>🔍 Обыскать</button>
              <button className="map-return-btn" onClick={() => setMapView("map")}>
                🗺 Карта Алматы
              </button>
            </div>
          </div>
        )}

        {tab === "map" && mapView === "location" && locationPhase === "searching" && (
          <>
            <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
              <button className="map-return-btn" onClick={() => setLocationPhase("timeout")}>
                ✅ Закончить осмотр
              </button>
              <button className="map-return-btn" onClick={() => setMapView("map")}>
                🗺 Карта Алматы
              </button>
            </div>

            <div className="timer-badge" style={{ position: "static", marginBottom: 12, display: "inline-block" }}>
              <div className="value">{panoramaReady ? `${secondsLeft}с` : "…"}</div>
              <div className="label">{panoramaReady ? "осталось на осмотр" : "загружаем панораму"}</div>
            </div>

            <div className="card" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <h3>Осмотр места «{tp(state.location?.name)}»</h3>
              <PanoramaViewer
                imageUrl={panoUrl(state.location?.image_url, state.location?.pano_haov) || PLACEHOLDER_PANORAMA}
                haov={state.location?.pano_haov}
                startYaw={state.location?.pano_yaw}
                startPitch={state.location?.pano_pitch}
                minPitch={state.location?.pano_min_pitch}
                onReady={() => setPanoramaReady(true)}
              />
            </div>
          </>
        )}

        {tab === "map" && mapView === "location" && locationPhase === "timeout" && (
          <div className="evidence-timeout-card">
            <h2 className="evidence-timeout-title">⏱ Время осмотра истекло</h2>
            <p className="evidence-timeout-subtitle">Вы можете вернуться и осмотреть место ещё раз.</p>

            <EvidenceSearch
              pool={pool}
              onGuess={guessEvidence}
              triedIds={triedIds}
              resultById={resultById}
              activeId={lastResult?.id}
              foundIds={new Set(state.collectedEvidence.map((e) => e.id))}
              onAnswerNo={() => setSaidNo(true)}
            />

            {lastResult && (
              <div
                key={lastResult.name + lastResult.kind}
                className={`evidence-result is-${lastResult.kind}${lastResult.relevant ? " is-relevant" : ""}`}
              >
                <div className="evidence-result-head">
                  <div className="evidence-result-label">{tp(lastResult.name)}</div>
                  {lastResult.kind === "found" && <span className="evidence-stamp">Улика · в папке дела</span>}
                  {lastResult.kind === "present" && <span className="evidence-badge">К делу не относится</span>}
                  {lastResult.kind === "miss" && <span className="evidence-badge is-muted">Не найдено</span>}
                </div>
                <div className={lastResult.image ? "evidence-result-body has-photo" : "evidence-result-body"}>
                  {lastResult.kind === "found" ? (
                    <EvidenceForm kind="thing" name={lastResult.name} text={lastResult.text} place={state.location?.name} criminalist={criminalist} />
                  ) : (
                    <TypedText text={lastResult.text} className="evidence-result-text" />
                  )}
                  {lastResult.image && <EvidencePhoto src={lastResult.image} caption={lastResult.name} />}
                </div>
              </div>
            )}

            {searchConcluded && (
              <SearchVerdict note={state.location!.search_note!} />
            )}

            <div style={{ marginTop: 20, display: "flex", gap: 12, justifyContent: "center" }}>
              {!searchConcluded && (
                <button className="people-sheet-search-btn" onClick={startSearch}>
                  🔍 Осмотреть снова
                </button>
              )}
              {searchConcluded ? (
                <button className="people-sheet-search-btn" onClick={() => setLocationPhase("hub")}>
                  👥 Поговорить с людьми
                </button>
              ) : (
                <button className="map-return-btn" onClick={() => setLocationPhase("hub")}>
                  ✅ Закончить осмотр
                </button>
              )}
              <button className="map-return-btn" onClick={() => setMapView("map")}>
                🗺 Карта Алматы
              </button>
            </div>
          </div>
        )}

        {tab === "suspects" && (
          <SuspectsList
            suspects={state.allSuspects.map((s) => (isInterviewed(s) ? { ...s, interviewed: true } : s))}
            onSelect={openSuspect}
            currentLocationId={state.location?.id}
            locationNames={locationNames}
          />
        )}

        {tab === "expertise" && <ExpertsList experts={state.experts} onSelect={openSuspect} />}

        {tab === "evidence" && (
          <>
            <div className="evidence-folder-header">
              <CaseFolderTab />
              <span className="evidence-folder-count">
                Приобщено: <strong>{state.collectedEvidence.length}</strong>
              </span>
            </div>

            {state.collectedEvidence.length === 0 ? (
              <div className="evidence-doc evidence-doc-empty">
                <div className="dossier-evidence-empty-icon" />
                <span>Пока ничего не найдено — осмотрите локации.</span>
              </div>
            ) : (
              <div className="evidence-sections">
                {EVIDENCE_SECTIONS.map((sec) => {
                  const items = state.collectedEvidence.filter((e) => (e.kind ?? "thing") === sec.kind);
                  if (items.length === 0) return null;
                  return (
                    <section key={sec.kind} className={`evidence-section is-${sec.kind}`}>
                      <h2 className="evidence-section-title">
                        <span>{sec.title}</span>
                        <span className="evidence-section-count">{items.length}</span>
                      </h2>
                      <div className="evidence-doc-list">
                        {items.map((e) => {
                          const Icon = getEvidenceIcon(e);
                          return (
                            <div key={e.id} className={`evidence-doc is-${sec.kind}`}>
                              <div className="evidence-doc-body">
                                <h3 className="evidence-doc-name">
                                  <Icon className="evidence-doc-icon" strokeWidth={1.75} aria-hidden />
                                  {tp(e.name)}
                                </h3>
                                <div className={e.image_url ? "evidence-result-body has-photo" : undefined}>
                                  <EvidenceForm
                                    kind={sec.kind}
                                    name={e.name}
                                    text={e.description}
                                    sheet={state.collectedEvidence.findIndex((x) => x.id === e.id) + 1}
                                    signer={e.signer}
                                    criminalist={criminalist}
                                  />
                                  {e.image_url && <EvidencePhoto src={e.image_url} caption={e.name} />}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === "accuse" && (
          <AccusationScreen sessionId={sessionId} collectedEvidence={state.collectedEvidence} people={state.allSuspects} />
        )}

        {tab === "log" && <CaseJournal entries={state.log} />}

        {tab === "help" && <HelpGuide />}
          </>
        )}
      </div>
    </div>
    </CaseProvider>
  );
}

function CaseFolderTab() {
  const c = useCase();
  return <span className="evidence-folder-tab">Дело №{c.number} · Вещественные доказательства</span>;
}
