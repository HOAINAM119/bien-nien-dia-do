/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5c — AI: AI-GATEWAY.JS
   Cổng điều phối đa chế độ: Cục bộ / Cầu nối JSON / API trực tiếp (Adapter)
   ============================================================================ */

import { buildSimulationPromptPayload } from './schema.js';
import { validateAndNormalizeAIResult } from './validator.js';
import { buildAntiDriftPromptPack } from '../core/memory-compressor.js';
import { callGeminiAdapter, GEMINI_DEFAULTS } from './adapters/gemini.js';
import { callClaudeAdapter, CLAUDE_DEFAULTS } from './adapters/claude.js';
import { callOpenAIAdapter, OPENAI_DEFAULTS } from './adapters/openai.js';

const AI_SETTINGS_STORAGE_KEY = 'BienNienDiaDo_AI_Settings_v1';

export const AI_MODES = {
  local: {
    id: 'local',
    label: 'Cục bộ (Offline)',
    desc: 'Phân tích nhanh bằng bộ quy tắc sử học cài sẵn, không cần mạng.'
  },
  bridge: {
    id: 'bridge',
    label: 'Cầu nối JSON',
    desc: 'Sao chép gói dữ kiện sang Gemini/Claude/ChatGPT rồi dán JSON phản hồi lại.'
  },
  api: {
    id: 'api',
    label: 'API trực tiếp',
    desc: 'Gọi thẳng mô hình AI bằng API Key lưu cục bộ trên trình duyệt này.'
  }
};

export const AI_PROVIDERS = {
  gemini: {
    ...GEMINI_DEFAULTS,
    keyPlaceholder: 'AIzaSy...',
    call: callGeminiAdapter
  },
  claude: {
    ...CLAUDE_DEFAULTS,
    keyPlaceholder: 'sk-ant-api03-...',
    call: callClaudeAdapter
  },
  openai: {
    ...OPENAI_DEFAULTS,
    keyPlaceholder: 'sk-proj-... (hoặc để trống nếu dùng Ollama localhost)',
    call: callOpenAIAdapter
  }
};

function createDefaultSettings() {
  return {
    mode: 'local',
    provider: 'gemini',
    providers: {
      gemini: { apiKey: '', model: GEMINI_DEFAULTS.model, endpoint: GEMINI_DEFAULTS.endpoint },
      claude: { apiKey: '', model: CLAUDE_DEFAULTS.model, endpoint: CLAUDE_DEFAULTS.endpoint },
      openai: { apiKey: '', model: OPENAI_DEFAULTS.model, endpoint: OPENAI_DEFAULTS.endpoint }
    }
  };
}

export function getAISettings() {
  const defaults = createDefaultSettings();
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const mode = AI_MODES[parsed?.mode] ? parsed.mode : defaults.mode;
    const provider = AI_PROVIDERS[parsed?.provider] ? parsed.provider : defaults.provider;

    const mergedProviders = {};
    Object.keys(defaults.providers).forEach(key => {
      const defP = defaults.providers[key];
      const savedP = parsed?.providers?.[key] || {};
      mergedProviders[key] = {
        apiKey: typeof savedP.apiKey === 'string' ? savedP.apiKey : '',
        model: typeof savedP.model === 'string' && savedP.model.trim() ? savedP.model.trim() : defP.model,
        endpoint: typeof savedP.endpoint === 'string' && savedP.endpoint.trim() ? savedP.endpoint.trim() : defP.endpoint
      };
    });

    return { mode, provider, providers: mergedProviders };
  } catch (_) {
    return defaults;
  }
}

export function saveAISettings(partial = {}) {
  const current = getAISettings();
  const next = {
    mode: AI_MODES[partial.mode] ? partial.mode : current.mode,
    provider: AI_PROVIDERS[partial.provider] ? partial.provider : current.provider,
    providers: { ...current.providers }
  };

  if (partial.providers && typeof partial.providers === 'object') {
    Object.keys(AI_PROVIDERS).forEach(key => {
      if (!partial.providers[key]) return;
      const defP = AI_PROVIDERS[key];
      const inc = partial.providers[key];
      next.providers[key] = {
        apiKey: typeof inc.apiKey === 'string' ? inc.apiKey.trim() : next.providers[key].apiKey,
        model: typeof inc.model === 'string' && inc.model.trim() ? inc.model.trim() : defP.model,
        endpoint: typeof inc.endpoint === 'string' && inc.endpoint.trim() ? inc.endpoint.trim() : defP.endpoint
      };
    });
  }

  localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearAllAPIKeys() {
  const current = getAISettings();
  Object.keys(current.providers).forEach(key => {
    current.providers[key].apiKey = '';
  });
  localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(current));
  return current;
}

export function hasActiveProviderKey(settings = null) {
  const cfg = settings || getAISettings();
  const p = cfg.providers[cfg.provider];
  if (!p) return false;
  if (cfg.provider === 'openai' && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(p.endpoint || '')) {
    return true;
  }
  return Boolean(p.apiKey && p.apiKey.trim().length >= 8);
}

/* ---------------- CẦU NỐI JSON (BRIDGE MODE) ---------------- */
export async function buildBridgePackage(context = {}) {
  const antiDriftPack = context.antiDriftPack || await buildAntiDriftPromptPack({
    branch: context.branch,
    year: context.year,
    promptText: context.promptText || ''
  });
  const payload = buildSimulationPromptPayload({ ...context, antiDriftPack });
  return { ...payload, antiDriftPack };
}

export function parseBridgeResponse(rawJsonText, context = {}) {
  return validateAndNormalizeAIResult(rawJsonText, {
    ...context,
    providerLabel: context.providerLabel || 'Cầu nối JSON AI'
  });
}

/* ---------------- GỌI API TRỰC TIẾP (DIRECT API MODE) ---------------- */
export async function runDirectAISimulation(context = {}, { signal = null, minYear, maxYear } = {}) {
  const settings = getAISettings();
  const providerId = settings.provider;
  const providerMeta = AI_PROVIDERS[providerId];
  const providerCfg = settings.providers[providerId];

  if (!providerMeta || !providerCfg) {
    throw new Error(`Không tìm thấy bộ chuyển đổi AI "${providerId}".`);
  }

  const antiDriftPack = context.antiDriftPack || await buildAntiDriftPromptPack({
    branch: context.branch,
    year: context.year,
    promptText: context.promptText || ''
  });

  const promptPkg = buildSimulationPromptPayload({ ...context, antiDriftPack });
  const adapterRes = await providerMeta.call({
    apiKey: providerCfg.apiKey,
    model: providerCfg.model,
    endpoint: providerCfg.endpoint,
    systemPrompt: promptPkg.systemPrompt,
    userPrompt: promptPkg.userPrompt,
    signal
  });

  const normalized = validateAndNormalizeAIResult(adapterRes.rawText, {
    ...context,
    minYear: minYear ?? context.minYear,
    maxYear: maxYear ?? context.maxYear,
    providerLabel: `${providerMeta.label} (${adapterRes.model})`
  });

  return {
    result: normalized,
    antiDriftMeta: promptPkg.antiDriftMeta,
    providerId,
    providerLabel: providerMeta.label,
    model: adapterRes.model,
    usage: adapterRes.usage || null
  };
}