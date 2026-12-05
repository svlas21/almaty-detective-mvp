import type { Metadata } from "next";
import SiteShell from "@/components/site/SiteShell";

export const metadata: Metadata = { title: "Кабинет следователя | Следак", robots: { index: false } };

export default function CabinetLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
