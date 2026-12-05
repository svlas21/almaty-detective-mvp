import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { currentUser, displayName } from "@/lib/supabaseServer";
import { computeResult, formatTerm } from "@/lib/caseResult";
import { getCaseConfig } from "@/lib/caseConfig";
import { tp } from "@/components/RichText";
import Brand from "@/components/site/Brand";
import CaseButton from "./CaseButton";

export const dynamic = "force-dynamic";

type CaseRow = { id: string; title: string; price: number; intro_text: string };
type Purchase = { id: string; case_id: string; amount: number; paid_at: string | null; created_at: string };
type Session = { id: string; purchase_id: string; status: string; started_at: string; finished_at: string | null; elapsed_minutes: number };
type State = { session_id: string; collected_evidence: string[]; viewed_characters: string[]; log: unknown[]; updated_at: string };

type Card =
  | { kind: "work"; c: CaseRow; s: Session; st?: State }
  | { kind: "solved"; c: CaseRow; s: Session; rank: string; score: number }
  | { kind: "bought"; c: CaseRow }
  | { kind: "catalog"; c: CaseRow };

const TZ = "Asia/Almaty";
const date = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: TZ });
const dateShort = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: TZ });
const money = (n: number) => `${n.toLocaleString("ru-RU")} ₸`;

function lastSeen(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  const day = (x: Date) => x.toLocaleDateString("ru-RU", { timeZone: TZ });
  const now = new Date();
  if (day(d) === day(now)) return `сегодня, ${time}`;
  if (day(d) === day(new Date(now.getTime() - 864e5))) return `вчера, ${time}`;
  return `${date(iso)}, ${time}`;
}

/** «Дело №9704 «Угоревший»» → номер и название. */
function splitTitle(title: string) {
  const num = title.match(/№\s*(\d+)/)?.[1] ?? "";
  const name = title.match(/«(.+)»/)?.[1] ?? title.replace(/^Дело\s*№\s*\d+\s*/, "");
  return { num, name };
}
/** Первый абзац вводной — тизер для карточки. */
const teaser = (t: string) => t.split(/\n\s*\n/)[0].replace(/\n/g, " ").trim();
const short = (rank: string) => rank.replace(/\s*милиции$/, "").toLowerCase();

export default async function CabinetPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/cabinet");
  const db = supabaseAdmin();
  const name = displayName(user);
  // Фото на удостоверении: аватар из Google (если входили через Google), иначе первая буква имени
  const meta = (user.user_metadata ?? {}) as { avatar_url?: string; picture?: string };
  const photo = meta.avatar_url || meta.picture || null;

  const [{ data: cases }, { data: purchases }] = await Promise.all([
    db.from("cases").select("id, title, price, intro_text").eq("is_published", true).order("created_at").returns<CaseRow[]>(),
    db.from("purchases").select("id, case_id, amount, paid_at, created_at").eq("user_id", user.id).eq("status", "paid").returns<Purchase[]>(),
  ]);
  const purchaseIds = (purchases ?? []).map((p) => p.id);
  const { data: sessions } = purchaseIds.length
    ? await db
        .from("game_sessions")
        .select("id, purchase_id, status, started_at, finished_at, elapsed_minutes")
        .in("purchase_id", purchaseIds)
        .order("started_at", { ascending: false })
        .returns<Session[]>()
    : { data: [] as Session[] };

  // Последняя партия по каждому делу
  const caseOfPurchase = new Map((purchases ?? []).map((p) => [p.id, p.case_id]));
  const latest = new Map<string, Session>();
  for (const s of sessions ?? []) {
    const caseId = caseOfPurchase.get(s.purchase_id);
    if (caseId && !latest.has(caseId)) latest.set(caseId, s);
  }
  const latestIds = Array.from(latest.values()).map((s) => s.id);
  const { data: states } = latestIds.length
    ? await db.from("session_state").select("session_id, collected_evidence, viewed_characters, log, updated_at").in("session_id", latestIds).returns<State[]>()
    : { data: [] as State[] };
  const stateOf = new Map((states ?? []).map((s) => [s.session_id, s]));

  // Значимые улики раскрытых дел — для счёта и звания
  const solvedCaseIds = Array.from(latest.entries()).filter(([, s]) => s.status === "finished").map(([cid]) => cid);
  const { data: relevant } = solvedCaseIds.length
    ? await db.from("evidence").select("id, case_id").in("case_id", solvedCaseIds).neq("is_relevant", false)
    : { data: [] as { id: string; case_id: string }[] };

  const bought = new Set((purchases ?? []).map((p) => p.case_id));
  const cards: Card[] = (cases ?? []).map((c) => {
    const s = latest.get(c.id);
    if (s?.status === "finished") {
      const st = stateOf.get(s.id);
      const rel = new Set((relevant ?? []).filter((e) => e.case_id === c.id).map((e) => e.id));
      const r = computeResult({
        log: (st?.log ?? []) as never,
        gameMinutes: s.elapsed_minutes ?? 0,
        evidenceFound: (st?.collected_evidence ?? []).filter((id) => rel.has(id)).length,
        evidenceTotal: rel.size,
        refTrips: getCaseConfig(c.id).refTrips,
      });
      return { kind: "solved", c, s, rank: r.rank, score: r.score };
    }
    if (s) return { kind: "work", c, s, st: stateOf.get(s.id) };
    if (bought.has(c.id)) return { kind: "bought", c };
    return { kind: "catalog", c };
  });

  const mine = cards.filter((x) => x.kind !== "catalog");
  const catalog = cards.filter((x) => x.kind === "catalog");
  const work = cards
    .filter((x): x is Extract<Card, { kind: "work" }> => x.kind === "work")
    .sort((a, b) => (b.st?.updated_at ?? b.s.started_at).localeCompare(a.st?.updated_at ?? a.s.started_at));
  const solved = cards.filter((x): x is Extract<Card, { kind: "solved" }> => x.kind === "solved");
  const best = solved.reduce<Extract<Card, { kind: "solved" }> | null>((m, x) => (!m || x.score > m.score ? x : m), null);
  const firstFree = catalog.find((x) => x.c.price === 0);
  const badge = String(parseInt(user.id.replace(/-/g, "").slice(0, 6), 16) % 10000).padStart(4, "0");
  const casesById = new Map((cases ?? []).map((c) => [c.id, c]));

  return (
    <>
      {/* ШАПКА */}
      <header style={{ background: "var(--s-bg-2)", borderBottom: "1px solid var(--s-line)" }}>
        <div className="wrap" style={{ paddingTop: 12, paddingBottom: 12, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Brand href="/cabinet" />
          <nav aria-label="Кабинет" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", fontSize: 15, fontWeight: 500 }}>
            <a href="#my" style={{ textDecoration: "none", padding: 12 }}>Мои дела</a>
            <a href="#catalog" style={{ textDecoration: "none", padding: 12 }}>Картотека</a>
            <a href="#history" style={{ textDecoration: "none", padding: 12 }}>Покупки</a>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 10, marginLeft: 8, paddingLeft: 16, borderLeft: "1px solid #2e2621" }}>
              <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: "50%", background: "#3a2c20", color: "var(--s-gold)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
                {name.slice(0, 1).toUpperCase()}
              </span>
              <span style={{ color: "var(--s-soft)" }}>{name}</span>
              <form action="/auth/signout" method="post">
                <button type="submit" className="s-link" style={{ color: "var(--s-mute)", padding: 12, textDecoration: "none", fontWeight: 500, fontSize: 15 }}>
                  Выйти
                </button>
              </form>
            </span>
          </nav>
        </div>
      </header>

      <main>
        {/* ПРИВЕТСТВИЕ И УДОСТОВЕРЕНИЕ */}
        <section style={{ background: "radial-gradient(80% 90% at 75% 30%, #2e241b, #15110e 70%)" }}>
          <div className="wrap" style={{ paddingTop: 64, paddingBottom: 72, display: "flex", flexWrap: "wrap", gap: "48px 72px", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ flex: "1 1 440px", minWidth: 0 }}>
              <p className="mono" style={{ margin: "0 0 16px", fontSize: 15, color: "var(--s-mute)" }}>Кабинет следователя</p>
              <h1 className="display" style={{ margin: 0, fontSize: "clamp(38px, 4.6vw, 62px)", lineHeight: 1.03 }}>
                {mine.length ? `С возвращением, ${name}.` : `Добро пожаловать, ${name}.`}
              </h1>
              <p style={{ margin: "20px 0 0", maxWidth: 520, fontSize: 18, lineHeight: 1.6, color: "var(--s-soft)" }}>
                {work[0]
                  ? `Дело № ${splitTitle(work[0].c.title).num} лежит на столе. Вы были в нём ${lastSeen(work[0].st?.updated_at ?? work[0].s.started_at)}, всё найденное сохранено.`
                  : mine.length
                    ? "Открытых дел нет. Возьмите новое из картотеки."
                    : "Первое дело бесплатное и занимает около 20 минут. Всё, что вы найдёте, сохранится здесь."}
              </p>
              <div style={{ marginTop: 30, display: "flex", flexWrap: "wrap", gap: 12 }}>
                {work[0] ? (
                  <a className="s-btn big" href={`/game/${work[0].s.id}`}>Продолжить дело № {splitTitle(work[0].c.title).num}</a>
                ) : firstFree ? (
                  <CaseButton caseId={firstFree.c.id} label={`Начать дело № ${splitTitle(firstFree.c.title).num}`} variant="big" />
                ) : null}
                {catalog.length > 0 && <a className="s-btn ghost" href="#catalog">Взять новое дело</a>}
              </div>
            </div>

            <div style={{ flex: "0 1 440px", position: "relative", background: "#7a1f24", padding: 18, borderRadius: 6, boxShadow: "0 30px 60px rgba(0,0,0,.6)", transform: "rotate(2deg)" }}>
              <div style={{ background: "#f2ebdd", color: "#1e1914", padding: "22px 24px 24px", display: "flex", gap: 20 }}>
                <div style={{ flex: "none", position: "relative", width: 100, height: 128 }}>
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo.replace(/=s\d+-c$/, "=s256-c")} alt="" referrerPolicy="no-referrer" width={100} height={128} style={{ display: "block", width: 100, height: 128, objectFit: "cover", border: "1px solid #9c907b", filter: "grayscale(.35) sepia(.25) contrast(1.05)" }} />
                  ) : (
                    <div aria-hidden="true" className="display" style={{ width: 100, height: 128, background: "#c9bb9f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 46, color: "#5a4630", border: "1px solid #9c907b", boxSizing: "border-box" }}>
                      {name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  {/* Печать заходит на правый нижний угол фото, как на настоящем удостоверении */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/stamp-guvd.svg" alt="" aria-hidden="true" width={98} height={98} style={{ position: "absolute", right: -24, bottom: -36, width: 98, height: 98, transform: "rotate(-14deg)", opacity: 0.85, mixBlendMode: "multiply", pointerEvents: "none" }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="mono" style={{ margin: 0, fontSize: 12, color: "#7a6c58" }}>Служебное удостоверение № {badge}</p>
                  <p className="hand" style={{ margin: "8px 0 4px", fontSize: 30, lineHeight: 1, color: "#2f3b66" }}>{name}</p>
                  <div className="s-row"><span>Звание</span><span>{best ? short(best.rank) : "стажёр"}</span></div>
                  <div className="s-row"><span>Раскрыто дел</span><span>{solved.length}</span></div>
                  <div className="s-row"><span>В работе</span><span>{work.length}</span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* МОИ ДЕЛА */}
        <section id="my" style={{ borderTop: "1px solid var(--s-line)" }}>
          <div className="wrap" style={{ paddingTop: 72, paddingBottom: 88 }}>
            <p className="mono" style={{ margin: "0 0 12px", fontSize: 15, color: "var(--s-mute)" }}>Мои дела</p>
            <h2 className="display" style={{ margin: 0, fontSize: "clamp(32px, 3.6vw, 50px)", lineHeight: 1.05 }}>Дела в производстве</h2>
            {mine.length === 0 ? (
              <p style={{ margin: "24px 0 0", fontSize: 17, lineHeight: 1.6, color: "var(--s-soft)", maxWidth: 560 }}>
                Здесь появятся дела, которые вы возьмёте. Найденные улики, допросы и итог расследования сохраняются сами.
              </p>
            ) : (
              <div style={{ marginTop: 60, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(440px, 100%), 1fr))", gap: "64px 40px", alignItems: "start" }}>
                {mine.map((x, i) => (
                  <MyCase key={x.c.id} card={x} tilt={i % 2 ? ".6deg" : "-.9deg"} />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* КАРТОТЕКА */}
        {catalog.length > 0 && (
          <section id="catalog" style={{ background: "var(--s-paper)", color: "var(--s-ink)" }}>
            <div className="wrap" style={{ paddingTop: 72, paddingBottom: 88 }}>
              <p className="mono" style={{ margin: "0 0 12px", fontSize: 15, color: "#7a6c58" }}>Картотека</p>
              <h2 className="display" style={{ margin: 0, fontSize: "clamp(32px, 3.6vw, 50px)", lineHeight: 1.05 }}>Можно взять в работу</h2>
              <p style={{ margin: "16px 0 0", maxWidth: 560, fontSize: 17, lineHeight: 1.6, color: "var(--s-ink-soft)" }}>
                Каждое дело покупается один раз и остаётся у вас. Подписки нет.
              </p>
              <div style={{ marginTop: 60, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(360px, 100%), 1fr))", gap: "64px 40px", alignItems: "start" }}>
                {catalog.map((x, i) => {
                  const { num, name: cname } = splitTitle(x.c.title);
                  const free = x.c.price === 0;
                  return (
                    <article key={x.c.id} className="s-folder" style={{ background: ["#b39468", "#c9a46a", "#d9b97e"][i % 3], transform: `rotate(${i % 2 ? ".8deg" : "-.6deg"})` }}>
                      <span className="s-stamp" style={{ color: free ? "#3e2aa8" : "#a50e25", transform: "rotate(-8deg)" }}>{free ? "Бесплатно" : money(x.c.price)}</span>
                      <p className="mono" style={{ margin: 0, fontSize: 14, color: "#5a4630" }}>Дело № {num}</p>
                      <h3 className="display" style={{ margin: "14px 0 0", fontSize: 34 }}>{tp(cname)}</h3>
                      <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.55, color: "#3d3124" }}>{tp(teaser(x.c.intro_text))}</p>
                      <div style={{ marginTop: 22 }}>
                        <CaseButton caseId={x.c.id} label={free ? "Начать бесплатно" : "Купить и начать"} />
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* ПОКУПКИ */}
        <section id="history" style={{ background: "var(--s-paper-2)", color: "var(--s-ink)", borderTop: "1px solid #c9bb9f" }}>
          <div className="wrap" style={{ paddingTop: 60, paddingBottom: 76, display: "flex", flexWrap: "wrap", gap: "36px 80px" }}>
            <div style={{ flex: "0 1 320px" }}>
              <p className="mono" style={{ margin: "0 0 12px", fontSize: 15, color: "#7a6c58" }}>Покупки</p>
              <h2 className="display" style={{ margin: 0, fontSize: 34, lineHeight: 1.05 }}>Квитанции</h2>
              <p style={{ margin: "18px 0 0", fontSize: 15, lineHeight: 1.6, color: "var(--s-ink-soft)" }}>Чеки приходят на {user.email}</p>
            </div>
            {purchases && purchases.length > 0 ? (
              <table style={{ flex: "1 1 520px", borderCollapse: "collapse", minWidth: 0 }}>
                <thead>
                  <tr>
                    {["Дата", "Дело", "Сумма"].map((h) => (
                      <th key={h} className="mono" style={{ textAlign: "left", padding: "0 12px 10px 0", fontWeight: 400, fontSize: 13, color: "#7a6c58" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...purchases]
                    .sort((a, b) => (b.paid_at ?? b.created_at).localeCompare(a.paid_at ?? a.created_at))
                    .map((p) => (
                      <tr key={p.id} style={{ borderTop: "1px solid #c9bb9f" }}>
                        <td className="mono" style={{ padding: "14px 12px 14px 0", fontSize: 14, color: "#5b4f42" }}>{dateShort(p.paid_at ?? p.created_at)}</td>
                        <td style={{ padding: "14px 12px 14px 0", fontSize: 16 }}>{tp(casesById.get(p.case_id)?.title ?? "Дело")}</td>
                        <td style={{ padding: "14px 0", fontWeight: 700, whiteSpace: "nowrap" }}>{money(p.amount)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : (
              <p style={{ flex: "1 1 520px", margin: 0, fontSize: 16, color: "var(--s-ink-soft)" }}>Покупок пока нет.</p>
            )}
          </div>
        </section>
      </main>

      <footer style={{ background: "var(--s-bg-2)", borderTop: "1px solid var(--s-line)" }}>
        <div className="wrap" style={{ paddingTop: 22, paddingBottom: 28, display: "flex", flexWrap: "wrap", gap: "8px 32px", justifyContent: "space-between", fontSize: 13, color: "#7a6c58" }}>
          <p style={{ margin: 0 }}>© 2026 Следак. sledak.kz</p>
          <p style={{ margin: 0, display: "flex", gap: 24 }}>
            <a href="/offer" style={{ color: "var(--s-mute)" }}>Публичная оферта</a>
            <a href="/privacy" style={{ color: "var(--s-mute)" }}>Конфиденциальность</a>
          </p>
        </div>
      </footer>
    </>
  );
}

function MyCase({ card, tilt }: { card: Card; tilt: string }) {
  const { num, name } = splitTitle(card.c.title);
  const head = (
    <>
      <p className="mono" style={{ margin: 0, fontSize: 14, color: "#5a4630" }}>Дело № {num}</p>
      <h3 className="display" style={{ margin: "10px 0 0", fontSize: 36 }}>{tp(name)}</h3>
      <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.55, color: "#3d3124", maxWidth: 460 }}>{tp(teaser(card.c.intro_text))}</p>
    </>
  );

  if (card.kind === "solved") {
    return (
      <article className="s-folder" style={{ background: "#d9b97e", transform: `rotate(${tilt})` }}>
        <span className="s-stamp" style={{ color: "#3e2aa8", transform: "rotate(-12deg)" }}>Раскрыто</span>
        {head}
        <div style={{ marginTop: 20 }}>
          <div className="s-row"><span>Раскрыто</span><span>{date(card.s.finished_at ?? card.s.started_at)}</span></div>
          <div className="s-row"><span>Звание по делу</span><span>{short(card.rank)}</span></div>
          <div className="s-row"><span>Счёт</span><span>{card.score} из 100</span></div>
          <div className="s-row"><span>Срок следствия</span><span>{formatTerm(card.s.elapsed_minutes ?? 0)}</span></div>
        </div>
        <div style={{ marginTop: 22, display: "flex", flexWrap: "wrap", gap: 10 }}>
          <a className="s-btn" href={`/game/${card.s.id}`}>Как всё было</a>
          <CaseButton caseId={card.c.id} label="Пройти заново" restart variant="ghost-ink" />
        </div>
      </article>
    );
  }

  if (card.kind === "work") {
    const st = card.st;
    return (
      <article className="s-folder" style={{ background: "#c9a46a", transform: `rotate(${tilt})` }}>
        <span className="s-stamp" style={{ color: "#a50e25", transform: "rotate(-10deg)" }}>В работе</span>
        {head}
        <div style={{ marginTop: 20 }}>
          <div className="s-row"><span>Улик собрано</span><span>{st?.collected_evidence?.length ?? 0}</span></div>
          <div className="s-row"><span>Опрошено людей</span><span>{st?.viewed_characters?.length ?? 0}</span></div>
          <div className="s-row"><span>Игровое время</span><span>{formatTerm(card.s.elapsed_minutes ?? 0)}</span></div>
          <div className="s-row"><span>Последний вход</span><span>{lastSeen(st?.updated_at ?? card.s.started_at)}</span></div>
        </div>
        <div style={{ marginTop: 22, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-start" }}>
          <a className="s-btn" href={`/game/${card.s.id}`}>Продолжить</a>
          <CaseButton caseId={card.c.id} label="Начать заново" restart variant="ghost-ink" />
        </div>
      </article>
    );
  }

  return (
    <article className="s-folder" style={{ background: "#c9a46a", transform: `rotate(${tilt})` }}>
      <span className="s-stamp" style={{ color: "#5a4630", transform: "rotate(-8deg)" }}>Куплено</span>
      {head}
      <div style={{ marginTop: 22 }}>
        <CaseButton caseId={card.c.id} label="Начать" />
      </div>
    </article>
  );
}
