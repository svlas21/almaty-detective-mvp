-- 077. Дело 9700: Колесников, запасная реплика (thing): «сколько стоит» → «почём».
-- «Стоит» — омограф (сто́ит / стои́т), голос может ошибиться. Замена обязана сработать ровно один раз.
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

select pg_temp.fix('7d156d1f-aff0-56d0-94e8-f23743dd650e', 'Скажу, сколько стоит.', 'Скажу, почём.');

commit;
notify pgrst, 'reload schema';
