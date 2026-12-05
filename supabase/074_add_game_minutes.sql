-- Игровое время за допрос и экспертизу: +N минут одной атомарной записью.
-- Возвращает новое значение — по нему ставится время записи в ежедневнике.
create or replace function public.add_game_minutes(p_session uuid, p_minutes int)
returns int
language sql
security definer
set search_path = public
as $$
  update game_sessions
     set elapsed_minutes = elapsed_minutes + greatest(p_minutes, 0)
   where id = p_session
  returning elapsed_minutes;
$$;

revoke all on function public.add_game_minutes(uuid, int) from public, anon, authenticated;
