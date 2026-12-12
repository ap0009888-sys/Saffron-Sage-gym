'use strict';

const GRAPH_VERSION = 'v21.0';

function isConfigured(settings) {
  return Boolean(
    settings &&
      String(settings.whatsapp_token || '').trim() &&
      String(settings.whatsapp_phone_number_id || '').trim() &&
      String(settings.whatsapp_template_name || '').trim(),
  );
}

async function postToGraph(settings, payload) {
  const id = String(settings.whatsapp_phone_number_id || '').trim();
  const token = String(settings.whatsapp_token || '').trim();
  if (!id || !token) throw new Error('WhatsApp Cloud API is not configured');

  const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  const text = await response.text();
  if (!response.ok) {
    let detail = text.slice(0, 300);
    try {
      const parsed = JSON.parse(text);
      const apiError = parsed && parsed.error ? parsed.error : null;
      if (apiError && apiError.message) {
        detail = `${apiError.message}${apiError.code ? ` (code ${apiError.code})` : ''}`;
      }
    } catch {
      // Not JSON: keep the raw snippet.
    }
    throw new Error(`WhatsApp API ${response.status}: ${detail}`);
  }

  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

/**
 * Send an approved template message. The template body is expected to use three
 * variables: {{1}} member name, {{2}} expiry date, {{3}} gym name.
 */
async function sendTemplate(settings, { to, params, languageCode = 'en' }) {
  const payload = {
    messaging_product: 'whatsapp',
    to: String(to || '').replace(/\D/g, ''),
    type: 'template',
    template: {
      name: String(settings.whatsapp_template_name || '').trim(),
      language: { code: languageCode },
      components: [
        {
          type: 'body',
          parameters: params.map((value) => ({ type: 'text', text: String(value).slice(0, 512) })),
        },
      ],
    },
  };
  return postToGraph(settings, payload);
}

async function sendText(settings, { to, body }) {
  const payload = {
    messaging_product: 'whatsapp',
    to: String(to || '').replace(/\D/g, ''),
    type: 'text',
    text: { preview_url: false, body: String(body).slice(0, 4000) },
  };
  return postToGraph(settings, payload);
}

module.exports = { isConfigured, sendTemplate, sendText };
