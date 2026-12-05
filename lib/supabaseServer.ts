import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Supabase-клиент с сессией игрока (cookie). Для серверных компонентов и
 * API-роутов: узнать, кто вошёл (auth.getUser). Игровые данные по-прежнему
 * читаются через supabaseAdmin (service role) после проверки владельца.
 */
export function supabaseServer() {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // В серверном компоненте cookie менять нельзя — сессию обновляет middleware.
          }
        },
      },
    }
  );
}

/** Текущий игрок или null. getUser() сверяет токен с Supabase, а не верит cookie на слово. */
export async function currentUser() {
  const { data } = await supabaseServer().auth.getUser();
  return data.user ?? null;
}

/** Имя для приветствия: из профиля Google, из регистрации или часть почты. */
export function displayName(user: { email?: string | null; user_metadata?: Record<string, unknown> }) {
  const m = user.user_metadata ?? {};
  const name = (m.full_name || m.name || "") as string;
  if (name.trim()) return name.trim().split(/\s+/)[0];
  return (user.email ?? "следователь").split("@")[0];
}
