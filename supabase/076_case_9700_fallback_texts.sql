-- 076. Дело 9700: три правки в запасных репликах (characters.fallback_lines) перед озвучкой.
-- Каждая замена обязана сработать ровно один раз, иначе миграция откатывается целиком.
begin;

create function pg_temp.fix(cid uuid, old text, new text) returns void language plpgsql as $$
declare cur text; n int;
begin
  select fallback_lines::text into cur from characters where id = cid;
  n := (length(cur) - length(replace(cur, old, ''))) / length(old);
  if n <> 1 then
    raise exception 'characters % / fallback_lines: «%» найдено % раз(а), ожидалось 1', cid, old, coalesce(n, 0);
  end if;
  update characters set fallback_lines = replace(fallback_lines::text, old, new)::jsonb where id = cid;
end $$;

-- Абишев, document
select pg_temp.fix('78f29632-80bb-5be2-bc99-6e3fdfcbe6d0', 'По этой бумаге запрос уже не сделаешь', 'По этой бумаге новый запрос не сделаешь');
-- Кан, testimony
select pg_temp.fix('a5c28a7b-5eda-55e1-ab2b-f07bca3469a9', 'Я слушаю только тех, кто уже молчит', 'Я слушаю только тех, кто навсегда замолчал');
-- Колесников, testimony
select pg_temp.fix('7d156d1f-aff0-56d0-94e8-f23743dd650e', 'Языком молоть все горазды', 'Языком молоть каждый горазд');

commit;
notify pgrst, 'reload schema';
