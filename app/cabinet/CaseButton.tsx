"use client";

import { useState } from "react";

interface Props {
  caseId: string;
  label: string;
  restart?: boolean;
  variant?: "red" | "ghost-ink" | "ghost" | "big";
}

/**
 * Кнопка кабинета: берёт дело (или продолжает партию) и открывает игру.
 * «Пройти заново» спрашивает подтверждение вторым нажатием.
 */
export default function CaseButton({ caseId, label, restart = false, variant = "red" }: Props) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function go() {
    if (restart && !confirming) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/cases/${caseId}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restart }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.sessionId) {
      window.location.href = `/game/${data.sessionId}`;
      return;
    }
    setBusy(false);
    setConfirming(false);
    if (res.status === 402) setMessage("Оплата подключается. Как только её можно будет провести, дело откроется здесь же.");
    else if (res.status === 401) window.location.href = "/login?next=/cabinet";
    else setMessage("Не получилось открыть дело. Обновите страницу и попробуйте ещё раз.");
  }

  const cls = variant === "big" ? "s-btn big" : variant === "red" ? "s-btn" : `s-btn ${variant}`;
  return (
    <span style={{ display: "inline-grid", gap: 8 }}>
      <button type="button" className={cls} onClick={go} disabled={busy}>
        {busy ? "Открываем…" : confirming ? "Точно заново? Нажмите ещё раз" : label}
      </button>
      {message && (
        <span role="status" style={{ fontSize: 14, lineHeight: 1.5, maxWidth: 360 }}>
          {message}
        </span>
      )}
    </span>
  );
}
