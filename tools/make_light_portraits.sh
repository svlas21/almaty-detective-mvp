#!/bin/bash
# Лёгкие копии портретов: оригиналы из Supabase Storage (1,5–3,6 МБ) → public/portraits/*.jpg (~600 px, ~60–90 КБ).
# Нужен macOS (утилита sips). Запуск из корня репозитория: bash tools/make_light_portraits.sh
set -e
BASE="https://zhdvfvrqgunjickiaoqi.supabase.co/storage/v1/object/public/location-images"
OUT="public/portraits"
mkdir -p "$OUT"
TMP=$(mktemp -d)
for f in exp1 exp2 exp3 exp4 sus0 sus1 sus2 sus3 sus4 sus5 sus6 sus7 sus8 sus9 sus10; do
  curl -sf -o "$TMP/$f.jpeg" "$BASE/$f-portrait.jpeg"
  sips -Z 600 -s format jpeg -s formatOptions 82 "$TMP/$f.jpeg" --out "$OUT/$f-portrait.jpg" >/dev/null
  printf "%-8s %6s КБ\n" "$f" "$(( $(stat -f%z "$OUT/$f-portrait.jpg") / 1024 ))"
done
rm -rf "$TMP"
echo "Готово: $(ls "$OUT" | wc -l | tr -d ' ') файлов в $OUT"
