/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5c — AI ADAPTER: CLAUDE.JS
   Bộ chuyển đổi gọi trực tiếp Anthropic Claude Messages API từ trình duyệt
   ============================================================================ */

export const CLAUDE_DEFAULTS = {
  id: 'claude',
  label: 'Anthropic Claude',
  model: 'claude-3-5-sonnet-latest',
  endpoint: 'https://api.anthropic.com/v1/messages'
};

export async function callClaudeAdapter({
  apiKey,
  model = CLAUDE_DEFAULTS.model,
  endpoint = CLAUDE_DEFAULTS.endpoint,
  systemPrompt,
  userPrompt,
  signal = null
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Chưa nhập Claude API Key. Hãy mở mục "Cài đặt AI" để thêm khóa.');
  }

  const url = (endpoint || CLAUDE_DEFAULTS.endpoint).trim();
  const cleanModel = (model || CLAUDE_DEFAULTS.model).trim();

  const body = {
    model: cleanModel,
    max_tokens: 2048,
    temperature: 0.45,
    system: systemPrompt,
    messages: [
      { role: 'user', content: userPrompt }
    ]
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify(body),
      signal
    });
  } catch (netErr) {
    throw new Error(`Không kết nối được tới Claude API (${netErr.message}). Kiểm tra mạng hoặc CORS/Proxy.`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.error?.message || `Mã lỗi HTTP ${res.status}`;
    throw new Error(`Claude API từ chối yêu cầu: ${detail}`);
  }

  const blocks = Array.isArray(data?.content) ? data.content : [];
  const rawText = blocks
    .filter(b => b.type === 'text')
    .map(b => b.text || '')
    .join('\n')
    .trim();

  if (!rawText) {
    throw new Error('Claude API trả về nội dung trống.');
  }

  return {
    rawText,
    model: cleanModel,
    usage: data?.usage || null
  };
}