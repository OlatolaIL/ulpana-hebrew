export type AiTaskType = 'essay' | 'phone' | 'chat' | 'lookup' | 'conjugate' | 'debrief' | 'dialogue';

/**
 * Resolves free-tier & runtime Gemini API keys in priority order:
 * 1. GEMINI_PRIMARY_API_KEY (or GEMINI_AI_STUDIO_KEY) - primary key
 * 2. GEMINI_SECONDARY_API_KEY - secondary free-tier key
 * 3. GEMINI_API_KEY (or GEMINI_FALLBACK_API_KEY) - backup/reserve key
 * (Excludes GEMINI_TTS_API_KEY / GEMINI_TTS_KEY_* to keep depleted prepaid TTS keys isolated)
 */
export function geminiApiKeys(): string[] {
  const primary = (process.env.GEMINI_PRIMARY_API_KEY || process.env.GEMINI_AI_STUDIO_KEY || '').trim();
  const secondary = (process.env.GEMINI_SECONDARY_API_KEY || '').trim();
  const backup = (process.env.GEMINI_API_KEY || process.env.GEMINI_FALLBACK_API_KEY || '').trim();
  return [...new Set([primary, secondary, backup].filter(Boolean))];
}

/** Model IDs are deployment configuration, never supplied by the browser. */
export function resolveAiKeys(provider: string, customKey?: unknown) {
  const key = typeof customKey === 'string' ? customKey.trim() : '';
  const configuredGemini = geminiApiKeys();
  const primaryGemini = configuredGemini[0] || '';
  const fallbackGemini = configuredGemini.length > 1 ? configuredGemini[1] : '';

  return {
    groqKey: provider === 'groq' && key ? key : (process.env.GROQ_API_KEY || '').trim(),
    geminiKey: provider === 'gemini' && key ? key : primaryGemini,
    geminiFallbackKey: provider === 'gemini' && key ? '' : fallbackGemini,
    geminiKeys: provider === 'gemini' && key ? [key] : configuredGemini,
  };
}

export function groqModels(task: AiTaskType = 'chat'): string[] {
  if (task === 'dialogue') {
    const primary = process.env.GROQ_MODEL?.trim() || 'qwen/qwen3.8-27b';
    const fallback = process.env.GROQ_FALLBACK_MODEL?.trim();
    const list = [
      primary,
      fallback,
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
    ].filter((model): model is string => Boolean(model));
    return [...new Set(list)].slice(0, 3);
  }
  const primary =
    process.env.GROQ_MODEL?.trim() ||
    (task === 'essay' ? 'openai/gpt-oss-120b' : 'qwen/qwen3.8-27b');
  const fallback =
    process.env.GROQ_FALLBACK_MODEL?.trim() ||
    (task === 'essay'
      ? 'qwen/qwen3.8-27b'
      : task === 'debrief'
        ? 'openai/gpt-oss-120b'
        : task === 'phone'
          ? 'openai/gpt-oss-20b'
          : undefined);
  return [...new Set([primary, fallback].filter((model): model is string => Boolean(model)))].slice(0, 2);
}

export function geminiModels(_task: AiTaskType = 'chat'): string[] {
  const primary =
    process.env.GEMINI_MODEL?.trim() ||
    'gemini-3.5-flash-lite';
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  return [...new Set([primary, fallback].filter((model): model is string => Boolean(model)))].slice(0, 2);
}

export function geminiModel(task: AiTaskType = 'chat'): string {
  const list = geminiModels(task);
  const selected = list[0] || 'gemini-3.5-flash-lite';
  if (!/^[a-zA-Z0-9._-]+$/.test(selected)) throw new Error('Invalid Gemini model configuration');
  return selected;
}

