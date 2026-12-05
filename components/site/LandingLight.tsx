"use client";

import { useEffect } from "react";

/**
 * Фонарик на первом экране главной: свет идёт за курсором.
 * Двигаем CSS-переменные --lx/--ly у секции .hero-desk (маска в landing.html).
 * На телефонах без мыши фонарика нет — это решает CSS в landing.html.
 */
export default function LandingLight() {
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".hero-desk");
    if (!hero) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = hero.getBoundingClientRect();
        hero.style.setProperty("--lx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        hero.style.setProperty("--ly", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      });
    };
    hero.addEventListener("pointermove", move);
    return () => {
      hero.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
