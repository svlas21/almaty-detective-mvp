// Собирает главную из макета холста (Main-v3.dc.html) в готовый HTML-фрагмент
// app/landing/landing.html: разворачивает sc-for, подставляет данные, меняет
// адреса картинок и шрифты на сайтовые. Запуск: node tools/landing/build-landing.mjs <путь к Main-v3.dc.html>
import fs from "node:fs";

const src = fs.readFileSync(process.argv[2], "utf8");
const style = src.match(/<style>([\s\S]*?)<\/style>/)[1];
let body = src.slice(src.indexOf("</helmet>") + 9, src.indexOf("</x-dc>"));
const script = src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];

class DCLogic { constructor(p) { this.props = p; this.state = {}; } setState() {} }
const Component = new Function("DCLogic", script + "\nreturn Component;")(DCLogic);
const data = new Component({}).renderVals();

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
body = body.replace(/<sc-for list="\{\{(\w+)\}\}" as="(\w+)"[^>]*>([\s\S]*?)<\/sc-for>/g, (_, list, as, inner) =>
  data[list].map((item) => inner.replace(new RegExp(`\\{\\{${as}\\.(\\w+)\\}\\}`, "g"), (_m, k) => esc(item[k] ?? ""))).join("")
);

// Фонарик: позиция света — CSS-переменные, их двигает components/site/LandingLight.tsx
body = body.replace(/ onPointerMove="\{\{moveLight\}\}"/, "").replace(/\{\{lx\}\}% \{\{ly\}\}%/g, "var(--lx) var(--ly)");
body = body.replace('class="hero-desk" style="', 'class="hero-desk" style="--lx:72%;--ly:50%;');

// Отзывы пока заготовка — на боевой сайт не выводим.
body = body.replace(/<!-- ЛИСТ \d+: ПОКАЗАНИЯ[\s\S]*?(?=<!-- ЛИСТ)/, "");
body = body.replace(">Лист 5. Протокол допроса<", ">Лист 4. Протокол допроса<");

const left = body.match(/\{\{[^}]*\}\}/g);
if (left) throw new Error("Остались незаполненные места: " + left.join(", "));

const blobs = {
  "39e0221e25fd00066a2564973a10cf69": "/logo.svg",
  "44a2a8581b0964393b78d1a3f4a5e54b": "/landing/desk.jpg",
  "eb73b6e4499aea11e5b5c7a9edd9eedf": "/landing/grain.png",
  "1f4ec99144327eda88d23457646f0e62": "/landing/duo.jpg",
  "4311831c0898d706a390b4424624d922": "/landing/group.jpg",
  "91c08f10e084bb798a979e0c51ddadc1": "/landing/solo.jpg",
};
let html = `<style>${style}</style>\n${body}`;
html = html.replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => {
  if (!blobs[id]) throw new Error("Нет файла для " + m);
  return blobs[id];
});

// Шрифты сайта (next/font, lib/siteFonts.ts) вместо Google Fonts по имени
html = html
  .replace(/'Playfair Display',serif/g, "var(--f-display),serif")
  .replace(/Manrope,system-ui,sans-serif/g, "var(--f-body),system-ui,sans-serif")
  .replace(/font-family:Manrope,sans-serif/g, "font-family:var(--f-body),sans-serif")
  .replace(/Caveat,cursive/g, "var(--f-hand),cursive")
  .replace(/Oswald,sans-serif/g, "var(--f-brand),sans-serif")
  .replace(/'PT Mono',monospace/g, "var(--font-pt-mono),monospace");

// Классы игры (app/globals.css: .btn, .card) не должны задевать главную — свои имена.
html = html
  .replace(/class="([^"]*)"/g, (_m, c) => `class="${c.split(/\s+/).map((x) => (x === "btn" ? "l-btn" : x === "card" ? "l-card" : x)).join(" ")}"`)
  .replace(/\.btn([:{\s,])/g, ".l-btn$1")
  .replace(/\.card([:{\s,])/g, ".l-card$1");

// Ссылки
const links = { "#play": "/cabinet", "#login": "/login", "#offer": "/offer", "#privacy": "/privacy", "#refund": "/offer#refund", "#notify": "/login?mode=signup" };
html = html.replace(/href="(#[a-z]+)"/g, (m, h) => (links[h] ? `href="${links[h]}"` : m));
html = html.replace("body{margin:0;background:#15110E}", "");

fs.writeFileSync(new URL("../../app/landing/landing.html", import.meta.url), html);
console.log("ok", html.length, "символов");
