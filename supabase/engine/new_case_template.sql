-- ============================================================================
-- ШАБЛОН НОВОГО ДЕЛА для движка «Детектив Алматы».
-- Скопировать в supabase/NNN_seed_case_<номер>.sql, заменить всё в <угловых скобках>.
-- Полный разбор полей: claude/engine/engine-handbook.md (проект «Детектив стартап»).
--
-- ID: детерминированные uuid v5, чтобы сид можно было запускать повторно.
--   select uuid_generate_v5('00000000-0000-0000-0000-000000009705'::uuid, 'loc:guvd');
-- (нужно расширение: create extension if not exists "uuid-ossp";)
-- Проще: сгенерировать uuid заранее (python -c "import uuid;print(uuid.uuid4())") и вписать.
-- Ниже ID условные: :case, :loc_guvd, :ch_chief, :ev_body …
-- ============================================================================
begin;

-- 1. ДЕЛО ----------------------------------------------------------------------
-- title обязательно в виде «Дело №<номер> «<Название>»» — из него экран итога берёт номер и название.
insert into cases (id, title, price, intro_text, is_published, map_image_url, start_location_id)
values ('<:case>', 'Дело №<9705> «<Название>»', 0,
        '<Вводная одним абзацем — показывается в каталоге>', false,
        '<https://…/storage/v1/object/public/locations/<номер>/map.webp>', null)
on conflict (id) do update set title = excluded.title, intro_text = excluded.intro_text, map_image_url = excluded.map_image_url;

-- 2. ЛОКАЦИИ -------------------------------------------------------------------
-- Стартовая (управление) — без unlock_evidence_ids и без осмотра.
-- map_pos_x / map_pos_y — проценты по карте (0–100) для метки.
-- image_url — панорама 360° (2:1), preview_image_url — превью до осмотра (без улик!).
-- unlock_evidence_ids — открывается, если собрана ЛЮБАЯ из улик списка.
-- pano_haov — если кадр снят «широко», а не сферой (например 160); pano_min_pitch — из tools/pano_cyl.py.
insert into locations (id, case_id, name, short_description, image_url, preview_image_url,
                       map_pos_x, map_pos_y, is_searchable, unlock_evidence_ids, pano_haov, pano_min_pitch, pano_yaw, search_note)
values
  ('<:loc_guvd>', '<:case>', 'ГУВД города Алматы', '<Кабинет следователя>', null, null, 68.7, 47.5, false, null, null, null, null, null),
  ('<:loc_scene>', '<:case>', '<Место преступления>', '<1 строка для карты>',
   '<url панорамы>', '<url превью>', 70, 20, true, array['<:ev_protocol>']::uuid[], null, -56, 45, null)
on conflict (id) do nothing;
update cases set start_location_id = '<:loc_guvd>' where id = '<:case>';

-- 3. ПЕРСОНАЖИ -----------------------------------------------------------------
-- is_expert=true — эксперт (Сеитова, Абишев, Кан, Бейсенов): доступен из любой локации, location_id = ГУВД.
-- is_case_subject=false — не фигурант (начальник, вахтёр): не попадает в список обвиняемых.
-- unlock_evidence_ids — персонаж появляется в локации только после одной из улик.
-- fixed_questions — протокол допроса: [{ "q", "a", "requires": [улики], "grants_evidence_id": улика }]
-- reaction_rules — реакции на предъявленную улику (lib/graphRules.ts):
--   { "id":"R1", "on": улика, "requires":[улики], "text":"…", "grants":[улики],
--     "fallback": true  — резервная (если основных нет; из резервных побеждает с бОльшим requires),
--     "supersedes":["R0"] — поздний вариант вытесняет текст прежних,
--     "group":"g1", "repeat_text":"…" — сцена признания: повторный показ даёт repeat_text,
--     "audio_url": озвучка (заполняет tools/voice/lumean.mjs upload) }
-- Нет ни одного правила на улику → нейтральная заглушка «Не понимаю, к чему вы клоните».
insert into characters (id, case_id, location_id, name, role, intro_text, portrait_url,
                        is_expert, is_suspect, is_case_subject, unlock_evidence_ids, fixed_questions, reaction_rules)
values
  ('<:ch_chief>', '<:case>', '<:loc_guvd>', 'Начальник следственного отдела', 'Начальник', '<вводная шефа>', null,
   false, false, false, null,
   '[{"q":"<вопрос>","a":"— <ответ>"}]'::jsonb, '[]'::jsonb),
  ('<:ch_witness>', '<:case>', '<:loc_scene>', '<Имя Фамилия>', '<роль>',
   '<Анкета-титр: Имя, возраст, кто. Ремарка.\n— Первая реплика.>', '<url портрета>',
   false, true, true, null,
   '[{"q":"<вопрос>","a":"— <ответ>"},
     {"q":"<вопрос после улики>","a":"— <ответ>","requires":["<:ev_x>"],"grants_evidence_id":"<:ev_y>"}]'::jsonb,
   '[{"id":"R1","on":"<:ev_x>","requires":[],"text":"<реакция>","grants":["<:ev_z>"]},
     {"id":"R2","on":"<:ev_x>","requires":[],"text":"<живая реакция без выдачи>","grants":[],"fallback":true}]'::jsonb)
on conflict (id) do nothing;

-- 4. УЛИКИ ----------------------------------------------------------------------
-- kind: thing (вещь) | document (справка, протокол) | testimony (показания) | expertise (заключение).
-- location_id + is_relevant=true — находится осмотром панорамы этой локации;
--   generic_category — нейтральная подпись в облаке осмотра (1–2 слова: «Пейджер»).
-- auto_grant=true — выдаётся сама, когда выполнен requires_any (список наборов: [[a,b],[c]] = (a И b) ИЛИ c).
--   Без requires_any + auto_grant — есть с начала игры (протокол РОВД, тело в морге).
-- Улики, выдаваемые реакцией/вопросом, — без location_id, auto_grant=false.
insert into evidence (id, case_id, name, description, kind, location_id, is_relevant, generic_category,
                      auto_grant, requires_any, image_url, granted_by_character_id)
values
  ('<:ev_protocol>', '<:case>', 'Протокол РОВД: «<версия>»', '<текст документа, канцелярит>', 'document', null, true, null, true, null, null, null),
  ('<:ev_found>', '<:case>', '<Улика на месте>', '<описание>', 'thing', '<:loc_scene>', true, '<Категория>', false, null, '<url фото>', null),
  ('<:ev_sanction>', '<:case>', 'Санкция прокурора на задержание', '<…>', 'document', null, true, null, true,
   '[["<:ev_a>","<:ev_b>"],["<:ev_a>","<:ev_c>"]]'::jsonb, null, null)
on conflict (id) do nothing;

-- 5. ОБМАНКИ ОСМОТРА ----------------------------------------------------------
-- location_id задан — предмет ЕСТЬ на панораме, но к делу не относится (found_text: «… К делу не относится»).
-- location_id = null — общая обманка дела («здесь такого нет»), на панораме её быть не должно.
insert into case_decoy_categories (id, case_id, label, location_id, found_text) values
  (gen_random_uuid(), '<:case>', '<Предмет>', '<:loc_scene>', '<Что это. К делу не относится.>'),
  (gen_random_uuid(), '<:case>', '<Чего тут нет>', null, null);

-- 6. ЗВОНКИ И СЦЕНЫ НАЧАЛЬСТВА -------------------------------------------------
-- style: 'mobile' — входящий звонок; 'scene' — сцена/записка/внутренний телефон (caller_role: «Внутренний телефон» даёт короткий звонок).
-- unlock_condition_key: 'evidence:<id>,<id>' (все) | 'any:<id>|<id>' (любая).
insert into phone_calls (id, case_id, caller_character_id, caller_name, caller_role, style, order_index,
                         unlock_condition_key, dialogue_text, grants_evidence_id, unlocks_location_id)
values ('<:call_1>', '<:case>', '<:ch_chief>', null, 'Внутренний телефон', 'scene', 1,
        'evidence:<:ev_x>', '<текст сцены>', null, null)
on conflict (id) do nothing;

-- 7. ФИНАЛ ----------------------------------------------------------------------
-- required_evidence_ids — улики, которые ОБЯЗАТЕЛЬНО отметить при обвинении организатора.
-- accomplices[].required_reaction_evidence_id — эту улику нужно было показать этому человеку (иначе ответ не засчитан).
-- debrief — разбор «Как всё было на самом деле» (ложные следы сейчас не показываются).
insert into case_accusation (case_id, required_evidence_ids, organizer_options, correct_organizer_character_id,
                             accomplices, ending_text, debrief)
values ('<:case>', array['<:ev_a>','<:ev_b>']::uuid[],
  '[{"label":"<Имя>","character_id":"<:ch_x>"}]'::jsonb, '<:ch_killer>',
  '[{"character_id":"<:ch_y>","question":"Роль: <Имя>","required_reaction_evidence_id":"<:ev_z>",
     "options":[{"label":"Соучастник","correct":true},{"label":"Не причастен","correct":false}]}]'::jsonb,
  '<Финал — короткий текст в манере «Следствие вели»>',
  '{"title":"Как всё было на самом деле","truth":[{"when":"<когда>","text":"<что>"}],"false_leads":[]}'::jsonb)
on conflict (case_id) do update set required_evidence_ids = excluded.required_evidence_ids,
  organizer_options = excluded.organizer_options, correct_organizer_character_id = excluded.correct_organizer_character_id,
  accomplices = excluded.accomplices, ending_text = excluded.ending_text, debrief = excluded.debrief;

-- 8. ПОКУПКА ДЛЯ ТЕСТА --------------------------------------------------------
-- Партия создаётся по purchase со status='paid' (POST /api/games/create { purchaseId }).
-- insert into purchases (id, user_id, case_id, status, amount) values ('<:purchase>', '<uid из auth.users>', '<:case>', 'paid', 0);

commit;
