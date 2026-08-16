"use strict";
/* ============================================================================
   ไลบรารีกลไกท่าทางร่วม — โหลดครั้งเดียว ให้เกมในอนาคตหลายเกมดึงไปใช้ได้
   ไม่ผูกกับเกมไหนเกมหนึ่ง ไม่แก้ไฟล์เกมเดิมที่มีอยู่แล้วเลย (alphabet-body-pop-ar.html,
   spelling-dash-ar.html, phonics-sound-zone-ar.html ยังใช้แค่ HandTracker ของตัวเองเหมือนเดิม)

   วิธีใช้ในเกมใหม่ (คัดลอกจากเกมเดิมมาแล้วเพิ่ม 2 บรรทัดนี้):
     <script src="motion-gestures.js"></script>   ← ก่อนสคริปต์ของเกม
     แล้วในโค้ดเกม:
       const POSE_SOURCES = [
         { name:'local', lib:'./mediapipe/vision_bundle.mjs', wasm:'./mediapipe/wasm',
           model:'./mediapipe/pose_landmarker_lite.task' },
         { name:'cdn', lib: CONFIG.MP_BASE + '/vision_bundle.mjs', wasm: CONFIG.MP_BASE + '/wasm',
           model:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' }
       ];
       await PoseTracker.load(POSE_SOURCES);           // ครั้งเดียวตอนเริ่มเกม (เหมือน HandTracker.load())
       PoseTracker.init(video, Renderer.videoToCanvas); // ผูกกับ <video> และตัวแปลงพิกัดของเกมนั้น
       // ในลูปเฟรม (เหมือน HandTracker.detect()):
       PoseTracker.detect();
       const pose = PoseTracker.getPose();              // null ถ้าไม่เห็นคน

   ⚠️ เรื่องภาพกลับกระจก: ทุกเกมวาดภาพกล้องแบบกลับกระจก (เห็นเหมือนกระจกเงา) แต่ MediaPipe
   บอกพิกัด "ซ้าย/ขวา" ตามภาพจริงที่ยังไม่กลับ ดังนั้นจุด "ไหล่ซ้าย" ที่ตรวจได้ทางโค้ด
   จะปรากฏอยู่ "ฝั่งขวา" ของภาพที่เด็กเห็นบนจอเสมอ — คำนวณมุม/ระยะเทียบกันเองไม่กระทบ
   (เพราะเทียบจุดกับจุด) แต่ถ้าจะสร้างกลไกที่อิงทิศทางซ้าย-ขวาตรง ๆ ต้องกลับด้านเอง

   โครงสร้างไฟล์นี้:
     1) PoseTracker — โหลดโมเดล + คืนพิกัดจุดสำคัญบนร่างกาย 33 จุด (แปลงเป็นพิกัด canvas แล้ว)
     2) GestureKit  — ฟังก์ชันตรวจท่าทางสำเร็จรูป รับพิกัดที่แปลงแล้วไปคำนวณ คืนค่า true/false/string ง่าย ๆ
   ============================================================================ */

window.PoseTracker = (() => {
  let landmarker = null, status = 'idle', message = '';
  let video = null, toCanvas = null;
  let lastVideoTime = -1;
  let pose = null;   // จุดสำคัญล่าสุด (แปลงพิกัดเป็น canvas แล้ว) หรือ null ถ้าไม่เห็นคน

  // ดัชนีจุดสำคัญตามสเปกอย่างเป็นทางการของ MediaPipe Pose (33 จุด) — ใส่เฉพาะจุดที่ใช้บ่อย
  const IDX = {
    nose: 0, leftEye: 2, rightEye: 5, leftEar: 7, rightEar: 8,
    leftShoulder: 11, rightShoulder: 12,
    leftElbow: 13, rightElbow: 14,
    leftWrist: 15, rightWrist: 16,
    leftHip: 23, rightHip: 24,
    leftKnee: 25, rightKnee: 26,
    leftAnkle: 27, rightAnkle: 28
  };

  async function loadFrom(src) {
    const vision = await import(src.lib);
    const fileset = await vision.FilesetResolver.forVisionTasks(src.wasm);
    const opts = {
      baseOptions: { modelAssetPath: src.model, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numPoses: 1   // โฟกัสคนที่กำลังเล่นอยู่หน้ากล้องคนเดียว (พอสำหรับเกมผลัดกันเล่น/ทีมละคน)
    };
    try {
      return await vision.PoseLandmarker.createFromOptions(fileset, opts);
    } catch (gpuErr) {
      opts.baseOptions.delegate = 'CPU';   // การ์ดจอบางรุ่นใช้ GPU delegate ไม่ได้ → ถอยไปใช้ CPU
      return await vision.PoseLandmarker.createFromOptions(fileset, opts);
    }
  }

  // โหลดจากหลายแหล่งเรียงลำดับ (local ก่อน -> CDN สำรอง) — รูปแบบเดียวกับ HandTracker ของแต่ละเกม
  async function load(sources) {
    if (status === 'ready' || status === 'loading') return status === 'ready';
    status = 'loading';
    for (const src of sources) {
      try {
        landmarker = await loadFrom(src);
        status = 'ready';
        message = src.name;
        return true;
      } catch (err) {
        message = err && err.message ? err.message : 'โหลดโมเดลไม่สำเร็จ';
        landmarker = null;
      }
    }
    status = 'failed';
    return false;
  }

  // ผูกกับ <video> ของเกม และฟังก์ชันแปลงพิกัดของเกมนั้น (เช่น Renderer.videoToCanvas)
  function init(videoEl, videoToCanvasFn) {
    video = videoEl;
    toCanvas = videoToCanvasFn;
  }

  function reset() { lastVideoTime = -1; pose = null; }

  // เรียกทุกเฟรม (เหมือน HandTracker.detect())
  function detect() {
    if (!landmarker || !video || video.paused || video.ended) { pose = null; return; }
    if (video.currentTime === lastVideoTime) return;   // เฟรมเดิม ไม่ต้องตรวจซ้ำ
    lastVideoTime = video.currentTime;
    try {
      const res = landmarker.detectForVideo(video, performance.now());
      const list = (res && res.landmarks) ? res.landmarks : [];
      if (!list.length) { pose = null; return; }
      const raw = list[0];
      const pts = raw.map(k => toCanvas(k.x, k.y));
      pose = { points: pts, idx: IDX };
    } catch (e) {
      pose = null;
    }
  }

  return {
    load, init, detect, reset,
    getPose: () => pose,
    getStatus: () => status,
    getMessage: () => message
  };
})();

/* ============================================================================
   GestureKit — ฟังก์ชันตรวจท่าทางสำเร็จรูป
   ทุกฟังก์ชันรับ "พิกัดที่แปลงเป็น canvas แล้ว" เข้ามาตรง ๆ ไม่ผูกกับ state ของเกมไหน
   จึงทดสอบด้วยข้อมูลจำลองได้ง่าย และผสมกับกลไกเดิม (dwell/zone/lift) ของแต่ละเกมได้อิสระ
   ============================================================================ */
window.GestureKit = (() => {

  function avgY(pose, indices) {
    let sum = 0, n = 0;
    for (const i of indices) {
      const pt = pose.points[i];
      if (!pt) continue;
      sum += pt.y; n++;
    }
    return n ? sum / n : null;
  }

  /* ---------- ท่าทางจากร่างกาย (ใช้ PoseTracker.getPose()) ---------- */

  // เอียงตัวซ้าย/ขวา: เทียบมุมเส้นไหล่กับแนวนอน — คืน 'left' | 'right' | 'center'
  // (ซ้าย/ขวาตามที่เด็กเห็นบนจอกระจกแล้ว ไม่ใช่ซ้าย-ขวาจริงของร่างกาย)
  function bodyLean(pose, thresholdDeg) {
    if (!pose) return 'center';
    const th = thresholdDeg || 12;
    const l = pose.points[pose.idx.leftShoulder], r = pose.points[pose.idx.rightShoulder];
    if (!l || !r) return 'center';
    const angle = Math.atan2(r.y - l.y, r.x - l.x) * 180 / Math.PI;
    if (angle > th) return 'left';
    if (angle < -th) return 'right';
    return 'center';
  }

  // ย่อตัว: สะโพกต่ำกว่าตอนยืนตรงมากพอ — ต้อง calibrate ก่อนด้วย standingHipY
  // (จำค่าตอนเริ่มเกม/เริ่มรอบ ตอนเด็กยืนตรงปกติ แล้วส่งมาเทียบทุกเฟรม)
  function isCrouching(pose, standingHipY, dropRatio) {
    if (!pose || !standingHipY) return false;
    const hipY = avgY(pose, [pose.idx.leftHip, pose.idx.rightHip]);
    const shoulderY = avgY(pose, [pose.idx.leftShoulder, pose.idx.rightShoulder]);
    if (hipY == null || shoulderY == null) return false;
    const bodyScale = Math.abs(hipY - shoulderY) || 1;
    return (hipY - standingHipY) > bodyScale * (dropRatio || 0.35);
  }

  // กางแขนเป็นรูปตัว T: แขนสองข้างยื่นระดับไหล่ออกด้านข้าง
  function isArmsT(pose, tol) {
    if (!pose) return false;
    const t = tol || 0.15;
    const p = pose.points, idx = pose.idx;
    const ls = p[idx.leftShoulder], rs = p[idx.rightShoulder];
    const lw = p[idx.leftWrist], rw = p[idx.rightWrist];
    if (!ls || !rs || !lw || !rw) return false;
    const span = Math.abs(rs.x - ls.x) || 1;
    const levelL = Math.abs(lw.y - ls.y) < span * t;
    const levelR = Math.abs(rw.y - rs.y) < span * t;
    const outL = lw.x < ls.x - span * 0.3;
    const outR = rw.x > rs.x + span * 0.3;
    return levelL && levelR && outL && outR;
  }

  // ยกแขนขึ้นเหนือศีรษะ — side: 'left' | 'right' (ตามที่เห็นบนจอกระจกแล้ว)
  function isArmRaised(pose, side) {
    if (!pose) return false;
    const p = pose.points, idx = pose.idx;
    const wrist = p[side === 'left' ? idx.leftWrist : idx.rightWrist];
    const nose = p[idx.nose];
    if (!wrist || !nose) return false;
    return wrist.y < nose.y;
  }

  /* ---------- ท่าทางจากมือ (ใช้ points[21] จาก HandTracker ของเกมเอง ตามสเปก MediaPipe Hand) ---------- */

  const FINGER_TIPS = [4, 8, 12, 16, 20];
  const FINGER_PIPS = [3, 6, 10, 14, 18];

  // นับจำนวนนิ้วที่กางออกจากมือเดียว (0-5) — เทียบระยะปลายนิ้วกับข้อกลางนิ้ว จากข้อมือ
  function countExtendedFingers(handPoints) {
    if (!handPoints || handPoints.length < 21) return 0;
    const wrist = handPoints[0];
    let count = 0;
    for (let i = 0; i < FINGER_TIPS.length; i++) {
      const tip = handPoints[FINGER_TIPS[i]], pip = handPoints[FINGER_PIPS[i]];
      if (!tip || !pip) continue;
      const dTip = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
      const dPip = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
      if (dTip > dPip * 1.15) count++;   // ปลายนิ้วไกลจากข้อมือกว่าข้อกลางนิ้วชัดเจน = กางออก
    }
    return count;
  }

  // ท่าโป้งขึ้น/ลง: โป้งกางออกชัดเจน + นิ้วอื่นกำหมดทุกนิ้ว — คืน 'up' | 'down' | null
  function thumbDirection(handPoints) {
    if (!handPoints || handPoints.length < 21) return null;
    const wrist = handPoints[0];
    const thumbTip = handPoints[4], thumbMcp = handPoints[2];
    const dTip = Math.hypot(thumbTip.x - wrist.x, thumbTip.y - wrist.y);
    const dMcp = Math.hypot(thumbMcp.x - wrist.x, thumbMcp.y - wrist.y);
    const thumbOut = dTip > dMcp * 1.2;
    if (!thumbOut) return null;

    const otherTips = [8, 12, 16, 20], otherPips = [6, 10, 14, 18];
    for (let i = 0; i < otherTips.length; i++) {
      const dt = Math.hypot(handPoints[otherTips[i]].x - wrist.x, handPoints[otherTips[i]].y - wrist.y);
      const dp = Math.hypot(handPoints[otherPips[i]].x - wrist.x, handPoints[otherPips[i]].y - wrist.y);
      if (dt > dp * 1.15) return null;   // มีนิ้วอื่นกางอยู่ = ไม่ใช่ท่าโป้งชี้ล้วน ๆ
    }
    return thumbTip.y < wrist.y ? 'up' : 'down';
  }

  // สองฝ่ามือประกบกัน: ระยะห่างฝ่ามือน้อยกว่าเกณฑ์ (ปรับ handSizeRef ตามระยะจากกล้อง)
  function isPalmsTogether(palm1, palm2, handSizeRef) {
    if (!palm1 || !palm2) return false;
    const dist = Math.hypot(palm2.x - palm1.x, palm2.y - palm1.y);
    return dist < (handSizeRef || 90);
  }

  // ตบมือ: ระยะสองฝ่ามือลดฮวบในเวลาสั้น ๆ — ส่งระยะเฟรมก่อนหน้ากับเฟรมปัจจุบันมาเทียบ
  function isClapping(prevDist, currDist, dropThreshold) {
    if (prevDist == null || currDist == null) return false;
    return (prevDist - currDist) > (dropThreshold || 40);
  }

  return {
    bodyLean, isCrouching, isArmsT, isArmRaised,
    countExtendedFingers, thumbDirection, isPalmsTogether, isClapping
  };
})();
