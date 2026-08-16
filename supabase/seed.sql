-- ============================================================
-- ZKB EduGames — Seed data (ข้อมูลตั้งต้น)
-- ============================================================
-- รันไฟล์นี้ "หลังจาก" รัน schema.sql เสร็จแล้ว เพื่อใส่รายวิชา ระดับชั้น และรายการเกม
-- ที่ตรงกับไฟล์เกมในโฟลเดอร์ site/ ให้อัตโนมัติ — จะได้ไม่ต้องมานั่งพิมพ์เองทีละอันในหน้าแอดมิน
--
-- รันซ้ำได้ปลอดภัย (ใช้ on conflict do nothing) ไม่ทำให้ข้อมูลเดิมหาย
--
-- หมายเหตุ:
--   * ไอคอนรายวิชาใช้อีโมจิเป็นค่าเริ่มต้น — อัปโหลดรูปแทนได้ทีหลังผ่านหน้าแอดมิน > Subjects
--   * เกมยังไม่มีรูป thumbnail — อัปโหลดเองได้ผ่านหน้าแอดมิน > Games
--   * เกมที่ status = 'coming_soon' คือเกมที่ยังไม่ได้พัฒนา (ไม่มีไฟล์ในโฟลเดอร์ site/)
--     จะขึ้นการ์ดบนเว็บพร้อมป้าย "กำลังพัฒนา" กดเล่นไม่ได้ — ลบทิ้งได้ถ้าไม่ต้องการ
-- ============================================================

-- ------------------------------------------------------------
-- ระดับชั้น
-- ------------------------------------------------------------
insert into public.grade_levels (name, slug, sort_order) values
  ('ป.1', 'p1', 1),
  ('ป.2', 'p2', 2),
  ('ป.3', 'p3', 3),
  ('ป.4', 'p4', 4),
  ('ป.5', 'p5', 5),
  ('ป.6', 'p6', 6)
on conflict (slug) do nothing;

-- ------------------------------------------------------------
-- รายวิชา (ตาม 8 กลุ่มสาระของหลักสูตรไทย + วิทยาการคำนวณ)
-- ------------------------------------------------------------
insert into public.subjects (name, name_en, slug, icon, color, sort_order) values
  ('ภาษาไทย',         'Thai',             'thai',     '📕', '#e0a84f', 1),
  ('คณิตศาสตร์',       'Mathematics',      'math',     '🔢', '#4f8fe0', 2),
  ('วิทยาศาสตร์',      'Science',          'science',  '🔬', '#3faf6e', 3),
  ('ภาษาอังกฤษ',      'English',          'english',  '🔤', '#7c6fe0', 4),
  ('สังคมศึกษา',       'Social Studies',   'social',   '🌏', '#c97a3d', 5),
  ('สุขศึกษา',         'Health Education', 'health',   '🏃', '#e0566b', 6),
  ('ศิลปะ',           'Arts',             'arts',     '🎨', '#d97ecf', 7),
  ('การงานอาชีพ',     'Careers',          'careers',  '🛠️', '#7a4a00', 8),
  ('วิทยาการคำนวณ',   'Computing Science', 'computer', '💻', '#0056d6', 9)
on conflict (slug) do nothing;

-- ------------------------------------------------------------
-- เกม — เกมที่ status='published' คือเกมที่มีไฟล์จริงอยู่ในโฟลเดอร์ site/ เล่นได้เลย
-- (game_url อ้างถึงชื่อไฟล์ HTML ในโฟลเดอร์ site/ แบบ relative)
-- ------------------------------------------------------------
insert into public.games (title, slug, subject_id, description, game_url, ar_type, status)
select v.title, v.slug, s.id, v.description, v.game_url, v.ar_type, v.status
from (values
  -- ภาษาไทย
  ('จับคู่พยัญชนะไทย AR', 'thai-consonant-match', 'thai',
   'ฟังเสียงพยัญชนะ ก-ฮ แล้วยื่นมือไปโซนคำตอบที่ตรงกัน · มีโหมดฟังชื่อจับคู่ หาคำขึ้นต้น และแยกอักษร 3 หมู่',
   'thai-consonant-match-ar.html', 'Match / Sound', 'published'),
  ('เรียงประโยคง่าย ๆ', 'simple-sentence-arrange', 'thai',
   'เรียงคำให้เป็นประโยคที่ถูกต้อง ฝึกการเรียงประโยคและเล่าเรื่อง',
   null, 'Sequence', 'coming_soon'),

  -- คณิตศาสตร์
  ('บวก-ลบ กำฟองคำตอบ AR', 'math-bubble-pop', 'math',
   'เห็นโจทย์บวก-ลบ แล้วกำมือจับฟองตัวเลขคำตอบ · เลือกระดับง่าย กลาง ยาก ได้ · เล่นเดี่ยวหรือแข่งเป็นทีมได้',
   'math-bubble-pop-ar.html', 'Match', 'published'),
  ('จับคู่รูปเรขาคณิต', 'geometry-shape-match', 'math',
   'จับคู่ชื่อกับรูปทรง หรือแยกรูปตามลักษณะ ฝึกการสังเกตและจำแนก',
   null, 'Match / Sort', 'coming_soon'),

  -- วิทยาศาสตร์
  ('แยกสิ่งมีชีวิต–ไม่มีชีวิต AR', 'living-nonliving-sort', 'science',
   'เห็นสิ่งของ แล้วยื่นมือไปโซนที่ถูกต้อง · มีโหมดมีชีวิต/ไม่มีชีวิต สัตว์/พืช และธรรมชาติ/มนุษย์สร้าง',
   'science-living-sort-ar.html', 'Sort', 'published'),
  ('จับคู่ส่วนของพืช/ร่างกาย', 'plant-body-part-match', 'science',
   'เห็นภาพส่วนต่าง ๆ แล้วเลือกชื่อที่ตรง ฝึกรู้จักส่วนของพืช สัตว์ และร่างกาย',
   null, 'Match', 'coming_soon'),

  -- ภาษาอังกฤษ
  ('Alphabet Body Pop AR', 'alphabet-body-pop', 'english',
   'ฟังเสียงตัวอักษร A–Z แล้วกำมือจับฟองคำตอบ · มีโหมด Picture Match และ Letter Rain ในตัว · เล่นเดี่ยวหรือแข่งเป็นทีมได้',
   'alphabet-body-pop-ar.html', 'Match / Sound', 'published'),
  ('Spelling Dash AR', 'spelling-dash', 'english',
   'ยื่นสองมือยกกล่องตัวอักษรมาเรียงเป็นคำศัพท์ ตามภาพและเสียงที่ได้ยิน · เล่นเดี่ยวหรือแข่งเป็นทีมได้',
   'spelling-dash-ar.html', 'Build', 'published'),
  ('Phonics Sound Zone AR', 'phonics-sound-zone', 'english',
   'ฟังเสียงคำศัพท์ แล้วยื่นมือไปโซนคำตอบที่เสียงตรงกัน · มีโหมดจับคู่เสียงต้นคำและคำคล้องจอง',
   'phonics-sound-zone-ar.html', 'Match / Sound', 'published'),
  ('Sentence Builder AR', 'sentence-builder', 'english',
   'ฟังประโยคภาษาอังกฤษ แล้วจีบนิ้วหยิบกล่องคำมาเรียงให้เป็นประโยคที่ถูกต้อง · เล่นเดี่ยวหรือแข่งเป็นทีมได้',
   'sentence-builder-ar.html', 'Build / Sequence', 'published'),
  ('Word–Picture Match', 'word-picture-match', 'english',
   'เห็นภาพหรือได้ยินคำ แล้วเลือกคำศัพท์ที่ตรง (สัตว์ สี ครอบครัว ของใช้ในโรงเรียน)',
   null, 'Match', 'coming_soon'),

  -- วิทยาการคำนวณ
  ('เรียงลำดับขั้นตอน AR', 'algorithm-sequence', 'computer',
   'จีบนิ้วหยิบการ์ดขั้นตอน แล้วเรียงลำดับให้ถูกต้อง · ฝึกคิดเป็นขั้นตอน (อัลกอริทึม) · เล่นเดี่ยวหรือแข่งเป็นทีมได้',
   'algorithm-sequence-ar.html', 'Sequence', 'published'),
  ('ใช้อุปกรณ์อย่างปลอดภัย', 'safe-device-use', 'computer',
   'เลือกวิธีใช้อุปกรณ์ดิจิทัลอย่างถูกต้องและปลอดภัย',
   null, 'Match', 'coming_soon')
) as v(title, slug, subject_slug, description, game_url, ar_type, status)
join public.subjects s on s.slug = v.subject_slug
on conflict (slug) do nothing;

-- ------------------------------------------------------------
-- ผูกเกมทั้งหมดเข้ากับระดับชั้น ป.1–ป.3 (กลุ่มเป้าหมายหลักของเกมชุดนี้)
-- ------------------------------------------------------------
insert into public.game_grade_levels (game_id, grade_level_id)
select g.id, gl.id
from public.games g
cross join public.grade_levels gl
where gl.slug in ('p1', 'p2', 'p3')
on conflict do nothing;
