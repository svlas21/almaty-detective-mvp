/**
 * Картинки из Supabase Storage через встроенное ресайз-преобразование:
 * /object/public/... → /render/image/public/...?width=&quality=
 * Старые портреты и карта весят по 1,5–3,5 МБ, а показываются маленькими —
 * так грузится в 10–30 раз меньше. Повторные запросы отдаёт CDN.
 * Ограничение Supabase: ширина не больше 3000 px, поэтому полные 360°-панорамы
 * (4096 px) сюда не пропускаем — их предзагружаем (preloadImage).
 */
const OBJECT = "/storage/v1/object/public/";

// Ширины, которые разрешает оптимизатор Next.js (deviceSizes + imageSizes по умолчанию).
const SIZES = [16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

/**
 * Картинки из Supabase Storage сжимает наш сервер (оптимизатор Next.js, /_next/image),
 * а не Supabase: его «render/image» есть только на платном тарифе Pro.
 * Ширина округляется вверх до разрешённой, результат кэшируется в .next/cache/images.
 */
export function img(url: string | null | undefined, opts: { w?: number; q?: number } = {}): string {
  if (!url) return "";
  if (!url.includes(OBJECT)) return url;
  const w = opts.w ? SIZES.find((s) => s >= opts.w!) ?? 3840 : 3840;
  const params = new URLSearchParams({ url, w: String(w), q: String(opts.q ?? 75) });
  return "/_next/image?" + params.toString();
}

const preloaded = new Set<string>();
/** Начать загрузку заранее (браузер положит в кэш), без ожидания. */
export function preloadImage(url: string | null | undefined) {
  if (!url || preloaded.has(url) || typeof window === "undefined") return;
  preloaded.add(url);
  const i = new Image();
  i.decoding = "async";
  i.src = url;
}

/** URL панорамы для вьюера: частичные (широкие кадры ≤3000 px) — сжатые, полные 360° — как есть. */
export function panoUrl(url: string | null | undefined, haov: number | null | undefined): string {
  if (!url) return "";
  return haov && haov < 360 ? img(url, { q: 80 }) : url;
}
