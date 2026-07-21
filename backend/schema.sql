-- MeetAlert AI — Supabase (PostgreSQL) schema.
-- Run this in the Supabase project's SQL Editor once, top to bottom.

create extension if not exists "pgcrypto"; -- gives us gen_random_uuid()

-- ─────────────────────────────────────────────────────────────────────────
-- users: teachers who log into the dashboard, and (optionally) students who
-- log in rather than joining anonymously. Not required for a student to
-- participate — participants.user_id is nullable (see below).
-- ─────────────────────────────────────────────────────────────────────────
create table users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text unique not null,
  role text not null check (role in ('teacher', 'student')),
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────
-- meetings: one row per Google Meet call being monitored. meet_code is the
-- xxx-xxxx-xxx segment of the Meet URL. teacher_id is nullable because the
-- extension can create a meeting row before any teacher has claimed it on
-- the dashboard.
-- ─────────────────────────────────────────────────────────────────────────
create table meetings (
  id uuid primary key default gen_random_uuid(),
  meet_code text not null,
  title text,
  teacher_id uuid references users(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create index meetings_meet_code_idx on meetings (meet_code);

-- ─────────────────────────────────────────────────────────────────────────
-- participants: one row per person, per meeting (a join-table with its own
-- per-session state). display_name is the fallback identity when there's
-- no logged-in user_id — the extension currently always uses this path.
-- attention_status is what the dashboard's live participant list reads.
-- ─────────────────────────────────────────────────────────────────────────
create table participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  user_id uuid references users(id) on delete set null,
  display_name text not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  attention_status text not null default 'attentive'
    check (attention_status in ('attentive', 'drowsy', 'away'))
);

create index participants_meeting_id_idx on participants (meeting_id);

-- ─────────────────────────────────────────────────────────────────────────
-- drowsiness_events: every alarm the extension raises, one row each. This is
-- the append-only log functional requirement #17 asks for; reports (below)
-- are aggregates computed from this table.
-- ─────────────────────────────────────────────────────────────────────────
create table drowsiness_events (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  event_type text not null
    check (event_type in ('prolonged_closure', 'frequent_blinking', 'yawning', 'head_nodding', 'combined_alarm')),
  score numeric not null,
  escalated boolean not null default false, -- true once it was pushed prominently to the teacher dashboard
  detected_at timestamptz not null default now()
);

create index drowsiness_events_meeting_id_idx on drowsiness_events (meeting_id);
create index drowsiness_events_participant_id_idx on drowsiness_events (participant_id);

-- ─────────────────────────────────────────────────────────────────────────
-- reports: one row per participant per meeting, generated after the meeting
-- ends (Phase 10). Aggregated here instead of computed live on every
-- dashboard load, so historical reports stay stable and cheap to read.
-- ─────────────────────────────────────────────────────────────────────────
create table reports (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  total_events integer not null default 0,
  total_alarms integer not null default 0,
  average_score numeric,
  attentiveness_percentage numeric,
  generated_at timestamptz not null default now()
);

create index reports_meeting_id_idx on reports (meeting_id);

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security
--
-- The extension has no login of its own — every request it makes uses the
-- public "anon" key. So `anon` needs INSERT (to create sessions/events) and
-- SELECT (Supabase's PostgREST returns the inserted row, which itself
-- requires SELECT privilege) on the tables it writes to, plus UPDATE on
-- participants for setting left_at.
--
-- This is intentionally permissive for a capstone MVP — anon can read rows
-- it didn't create too, since there is no per-participant credential to
-- scope a policy to. Upgrading to Supabase Auth for students (the "role"
-- column already supports it) would let these policies be tightened to
-- `using (auth.uid() = user_id)` instead of `using (true)`.
-- ─────────────────────────────────────────────────────────────────────────

alter table users enable row level security;
alter table meetings enable row level security;
alter table participants enable row level security;
alter table drowsiness_events enable row level security;
alter table reports enable row level security;

-- meetings & participants & drowsiness_events: anon (the extension) can
-- freely insert/select/update; authenticated (the teacher dashboard) can too.
create policy "anon and authenticated can read meetings" on meetings
  for select using (true);
create policy "anon and authenticated can insert meetings" on meetings
  for insert with check (true);
create policy "authenticated can update meetings" on meetings
  for update using (auth.role() = 'authenticated');

create policy "anon and authenticated can read participants" on participants
  for select using (true);
create policy "anon and authenticated can insert participants" on participants
  for insert with check (true);
create policy "anon and authenticated can update participants" on participants
  for update using (true);

create policy "anon and authenticated can read events" on drowsiness_events
  for select using (true);
create policy "anon and authenticated can insert events" on drowsiness_events
  for insert with check (true);

-- reports: written by the dashboard (Phase 10's "generate report" action), never
-- by the extension. The dashboard has no login of its own yet either (see the
-- note above), so this stays as permissive as the other tables for now.
create policy "anon and authenticated can read reports" on reports
  for select using (true);
create policy "anon and authenticated can insert reports" on reports
  for insert with check (true);
create policy "anon and authenticated can delete reports" on reports
  for delete using (true);

-- users: reserved for when Supabase Auth is added for teacher login.
create policy "authenticated can read users" on users
  for select using (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────────────────────────────────
-- Realtime: let the dashboard subscribe to live changes on these tables
-- (Phase 9). Supabase Realtime only streams tables added to this publication.
-- ─────────────────────────────────────────────────────────────────────────
alter publication supabase_realtime add table meetings, participants, drowsiness_events;
