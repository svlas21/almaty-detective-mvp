-- 075. Дело 9700: текст в игре = текст озвучки (реплики шефа, свидетелей и экспертов).
-- Ремарки в скобках не трогаем. Каждая замена обязана сработать ровно один раз,
-- иначе миграция откатывается целиком (текст уже правили или он не совпал).
begin;

create function pg_temp.fix(cid uuid, col text, old text, new text) returns void language plpgsql as $$
declare cur text; n int;
begin
  execute format('select %I::text from characters where id = $1', col) into cur using cid;
  n := (length(cur) - length(replace(cur, old, ''))) / length(old);
  if n <> 1 then
    raise exception 'characters % / %: «%» найдено % раз(а), ожидалось 1', cid, col, old, coalesce(n, 0);
  end if;
  execute format('update characters set %I = replace(%I::text, $2, $3)::%s where id = $1',
                 col, col, case when col = 'intro_text' then 'text' else 'jsonb' end)
    using cid, old, new;
end $$;

-- Шеф (458f137f…)
select pg_temp.fix('458f137f-74c5-5b32-8154-f4fe8821d5cc', 'intro_text', 'и дежурный уже записал ограбление', 'а дежурный успел записать ограбление');
select pg_temp.fix('458f137f-74c5-5b32-8154-f4fe8821d5cc', 'intro_text', 'а потом скажет', 'а после скажет');
select pg_temp.fix('458f137f-74c5-5b32-8154-f4fe8821d5cc', 'fixed_questions', 'потом поговорим', 'тогда и поговорим');
select pg_temp.fix('458f137f-74c5-5b32-8154-f4fe8821d5cc', 'fixed_questions', 'потом несёшь', 'а после несёшь');

-- Тулегенов (feb32254…)
select pg_temp.fix('feb32254-81de-54fa-8b90-a61605cf8136', 'reaction_rules', 'Олег вышел потом весь довольный', 'Олег после этого вышел весь довольный');

-- Колесников (7d156d1f…)
select pg_temp.fix('7d156d1f-aff0-56d0-94e8-f23743dd650e', 'fixed_questions', 'Потом сюда, в гараж', 'А после сюда, в гараж');
select pg_temp.fix('7d156d1f-aff0-56d0-94e8-f23743dd650e', 'reaction_rules', 'Ну сдавал плёнку. Все сдают.', 'Ну сдавал плёнку. Кто её не сдаёт?');
select pg_temp.fix('7d156d1f-aff0-56d0-94e8-f23743dd650e', 'reaction_rules', 'Он сказал: пятьсот,', 'Он сказал: пять сотен,');

-- Сеитова (92bba918…)
select pg_temp.fix('92bba918-8261-5ab8-97ca-417b037de87a', 'reaction_rules',
  'Читается: «Колесников В. Г. Плёнка 36 к. Сдана 20.08. Выдача 22.08». Адреса нет.',
  'Читается: Колесников, инициалы В. Г. Плёнка на тридцать шесть кадров, сдана двадцатого августа, выдача двадцать второго. Адреса нет.');
select pg_temp.fix('92bba918-8261-5ab8-97ca-417b037de87a', 'reaction_rules', 'кадры уже не восстановить', 'кадров не восстановить');

-- Абишев (78f29632…)
select pg_temp.fix('78f29632-80bb-5be2-bc99-6e3fdfcbe6d0', 'reaction_rules', 'а «В. Г.» шестьдесят первого', 'а с инициалами В. Г., шестьдесят первого');
select pg_temp.fix('78f29632-80bb-5be2-bc99-6e3fdfcbe6d0', 'reaction_rules', 'Через ГСК', 'Через гаражный кооператив');
select pg_temp.fix('78f29632-80bb-5be2-bc99-6e3fdfcbe6d0', 'reaction_rules', 'это уж вы решайте', 'это вы сами решайте');

-- Кан (a5c28a7b…)
select pg_temp.fix('a5c28a7b-5eda-55e1-ab2b-f07bca3469a9', 'reaction_rules', 'Группа A(II)', 'Вторая группа');
-- сверх таблицы: «семью» — омограф (семью́ / се́мью), голос путает; найдено voice-checker
select pg_temp.fix('a5c28a7b-5eda-55e1-ab2b-f07bca3469a9', 'reaction_rules', 'между семью и девятью', 'с семи до девяти');

-- Бейсенов (70fa2661…)
select pg_temp.fix('70fa2661-de56-5dc0-ad79-3040c843519a', 'reaction_rules', 'камера стоит в витрине', 'камера так и осталась в витрине');
select pg_temp.fix('70fa2661-de56-5dc0-ad79-3040c843519a', 'reaction_rules', 'потом хозяин ходит «весь довольный»', 'а после хозяин ходит весь довольный');

commit;
notify pgrst, 'reload schema';
select name, left(intro_text, 60) from characters where case_id = (select case_id from characters where id = '458f137f-74c5-5b32-8154-f4fe8821d5cc') order by name;
