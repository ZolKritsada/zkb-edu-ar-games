"use strict";
/* ============================================================
   CloudTTS — เสียงพูดภาษาไทยคุณภาพสูงผ่าน Google Cloud TTS
   เรียกผ่าน Supabase Edge Function (มีระบบแคชเสียงในตัว ไม่เรียก
   API ซ้ำถ้าเคยพูดข้อความนี้ไปแล้ว)

   ทำไมต้องมีไฟล์นี้: window.speechSynthesis ของเบราว์เซอร์พึ่งเสียงที่
   ติดตั้งอยู่ใน OS ของเครื่องผู้เล่น — เครื่อง Windows ส่วนใหญ่ไม่มีเสียง
   th-TH ติดมาเลย ทำให้ไม่มีเสียงอ่านโจทย์ CloudTTS แก้ปัญหานี้โดยสังเคราะห์
   เสียงบนคลาวด์แล้วส่งไฟล์เสียงมาเล่น ได้เสียงเดียวกันทุกเครื่อง

   ★ ทำไมบางทีเสียงมาช้า/สะดุด (ฟีดแบ็กจากการเล่นจริง) และวิธีแก้ในไฟล์นี้:
     1) เดิมทุกครั้งต้องเรียก Edge Function ก่อนเสมอ (เช็คแคช + อาจต้องสังเคราะห์
        เสียงใหม่) แล้วค่อยไปโหลดไฟล์เสียงอีกที = 2 รอบเดินทางเน็ตซ้อนกัน
        ★ แก้: คำนวณ hash ชื่อไฟล์แบบเดียวกับฝั่งเซิร์ฟเวอร์ แล้วลองขอไฟล์เสียง
        จาก Storage ตรงๆ ก่อนด้วย HEAD request (เบามาก) ถ้าเจอ (แปลว่าเคยพูด
        คำนี้มาก่อนแล้ว) ข้าม Edge Function ไปเลย เหลือแค่โหลดไฟล์เสียงจริงรอบเดียว
     2) เดิมสั่ง .play() ทันทีที่ได้ URL มา ถ้าเน็ตช้าไฟล์อาจเล่นไปพร้อมโหลดไป
        ทำให้เสียงสะดุดกลางคำ ★ แก้: รอสัญญาณ "บัฟเฟอร์พอเล่นได้ลื่น" ก่อน (มี
        timeout กันไม่ให้รอนานเกินไปถ้าเน็ตช้ามากจริงๆ)
     3) มีฟังก์ชัน preload(text) ให้เกมเรียก "จองเสียงล่วงหน้า" ระหว่างที่เด็ก
        กำลังดูโจทย์อยู่ ก่อนจะถึงจังหวะที่ต้องพูดจริง ช่วยลดความช้าที่รู้สึกได้
        เพิ่มอีกชั้น (ไม่บังคับใช้ก็ได้ ถ้าไม่เรียก speak() ก็ยังทำงานถูกต้อง)

   วิธีใช้:
     if (CLOUD_TTS_CONFIG.enabled) CloudTTS.speak(text, opts).then(ok => { if (!ok) { ...fallback... } });
     CloudTTS.preload(text);   // เรียกล่วงหน้าได้ ไม่ต้องรอผลลัพธ์
     CloudTTS.stop();
   opts: { rate: 0.9 }  (ความเร็วเสียง 1 = ปกติ)

   ถ้าเรียกไม่สำเร็จ (ออฟไลน์ ฯลฯ) จะ resolve เป็น false ให้ผู้เรียกใช้
   ไป fallback เป็นเสียงอื่น (เช่น speechSynthesis เดิม) เอง — เกมไม่มีวันเล่นต่อไม่ได้
   เพราะเรื่องเสียง
   ============================================================ */

// ★ สวิตช์เปิด/ปิด CloudTTS จุดเดียว — ปิดไว้เป็นค่าเริ่มต้น (ใช้เสียงในเครื่องก่อน)
// ตาม feedback ว่ายังลังเลเรื่องใช้ TTS คลาวด์ ไม่ได้ลบระบบทิ้ง แค่ปิดสวิตช์ไว้
// เป้าหมายอนาคต: ค่านี้จะย้ายไปอ่านจากตาราง settings ใน Supabase แทน เพื่อให้
// แอดมินสลับเปิด/ปิดได้จากหน้า CMS โดยไม่ต้องแก้โค้ดเกมแต่ละไฟล์
window.CLOUD_TTS_CONFIG = { enabled: false };

window.CloudTTS = (() => {
  // ค่าเชื่อมต่อ Supabase มาจาก supabase-config.js (ดูวิธีตั้งค่าใน supabase-config.example.js)
  if (!window.SUPABASE_CONFIG) {
    console.warn('[CloudTTS] ไม่พบ window.SUPABASE_CONFIG — ต้องโหลด supabase-config.js ก่อนไฟล์นี้ CloudTTS จะใช้งานไม่ได้');
  }
  const SUPABASE_URL = window.SUPABASE_CONFIG ? window.SUPABASE_CONFIG.url : '';
  const FUNCTION_URL = SUPABASE_URL + '/functions/v1/tts';
  const STORAGE_PREFIX = SUPABASE_URL + '/storage/v1/object/public/tts-audio/';
  const ANON_KEY = window.SUPABASE_CONFIG ? window.SUPABASE_CONFIG.anonKey : '';
  const DEFAULT_VOICE = 'th-TH-Neural2-C'; // ★ ต้องตรงกับค่าเริ่มต้นฝั่ง Edge Function เป๊ะ ไม่งั้น hash จะไม่ตรงกัน
  const READY_TIMEOUT_MS = 500; // รอบัฟเฟอร์เสียงก่อนเล่นนานสุดเท่านี้ กันสะดุดโดยไม่ทำให้รู้สึกหน่วง

  const urlCache = new Map();   // text -> audioUrl (กันคำนวณ/ยิง request ซ้ำ)
  const audioCache = new Map(); // text -> HTMLAudioElement (กันโหลดไฟล์ซ้ำในเซสชันเดียวกัน)
  let current = null;           // เสียงที่กำลังเล่นอยู่ตอนนี้ (ไว้หยุดได้ทันทีถ้าต้องพูดคำใหม่)

  async function sha256Hex(input) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ลองเดา URL ไฟล์เสียงตรงๆ ก่อน (ถ้าเคยพูดคำนี้มาก่อนแล้วจะเจอทันที ไม่ต้องผ่าน Edge Function)
  async function tryDirectStorageUrl(text) {
    try {
      const hash = await sha256Hex(DEFAULT_VOICE + '::' + text);
      const candidateUrl = STORAGE_PREFIX + hash + '.mp3';
      const res = await fetch(candidateUrl, { method: 'HEAD' });
      return res.ok ? candidateUrl : null;
    } catch (e) {
      return null;
    }
  }

  async function fetchAudioUrlViaFunction(text) {
    const res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + ANON_KEY,
        'apikey': ANON_KEY
      },
      body: JSON.stringify({ text })
    });
    if (!res.ok) throw new Error('TTS request failed: ' + res.status);
    const data = await res.json();
    if (!data.audioUrl) throw new Error('TTS response missing audioUrl');
    return data.audioUrl;
  }

  async function getAudioUrl(text) {
    if (urlCache.has(text)) return urlCache.get(text);
    const direct = await tryDirectStorageUrl(text);
    const url = direct || await fetchAudioUrlViaFunction(text);
    urlCache.set(text, url);
    return url;
  }

  function getOrCreateAudioEl(text, url) {
    let audio = audioCache.get(text);
    if (!audio) {
      audio = new Audio(url);
      audio.preload = 'auto';
      audioCache.set(text, audio);
    }
    return audio;
  }

  // รอให้เสียงบัฟเฟอร์พอเล่นได้ลื่น (มี timeout กันรอนานเกินไป)
  function waitReady(audio, timeoutMs) {
    return new Promise((resolve) => {
      if (audio.readyState >= 3) { resolve(); return; } // HAVE_FUTURE_DATA ขึ้นไป = เล่นต่อเนื่องได้แล้ว
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        audio.removeEventListener('canplaythrough', finish);
        audio.removeEventListener('canplay', finish);
        clearTimeout(timer);
        resolve();
      };
      audio.addEventListener('canplaythrough', finish, { once: true });
      audio.addEventListener('canplay', finish, { once: true });
      const timer = setTimeout(finish, timeoutMs);
    });
  }

  // จองเสียงล่วงหน้าแบบเงียบๆ (ไม่เล่น) — เรียกได้ทันทีที่รู้ว่าจะต้องพูดคำนี้
  // เพื่อให้พอถึงจังหวะเรียก speak() จริง ไฟล์เสียงโหลดพร้อมอยู่แล้ว
  async function preload(text) {
    if (!text || audioCache.has(text)) return;
    try {
      const url = await getAudioUrl(text);
      getOrCreateAudioEl(text, url);
    } catch (e) { /* best-effort เท่านั้น ไม่ต้องแจ้งเตือนอะไร */ }
  }

  async function speak(text, opts) {
    if (!text) return false;
    const o = opts || {};
    try {
      if (current) { try { current.pause(); } catch (e) {} current = null; }
      const url = await getAudioUrl(text);
      const audio = getOrCreateAudioEl(text, url);
      audio.currentTime = 0;
      audio.playbackRate = o.rate !== undefined ? o.rate : 1;
      audio.volume = o.volume !== undefined ? o.volume : 1;
      current = audio;
      await waitReady(audio, READY_TIMEOUT_MS);
      await audio.play();
      return true;
    } catch (e) {
      console.warn('[CloudTTS] speak failed, caller should fall back:', e);
      return false;
    }
  }

  function stop() {
    if (current) {
      try { current.pause(); } catch (e) {}
      current = null;
    }
  }

  return { speak, stop, preload };
})();
