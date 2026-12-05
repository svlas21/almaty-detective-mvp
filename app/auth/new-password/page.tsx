"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabaseBrowser";
import Brand from "@/components/site/Brand";

/** Страница из письма «сбросить пароль»: игрок уже вошёл по ссылке, задаёт новый пароль. */
export default function NewPasswordPage() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Нужно не меньше 8 символов.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError("Ссылка устарела. Запросите новую на странице входа.");
    window.location.href = "/cabinet";
  }

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "var(--s-bg-2)", borderBottom: "1px solid var(--s-line)" }}>
        <div className="wrap" style={{ paddingTop: 14, paddingBottom: 14 }}>
          <Brand />
        </div>
      </header>
      <main style={{ display: "flex", justifyContent: "center", padding: "72px 20px" }}>
        <form onSubmit={submit} style={{ width: "100%", maxWidth: 420, background: "var(--s-paper)", color: "var(--s-ink)", padding: "32px", display: "grid", gap: 14 }}>
          <h1 className="display" style={{ margin: 0, fontSize: 34 }}>Новый пароль</h1>
          <div className="s-field">
            <label htmlFor="pw">Пароль, не меньше 8 символов</label>
            <input id="pw" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p className="s-error" role="alert">{error}</p>}
          <button className="s-btn" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить и войти"}</button>
        </form>
      </main>
    </div>
  );
}
