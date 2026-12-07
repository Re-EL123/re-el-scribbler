import { withApi } from '../lib/handler.js';
import { ok, fail, ApiError } from '../lib/respond.js';
import { requireUser } from '../lib/auth.js';

const SYSTEM_PROMPT =
  'You are the Re-EL Scribbler writing assistant for authors. Follow the user instruction precisely. Work on the entire text provided, preserve paragraph breaks, and return only the resulting text — no preamble, headings, explanations, or notes. Never summarize unless the user explicitly asks for a summary.';

const LIMITS = {
  // Generous limits; a full book chapter should never be silently truncated.
  maxInputChars: Number(process.env.AI_MAX_INPUT_CHARS) || 600000,
  chunkChars: Number(process.env.AI_CHUNK_CHARS) || 60000,
  maxOutputTokens: Number(process.env.AI_MAX_OUTPUT_TOKENS) || 16000,
  minOutputTokens: 800
};

function text(value) {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function outputTokensFor(instruction, content) {
  const chars = content.length;
  const lower = instruction.toLowerCase();
  let factor = 1;
  if (/(shorten|summari[sz]e|concise|condense|tighten|brief)/.test(lower)) factor = 0.5;
  else if (/(expand|continue|elaborate|develop|add detail)/.test(lower)) factor = 1.4;
  const estimate = Math.ceil((chars / 3.5) * factor);
  return Math.min(LIMITS.maxOutputTokens, Math.max(LIMITS.minOutputTokens, estimate));
}

function splitText(value, maxChars) {
  if (value.length <= maxChars) return [value];
  const paragraphs = value.split(/\n\s*\n/);
  const chunks = [];
  let current = '';
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };
  for (const paragraph of paragraphs) {
    let piece = paragraph.trim();
    if (!piece) continue;
    while (piece.length > maxChars) {
      push();
      const cut = piece.lastIndexOf(' ', maxChars);
      const at = cut > maxChars / 2 ? cut : maxChars;
      chunks.push(piece.slice(0, at).trim());
      piece = piece.slice(at).trim();
    }
    if (!piece) continue;
    const next = current ? `${current}\n\n${piece}` : piece;
    if (next.length > maxChars) {
      push();
      current = piece;
    } else {
      current = next;
    }
  }
  push();
  return chunks;
}

function buildUserContent(instruction, { context = '', current = '', chunked = false } = {}) {
  const parts = [instruction.trim()];
  if (current && !chunked) parts.push(`Current suggestion (revise this):\n${current}`);
  if (context) {
    parts.push(chunked
      ? `Apply the instruction to this excerpt only. Preserve its place in the larger piece. Do not add headings or commentary.\n\nExcerpt:\n${context}`
      : `Selected text (apply the instruction to ALL of it):\n${context}`);
  }
  return parts.join('\n\n');
}

/* ---------- Providers ---------- */

async function callOpenAI(instruction, payload, maxTokens) {
  const key = process.env.OPENAI_API_KEY;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserContent(instruction, payload) }
      ],
      max_tokens: maxTokens,
      temperature: 0.7
    })
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `AI provider error: ${res.status} ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function callAnthropic(instruction, payload, maxTokens) {
  const key = process.env.ANTHROPIC_API_KEY;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest',
      max_tokens: maxTokens,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserContent(instruction, payload) }]
    })
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `AI provider error: ${res.status} ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  return data.content?.[0]?.text?.trim() || '';
}

function huggingFaceToken() {
  return process.env.HF_TOKEN || process.env.HUGGINGFACE_API_TOKEN || process.env.HF_API_TOKEN || '';
}

async function routerChat(token, model, messages, maxTokens) {
  let router;
  try {
    router = await fetch('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.7 })
    });
  } catch (err) {
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `Hugging Face router unreachable: ${err?.message || err}`);
  }
  if (!router.ok) {
    const detail = await router.text().catch(() => '');
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `Hugging Face router error: ${router.status} ${detail.slice(0, 300)}`);
  }
  const data = await router.json().catch(() => null);
  const message = data?.choices?.[0]?.message?.content?.trim();
  if (!message) throw new ApiError(502, 'AI_PROVIDER_ERROR', 'Hugging Face router returned no message');
  return message;
}

function openRouterToken() {
  return process.env.OPENROUTER_API_KEY || process.env.OR_API_KEY || '';
}

async function openRouterChat(token, model, messages, maxTokens) {
  let response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'HTTP-Referer': process.env.PUBLIC_APP_URL || 'https://scribbler.re-el.co.za',
        'X-Title': 'Re-EL Scribbler'
      },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.7 })
    });
  } catch (err) {
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `OpenRouter unreachable: ${err?.message || err}`);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `OpenRouter error: ${response.status} ${detail.slice(0, 300)}`);
  }
  const data = await response.json().catch(() => null);
  const message = data?.choices?.[0]?.message?.content?.trim();
  if (!message) throw new ApiError(502, 'AI_PROVIDER_ERROR', 'OpenRouter returned no message');
  return message;
}

function chatMessages(payload) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildUserContent(payload.instruction, payload) }
  ];
}

async function callOpenRouter(instruction, payload, maxTokens) {
  const token = openRouterToken();
  const model = process.env.OPENROUTER_MODEL || 'openrouter/free';
  const fallbackModel = process.env.OPENROUTER_FALLBACK_MODEL || 'openrouter/free';
  const messages = chatMessages({ ...payload, instruction });
  try {
    return { message: await openRouterChat(token, model, messages, maxTokens), model };
  } catch (err) {
    if (model !== fallbackModel) {
      try {
        return { message: await openRouterChat(token, fallbackModel, messages, maxTokens), model: fallbackModel };
      } catch (fallbackError) {
        throw new ApiError(
          502,
          'AI_PROVIDER_ERROR',
          `${err?.message || err}; fallback failed: ${fallbackError?.message || fallbackError}`
        );
      }
    }
    throw err;
  }
}

async function callHuggingFace(instruction, payload, maxTokens) {
  const token = huggingFaceToken();
  const model = process.env.HF_MODEL || 'deepseek-ai/DeepSeek-V4.1-Flash';
  const fallbackModel = process.env.HF_FALLBACK_MODEL || 'meta-llama/Llama-3.1-8B-Instruct';
  const messages = chatMessages({ ...payload, instruction });
  try {
    return { message: await routerChat(token, model, messages, maxTokens), model };
  } catch (err) {
    if (model !== fallbackModel) {
      try {
        return { message: await routerChat(token, fallbackModel, messages, maxTokens), model: fallbackModel };
      } catch (fallbackError) {
        throw new ApiError(
          502,
          'AI_PROVIDER_ERROR',
          `${err?.message || err}; fallback failed: ${fallbackError?.message || fallbackError}`
        );
      }
    }
    throw err;
  }
}

const PROVIDERS = {
  openrouter: { token: openRouterToken, run: callOpenRouter },
  or: { token: openRouterToken, run: callOpenRouter },
  huggingface: { token: huggingFaceToken, run: callHuggingFace },
  hf: { token: huggingFaceToken, run: callHuggingFace },
  anthropic: { token: () => process.env.ANTHROPIC_API_KEY || '', run: callAnthropic },
  openai: { token: () => process.env.OPENAI_API_KEY || '', run: callOpenAI }
};

export default withApi(async (req, res) => {
  await requireUser(req);

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const body = req.body || {};
  const instruction = text(body.prompt).trim();
  if (!instruction) throw new ApiError(400, 'VALIDATION_ERROR', 'Prompt is required');

  const context = text(body.context);
  const current = text(body.current);
  const totalChars = instruction.length + context.length + current.length;
  if (totalChars > LIMITS.maxInputChars) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', `Selected text is too large (${totalChars.toLocaleString()} characters). Limit is ${LIMITS.maxInputChars.toLocaleString()}.`);
  }

  const provider = String(process.env.AI_PROVIDER || 'openai').toLowerCase();
  const config = PROVIDERS[provider];
  if (!config || !config.token()) {
    throw new ApiError(
      503,
      'AI_NOT_CONFIGURED',
      'The writing assistant is not configured yet. Set AI_PROVIDER and an API key (OPENAI_API_KEY, ANTHROPIC_API_KEY, OPENROUTER_API_KEY, or HF_TOKEN).'
    );
  }

  const chunks = splitText(context, LIMITS.chunkChars);
  const chunked = chunks.length > 1;
  const maxTokens = outputTokensFor(instruction, { length: Math.max(context.length, current.length) });
  const results = [];
  let model = null;

  for (const chunk of chunks) {
    const payload = {
      context: chunked ? chunk : context,
      current: chunked ? '' : current,
      chunked
    };
    const result = await config.run(instruction, payload, maxTokens);
    if (result && typeof result === 'object' && result.model) model = result.model;
    results.push(typeof result === 'string' ? result : result?.message || '');
  }

  const message = results.join('\n\n').trim();
  if (!message) throw new ApiError(502, 'AI_PROVIDER_ERROR', 'AI provider returned an empty response');
  return ok(res, {
    message,
    provider,
    model,
    chunks: chunks.length,
    truncated: false
  });
});
