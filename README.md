# ZKB EduGames

เกมการเรียนรู้ AR ผ่านกล้อง สำหรับนักเรียนชั้นประถมต้น — เล่นโดยใช้การเคลื่อนไหวร่างกาย/มือ
หน้ากล้องแทนการกดปุ่ม ไม่ต้องติดตั้งแอป เปิดผ่านเบราว์เซอร์ได้เลย

พัฒนาด้วย HTML/JS ล้วน (ไม่มีขั้นตอน build) ใช้ [MediaPipe](https://developers.google.com/mediapipe)
สำหรับตรวจจับมือ/ท่าทาง และ [Supabase](https://supabase.com) เป็นแบ็กเอนด์ (ฐานข้อมูล + Auth +
Storage + Edge Functions) พร้อมระบบแอดมิน (CMS) สำหรับจัดการรายวิชา/เกม/สถิติ

ดูรายละเอียดดีไซน์และแนวทางการเขียนโค้ดของโปรเจกต์ได้ที่ [DESIGN-GUIDE.md](DESIGN-GUIDE.md)

## โครงสร้างโปรเจกต์

```
site/                  เว็บไซต์ทั้งหมด (static — เอาโฟลเดอร์นี้อัปขึ้น Netlify หรือโฮสต์ static ใดก็ได้)
  index.html            หน้าแรกสาธารณะ (รายวิชา/เกม/ฟอร์มสนับสนุน/แจ้งความต้องการ)
  admin/                ระบบแอดมิน (CMS) — ต้องล็อกอินด้วยบัญชี Supabase Auth ที่มีสิทธิ์แอดมิน
  *.html                ไฟล์เกม AR แต่ละเกม (เปิดเดี่ยวๆ ได้ ไม่พึ่งเฟรมเวิร์ก)
  config.js             ตั้งค่าชื่อแพลตฟอร์ม + QR PromptPay (ไม่เกี่ยวกับฐานข้อมูล)
  supabase-config.example.js   เทมเพลตค่าเชื่อมต่อ Supabase — คัดลอกเป็น supabase-config.js แล้วใส่ค่าโปรเจกต์ตัวเอง
  mediapipe/, audio/     โมเดล ML และไฟล์เสียงที่เกมใช้ (vendored ไว้ในนี้ ไม่ต้องดาวน์โหลดเพิ่ม)

supabase/
  schema.sql             SQL ทั้งหมด (ตาราง, RLS, functions, views, storage buckets) — รันครั้งเดียวตอน setup
  functions/tts/index.ts  Edge Function สำหรับแปลงข้อความเป็นเสียงพูดผ่าน Google Cloud TTS (ทางเลือกเสริม ปิดอยู่โดยดีฟอลต์)
```

## เริ่มต้นใช้งาน (setup)

### 1) สร้างโปรเจกต์ Supabase ของตัวเอง

สมัคร/สร้างโปรเจกต์ใหม่ที่ [supabase.com](https://supabase.com) (มีแผนฟรี) แล้วเปิด **SQL Editor**
วางเนื้อหาทั้งหมดจาก [`supabase/schema.sql`](supabase/schema.sql) แล้วรัน — จะได้ตาราง, Row Level
Security policies, functions, views และ Storage buckets ครบตามที่แพลตฟอร์มต้องการ

### 2) สร้างบัญชีแอดมินคนแรก

1. ใน Supabase Dashboard → **Authentication → Users → Add user** สร้างบัญชีอีเมล/รหัสผ่านของตัวเอง
2. กลับไปที่ SQL Editor รันคำสั่งนี้ (แทน `<YOUR_USER_ID>` ด้วย UUID ของผู้ใช้ที่เพิ่งสร้าง — ดูได้จากหน้า Users):
   ```sql
   insert into public.admin_profiles (id, full_name, role)
   values ('<YOUR_USER_ID>', 'ชื่อผู้ดูแล', 'admin');
   ```

### 3) ตั้งค่าไฟล์เชื่อมต่อฝั่งเว็บ

คัดลอก `site/supabase-config.example.js` เป็น `site/supabase-config.js` (ไฟล์เดียวกันโฟลเดอร์) แล้วใส่
`url` และ `anonKey` ของโปรเจกต์ตัวเอง (ดูได้ที่ Supabase Dashboard → **Project Settings → API**)

ไฟล์ `supabase-config.js` จะถูก `.gitignore` ไว้เสมอ ไม่ต้อง commit — กันไม่ให้ค่าของแต่ละคนหลุดไปปนกัน

### 4) (ทางเลือก) เปิดใช้เสียงพูด Cloud TTS

ระบบเสียงพูดหลักของเกมใช้ Web Speech API ของเบราว์เซอร์อยู่แล้ว (ไม่ต้องตั้งค่าอะไรเพิ่ม) ส่วน Cloud TTS
(เสียงคุณภาพสูงกว่าผ่าน Google Cloud Text-to-Speech) เป็นของเสริมที่ปิดไว้โดยดีฟอลต์ ถ้าต้องการเปิดใช้:

1. Deploy `supabase/functions/tts` เป็น Edge Function ในโปรเจกต์ Supabase ของตัวเอง (ผ่าน Supabase CLI:
   `supabase functions deploy tts`)
2. ตั้ง secret `GOOGLE_TTS_API_KEY` ให้ฟังก์ชัน (ต้องมี Google Cloud API key ที่เปิดใช้ Text-to-Speech API)
3. เปิดสวิตช์ที่ `site/cloud-tts.js` บรรทัด `window.CLOUD_TTS_CONFIG = { enabled: false };` เปลี่ยนเป็น `true`

ถ้าข้ามขั้นตอนนี้ เกมจะยังพูดได้ปกติผ่านเสียงเบราว์เซอร์

### 5) ตั้งค่าชื่อแพลตฟอร์ม + QR สนับสนุน (ทางเลือก)

แก้ `site/config.js`:
- `platformName` — ชื่อที่แสดงบนเว็บ
- `qrImage` / `qrName` — ถ้าต้องการเปิดรับสนับสนุนผ่าน PromptPay ให้วางไฟล์รูป QR ของตัวเองไว้ที่
  `site/` แล้วใส่ชื่อไฟล์ตรงนี้ (ค่าเริ่มต้นเว้นว่างไว้ — หน้าเว็บจะโชว์กล่องเตือนให้มาใส่รูปแทน)

> หมายเหตุ: ค่า `subjects`/`games` ใน `config.js` เป็นของเวอร์ชันเก่าก่อนย้ายมาใช้ Supabase ไม่มีผลกับ
> หน้าเว็บแล้ว (ตอนนี้รายวิชา/เกมทั้งหมดดึงจากฐานข้อมูลผ่านหน้าแอดมิน) ปล่อยไว้เฉยๆ ได้

### 6) Deploy

`site/` เป็นเว็บ static ล้วน ไม่มีขั้นตอน build — ลากทั้งโฟลเดอร์ไปวางที่ [Netlify Drop](https://app.netlify.com/drop)
หรือเชื่อมต่อ repo กับ Netlify แล้วตั้ง publish directory เป็น `site` ก็ได้ หรือจะใช้ static host เจ้าอื่นก็ได้เช่นกัน

จากนั้นเข้า `/admin/login.html` ล็อกอินด้วยบัญชีแอดมินที่สร้างไว้ในขั้นตอนที่ 2 เพื่อเพิ่มรายวิชาและเกม

## License

MIT — ดูไฟล์ [LICENSE](LICENSE) นำไปใช้/แก้ไข/พัฒนาต่อได้อิสระ
