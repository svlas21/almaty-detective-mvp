-- 071: регистрация игроков и кабинет.
-- Идемпотентно: повторный Run ничего не ломает.

-- 1. Профиль создаётся сам при регистрации (почта или Google).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Профили тех, кто уже зарегистрирован (тестовые аккаунты).
insert into public.profiles (id, email)
select id, coalesce(email, '') from auth.users
on conflict (id) do nothing;

-- 2. Профиль видит только его владелец (сайт читает базу через service role, это для порядка).
alter table public.profiles enable row level security;
drop policy if exists "users see own profile" on public.profiles;
create policy "users see own profile" on public.profiles for select using (auth.uid() = id);

-- 3. Кабинет ищет покупки игрока и партии по покупке.
create index if not exists idx_game_sessions_purchase on public.game_sessions (purchase_id, started_at desc);
create index if not exists idx_purchases_user_case on public.purchases (user_id, case_id, status);
