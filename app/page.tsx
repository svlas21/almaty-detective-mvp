import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

/**
 * Главная. Пока лендинг не перенесён: вошедшего ведём в кабинет,
 * остальных — на вход. Старый черновой каталог убран.
 */
export default async function HomePage() {
  const user = await currentUser();
  redirect(user ? "/cabinet" : "/login");
}
