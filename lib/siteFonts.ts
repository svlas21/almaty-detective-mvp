import { Playfair_Display, Manrope, Caveat, Oswald } from "next/font/google";

// Шрифты сайта «Следак» (лендинг, вход, кабинет). В самой игре — свои (app/layout.tsx).
export const playfair = Playfair_Display({ subsets: ["latin", "cyrillic"], weight: ["700", "800", "900"], variable: "--f-display", display: "swap" });
export const manrope = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "700"], variable: "--f-body", display: "swap" });
export const caveat = Caveat({ subsets: ["latin", "cyrillic"], weight: ["700"], variable: "--f-hand", display: "swap" });
export const oswald = Oswald({ subsets: ["latin", "cyrillic"], weight: ["700"], variable: "--f-brand", display: "swap" });

export const siteFontVars = [playfair.variable, manrope.variable, caveat.variable, oswald.variable].join(" ");
