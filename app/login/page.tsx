"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabaseBrowser";
import { safeNext } from "@/lib/safeNext";
import Brand from "@/components/site/Brand";
import { LEGAL } from "@/lib/legal";

type Mode = "signin" | "signup" | "reset";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

/** Понятные русские тексты для частых ошибок Supabase Auth. */
function humanError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "Неверная почта или пароль.";
  if (m.includes("email not confirmed")) return "Почта ещё не подтверждена. Откройте письмо и нажмите ссылку в нём.";
  if (m.includes("already registered")) return "Эта почта уже зарегистрирована. Войдите или восстановите пароль.";
  if (m.includes("password should be")) return "Пароль слишком короткий: нужно не меньше 8 символов.";
  if (m.includes("rate limit") || m.includes("too many")) return "Слишком много попыток. Подождите минуту и попробуйте снова.";
  if (m.includes("valid email") || m.includes("invalid email")) return "Проверьте адрес почты.";
  return "Не получилось. Проверьте данные и попробуйте ещё раз.";
}

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error") ? "Вход не удался. Попробуйте ещё раз." : null);
  const [notice, setNotice] = useState<string | null>(null);

  const callback = (to: string) =>
    `${window.location.origin}/auth/callback?next=${encodeURIComponent(to)}`;

  async function google() {
    setError(null);
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback(next) },
    });
    if (error) {
      setError(humanError(error.message));
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const sb = supabaseBrowser();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return setError(humanError(error.message));
        window.location.href = next;
        return;
      }
      if (mode === "signup") {
        if (!agree) return setError("Отметьте согласие с политикой конфиденциальности и офертой.");
        if (password.length < 8) return setError("Пароль слишком короткий: нужно не меньше 8 символов.");
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: callback(next), data: { name: name.trim(), consent_at: new Date().toISOString(), consent_version: LEGAL.version } },
        });
        if (error) return setError(humanError(error.message));
        if (data.session) {
          window.location.href = next;
          return;
        }
        setNotice(`Мы отправили письмо на ${email}. Откройте его и нажмите ссылку, чтобы подтвердить почту.`);
        return;
      }
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: callback("/auth/new-password") });
      if (error) return setError(humanError(error.message));
      setNotice(`Если почта ${email} зарегистрирована, на неё придёт ссылка для нового пароля.`);
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? "Вход в кабинет" : mode === "signup" ? "Регистрация" : "Новый пароль";

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ background: "var(--s-bg-2)", borderBottom: "1px solid var(--s-line)" }}>
        <div className="wrap" style={{ paddingTop: 14, paddingBottom: 14 }}>
          <Brand />
        </div>
      </header>

      <main
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "56px 20px 80px",
          background: "radial-gradient(80% 90% at 50% 20%, #2e241b, #15110e 70%)",
        }}
      >
        <div style={{ width: "100%", maxWidth: 440, background: "var(--s-paper)", color: "var(--s-ink)", padding: "34px 32px 30px", boxShadow: "0 30px 60px rgba(0,0,0,.55)" }}>
          <p className="mono" style={{ margin: 0, fontSize: 13, color: "#7a6c58" }}>
            Следственный отдел. Пропуск
          </p>
          <h1 className="display" style={{ margin: "10px 0 0", fontSize: 38, lineHeight: 1.05 }}>
            {title}
          </h1>

          {mode !== "reset" && (
            <>
              <button type="button" className="s-btn google" onClick={google} disabled={busy} style={{ width: "100%", marginTop: 24 }}>
                <GoogleIcon /> Войти через Google
              </button>
              <p style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.5, color: "var(--s-ink-soft)" }}>
                Нажимая кнопку, вы подтверждаете, что вам есть {LEGAL.minAge} лет, принимаете{" "}
                <a href="/offer" style={{ color: "var(--s-red-dark)" }}>оферту</a> и соглашаетесь на обработку данных по{" "}
                <a href="/privacy" style={{ color: "var(--s-red-dark)" }}>политике конфиденциальности</a>
                {LEGAL.dataInKz ? "" : ", в том числе на их передачу за пределы Казахстана"}.
              </p>
              <div aria-hidden="true" style={{ display: "flex", alignItems: "center", gap: 12, margin: "20px 0", color: "#7a6c58", fontSize: 13 }}>
                <span style={{ flex: 1, height: 1, background: "#c9bb9f" }} />
                или по почте
                <span style={{ flex: 1, height: 1, background: "#c9bb9f" }} />
              </div>
            </>
          )}

          <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: mode === "reset" ? 20 : 0 }}>
            {mode === "reset" && (
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--s-ink-soft)" }}>
                Укажите почту, с которой регистрировались. Пришлём ссылку для нового пароля.
              </p>
            )}
            {mode === "signup" && (
              <div className="s-field">
                <label htmlFor="name">Как к вам обращаться</label>
                <input id="name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            )}
            <div className="s-field">
              <label htmlFor="email">Почта</label>
              <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {mode !== "reset" && (
              <div className="s-field">
                <label htmlFor="password">Пароль{mode === "signup" ? ", не меньше 8 символов" : ""}</label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={mode === "signup" ? 8 : undefined}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}
            {mode === "signup" && (
              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5, color: "var(--s-ink-soft)" }}>
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 3, width: 18, height: 18 }} />
                <span>
                  Мне есть {LEGAL.minAge} лет. Принимаю <a href="/offer" style={{ color: "var(--s-red-dark)" }}>публичную оферту</a> и даю согласие на обработку
                  персональных данных по <a href="/privacy" style={{ color: "var(--s-red-dark)" }}>политике конфиденциальности</a>
                  {LEGAL.dataInKz ? "" : ", в том числе на их передачу за пределы Казахстана"}
                </span>
              </label>
            )}

            {error && <p className="s-error" role="alert">{error}</p>}
            {notice && <p className="s-ok" role="status">{notice}</p>}

            <button className="s-btn" type="submit" disabled={busy} style={{ width: "100%", marginTop: 4 }}>
              {busy ? "Секунду…" : mode === "signin" ? "Войти" : mode === "signup" ? "Зарегистрироваться" : "Прислать ссылку"}
            </button>
          </form>

          <div style={{ marginTop: 20, display: "grid", gap: 10, fontSize: 14, color: "var(--s-ink-soft)" }}>
            {mode === "signin" && (
              <>
                <span>
                  Впервые здесь?{" "}
                  <button type="button" className="s-link" onClick={() => { setMode("signup"); setError(null); setNotice(null); }}>
                    Зарегистрироваться
                  </button>
                </span>
                <span>
                  <button type="button" className="s-link" onClick={() => { setMode("reset"); setError(null); setNotice(null); }}>
                    Забыли пароль?
                  </button>
                </span>
              </>
            )}
            {mode !== "signin" && (
              <span>
                Уже есть аккаунт?{" "}
                <button type="button" className="s-link" onClick={() => { setMode("signin"); setError(null); setNotice(null); }}>
                  Войти
                </button>
              </span>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
