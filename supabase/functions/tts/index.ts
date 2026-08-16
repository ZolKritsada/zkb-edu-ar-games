import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const GOOGLE_TTS_API_KEY = Deno.env.get("GOOGLE_TTS_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "tts-audio";
const DEFAULT_VOICE = "th-TH-Neural2-C";
const MAX_TEXT_LENGTH = 500;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body: { text?: string; voiceName?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const text = (body.text ?? "").trim();
  const voiceName = body.voiceName || DEFAULT_VOICE;

  if (!text) {
    return jsonResponse({ error: "Missing 'text'" }, 400);
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return jsonResponse({ error: `Text too long (max ${MAX_TEXT_LENGTH} characters)` }, 400);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const textHash = await sha256Hex(`${voiceName}::${text}`);

  // 1) เช็คแคชก่อน ถ้าเคยสังเคราะห์ข้อความ+เสียงนี้แล้วให้คืน URL เดิม ไม่เรียก Google API ซ้ำ
  const { data: cached } = await supabase
    .from("tts_cache")
    .select("audio_path")
    .eq("text_hash", textHash)
    .maybeSingle();

  if (cached?.audio_path) {
    const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(cached.audio_path);
    return jsonResponse({ audioUrl: pub.publicUrl, cached: true });
  }

  // 2) เรียก Google Cloud Text-to-Speech
  const ttsRes = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: "th-TH", name: voiceName },
        audioConfig: { audioEncoding: "MP3" },
      }),
    }
  );

  if (!ttsRes.ok) {
    const errText = await ttsRes.text();
    return jsonResponse({ error: "TTS request failed", detail: errText }, 502);
  }

  const { audioContent } = (await ttsRes.json()) as { audioContent: string };
  const audioBytes = Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
  const audioPath = `${textHash}.mp3`;

  // 3) อัปโหลดไฟล์เสียงเข้า Storage
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(audioPath, audioBytes, { contentType: "audio/mpeg", upsert: true });

  if (uploadError) {
    return jsonResponse({ error: "Storage upload failed", detail: uploadError.message }, 500);
  }

  // 4) บันทึกแคช
  await supabase.from("tts_cache").insert({
    text_hash: textHash,
    text,
    voice_name: voiceName,
    audio_path: audioPath,
  });

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(audioPath);
  return jsonResponse({ audioUrl: pub.publicUrl, cached: false });
});
