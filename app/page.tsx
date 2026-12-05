import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import { siteFontVars } from "@/lib/siteFonts";
import LandingLight from "@/components/site/LandingLight";

export const metadata: Metadata = {
  title: "Детективная игра в браузере, первое дело бесплатно | Следак",
  description:
    "Ведите дело сами: осматривайте место преступления в 360°, носите улики экспертам, допрашивайте подозреваемых и докажите вину. Первое дело бесплатно.",
  openGraph: {
    title: "Следак — детективная игра в браузере",
    description: "Мелкая деталь раскрывает дело. Найдите её. Первое дело бесплатно.",
    url: "https://sledak.kz",
    siteName: "Следак",
    images: [{ url: "/landing/desk.jpg", width: 2000, height: 1116 }],
    locale: "ru_RU",
    type: "website",
  },
};

// Главная собрана из макета на холсте: tools/landing/build-landing.mjs → app/landing/landing.html.
// Читаем один раз при старте сервера.
const html = fs.readFileSync(path.join(process.cwd(), "app/landing/landing.html"), "utf8");

export default function HomePage() {
  return (
    <div className={siteFontVars}>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <LandingLight />
    </div>
  );
}
