// Сжимает тяжёлые картинки из Supabase Storage один раз и переключает на них базу.
// Портреты и карта весят по 2–3,5 МБ; сервер пережимает их при каждом новом размере,
// и первый показ ждёт секунды. После скрипта они весят в 10–20 раз меньше.
//
// Запуск на сервере из папки проекта (ключи берутся из .env.local):
//   node tools/optimize-images.mjs          — показать, что будет сделано
//   node tools/optimize-images.mjs --apply  — сжать, загрузить и обновить базу
//
// Оригиналы не удаляются. Сжатые копии лежат рядом, в папке opt/ того же бакета.
// Панорамы (locations.image_url) не трогаем: вьюеру нужны их точные размеры.

import fs from "node:fs";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

for (const f of [".env.local", ".env"]) {
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY) {
  console.error("Нет NEXT_PUBLIC_SUPABASE_URL или SUPABASE_SERVICE_ROLE_KEY в .env.local");
  process.exit(1);
}
const APPLY = process.argv.includes("--apply");
const db = createClient(URL, KEY, { auth: { persistSession: false } });
const PUBLIC = `${URL}/storage/v1/object/public/`;

// таблица, колонка, ширина после сжатия, качество
const TARGETS = [
  ["characters", "portrait_url", 900, 82],
  ["evidence", "image_url", 1400, 82],
  ["locations", "preview_image_url", 1800, 80],
  ["cases", "map_image_url", 3200, 82],
];
const MIN_BYTES = 450_000; // меньше — и так нормально

const done = new Map(); // старый url → новый url (одна картинка бывает у нескольких строк)
let saved = 0;

for (const [table, col, width, quality] of TARGETS) {
  const { data: rows, error } = await db.from(table).select(`id, ${col}`).like(col, `${PUBLIC}%`);
  if (error) throw error;
  for (const row of rows) {
    const src = row[col];
    if (src.includes("/opt/")) continue;
    let next = done.get(src);
    if (!next) {
      const res = await fetch(src);
      if (!res.ok) { console.log(`пропуск (${res.status}): ${src}`); continue; }
      const input = Buffer.from(await res.arrayBuffer());
      if (input.length < MIN_BYTES) { done.set(src, src); continue; }
      const out = await sharp(input).rotate().resize({ width, withoutEnlargement: true })
        .jpeg({ quality, progressive: true, mozjpeg: true }).toBuffer();
      const [bucket, ...rest] = src.slice(PUBLIC.length).split("/");
      const path = "opt/" + rest.join("/").replace(/\.(jpe?g|png|webp)$/i, "") + ".jpg";
      console.log(`${table}.${col}: ${rest.join("/")}  ${(input.length / 1e6).toFixed(1)} МБ → ${(out.length / 1e3).toFixed(0)} КБ`);
      saved += input.length - out.length;
      next = `${PUBLIC}${bucket}/${path}`;
      if (APPLY) {
        const up = await db.storage.from(bucket).upload(path, out, {
          contentType: "image/jpeg", upsert: true, cacheControl: "31536000",
        });
        if (up.error) { console.log(`  не загрузилось: ${up.error.message}`); continue; }
      }
      done.set(src, next);
    }
    if (next === src) continue;
    if (APPLY) {
      const { error: e } = await db.from(table).update({ [col]: next }).eq("id", row.id);
      if (e) console.log(`  база не обновилась (${table} ${row.id}): ${e.message}`);
    }
  }
}
console.log(`\nЭкономия: ${(saved / 1e6).toFixed(1)} МБ.` + (APPLY ? " Готово." : " Это проверка; для записи добавьте --apply."));
