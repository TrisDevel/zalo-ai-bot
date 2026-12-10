import crypto from 'node:crypto';

const ZALO_BOT_API_BASE = 'https://bot-api.zaloplatforms.com';

/**
 * Verifies Zalo Bot Platform webhook secret token (`X-Bot-Api-Secret-Token`).
 */
export function verifyBotSecretToken(headerValue, expectedSecretToken) {
  if (!expectedSecretToken) {
    return { valid: false, reason: 'Chưa cấu hình Secret Token cho Zalo Bot.' };
  }
  if (!headerValue || typeof headerValue !== 'string') {
    return { valid: false, reason: 'Thiếu header X-Bot-Api-Secret-Token.' };
  }
  const a = Buffer.from(headerValue.trim(), 'utf8');
  const b = Buffer.from(expectedSecretToken.trim(), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Header X-Bot-Api-Secret-Token không khớp.' };
  }
  return { valid: true };
}

/**
 * Verifies Zalo OA Webhook v3 signature header (`X-ZEvent-Signature`).
 * Spec: mac=sha256(appId + data + timestamp + oaSecretKey)
 */
export function verifyZaloSignature(rawBody, signatureHeader, appId, oaSecretKey) {
  if (!oaSecretKey || !appId) {
    return { valid: false, reason: 'Thiếu App ID hoặc OA Secret Key để xác thực chữ ký.' };
  }
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { valid: false, reason: 'Thiếu header X-ZEvent-Signature.' };
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { valid: false, reason: 'Payload không phải JSON hợp lệ.' };
  }

  const providedMac = signatureHeader.replace(/^mac=/i, '').trim().toLowerCase();
  const timestamp = String(payload.timestamp || '');
  const dataPart = rawBody;

  const expectedMac = crypto
    .createHash('sha256')
    .update(`${appId}${dataPart}${timestamp}${oaSecretKey}`)
    .digest('hex')
    .toLowerCase();

  const hmacMac = crypto
    .createHmac('sha256', oaSecretKey)
    .update(dataPart)
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(providedMac, 'utf8');
  const b = Buffer.from(expectedMac, 'utf8');
  const c = Buffer.from(hmacMac, 'utf8');

  const matchesV3 = a.length === b.length && crypto.timingSafeEqual(a, b);
  const matchesHmac = a.length === c.length && crypto.timingSafeEqual(a, c);

  if (matchesV3 || matchesHmac) {
    return { valid: true };
  }
  return { valid: false, reason: 'Chữ ký X-ZEvent-Signature không khớp.' };
}

/**
 * Parses Zalo Bot Platform webhook events (`message.text.received`, etc.)
 * as well as Zalo OA v3 webhook events.
 */
export function parseZaloEvent(payload) {
  if (!payload || typeof payload !== 'object') {
    return { type: 'unknown' };
  }

  const eventName = payload.event_name || payload.event || '';

  // 1. Zalo Bot Platform format (https://bot.zaloplatforms.com/docs/webhook/)
  if (eventName === 'message.text.received' || (payload.message?.chat?.id && payload.message?.text)) {
    const msg = payload.message || {};
    if (msg.from?.is_bot) {
      return { type: 'ignored', eventName: 'bot_message', userId: '', text: '' };
    }
    const chatId = msg.chat?.id || msg.from?.id || '';
    const senderName = msg.from?.display_name || '';
    return {
      type: 'text',
      platform: 'zalo_bot',
      eventName: eventName || 'message.text.received',
      userId: String(chatId),
      senderName,
      text: String(msg.text || '').trim(),
      messageId: msg.message_id || '',
    };
  }

  // 2. Zalo OA v3 follow / unfollow
  if (eventName === 'follow') {
    const userId = payload.follower?.id || payload.sender?.id || payload.user_id || '';
    return { type: 'follow', platform: 'zalo_oa', eventName, userId: String(userId), text: '' };
  }

  if (eventName === 'unfollow') {
    const userId = payload.follower?.id || payload.sender?.id || '';
    return { type: 'unfollow', platform: 'zalo_oa', eventName, userId: String(userId), text: '' };
  }

  // 3. Zalo OA v3 user_send_text
  if (eventName === 'user_send_text' || payload.message?.text) {
    const userId =
      payload.sender?.id ||
      payload.from?.id ||
      payload.user_id ||
      payload.userId ||
      '';
    const text = payload.message?.text || payload.text || '';
    return {
      type: 'text',
      platform: 'zalo_oa',
      eventName: eventName || 'user_send_text',
      userId: String(userId),
      text: String(text).trim(),
      messageId: payload.message?.msg_id || '',
    };
  }

  // 4. Generic custom bot payload fallback: { userId, message }
  if (payload.userId && typeof payload.message === 'string') {
    return {
      type: 'text',
      platform: 'custom',
      eventName: 'custom_text',
      userId: String(payload.userId),
      text: payload.message.trim(),
      messageId: '',
    };
  }

  return { type: 'ignored', eventName: eventName || 'unknown', userId: '', text: '' };
}

/**
 * Calls any Zalo Bot Platform endpoint: /bot${BOT_TOKEN}/${method}
 */
export async function callZaloBotApi(botToken, method, body = {}) {
  if (!botToken) {
    throw new Error('Chưa cấu hình Zalo Bot Token.');
  }
  const url = `${ZALO_BOT_API_BASE}/bot${encodeURIComponent(botToken)}/${method}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(
      `Zalo Bot API (${method}) lỗi (${response.status}): ${data.description || data.message || JSON.stringify(data)}`
    );
  }
  return data;
}

/**
 * Sends a text reply via Zalo Bot Platform (`sendMessage`) or Zalo OA v3 (`oa/message/cs`).
 */
export async function sendZaloMessage({ platform, botToken, accessToken, userId, text, dryRunMode }) {
  if (dryRunMode) {
    return {
      sent: false,
      dryRun: true,
      detail: 'Dry-run mode đang bật: không gửi request ra Zalo API thật.',
    };
  }

  if (!userId) {
    throw new Error('Thiếu chat_id / userId người nhận trên Zalo.');
  }

  if (platform === 'zalo_bot' || (!accessToken && botToken)) {
    const data = await callZaloBotApi(botToken, 'sendMessage', {
      chat_id: String(userId),
      text: String(text).slice(0, 2000),
    });
    return { sent: true, dryRun: false, platform: 'zalo_bot', data };
  }

  if (!accessToken) {
    throw new Error('Chưa cấu hình Zalo OA Access Token.');
  }

  const response = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      access_token: accessToken,
    },
    body: JSON.stringify({
      recipient: { user_id: String(userId) },
      message: { text: String(text) },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data.error !== undefined && data.error !== 0)) {
    throw new Error(`Zalo OA API lỗi (${response.status}): ${data.message || JSON.stringify(data)}`);
  }

  return { sent: true, dryRun: false, platform: 'zalo_oa', data };
}
