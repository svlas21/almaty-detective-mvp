-- Портреты: лёгкие копии из public/portraits/ (tools/make_light_portraits.sh) вместо оригиналов 1,5–3,6 МБ из Storage.
-- Преобразование картинок в Supabase выключено, поэтому уменьшаем заранее. Повторный запуск безопасен.
update characters
set portrait_url = '/portraits/' || substring(portrait_url from '/location-images/((?:exp[1-4]|sus(?:[0-9]|10))-portrait)\.jpeg$') || '.jpg'
where portrait_url ~ '/location-images/(exp[1-4]|sus([0-9]|10))-portrait\.jpeg$';
