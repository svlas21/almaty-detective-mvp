-- Схема движка «Детектив Алматы» целиком (состояние после миграций 002–070).
-- Для НОВОГО проекта Supabase: выполнить этот файл один раз, затем сид дела.
-- Существующую базу им не трогать: там всё уже есть.


CREATE TABLE public.accusation_questions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid NOT NULL,
    question_text text NOT NULL,
    required_evidence_ids uuid[] NOT NULL,
    order_index integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.case_accusation (
    case_id uuid NOT NULL,
    required_evidence_ids uuid[],
    organizer_options jsonb,
    correct_organizer_character_id uuid,
    accomplices jsonb,
    ending_text text,
    debrief jsonb
);

CREATE TABLE public.case_decoy_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid,
    label text,
    location_id uuid,
    found_text text
);

CREATE TABLE public.cases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    price integer NOT NULL,
    intro_text text NOT NULL,
    start_location_id uuid,
    is_published boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    map_image_url text
);

CREATE TABLE public.characters (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid NOT NULL,
    location_id uuid,
    name text NOT NULL,
    portrait_url text,
    is_expert boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    role text,
    intro_text text,
    fixed_questions jsonb DEFAULT '[]'::jsonb NOT NULL,
    reactions jsonb DEFAULT '{}'::jsonb NOT NULL,
    confession_text text,
    confession_requires_evidence uuid[],
    is_suspect boolean DEFAULT true NOT NULL,
    is_case_subject boolean DEFAULT true NOT NULL,
    topic_answers jsonb DEFAULT '{}'::jsonb NOT NULL,
    reaction_rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    unlock_evidence_ids uuid[],
    specialization text,
    fallback_lines jsonb,
    intro_audio_url text,
    mentions uuid[],
    generic_audio jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE public.dialogue_responses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    topic_id uuid NOT NULL,
    response_text text NOT NULL,
    reveals jsonb DEFAULT '{"evidence": [], "locations": [], "characters": []}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.dialogue_topics (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    character_id uuid NOT NULL,
    topic_type text NOT NULL,
    topic_ref_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT dialogue_topics_topic_type_check CHECK ((topic_type = ANY (ARRAY['evidence'::text, 'character'::text])))
);

CREATE TABLE public.evidence (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid NOT NULL,
    name text NOT NULL,
    image_url text,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    requires_any jsonb,
    auto_grant boolean DEFAULT false NOT NULL,
    location_id uuid,
    is_relevant boolean DEFAULT true,
    generic_category text,
    granted_by_character_id uuid,
    reject_text text,
    kind text
);

CREATE TABLE public.game_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    purchase_id uuid NOT NULL,
    current_location_id uuid,
    elapsed_minutes integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'in_progress'::text NOT NULL,
    score integer,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT game_sessions_status_check CHECK ((status = ANY (ARRAY['in_progress'::text, 'finished'::text])))
);

CREATE TABLE public.locations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid NOT NULL,
    name text NOT NULL,
    image_url text,
    reveal_trigger_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unlock_evidence_ids uuid[],
    preview_image_url text,
    short_description text,
    map_pos_x real,
    map_pos_y real,
    is_searchable boolean DEFAULT true,
    pano_min_pitch real,
    pano_haov real,
    search_note text,
    pano_yaw real,
    pano_pitch real
);

CREATE TABLE public.phone_calls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid NOT NULL,
    caller_character_id uuid,
    caller_role text,
    order_index integer DEFAULT 0 NOT NULL,
    unlock_condition_key text NOT NULL,
    dialogue_text text NOT NULL,
    unlocks_location_id uuid,
    grants_evidence_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    caller_name text,
    style text DEFAULT 'mobile'::text NOT NULL,
    audio_url text
);

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    email text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.purchases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    case_id uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    amount integer NOT NULL,
    payment_provider_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    paid_at timestamp with time zone,
    CONSTRAINT purchases_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'refunded'::text])))
);

CREATE TABLE public.session_state (
    session_id uuid NOT NULL,
    discovered_locations uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    discovered_characters uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    discovered_evidence uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    collected_evidence uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    viewed_characters uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    viewed_reactions text[] DEFAULT '{}'::text[] NOT NULL,
    viewed_calls uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    viewed_questions text[] DEFAULT '{}'::text[] NOT NULL,
    log jsonb DEFAULT '[]'::jsonb
);

CREATE TABLE public.topics (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    case_id uuid NOT NULL,
    key text NOT NULL,
    label text NOT NULL,
    unlock_evidence_id uuid,
    expert_redirect_name text,
    order_index integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unlock_character_id uuid,
    unlock_location_id uuid,
    unlock_reaction_character_id uuid,
    unlock_reaction_evidence_id uuid,
    subject_character_id uuid,
    unlock_question_character_id uuid,
    unlock_question_index integer
);

ALTER TABLE ONLY public.accusation_questions
    ADD CONSTRAINT accusation_questions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.case_accusation
    ADD CONSTRAINT case_accusation_pkey PRIMARY KEY (case_id);

ALTER TABLE ONLY public.case_decoy_categories
    ADD CONSTRAINT case_decoy_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT cases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.dialogue_responses
    ADD CONSTRAINT dialogue_responses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.dialogue_topics
    ADD CONSTRAINT dialogue_topics_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT evidence_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.game_sessions
    ADD CONSTRAINT game_sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.phone_calls
    ADD CONSTRAINT phone_calls_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.session_state
    ADD CONSTRAINT session_state_pkey PRIMARY KEY (session_id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_pkey PRIMARY KEY (id);

CREATE INDEX idx_characters_case ON public.characters USING btree (case_id);

CREATE INDEX idx_dialogue_responses_topic ON public.dialogue_responses USING btree (topic_id);

CREATE INDEX idx_dialogue_topics_character ON public.dialogue_topics USING btree (character_id);

CREATE INDEX idx_evidence_case ON public.evidence USING btree (case_id);

CREATE INDEX idx_game_sessions_purchase ON public.game_sessions USING btree (purchase_id);

CREATE INDEX idx_locations_case ON public.locations USING btree (case_id);

CREATE INDEX idx_purchases_user ON public.purchases USING btree (user_id);

ALTER TABLE ONLY public.accusation_questions
    ADD CONSTRAINT accusation_questions_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.characters
    ADD CONSTRAINT characters_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id);

ALTER TABLE ONLY public.dialogue_responses
    ADD CONSTRAINT dialogue_responses_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES public.dialogue_topics(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.dialogue_topics
    ADD CONSTRAINT dialogue_topics_character_id_fkey FOREIGN KEY (character_id) REFERENCES public.characters(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT evidence_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT fk_cases_start_location FOREIGN KEY (start_location_id) REFERENCES public.locations(id);

ALTER TABLE ONLY public.game_sessions
    ADD CONSTRAINT game_sessions_current_location_id_fkey FOREIGN KEY (current_location_id) REFERENCES public.locations(id);

ALTER TABLE ONLY public.game_sessions
    ADD CONSTRAINT game_sessions_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES public.purchases(id);

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.phone_calls
    ADD CONSTRAINT phone_calls_caller_character_id_fkey FOREIGN KEY (caller_character_id) REFERENCES public.characters(id);

ALTER TABLE ONLY public.phone_calls
    ADD CONSTRAINT phone_calls_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.phone_calls
    ADD CONSTRAINT phone_calls_grants_evidence_id_fkey FOREIGN KEY (grants_evidence_id) REFERENCES public.evidence(id);

ALTER TABLE ONLY public.phone_calls
    ADD CONSTRAINT phone_calls_unlocks_location_id_fkey FOREIGN KEY (unlocks_location_id) REFERENCES public.locations(id);

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id);

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.session_state
    ADD CONSTRAINT session_state_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.game_sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_subject_character_id_fkey FOREIGN KEY (subject_character_id) REFERENCES public.characters(id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_unlock_character_id_fkey FOREIGN KEY (unlock_character_id) REFERENCES public.characters(id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_unlock_evidence_id_fkey FOREIGN KEY (unlock_evidence_id) REFERENCES public.evidence(id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_unlock_location_id_fkey FOREIGN KEY (unlock_location_id) REFERENCES public.locations(id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_unlock_question_character_id_fkey FOREIGN KEY (unlock_question_character_id) REFERENCES public.characters(id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_unlock_reaction_character_id_fkey FOREIGN KEY (unlock_reaction_character_id) REFERENCES public.characters(id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_unlock_reaction_evidence_id_fkey FOREIGN KEY (unlock_reaction_evidence_id) REFERENCES public.evidence(id);

ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.session_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see own purchases" ON public.purchases FOR SELECT USING ((auth.uid() = user_id));

CREATE POLICY "users see own session state" ON public.session_state FOR SELECT USING ((session_id IN ( SELECT gs.id
   FROM (public.game_sessions gs
     JOIN public.purchases p ON ((p.id = gs.purchase_id)))
  WHERE (p.user_id = auth.uid()))));

CREATE POLICY "users see own sessions" ON public.game_sessions FOR SELECT USING ((purchase_id IN ( SELECT purchases.id
   FROM public.purchases
  WHERE (purchases.user_id = auth.uid()))));

