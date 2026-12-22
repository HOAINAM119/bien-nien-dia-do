/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5c — AI ADAPTER: OPENAI.JS
   Bộ chuyển đổi gọi OpenAI Chat Completions API (hỗ trợ cả endpoint tương thích)
   ============================================================================ */

export const OPENAI_DEFAULTS = {
  id: 'openai',
  label: 'OpenAI / Tương thích',
  model: 'gpt-4o-mini',
  endpoint: 'https://api.openai.com/v1/chat/completions'
};

export async function callOpenAIAdapter({
  apiKey,
  model = OPENAI_DEFAULTS.model,
  endpoint = OPENAI_DEFAULTS.endpoint,
  systemPrompt,
  userPrompt,
  signal = null
}) {
  const url = (endpoint || OPENAI_DEFAULTS.endpoint).trim();
  const isLocalEndpoint = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(url);

  if ((!apiKey || !apiKey.trim()) && !isLocalEndpoint) {
    throw new Error('Chưa nhập OpenAI API Key. Hãy mở mục "Cài đặt AI" để thêm khóa.');
  }

  const cleanModel = (model || OPENAI_DEFAULTS.model).trim();
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const body = {
    model: cleanModel,
    temperature: 0.45,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal
    });
  } catch (netErr) {
    throw new Error(`Không kết nối được tới OpenAI Endpoint (${netErr.message}).`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.error?.message || `Mã lỗi HTTP ${res.status}`;
    throw new Error(`OpenAI API từ chối yêu cầu: ${detail}`);
  }

  const rawText = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!rawText) {
    throw new Error('OpenAI API trả về nội dung trống.');
  }

  return {
    rawText,
    model: cleanModel,
    usage: data?.usage || null
  };
}