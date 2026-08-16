"use strict";
/* ============================================================
   Supabase client กลาง — ใช้ร่วมกันทุกหน้าใน admin/
   ต้องโหลดตามลำดับนี้ก่อนไฟล์นี้เสมอ:
   1) <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js">
   2) <script src="../supabase-config.js"> (ค่าโปรเจกต์ Supabase ของแต่ละคน ดู supabase-config.example.js)
   ============================================================ */
if (!window.SUPABASE_CONFIG) {
  throw new Error('ไม่พบ window.SUPABASE_CONFIG — ต้องโหลด supabase-config.js ก่อนไฟล์นี้ (คัดลอกจาก supabase-config.example.js แล้วใส่ค่าโปรเจกต์ของตัวเอง)');
}
window.supabaseClient = window.supabase.createClient(window.SUPABASE_CONFIG.url, window.SUPABASE_CONFIG.anonKey);

// เช็คว่า session ปัจจุบันเป็นแอดมินจริง (มีแถวใน admin_profiles) ไม่ใช่แค่ล็อกอินได้
// คืนค่า user object ถ้าเป็นแอดมิน, null ถ้าไม่ใช่/ไม่ได้ล็อกอิน
async function requireAdmin(redirectTo) {
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) {
    location.href = redirectTo || 'login.html';
    return null;
  }
  const { data: profile, error } = await window.supabaseClient
    .from('admin_profiles')
    .select('id, full_name, role')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error || !profile) {
    await window.supabaseClient.auth.signOut();
    location.href = (redirectTo || 'login.html') + '?err=not_admin';
    return null;
  }
  return { user: session.user, profile };
}
