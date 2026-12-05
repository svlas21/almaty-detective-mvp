/** Логотип и надпись СЛЕДАК. */
export default function Brand({ href = "/" }: { href?: string }) {
  return (
    <a href={href} aria-label="Следак, на главную" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", minHeight: 44 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" width={44} height={44} style={{ display: "block" }} />
      <span translate="no" style={{ fontFamily: "var(--f-brand), sans-serif", fontWeight: 700, fontSize: 22, letterSpacing: ".15em" }}>
        СЛЕДАК
      </span>
    </a>
  );
}
