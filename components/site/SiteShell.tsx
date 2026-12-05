import "@/app/site.css";
import { siteFontVars } from "@/lib/siteFonts";

/** Обёртка страниц сайта (вход, кабинет): шрифты и палитра «Следака». */
export default function SiteShell({ children }: { children: React.ReactNode }) {
  return <div className={`site ${siteFontVars}`}>{children}</div>;
}
