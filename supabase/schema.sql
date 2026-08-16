-- ============================================================
-- ZKB EduGames — Full database schema
-- ============================================================
-- รันไฟล์นี้ทั้งหมดในโปรเจกต์ Supabase ของตัวเอง (SQL Editor หรือ supabase db push)
-- เพื่อสร้างตาราง, RLS policies, functions, views, และ storage buckets ให้ครบ
-- ก่อนใช้งานเว็บไซต์/แอดมินของโปรเจกต์นี้
--
-- หลังรันไฟล์นี้แล้ว ให้สร้างบัญชีแอดมินคนแรกด้วยตัวเอง:
--   1) สมัครบัญชีผ่านหน้า Supabase Auth (Authentication > Users > Add user) หรือผ่านฟอร์ม signup ถ้ามี
--   2) รัน SQL นี้ (แทน <YOUR_USER_ID> ด้วย UUID ของผู้ใช้ที่สร้าง):
--        insert into public.admin_profiles (id, full_name, role) values ('<YOUR_USER_ID>', 'ชื่อผู้ดูแล', 'admin');
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Tables
-- ------------------------------------------------------------

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_en text,
  slug text not null unique,
  icon text,
  color text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.grade_levels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.admin_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  subject_id uuid references public.subjects(id) on delete set null,
  description text,
  teacher_guide text,
  learning_objectives text[] not null default '{}',
  instructions text,
  players text,
  estimated_time_minutes integer,
  game_url text,
  thumbnail_url text,
  ar_type text,
  marker_info jsonb,
  status text not null default 'draft' check (status = any (array['draft','published','coming_soon'])),
  is_featured boolean not null default false,
  version text not null default '1.0.0',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.game_grade_levels (
  game_id uuid not null references public.games(id) on delete cascade,
  grade_level_id uuid not null references public.grade_levels(id) on delete cascade,
  primary key (game_id, grade_level_id)
);

create table public.supporters (
  id uuid primary key default gen_random_uuid(),
  name text,
  amount numeric,
  slip_url text,
  suggestion text,
  allow_public_name boolean not null default false,
  verification_status text not null default 'pending' check (verification_status = any (array['pending','verified','rejected'])),
  created_at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  name text,
  school text,
  subject_id uuid references public.subjects(id) on delete set null,
  grade_level_id uuid references public.grade_levels(id) on delete set null,
  want text,
  detail text,
  contact text,
  status text not null default 'new' check (status = any (array['new','considering','planned','in_progress','completed'])),
  created_at timestamptz not null default now()
);

create table public.game_play_logs (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references public.games(id) on delete cascade,
  played_at timestamptz not null default now(),
  session_meta jsonb not null default '{}'
);

create table public.tts_cache (
  id uuid primary key default gen_random_uuid(),
  text_hash text not null unique,
  text text not null,
  voice_name text not null,
  audio_path text not null,
  created_at timestamptz not null default now()
);

create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.site_visits (
  id uuid primary key default gen_random_uuid(),
  visited_at timestamptz not null default now(),
  path text,
  session_meta jsonb not null default '{}'
);

-- ------------------------------------------------------------
-- Row Level Security — enable on every table
-- ------------------------------------------------------------

alter table public.subjects enable row level security;
alter table public.grade_levels enable row level security;
alter table public.admin_profiles enable row level security;
alter table public.games enable row level security;
alter table public.game_grade_levels enable row level security;
alter table public.supporters enable row level security;
alter table public.feedback enable row level security;
alter table public.game_play_logs enable row level security;
alter table public.tts_cache enable row level security;
alter table public.platform_settings enable row level security;
alter table public.site_visits enable row level security;

-- ------------------------------------------------------------
-- Helper functions
-- ------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from admin_profiles where id = auth.uid()
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- Triggers
-- ------------------------------------------------------------

create trigger games_set_updated_at
  before update on public.games
  for each row execute function public.set_updated_at();

create trigger platform_settings_set_updated_at
  before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- RLS Policies
-- ------------------------------------------------------------

-- admin_profiles: แอดมินอ่าน/แก้ไขเฉพาะแถวของตัวเอง (สร้างแถวแรกด้วย SQL ตรงๆ ตามคำแนะนำด้านบน)
create policy admin_profiles_select_own on public.admin_profiles
  for select using (id = auth.uid());
create policy admin_profiles_update_own on public.admin_profiles
  for update using (id = auth.uid());

-- subjects: อ่านได้ทุกคน, แก้ไขได้เฉพาะแอดมิน
create policy subjects_public_read on public.subjects
  for select using (true);
create policy subjects_admin_write on public.subjects
  for all using (is_admin()) with check (is_admin());

-- grade_levels: อ่านได้ทุกคน, แก้ไขได้เฉพาะแอดมิน
create policy grade_levels_public_read on public.grade_levels
  for select using (true);
create policy grade_levels_admin_write on public.grade_levels
  for all using (is_admin()) with check (is_admin());

-- games: สาธารณะเห็นเฉพาะ published/coming_soon, แอดมินเห็น/แก้ไขได้ทุกสถานะ
create policy games_public_read_published on public.games
  for select using (status = any (array['published','coming_soon']) or is_admin());
create policy games_admin_insert on public.games
  for insert with check (is_admin());
create policy games_admin_update on public.games
  for update using (is_admin()) with check (is_admin());
create policy games_admin_delete on public.games
  for delete using (is_admin());

-- game_grade_levels: อ่านได้ทุกคน, แก้ไขได้เฉพาะแอดมิน
create policy game_grade_levels_public_read on public.game_grade_levels
  for select using (true);
create policy game_grade_levels_admin_write on public.game_grade_levels
  for all using (is_admin()) with check (is_admin());

-- supporters: ใครก็ส่งฟอร์มได้ (insert), อ่าน/แก้ไข/ลบเฉพาะแอดมิน
create policy supporters_public_insert on public.supporters
  for insert with check (true);
create policy supporters_admin_read on public.supporters
  for select using (is_admin());
create policy supporters_admin_update on public.supporters
  for update using (is_admin()) with check (is_admin());
create policy supporters_admin_delete on public.supporters
  for delete using (is_admin());

-- feedback: ใครก็ส่งฟอร์มได้ (insert), อ่าน/แก้ไข/ลบเฉพาะแอดมิน
create policy feedback_public_insert on public.feedback
  for insert with check (true);
create policy feedback_admin_read on public.feedback
  for select using (is_admin());
create policy feedback_admin_update on public.feedback
  for update using (is_admin()) with check (is_admin());
create policy feedback_admin_delete on public.feedback
  for delete using (is_admin());

-- game_play_logs: ใครก็บันทึกได้ (insert), อ่านได้เฉพาะแอดมิน (สาธารณะดูผ่าน view นับจำนวนแทน)
create policy game_play_logs_public_insert on public.game_play_logs
  for insert with check (true);
create policy game_play_logs_admin_read on public.game_play_logs
  for select using (is_admin());

-- tts_cache: ไม่มี policy สาธารณะโดยตั้งใจ — เข้าถึงได้เฉพาะผ่าน service role key
-- ภายใน Edge Function "tts" เท่านั้น (RLS เปิดอยู่แต่ปิดกั้นทุกคำขอจากฝั่ง client)

-- platform_settings: อ่านได้ทุกคน, แก้ไขได้เฉพาะแอดมิน
create policy platform_settings_public_read on public.platform_settings
  for select using (true);
create policy platform_settings_admin_write on public.platform_settings
  for all using (is_admin()) with check (is_admin());

-- site_visits: ใครก็บันทึกได้ (insert), อ่านได้เฉพาะแอดมิน (สาธารณะดูผ่าน view นับจำนวนแทน)
create policy site_visits_public_insert on public.site_visits
  for insert with check (true);
create policy site_visits_admin_read on public.site_visits
  for select using (is_admin());

-- ------------------------------------------------------------
-- Public aggregate views — ให้หน้าเว็บสาธารณะเห็นข้อมูลสรุปแบบจำกัด
-- โดยไม่ต้องเปิด RLS ให้เข้าถึงตารางจริงตรงๆ
-- (security_invoker=off เป็นทางเลือกที่ตั้งใจ — Supabase linter จะเตือนเป็น
-- "security_definer_view" แต่ยอมรับความเสี่ยงนี้เพราะ view ให้ข้อมูลแบบรวม/จำกัดคอลัมน์เท่านั้น)
-- ------------------------------------------------------------

create view public.public_supporters
with (security_invoker = off) as
select name, created_at
from public.supporters
where verification_status = 'verified' and allow_public_name = true
order by created_at desc;

create view public.public_visit_count
with (security_invoker = off) as
select count(*)::integer as total_visits
from public.site_visits;

create view public.public_game_play_counts
with (security_invoker = off) as
select game_id, count(*)::integer as play_count
from public.game_play_logs
group by game_id;

grant select on public.public_supporters to anon, authenticated;
grant select on public.public_visit_count to anon, authenticated;
grant select on public.public_game_play_counts to anon, authenticated;

-- ------------------------------------------------------------
-- Storage buckets
-- ------------------------------------------------------------

insert into storage.buckets (id, name, public)
values
  ('tts-audio', 'tts-audio', true),
  ('game-thumbnails', 'game-thumbnails', true),
  ('subject-icons', 'subject-icons', true),
  ('support-slips', 'support-slips', false),
  ('site-assets', 'site-assets', true)
on conflict (id) do nothing;

-- storage.objects policies — insert/update/delete จำกัดเฉพาะแอดมิน แยกตาม bucket
-- (bucket ที่เป็น public=true อ่านได้อยู่แล้วผ่าน public URL โดยไม่ต้องมี SELECT policy)

create policy game_thumbnails_admin_insert on storage.objects
  for insert with check (bucket_id = 'game-thumbnails' and is_admin());
create policy game_thumbnails_admin_update on storage.objects
  for update using (bucket_id = 'game-thumbnails' and is_admin());
create policy game_thumbnails_admin_delete on storage.objects
  for delete using (bucket_id = 'game-thumbnails' and is_admin());

create policy subject_icons_admin_insert on storage.objects
  for insert with check (bucket_id = 'subject-icons' and is_admin());
create policy subject_icons_admin_update on storage.objects
  for update using (bucket_id = 'subject-icons' and is_admin());
create policy subject_icons_admin_delete on storage.objects
  for delete using (bucket_id = 'subject-icons' and is_admin());

create policy site_assets_admin_insert on storage.objects
  for insert with check (bucket_id = 'site-assets' and is_admin());
create policy site_assets_admin_update on storage.objects
  for update using (bucket_id = 'site-assets' and is_admin());
create policy site_assets_admin_delete on storage.objects
  for delete using (bucket_id = 'site-assets' and is_admin());

-- support-slips เป็น private bucket — ใครก็อัปโหลดสลิปได้ (insert) แต่อ่าน/แก้ไข/ลบได้เฉพาะแอดมิน
-- (แอดมินดูสลิปผ่าน signed URL ที่สร้างจากหน้า Supporters ในแอดมิน)
create policy support_slips_public_insert on storage.objects
  for insert with check (bucket_id = 'support-slips');
create policy support_slips_admin_select on storage.objects
  for select using (bucket_id = 'support-slips' and is_admin());
create policy support_slips_admin_delete on storage.objects
  for delete using (bucket_id = 'support-slips' and is_admin());

-- ------------------------------------------------------------
-- Default settings row — ค่าเริ่มต้นของแพลตฟอร์ม
-- ------------------------------------------------------------

insert into public.platform_settings (key, value)
values ('feedback_enabled', 'true'::jsonb)
on conflict (key) do nothing;
