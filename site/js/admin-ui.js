"use strict";
/* ============================================================
   UI กลางของหน้า Admin — วาด sidebar เดียวกันทุกหน้า พร้อมไฮไลต์เมนู
   ที่กำลังเปิดอยู่ ใช้ร่วมกับ supabase-client.js (ต้องเรียก requireAdmin()
   ก่อนแล้วค่อยเรียก renderSidebar เพื่อให้ auth.user มีค่าใช้แสดงอีเมล)
   ============================================================ */
const ADMIN_NAV_ITEMS = [
  { key: 'dashboard',  label: 'Dashboard',    icon: 'bi-grid-1x2-fill',      href: 'dashboard.html' },
  { key: 'games',      label: 'Games',        icon: 'bi-joystick',          href: 'games.html' },
  { key: 'subjects',   label: 'Subjects',     icon: 'bi-journal-bookmark',  href: 'subjects.html' },
  { key: 'grades',     label: 'Grade Levels', icon: 'bi-mortarboard',       href: 'grades.html' },
  { key: 'supporters', label: 'Supporters',   icon: 'bi-heart',             href: 'supporters.html' },
  { key: 'feedback',   label: 'Feedback',     icon: 'bi-chat-dots',         href: 'feedback.html' },
  { key: 'statistics', label: 'Statistics',   icon: 'bi-graph-up',          href: 'statistics.html' },
  { key: 'media',      label: 'Media',        icon: 'bi-images',           href: null },
  { key: 'settings',   label: 'Settings',     icon: 'bi-gear',             href: 'settings.html' }
];

function renderSidebar(activeKey, user) {
  const navHtml = ADMIN_NAV_ITEMS.map(it => {
    const activeCls = it.key === activeKey ? ' active' : '';
    const inner = '<i class="bi ' + it.icon + '"></i> ' + it.label +
      (it.href ? '' : ' <span class="soon-badge">เร็วๆนี้</span>');
    return it.href
      ? '<a href="' + it.href + '" class="nav-link-custom text-decoration-none' + activeCls + '">' + inner + '</a>'
      : '<div class="nav-link-custom' + activeCls + '">' + inner + '</div>';
  }).join('');

  const sidebarEl = document.getElementById('sidebar');
  sidebarEl.innerHTML =
    '<div class="d-flex align-items-center gap-2 px-2 mb-4">' +
      '<div class="brand-mark">🎮</div>' +
      '<div class="fw-800" style="font-size:0.95rem; letter-spacing:-0.01em;">ZKB EduGames</div>' +
    '</div>' +
    '<nav class="d-flex flex-column gap-1">' + navHtml + '</nav>' +
    '<div class="user-box d-flex align-items-center gap-2">' +
      '<div class="avatar-badge" id="avatarEl">' + user.email.charAt(0).toUpperCase() + '</div>' +
      '<div class="text-truncate">' +
        '<div class="text-truncate" style="font-size:0.72rem; color:rgba(255,255,255,0.7);">' + user.email + '</div>' +
        '<button id="signOutBtn" class="btn btn-link p-0 border-0">ออกจากระบบ</button>' +
      '</div>' +
    '</div>';

  document.getElementById('signOutBtn').addEventListener('click', async () => {
    await window.supabaseClient.auth.signOut();
    location.href = 'login.html';
  });
}

// บีบอัดรูปก่อนอัปโหลดเสมอ (ครูอัปรูปจากมือถือ/กล้องมักได้ไฟล์ 2-5MB ทั้งที่ thumbnail
// แสดงผลจริงแค่ไม่กี่ร้อยพิกเซล) ย่อขนาดสูงสุด maxWidth px + แปลงเป็น JPEG คุณภาพ quality
// ทำให้ไฟล์เล็กลงมาก (มักเหลือแค่ไม่กี่ร้อย KB) โดยแทบไม่เห็นความแตกต่างตอนแสดงผลจริง
// ถ้าบีบอัดพลาด (เช่นไฟล์เสีย) จะคืนไฟล์เดิมแทน ไม่ทำให้อัปโหลดล้มเหลวไปด้วย
function compressImageFile(file, maxWidth, quality) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxWidth / img.width);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (!blob) { resolve(file); return; }
        const newName = file.name.replace(/\.\w+$/, '') + '.jpg';
        resolve(new File([blob], newName, { type: 'image/jpeg' }));
      }, 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(objectUrl); resolve(file); };
    img.src = objectUrl;
  });
}
