"use strict";
/* ============================================================
   ค่าตั้งเชื่อมต่อ Supabase — เทมเพลตตัวอย่าง
   ============================================================
   ก่อนรันโปรเจกต์นี้ ให้:
   1) คัดลอกไฟล์นี้ แล้วเปลี่ยนชื่อเป็น "supabase-config.js" (ไฟล์เดียวกันโฟลเดอร์)
   2) สร้างโปรเจกต์ Supabase ของตัวเอง (ฟรี) ที่ https://supabase.com
   3) รันไฟล์ supabase/schema.sql (ใน SQL Editor ของ Supabase Dashboard) เพื่อสร้างตาราง/RLS/
      Storage buckets ให้ครบ แล้วดู supabase/functions/tts/README.md สำหรับการ deploy Edge Function
   4) เข้า Supabase Dashboard → Project Settings → API แล้วคัดลอกค่า Project URL กับ anon public key
      มาใส่แทนค่าด้านล่างนี้

   ไฟล์ "supabase-config.js" (ไม่ใช่ .example.js) จะถูก .gitignore ไว้ ไม่ถูก commit ขึ้น GitHub
   เพื่อกันไม่ให้ค่าโปรเจกต์ของแต่ละคนหลุดไปปนกัน — ทุกคนที่ clone โปรเจกต์นี้ต้องสร้างไฟล์นี้เอง
   ============================================================ */
window.SUPABASE_CONFIG = {
  url: 'https://YOUR-PROJECT-REF.supabase.co',
  anonKey: 'YOUR-ANON-PUBLIC-KEY'
};
