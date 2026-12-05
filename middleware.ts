import { NextRequest, NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { safeNext } from "@/lib/safeNext";

/**
 * 1) Обновляет сессию игрока (cookie Supabase Auth).
 * 2) Кабинет, игра и игровые API — только после входа.
 * 3) Партию /game/<id> и /api/games/<id>/… открывает только её владелец.
 */
const PROTECTED = ["/cabinet", "/game/", "/api/games/", "/api/cases/"];
const SESSION_PATH = /^\/(?:game|api\/games)\/([0-9a-f-]{36})(?:\/|$)/i;

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;

  const supabase = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = req.nextUrl.pathname;
  const isApi = path.startsWith("/api/");

  if (path === "/login" && user) {
    return NextResponse.redirect(new URL(safeNext(req.nextUrl.searchParams.get("next")), req.url));
  }

  if (PROTECTED.some((p) => path.startsWith(p)) && !user) {
    if (isApi) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
    const login = new URL("/login", req.url);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }

  const m = path.match(SESSION_PATH);
  if (m && user) {
    const owner = await sessionOwner(url, m[1]);
    if (owner !== user.id) {
      if (isApi) return NextResponse.json({ error: "Партия не найдена" }, { status: 404 });
      return NextResponse.redirect(new URL("/cabinet", req.url));
    }
  }

  return res;
}

/** Чья партия: game_sessions → purchases.user_id (service role, только чтение одного поля). */
async function sessionOwner(url: string, sessionId: string): Promise<string | null> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const r = await fetch(
    `${url}/rest/v1/game_sessions?id=eq.${sessionId}&select=purchases!inner(user_id)`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" }
  );
  if (!r.ok) return null;
  const rows = (await r.json()) as { purchases: { user_id: string } }[];
  return rows[0]?.purchases?.user_id ?? null;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|gif|svg|mp3|wav|ogg|mp4|woff2?|ico)$).*)",
  ],
};
