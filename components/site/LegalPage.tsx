import Brand from "@/components/site/Brand";
import SiteShell from "@/components/site/SiteShell";
import { LEGAL, isPlaceholder } from "@/lib/legal";

export type LegalSection = { id: string; title: string; body: React.ReactNode };

/** Реквизит из lib/legal.ts; пока это заглушка, он подсвечен, чтобы не забыть заменить. */
export function R({ v }: { v: string }) {
  return isPlaceholder(v) ? (
    <mark style={{ background: "#f3d9a0", color: "#1e1914", padding: "0 3px" }}>{v}</mark>
  ) : (
    <>{v}</>
  );
}

/** Страница юридического документа: бумажный лист с оглавлением, в стиле сайта. */
export default function LegalPage({
  kicker,
  title,
  date,
  intro,
  sections,
  other,
}: {
  kicker: string;
  title: string;
  date: string;
  intro: React.ReactNode;
  sections: LegalSection[];
  other: { href: string; label: string };
}) {
  return (
    <SiteShell>
      <style>{CSS}</style>
      <header className="wrap legal-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, paddingTop: 18, paddingBottom: 18 }}>
        <Brand />
        <nav className="legal-nav" style={{ display: "flex", gap: 8, fontSize: 15 }}>
          <a href={other.href} style={{ textDecoration: "none", padding: 12 }}>{other.label}</a>
          <a href="/cabinet" style={{ textDecoration: "none", padding: 12 }}>Кабинет</a>
        </nav>
      </header>

      <main className="wrap legal-grid" style={{ paddingTop: 24, paddingBottom: 96 }}>
        <aside className="legal-toc" aria-label="Содержание">
          <p className="mono" style={{ margin: "0 0 12px", fontSize: 13, color: "var(--s-mute)" }}>Содержание</p>
          <ol>
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <article className="legal-sheet">
          <p className="mono" style={{ margin: 0, fontSize: 14, color: "#7a6c58" }}>{kicker}</p>
          <h1 className="display" style={{ margin: "10px 0 0", fontSize: "clamp(30px, 3.4vw, 46px)", lineHeight: 1.08 }}>{title}</h1>
          <p className="mono" style={{ margin: "14px 0 0", fontSize: 13, color: "#7a6c58" }}>Редакция от {date}</p>
          <div className="legal-body" style={{ marginTop: 28 }}>
            {intro}
            {sections.map((s, i) => (
              <section key={s.id} id={s.id}>
                <h2>
                  {i + 1}. {s.title}
                </h2>
                {s.body}
              </section>
            ))}
            <section id="requisites">
              <h2>Реквизиты</h2>
              <p>
                <R v={LEGAL.seller} />, <R v={LEGAL.owner} />
                <br />
                ИИН <R v={LEGAL.iin} />
                <br />
                Адрес: <R v={LEGAL.address} />
                <br />
                Почта: <R v={LEGAL.email} />
                {LEGAL.phone && <>, телефон: <R v={LEGAL.phone} /></>}
                <br />
                Сайт: {LEGAL.site}
              </p>
            </section>
          </div>
        </article>
      </main>
    </SiteShell>
  );
}

const CSS = `
.legal-grid { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 48px; align-items: start; }
.legal-toc { position: sticky; top: 24px; }
.legal-toc ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.legal-toc a { display: block; padding: 6px 0; font-size: 14px; line-height: 1.4; color: var(--s-soft); text-decoration: none; }
.legal-toc a:hover { color: var(--s-gold); }
.legal-sheet { background: var(--s-paper); color: var(--s-ink); padding: clamp(24px, 4vw, 56px); border-radius: 4px; box-shadow: 0 24px 60px rgba(0,0,0,.45); max-width: 820px; }
.legal-body { font-size: 16px; line-height: 1.65; color: var(--s-ink-soft); }
.legal-body section { scroll-margin-top: 24px; }
.legal-body h2 { font-family: var(--f-display), serif; font-weight: 900; font-size: 22px; line-height: 1.25; color: var(--s-ink); margin: 36px 0 12px; }
.legal-body p { margin: 0 0 12px; max-width: 70ch; }
.legal-body ul, .legal-body ol { margin: 0 0 12px; padding-left: 22px; max-width: 70ch; }
.legal-body li { margin: 0 0 6px; }
.legal-body a { color: var(--s-red-dark); }
.legal-body .note { background: #e2d5b8; padding: 14px 16px; border-left: 3px solid #8a6d3b; color: var(--s-ink); }
.legal-body table { border-collapse: collapse; width: 100%; margin: 0 0 14px; font-size: 15px; }
.legal-body th, .legal-body td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px dashed #b9a988; }
.legal-body th { color: var(--s-ink); font-weight: 700; }
@media (max-width: 900px) {
  .legal-grid { grid-template-columns: 1fr; gap: 24px; }
  .legal-toc { display: none; }
}
@media (max-width: 560px) {
  .site .legal-head { padding-left: 16px; padding-right: 16px; }
  .site .legal-grid { padding-left: 0; padding-right: 0; padding-top: 0; }
  .legal-nav a:last-child { display: none; }
  .legal-nav a { padding: 8px 0 !important; font-size: 14px; text-align: right; }
  .legal-sheet { border-radius: 0; }
  .legal-body table, .legal-body thead, .legal-body tbody, .legal-body tr, .legal-body th, .legal-body td { display: block; }
  .legal-body thead { display: none; }
  .legal-body td:first-child { font-weight: 700; color: var(--s-ink); padding-bottom: 0; border-bottom: 0; }
}
`;
