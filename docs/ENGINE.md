# Движок «Детектив Алматы»: как устроена игра и как сделать новое дело

Этот документ — для работы над **новым делом** в другом диалоге. Движок (карта, левое меню,
осмотр панорам, допросы, эксперты, папка улик, ежедневник, звонки, обвинение, приказ о звании,
звуки, озвучка) общий. Для нового дела меняются только **данные** (SQL-сид, картинки, звук)
и **одна запись** в `lib/caseConfig.ts`.

## 0. Где что лежит

| Что | Где |
|---|---|
| Код | GitHub `svlas21/almaty-detective-mvp`, ветка `feature/case-9704-v2-graph-rules` |
| База | Supabase, проект `zhdvfvrqgunjickiaoqi` (SQL editor: dashboard → SQL → New query) |
| Картинки (панорамы, превью, портреты, фото улик, карта) | Supabase Storage, публичный бакет `locations` (`…/storage/v1/object/public/locations/…`) |
| Озвучка | Supabase Storage, бакет `voice/<номер дела>/<персонаж>/<id>.mp3` |
| Правила оформления текстов и панорам | `CLAUDE.md` в репозитории (обязательны) |
| Стиль текстов | проект → `claude/style/sledstvie-veli.md` |
| Агенты сценария (канон → граф → тексты → проверка) | проект → `claude/agents/*.md` |
| Эксперты (общие на все дела) | проект → `claude/characters/experts-bible.md` |
| Эпоха (Алматы 1996) | проект → `claude/era/almaty-1996-autumn.md` |
| Схема базы целиком | `supabase/engine/000_schema.sql` |
| Шаблон сида нового дела | `supabase/engine/new_case_template.sql` |

Запуск у автора на Mac (копия `~/almaty-detective-mvp`), прод-режим:
```
cd ~/almaty-detective-mvp && pkill -f "next"; git pull && npm run build && npm start
```
Если `git pull` ругается на `cannot lock ref`: `rm -f .git/refs/remotes/origin/<ветка> && git fetch origin && git merge --no-edit origin/<ветка>`.
Устаревшая сборка (`missing required error components`): `rm -rf .next` и собрать заново.

SQL в Supabase из сессии Claude: открыть SQL editor во вкладке Chrome, загрузить файл из GitHub
(`fetch('https://raw.githubusercontent.com/svlas21/almaty-detective-mvp/<ветка>/supabase/<файл>')` →
`window.monaco.editor.getModels()[0].setValue(sql)`), нажать **Run** (кнопка справа вверху).
Миграции пишутся идемпотентно: повторный Run не ломает данные.

Стек: Next.js 14 (app router) + TypeScript, Supabase (Postgres + Storage), все игровые запросы —
серверные API-роуты с service role (`lib/supabaseAdmin.ts`). Без внешних UI-библиотек: стили в `app/globals.css`.

## 1. Что видит игрок (экран и меню)

`app/game/[sessionId]/page.tsx` — оболочка партии. Слева `components/Sidebar.tsx`:

| Вкладка | Компонент | Что делает |
|---|---|---|
| 🗺 Карта | `MapView.tsx` | карта города (`cases.map_image_url`), метки локаций по `map_pos_x/y` (проценты), закрытые места не видны; переезд = +20 игровых минут |
| 🕵 Подозреваемые | `SuspectsList.tsx` → `SuspectDetail.tsx` | все встреченные люди с фото; допрос только на месте (`lib/onSite.ts`); вкладки: протокол (вопросы `fixed_questions`) и «Предъявить улику» (реакции `reaction_rules`) |
| 🧪 Экспертиза | `ExpertsList.tsx` | эксперты (Сеитова, Абишев, Кан, Бейсенов) — доступны из любой локации |
| 🗂 Улики | папка «Вещественные доказательства» + `EvidenceForm.tsx` | улики как бланки (вещь/документ/показания/экспертиза), подписи (`public/signatures`), штампы (`Stamps.tsx`) |
| ⚖ Обвинение | `AccusationScreen.tsx` → `CaseResult.tsx` | организатор + доказательства → роли соучастников → финал, видео «Как всё было» (YouTube), приказ о звании с погонами, карточка «Поделиться», разбор |
| 📒 Ежедневник | `CaseJournal.tsx` | всё, что сделал игрок, по игровым дням и часам (`session_state.log`) |
| 📋 Памятка | `HelpGuide.tsx` | как играть |
| 🔊/🔇, 🔄 | Sidebar | звук вкл/выкл; «Начать заново» (видна, пока `NEXT_PUBLIC_DEV_TOOLS` ≠ `off`) |

Локация: превью → «Осмотреть» → панорама 360° (`PanoramaViewer.tsx`, Pannellum) → облако находок
(`EvidenceSearch.tsx`): улики, «есть, но не улика», «здесь такого нет» → вердикт осмотра (`SearchVerdict.tsx`).
Вводная — `IntroScreen.tsx` (персонаж с `is_case_subject=false` в стартовой локации).
Звонки и сцены начальства — `PhoneCallOverlay.tsx` (оверлей на затемнённом размытом фоне).

Тексты: только через `RichText` / `tp()` (неразрывные пробелы, тире, ремарки). Первый показ реплики
печатается машинкой (`TypedText.tsx`, звук `public/sfx/typewriter-keys.wav`), повторно — сразу.
Озвученные реплики — кнопка «Слушать» (`VoiceButton.tsx`), несколько записей подряд — плейлист.
Звуки — `lib/sfx.ts` (машинка, штамп, шорох, щелчок, звонок `public/sfx/phone-ring.mp3`).

## 2. Логика дела (всё в данных)

Граф «улика → реакция → улика/локация» целиком в базе. Код его только исполняет.

- **Улики** (`evidence`): осмотр (`location_id` + `generic_category`), автовыдача (`auto_grant` + `requires_any`
  = список наборов, хватит одного полного), выдача реакцией или вопросом протокола.
- **Реакции** (`characters.reaction_rules`, исполнитель `lib/graphRules.ts`):
  на улику отвечают все готовые основные правила; если основных нет — одно резервное (`fallback`)
  с наибольшим `requires`; `supersedes` вытесняет ранние тексты (их выдачи сохраняются);
  `group` + `repeat_text` — признание не повторяется. Нет правил вовсе → заглушка «Не понимаю, к чему вы клоните».
- **Вопросы протокола** (`fixed_questions`): `requires` прячет вопрос до нужных улик, `grants_evidence_id` выдаёт улику.
- **Локации** открываются любой улики из `unlock_evidence_ids` (пусто — открыта с начала).
- **Персонажи** появляются по `unlock_evidence_ids`; перемещаются (задержан → в управлении) по
  `relocations` в `lib/caseConfig.ts`.
- **Звонки/сцены** (`phone_calls`): условие `evidence:a,b` (все) или `any:a|b` (любая).
- **Финал** (`case_accusation`): обязательные улики организатора, роли соучастников
  (засчитывается, только если игрок показал этому человеку `required_reaction_evidence_id`), текст финала, разбор.
- **Счёт и звание** (`lib/caseResult.ts`): обвинение 40, соучастники 30, выезды 20 (эталон `refTrips`), улики 10.
  Звания: лейтенант / ст. лейтенант / капитан / майор / полковник (картинки `public/epaulettes/rank-1…5.webp`).
- **Время**: переезд +20 мин, осмотр/вопрос +5 (`lib/scoring.ts → TIME_COSTS`); дата партии = `start` дела + минуты.

## 3. Новое дело: по шагам

1. **Сценарий** — агентами проекта: `crime-architect` (канон) → `investigation-architect` (граф) →
   `content-writer` (тексты в стиле `sledstvie-veli`) → `logic-auditor` и `blind-detective` (проверка проходимости).
   Правила из `CLAUDE.md` (ритм улик, улики «из рук» вопросом протокола, три вида предметов в облаке осмотра) — обязательны.
2. **ID дела и сид**: скопировать `supabase/engine/new_case_template.sql` в `supabase/NNN_seed_case_<номер>.sql`,
   заполнить. Порядок вставки: cases → locations → characters → evidence → обманки → phone_calls → case_accusation → purchases.
   Эксперты — свои строки `characters` с `is_expert=true` в каждом деле (тексты по `experts-bible.md`).
3. **Запись в `lib/caseConfig.ts`** (ключ — `cases.id`): номер, название, ведомство, город, `start` (дата и час вводной),
   вопрос обвинения, эталон выездов, перемещения персонажей, `revealVideo` — id ролика YouTube «Как всё было»
   (показывается после финала, необязательно). Больше ничего в коде менять не нужно.
4. **Картинки**: карта города (одна на дело, можно общую), панорамы (Nano Banana 21:9 → `tools/pano_fix.py --horizon N`
   → `tools/pano_cyl.py`, значение для `pano_min_pitch`; широкий, но не сферический кадр — без растяжения, `pano_haov`),
   превью локаций (то же место, та же раскладка, без улик), портреты, фото улик. Залить в бакет `locations`, ссылки — в сид.
5. **Озвучка** (по желанию): `tools/voice/lines/<персонаж>.json` → агент `voice-checker` → оценка
   `node tools/voice/lumean.mjs estimate --character <имя>-v3 --lines <файл>` → (платно, с согласия автора)
   `generate` → `upload` (пишет `audio_url` в базу). Голоса — `claude/style/voice-cast-*.md`.
6. **Проверка**: собрать локальную копию базы из миграций и прогнать симулятор проходимости (все улики достижимы,
   финал открывается, обязательные шаги не обходятся). Затем пройти дело в игре на новой партии (🔄).
7. **Тестовая покупка** (`purchases`, `status='paid'`) → партия создаётся на главной странице.

## 4. Что пока завязано на дело 9704 (знать при новом деле)

- Казахская шапка приказа в `CaseResult.tsx` («Алматы қаласы…») — общая для Алматы; другой город — поправить.
- В `app/api/games/[sessionId]/state/route.ts` остались старые условия по именам («Квартира Сартакова»,
  «Валентина Сартакова», ключ звонка `all_experts_interviewed`). В деле 9704 они не срабатывают; новые дела
  должны пользоваться только `unlock_evidence_ids` и `evidence:` / `any:` условиями.
- Протокол осмотра подписывает эксперт, найденный по имени «Сеитова» (`page.tsx`) — эксперты общие для всех дел.
- Сюжетные ID (перемещения Фархада и Олжаса) — только в `lib/caseConfig.ts`.
