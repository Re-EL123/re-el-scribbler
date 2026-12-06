import { withApi } from '../lib/handler.js';
import { ok, fail, ApiError } from '../lib/respond.js';
import { requireUser } from '../lib/auth.js';

const SYSTEM_PROMPT =
  'You are the Re-EL Scribbler writing assistant. Help authors improve clarity, structure, and tone. Reply concisely and stay on the task.';

async function callOpenAI(prompt, context) {
  const key = process.env.OPENAI_API_KEY;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: context ? `${prompt}\n\n---\nContext:\n${context}` : prompt }
      ],
      max_tokens: 800,
      temperature: 0.7
    })
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `AI provider error: ${res.status} ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function callAnthropic(prompt, context) {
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
      max_tokens: 800,
      system: SYSTEM_PROMPT,
      messages: [
        { role: 'user', content: context ? `${prompt}\n\n---\nContext:\n${context}` : prompt }
      ]
    })
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `AI provider error: ${res.status} ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.content?.[0]?.text?.trim() || '';
}

function huggingFaceToken() {
  return process.env.HF_TOKEN || process.env.HUGGINGFACE_API_TOKEN || process.env.HF_API_TOKEN || '';
}

async function routerChat(token, model, messages) {
  let router;
  try {
    router = await fetch('https://router.huggingface.co/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 800,
        temperature: 0.7
      })
    });
  } catch (err) {
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `Hugging Face router unreachable: ${err?.message || err}`);
  }
  if (!router.ok) {
    const detail = await router.text().catch(() => '');
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `Hugging Face router error: ${router.status} ${detail.slice(0, 200)}`);
  }
  const data = await router.json().catch(() => null);
  const message = data?.choices?.[0]?.message?.content?.trim();
  if (!message) throw new ApiError(502, 'AI_PROVIDER_ERROR', 'Hugging Face router returned no message');
  return message;
}

function openRouterToken() {
  return process.env.OPENROUTER_API_KEY || process.env.OR_API_KEY || '';
}

async function openRouterChat(token, model, messages) {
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
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 800,
        temperature: 0.7
      })
    });
  } catch (err) {
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `OpenRouter unreachable: ${err?.message || err}`);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new ApiError(502, 'AI_PROVIDER_ERROR', `OpenRouter error: ${response.status} ${detail.slice(0, 200)}`);
  }
  const data = await response.json().catch(() => null);
  const message = data?.choices?.[0]?.message?.content?.trim();
  if (!message) throw new ApiError(502, 'AI_PROVIDER_ERROR', 'OpenRouter returned no message');
  return message;
}

async function callOpenRouter(prompt, context) {
  const token = openRouterToken();
  // openrouter/free picks a free model and falls back only to other free models.
  const model = process.env.OPENROUTER_MODEL || 'openrouter/free';
  const fallbackModel = process.env.OPENROUTER_FALLBACK_MODEL || 'openrouter/free';
  const userContent = context ? `${prompt}\n\n---\nContext:\n${context}` : prompt;
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userContent }
  ];
  try {
    return { message: await openRouterChat(token, model, messages), model };
  } catch (err) {
    if (model !== fallbackModel) {
      try {
        return { message: await openRouterChat(token, fallbackModel, messages), model: fallbackModel };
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

async function callHuggingFace(prompt, context) {
  const token = huggingFaceToken();
  const model = process.env.HF_MODEL || 'deepseek-ai/DeepSeek-V4.1-Flash';
  const userContent = context ? `${prompt}\n\n---\nContext:\n${context}` : prompt;
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userContent }
  ];

  // Hugging Face's Inference Providers are reached through the router only;
  // the old api-inference.huggingface.co host no longer resolves. The fallback
  // model is tried on the same router if the primary model can't answer.
  const fallbackModel = process.env.HF_FALLBACK_MODEL || 'meta-llama/Llama-3.1-8B-Instruct';
  try {
    return { message: await routerChat(token, model, messages), model };
  } catch (err) {
    if (model !== fallbackModel) {
      try {
        return { message: await routerChat(token, fallbackModel, messages), model: fallbackModel };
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

export default withApi(async (req, res) => {
  await requireUser(req);

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed');
  }

  const body = req.body || {};
  const prompt = String(body.prompt || '').trim();
  if (!prompt) throw new ApiError(400, 'VALIDATION_ERROR', 'Prompt is required');

  const context = body.context ? String(body.context).slice(0, 12000) : '';
  const provider = (process.env.AI_PROVIDER || 'openai').toLowerCase();

  if ((provider === 'openrouter' || provider === 'or') && openRouterToken()) {
    const result = await callOpenRouter(prompt.slice(0, 4000), context);
    return ok(res, { ...result, provider: 'openrouter' });
  }
  if ((provider === 'huggingface' || provider === 'hf') && huggingFaceToken()) {
    const result = await callHuggingFace(prompt.slice(0, 4000), context);
    return ok(res, { ...result, provider: 'huggingface' });
  }
  if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    const message = await callAnthropic(prompt.slice(0, 4000), context);
    return ok(res, { message, provider: 'anthropic' });
  }
  if (provider === 'openai' && process.env.OPENAI_API_KEY) {
    const message = await callOpenAI(prompt.slice(0, 4000), context);
    return ok(res, { message, provider: 'openai' });
  }

  throw new ApiError(
    503,
    'AI_NOT_CONFIGURED',
    'The writing assistant is not configured yet. Set AI_PROVIDER and an API key (OPENAI_API_KEY, ANTHROPIC_API_KEY, OPENROUTER_API_KEY, or HF_TOKEN).'
  );
});
