/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5c — AI ADAPTER: GEMINI.JS
   Bộ chuyển đổi gọi trực tiếp Google Gemini API (trả về JSON chuẩn hóa)
   ============================================================================ */

export const GEMINI_DEFAULTS = {
  id: 'gemini',
  label: 'Google Gemini',
  model: 'gemini-2.5-flash',
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/models'
};

export async function callGeminiAdapter({
  apiKey,
  model = GEMINI_DEFAULTS.model,
  endpoint = GEMINI_DEFAULTS.endpoint,
  systemPrompt,
  userPrompt,
  signal = null
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Chưa nhập Gemini API Key. Hãy mở mục "Cài đặt AI" để thêm khóa.');
  }

  const cleanBase = (endpoint || GEMINI_DEFAULTS.endpoint).replace(/\/+$/, '');
  const cleanModel = (model || GEMINI_DEFAULTS.model).trim();
  const url = `${cleanBase}/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }]
      }
    ],
    generationConfig: {
      temperature: 0.45,
      responseMimeType: 'application/json'
    }
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    });
  } catch (netErr) {
    throw new Error(`Không kết nối được tới Gemini API (${netErr.message}). Kiểm tra mạng hoặc tường lửa.`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.error?.message || `Mã lỗi HTTP ${res.status}`;
    throw new Error(`Gemini API từ chối yêu cầu: ${detail}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const rawText = parts.map(p => p.text || '').join('\n').trim();
  if (!rawText) {
    const finishReason = data?.candidates?.[0]?.finishReason || 'UNKNOWN';
    throw new Error(`Gemini trả về nội dung trống (finishReason: ${finishReason}).`);
  }

  return {
    rawText,
    model: cleanModel,
    usage: data?.usageMetadata || null
  };
}