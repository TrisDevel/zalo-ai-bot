import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';
import { PostgresStore } from './db.js';
import {
  verifyBotSecretToken,
  verifyZaloSignature,
  parseZaloEvent,
  sendZaloMessage,
  callZaloBotApi,
} from './zalo.js';
import { generateAIReply } from './ai.js';
import { executeTool } from './tools.js';
import {
  signSession,
  getSessionFromRequest,
  buildSessionCookie,
  buildClearSessionCookie,
} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'client', 'dist');
const PUBLIC_DIR = fs.existsSync(DIST_DIR) ? DIST_DIR : path.join(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-ZEvent-Signature',
    ...extraHeaders,
  });
  res.end(body);
}

function readRawBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload quá lớn'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function processIncomingMessage(store, { source, userId, text, eventType, rawEvent }) {
  const startedAt = Date.now();
  const { config } = store.state;

  if (!config.botEnabled) {
    const log = store.addLog({
      source,
      userId,
      userMessage: text || `[${eventType}]`,
      replySource: 'paused',
      reply: '',
      status: 'paused',
      latencyMs: Date.now() - startedAt,
      rawEvent,
    });
    return { skipped: true, reason: 'Bot đang tạm tắt', log };
  }

  if (eventType === 'follow') {
    const reply = config.messages.welcomeMessage || 'Xin chào!';
    let zaloResult = { sent: false, dryRun: true };
    if (source === 'zalo') {
      zaloResult = await sendZaloMessage({
        platform: config.zalo.platform,
        botToken: config.zalo.botToken,
        accessToken: config.zalo.accessToken,
        userId,
        text: reply,
        dryRunMode: config.zalo.dryRunMode,
      });
    }
    const log = store.addLog({
      source,
      userId,
      userMessage: '[Sự kiện: Follow OA]',
      replySource: 'welcome',
      reply,
      status: 'ok',
      latencyMs: Date.now() - startedAt,
      zaloResult,
      rawEvent,
    });
    return { reply, replySource: 'welcome', zaloResult, log };
  }

  const matchedRule = store.matchRule(text);
  const patternMatchedTools = typeof store.matchTools === 'function' ? store.matchTools(text) : [];
  const customEdges = Array.isArray(config.flowEdges) ? config.flowEdges : [];
  const allTools = typeof store.getTools === 'function' ? store.getTools() : [];

  // Also trigger any Tools explicitly wired from the matched Rule via custom flowEdges!
  const wiredTools = [];
  if (matchedRule) {
    const linkedToolIds = new Set(
      customEdges.filter((e) => e.source === matchedRule.id).map((e) => e.target)
    );
    for (const t of allTools) {
      if (t.enabled && linkedToolIds.has(t.id)) {
        wiredTools.push(t);
      }
    }
  }

  // Merge unique tools (wired tools + pattern-matched tools)
  const toolMap = new Map();
  for (const t of [...wiredTools, ...patternMatchedTools]) {
    toolMap.set(t.id, t);
  }
  const matchedTools = [...toolMap.values()];

  let reply = '';
  let replySource = 'ai';
  let aiMeta = { provider: config.ai.provider, model: config.ai.model };
  let aiError = null;
  let toolResults = [];

  // If a Rule is explicitly wired to a Tool, let the Tool + AI pipeline run instead of short-circuiting direct!
  if (matchedRule && matchedRule.mode === 'direct' && wiredTools.length === 0) {
    reply = matchedRule.reply;
    replySource = 'rule';
  } else {
    const history = store.getHistory(userId, config.ai.historyLimit);
    const contextParts = [];
    if (matchedRule && matchedRule.mode === 'context') {
      contextParts.push(matchedRule.reply);
    }

    if (matchedTools.length > 0) {
      toolResults = await Promise.all(matchedTools.map((t) => executeTool(t, text)));
      for (const tr of toolResults) {
        if (tr.ok) {
          contextParts.push(
            `[Dữ liệu thời gian thực từ Tool API "${tr.toolName}"]:\n${tr.text}\nHãy sử dụng chính xác dữ liệu trên để trả lời câu hỏi của người dùng bằng tiếng Việt tự nhiên, ngắn gọn.`
          );
        } else {
          contextParts.push(
            `[Tool API "${tr.toolName}" gặp lỗi: ${tr.error}] — Hãy báo ngắn gọn rằng hiện không lấy được dữ liệu từ API.`
          );
        }
      }
    }

    const result = await generateAIReply({
      aiConfig: config.ai,
      history,
      userMessage: text,
      contextNote: contextParts.join('\n\n'),
      fallbackMessage: config.messages.fallbackMessage,
    });
    reply = result.reply;
    aiMeta = { provider: result.provider, model: result.model };
    aiError = result.error || null;
  }

  store.appendHistory(userId, 'user', text);
  store.appendHistory(userId, 'assistant', reply);

  let zaloResult = { sent: false, dryRun: true };
  if (source === 'zalo') {
    zaloResult = await sendZaloMessage({
      platform: config.zalo.platform,
      botToken: config.zalo.botToken,
      accessToken: config.zalo.accessToken,
      userId,
      text: reply,
      dryRunMode: config.zalo.dryRunMode,
    });
  }

  const toolLabel =
    toolResults.length > 0
      ? ` + Tool(${toolResults.map((t) => t.toolName).join(', ')})`
      : '';

  const log = store.addLog({
    source,
    userId,
    userMessage: text,
    matchedRule: matchedRule ? matchedRule.name : null,
    replySource,
    aiProvider: replySource === 'ai' ? `${aiMeta.provider} (${aiMeta.model})${toolLabel}` : 'Rule',
    reply,
    status: aiError ? 'error' : 'ok',
    error: aiError,
    latencyMs: Date.now() - startedAt,
    zaloResult,
    rawEvent,
  });

  return {
    reply,
    replySource,
    matchedRule: matchedRule ? matchedRule.name : null,
    toolCalls: toolResults,
    aiMeta,
    aiError,
    zaloResult,
    log,
  };
}

export function createAppServer({ storePath, databaseUrl, adminUser, adminPassword } = {}) {
  const dbUrl = databaseUrl ?? process.env.DATABASE_URL;
  const store = dbUrl
    ? new PostgresStore(dbUrl, {
        jsonFallbackPath: storePath || path.join(__dirname, '..', 'data', 'store.json'),
        adminUser,
        adminPassword,
      })
    : new Store(storePath, { adminUser, adminPassword });

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-ZEvent-Signature',
      });
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    try {
      // Health check
      if (req.method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, {
          ok: true,
          db: store instanceof PostgresStore ? 'postgres' : 'json',
          uptime: Math.round(process.uptime()),
        });
      }

      // Built-in random lunch spot API (<= 500m around Viettel Complex 285 CMT8, Q.10, HCM)
      if (req.method === 'GET' && pathname === '/api/public/lunch-cmt8') {
        const spots = [
          { name: 'Bao Bei', address: 'Tầng 2, Viettel Complex (285 CMT8)', distance: '0m', category: 'Món Hoa / Dimsum', note: 'Máy lạnh, set cơm văn phòng' },
          { name: 'Manwah', address: 'Tầng 2, Viettel Complex (285 CMT8)', distance: '0m', category: 'Lẩu Đài Loan', note: 'Hợp đi nhóm đông, ngồi thoải mái' },
          { name: 'Chay Express', address: 'Tầng G, Viettel Complex (285 CMT8)', distance: '0m', category: 'Đồ chay', note: 'Cơm chay, mì chay nhẹ bụng' },
          { name: 'Cơm văn phòng Gác Bếp', address: '285/53 Cách Mạng Tháng Tám, P.12, Q.10', distance: '~100m', category: 'Cơm nhà', note: 'Đổi món mỗi ngày, giá bình dân, ra món nhanh' },
          { name: 'Hội An Quán', address: '285/94A Cách Mạng Tháng Tám, P.12, Q.10', distance: '~150m', category: 'Miền Trung', note: 'Cơm gà Hội An, mì Quảng, hến xào, nhiều cây xanh' },
          { name: 'Tiệm Ăn Vui Vẻ', address: '285/101 Cách Mạng Tháng Tám, P.12, Q.10', distance: '~170m', category: 'Mì / Sủi cảo', note: 'Mì, sủi cảo, hoành thánh' },
          { name: 'Tấn Tài - Cơm Gà Xối Mỡ', address: '285/103 Cách Mạng Tháng Tám, P.12, Q.10', distance: '~180m', category: 'Cơm gà', note: 'Cơm gà xối mỡ giòn, chắc bụng' },
          { name: 'Bếp Minh Ngọc', address: '285/125/19 Cách Mạng Tháng Tám, P.12, Q.10', distance: '~250m', category: 'Phở / Bún cá', note: 'Phở bò vị Bắc (trong tuần), bún cá (cuối tuần)' },
          { name: 'Phở Bắc Bình (Vân Cù Nam Định)', address: '182 Cách Mạng Tháng Tám, Q.3', distance: '~450m', category: 'Phở Bắc', note: 'Phở bò chuẩn vị Bắc ngay mặt tiền CMT8' },
          { name: 'Matsuya', address: 'Vòng xoay Dân Chủ / đầu đường CMT8', distance: '~450m', category: 'Cơm Nhật', note: 'Cơm bò Gyumeshi, cà ri Nhật, máy lạnh, ăn nhanh' },
          { name: 'Cơm Niêu Hà Đô', address: 'Đường Số 4, Hà Đô Centrosa (đi thông hẻm 285)', distance: '~300m', category: 'Cơm niêu', note: 'Cơm niêu 3 miền, máy lạnh sạch sẽ' },
          { name: 'Ẩm Thực Trần Đà Nẵng', address: 'Tòa Jasmine 1, 200 Ba Tháng Hai (Hà Đô)', distance: '~350m', category: 'Miền Trung', note: 'Bánh tráng cuốn thịt heo, mì Quảng' },
          { name: 'Phố Hàng Phở', address: 'Đường Số 4, Hà Đô Centrosa', distance: '~300m', category: 'Phở', note: 'Khu shophouse mát mẻ' },
          { name: 'Cozy Bistro', address: 'Đường Số 4, Hà Đô Centrosa', distance: '~300m', category: 'Bistro / Ăn nhanh', note: 'Gọn nhẹ, không gian cafe' },
        ];
        const shuffled = [...spots].sort(() => Math.random() - 0.5);
        return sendJson(res, 200, {
          ok: true,
          area: 'Quanh Tòa nhà Viettel Complex (285 CMT8, Q.10) - đi bộ <= 500m',
          pick: shuffled[0],
          alternatives: [shuffled[1], shuffled[2]],
        });
      }

      // Zalo Webhook verification (GET)
      if (req.method === 'GET' && pathname === '/webhook/zalo') {
        const challenge = parsedUrl.searchParams.get('challenge') || parsedUrl.searchParams.get('hub.challenge');
        const verifyToken = parsedUrl.searchParams.get('verify_token') || parsedUrl.searchParams.get('hub.verify_token');
        const configuredToken = store.state.config.zalo.verifyToken;

        if (configuredToken && verifyToken && verifyToken !== configuredToken) {
          return sendJson(res, 403, { ok: false, error: 'Verify token không khớp' });
        }
        if (challenge) {
          res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(challenge);
          return;
        }
        return sendJson(res, 200, { ok: true, message: 'Zalo Webhook endpoint is ready' });
      }

      // Zalo Webhook receiver (POST)
      if (req.method === 'POST' && pathname === '/webhook/zalo') {
        const rawBody = await readRawBody(req);
        const { zalo } = store.state.config;

        if (zalo.verifySignature) {
          if (zalo.platform === 'zalo_bot') {
            const secretHeader = req.headers['x-bot-api-secret-token'];
            const check = verifyBotSecretToken(secretHeader, zalo.secretToken);
            if (!check.valid) {
              store.addLog({
                source: 'zalo',
                userId: '-',
                userMessage: '[Bot Secret Token Failed]',
                replySource: 'security',
                reply: '',
                status: 'error',
                error: check.reason,
                latencyMs: 0,
                rawEvent: rawBody,
              });
              return sendJson(res, 403, { ok: false, error: check.reason });
            }
          } else {
            const sigHeader = req.headers['x-zevent-signature'] || req.headers['X-ZEvent-Signature'];
            const check = verifyZaloSignature(rawBody, sigHeader, zalo.appId, zalo.oaSecretKey);
            if (!check.valid) {
              store.addLog({
                source: 'zalo',
                userId: '-',
                userMessage: '[Webhook Signature Failed]',
                replySource: 'security',
                reply: '',
                status: 'error',
                error: check.reason,
                latencyMs: 0,
                rawEvent: rawBody,
              });
              return sendJson(res, 401, { ok: false, error: check.reason });
            }
          }
        }

        let payload;
        try {
          payload = rawBody ? JSON.parse(rawBody) : {};
        } catch {
          return sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
        }

        const event = parseZaloEvent(payload);
        if (event.type === 'ignored' || event.type === 'unknown' || event.type === 'unfollow') {
          return sendJson(res, 200, { ok: true, ignored: true, eventName: event.eventName });
        }
        if (event.type === 'text' && !event.text) {
          return sendJson(res, 200, { ok: true, ignored: true, reason: 'Empty text' });
        }

        const payloadForAsync = {
          source: 'zalo',
          userId: event.userId || 'zalo-unknown',
          text: event.text,
          eventType: event.type,
          rawEvent: payload,
        };

        // If dryRunMode is on (e.g. local/automated testing), await result;
        // in live mode, ack Zalo immediately with 200 OK so Zalo never times out/retries.
        if (zalo.dryRunMode) {
          const result = await processIncomingMessage(store, payloadForAsync);
          return sendJson(res, 200, { ok: true, ...result });
        }

        sendJson(res, 200, { ok: true, queued: true });
        processIncomingMessage(store, payloadForAsync).catch((err) => {
          console.error('[webhook] Async processing error:', err);
          store.addLog({
            source: 'zalo',
            userId: payloadForAsync.userId,
            userMessage: payloadForAsync.text,
            replySource: 'ai',
            reply: '',
            status: 'error',
            error: err.message,
            latencyMs: 0,
            rawEvent: payload,
          });
        });
        return;
      }

      // Auth endpoints (public)
      if (req.method === 'GET' && pathname === '/api/auth/status') {
        const session = getSessionFromRequest(req, store.state.auth.sessionSecret);
        return sendJson(res, 200, {
          ok: true,
          authenticated: Boolean(session),
          username: session?.username || null,
        });
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const ok = store.verifyLogin(body.username, body.password);
        if (!ok) {
          return sendJson(res, 401, { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' });
        }
        const token = signSession(store.state.auth.username, store.state.auth.sessionSecret);
        const isSecure = req.headers['x-forwarded-proto'] === 'https';
        return sendJson(
          res,
          200,
          { ok: true, username: store.state.auth.username },
          { 'Set-Cookie': buildSessionCookie(token, isSecure) }
        );
      }

      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': buildClearSessionCookie() }
        );
      }

      // Internal service-to-service chat endpoint (e.g. Radio Room @bot)
      if (req.method === 'POST' && pathname === '/api/internal/chat') {
        const expectedSecret = process.env.INTERNAL_BOT_SECRET || 'radio-zalo-internal-2026';
        const providedSecret = req.headers['x-internal-bot-secret'];
        if (!providedSecret || providedSecret !== expectedSecret) {
          return sendJson(res, 401, { ok: false, error: 'Unauthorized internal secret' });
        }
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const userId = String(body.userId || 'radio-room').trim();
        const text = String(body.message || '').trim();
        if (!text) {
          return sendJson(res, 400, { ok: false, error: 'Tin nhắn không được để trống.' });
        }
        const result = await processIncomingMessage(store, {
          source: String(body.source || 'radio-room'),
          userId,
          text,
          eventType: 'text',
          rawEvent: { internal: true, userId, userName: body.userName || '', message: text },
        });
        return sendJson(res, 200, { ok: true, ...result });
      }

      // Require authenticated session for all other /api/* endpoints
      if (pathname.startsWith('/api/')) {
        const session = getSessionFromRequest(req, store.state.auth.sessionSecret);
        if (!session) {
          return sendJson(res, 401, { ok: false, error: 'Vui lòng đăng nhập để tiếp tục.' });
        }
      }

      if (req.method === 'POST' && pathname === '/api/auth/change-password') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        if (!store.verifyLogin(store.state.auth.username, body.currentPassword)) {
          return sendJson(res, 400, { ok: false, error: 'Mật khẩu hiện tại không đúng.' });
        }
        if (!body.newPassword || String(body.newPassword).length < 6) {
          return sendJson(res, 400, { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
        }
        store.updateCredentials({
          username: body.newUsername,
          newPassword: String(body.newPassword),
        });
        const token = signSession(store.state.auth.username, store.state.auth.sessionSecret);
        const isSecure = req.headers['x-forwarded-proto'] === 'https';
        return sendJson(
          res,
          200,
          { ok: true, username: store.state.auth.username },
          { 'Set-Cookie': buildSessionCookie(token, isSecure) }
        );
      }

      // Management API
      if (req.method === 'GET' && pathname === '/api/config') {
        return sendJson(res, 200, { ok: true, config: store.getPublicConfig() });
      }

      if (req.method === 'POST' && pathname === '/api/config') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const updated = store.updateConfig(body);
        return sendJson(res, 200, { ok: true, config: updated });
      }

      if (req.method === 'GET' && pathname === '/api/ai/models') {
        const { ai } = store.state.config;
        const provider = (ai.provider || 'gemini').toLowerCase();
        if (provider === 'gemini') {
          if (!ai.apiKey) {
            return sendJson(res, 400, { ok: false, error: 'Chưa lưu Gemini API Key.' });
          }
          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(ai.apiKey)}`
          );
          const d = await r.json().catch(() => ({}));
          if (!r.ok) {
            return sendJson(res, r.status, { ok: false, error: d.error?.message || 'Lỗi tải model Gemini' });
          }
          const models = (d.models || [])
            .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
            .map((m) => m.name.replace(/^models\//, ''));
          return sendJson(res, 200, { ok: true, models });
        }
        if (provider === 'ollama') {
          const baseUrl = (ai.baseUrl && !ai.baseUrl.includes('api.openai.com')
            ? ai.baseUrl
            : 'http://localhost:11434'
          ).replace(/\/+$/, '');
          const r = await fetch(`${baseUrl}/api/tags`);
          const d = await r.json().catch(() => ({}));
          const models = (d.models || []).map((m) => m.name);
          return sendJson(res, 200, { ok: true, models });
        }
        return sendJson(res, 200, { ok: true, models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'] });
      }

      // Zalo Bot Platform Management Actions
      if (req.method === 'POST' && pathname === '/api/zalo-bot/get-me') {
        const { botToken } = store.state.config.zalo;
        const result = await callZaloBotApi(botToken, 'getMe', {});
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === 'POST' && pathname === '/api/zalo-bot/set-webhook') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const { botToken, secretToken } = store.state.config.zalo;
        const url = String(body.url || '').trim();
        if (!url.startsWith('https://')) {
          return sendJson(res, 400, { ok: false, error: 'Webhook URL bắt buộc phải dùng HTTPS công khai.' });
        }
        if (!secretToken || secretToken.length < 8 || secretToken.length > 256) {
          return sendJson(res, 400, {
            ok: false,
            error: 'Secret Token phải dài từ 8 đến 256 ký tự (hãy nhập và lưu trước khi đăng ký).',
          });
        }
        const result = await callZaloBotApi(botToken, 'setWebhook', {
          url,
          secret_token: secretToken,
        });
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === 'POST' && pathname === '/api/zalo-bot/webhook-info') {
        const { botToken } = store.state.config.zalo;
        const result = await callZaloBotApi(botToken, 'getWebhookInfo', {});
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === 'POST' && pathname === '/api/zalo-bot/delete-webhook') {
        const { botToken } = store.state.config.zalo;
        const result = await callZaloBotApi(botToken, 'deleteWebhook', {});
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === 'GET' && pathname === '/api/rules') {
        return sendJson(res, 200, { ok: true, rules: store.getRules() });
      }

      if (req.method === 'POST' && pathname === '/api/rules') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        if (!body.pattern || !body.reply) {
          return sendJson(res, 400, { ok: false, error: 'Vui lòng nhập từ khóa (pattern) và nội dung trả lời.' });
        }
        const rule = store.addRule(body);
        return sendJson(res, 201, { ok: true, rule });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/rules/')) {
        const id = pathname.slice('/api/rules/'.length);
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const updated = store.updateRule(id, body);
        if (!updated) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy rule.' });
        return sendJson(res, 200, { ok: true, rule: updated });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/rules/')) {
        const id = pathname.slice('/api/rules/'.length);
        const removed = store.deleteRule(id);
        if (!removed) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy rule.' });
        return sendJson(res, 200, { ok: true });
      }

      // Tool Calling APIs
      if (req.method === 'GET' && pathname === '/api/tools') {
        return sendJson(res, 200, { ok: true, tools: store.getTools() });
      }

      if (req.method === 'POST' && pathname === '/api/tools/test') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const result = await executeTool(body, body.sampleMessage || '');
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === 'POST' && pathname === '/api/tools') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        if (!body.pattern || !body.url) {
          return sendJson(res, 400, { ok: false, error: 'Vui lòng nhập từ khóa (pattern) và URL API.' });
        }
        const tool = store.addTool(body);
        return sendJson(res, 201, { ok: true, tool });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/tools/')) {
        const id = pathname.slice('/api/tools/'.length);
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const updated = store.updateTool(id, body);
        if (!updated) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy tool.' });
        return sendJson(res, 200, { ok: true, tool: updated });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/tools/')) {
        const id = pathname.slice('/api/tools/'.length);
        const removed = store.deleteTool(id);
        if (!removed) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy tool.' });
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'GET' && pathname === '/api/logs') {
        return sendJson(res, 200, { ok: true, logs: store.state.logs });
      }

      if (req.method === 'DELETE' && pathname === '/api/logs') {
        store.clearLogs();
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'GET' && pathname === '/api/stats') {
        return sendJson(res, 200, { ok: true, stats: store.getStats() });
      }

      if (req.method === 'POST' && pathname === '/api/test-chat') {
        const body = JSON.parse((await readRawBody(req)) || '{}');
        const userId = String(body.userId || 'demo-user-01').trim();
        const text = String(body.message || '').trim();
        if (!text) {
          return sendJson(res, 400, { ok: false, error: 'Tin nhắn không được để trống.' });
        }
        const result = await processIncomingMessage(store, {
          source: 'simulator',
          userId,
          text,
          eventType: 'text',
          rawEvent: { simulator: true, userId, message: text },
        });
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (req.method === 'POST' && pathname.startsWith('/api/conversations/') && pathname.endsWith('/clear')) {
        const userId = decodeURIComponent(
          pathname.slice('/api/conversations/'.length, -'/clear'.length)
        );
        store.clearHistory(userId);
        return sendJson(res, 200, { ok: true });
      }

      // Static React dashboard files (serves client/dist or public/)
      if (req.method === 'GET') {
        const staticRoot = fs.existsSync(DIST_DIR) ? DIST_DIR : PUBLIC_DIR;
        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const safePath = path.normalize(path.join(staticRoot, relPath));
        if (!safePath.startsWith(staticRoot)) {
          return sendJson(res, 403, { ok: false, error: 'Forbidden' });
        }
        if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
          const ext = path.extname(safePath);
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=31536000, immutable',
          });
          fs.createReadStream(safePath).pipe(res);
          return;
        }
        // SPA fallback to index.html
        const indexPath = path.join(staticRoot, 'index.html');
        if (!pathname.startsWith('/api/') && !pathname.startsWith('/webhook/') && fs.existsSync(indexPath)) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          fs.createReadStream(indexPath).pipe(res);
          return;
        }
      }

      sendJson(res, 404, { ok: false, error: 'Not Found' });
    } catch (err) {
      console.error('[server] Error handling request:', err);
      sendJson(res, 500, { ok: false, error: err.message || 'Internal Server Error' });
    }
  });

  return { server, store };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3005);
  const { server, store } = createAppServer();
  (async () => {
    if (typeof store.init === 'function') {
      await store.init();
      console.log('[db] Connected to PostgreSQL');
    }
    server.listen(port, '0.0.0.0', () => {
      console.log(`Zalo AI Bot Dashboard & Webhook running at http://localhost:${port}`);
      console.log(`Webhook URL (local): http://localhost:${port}/webhook/zalo`);
      if (store.initialGeneratedPassword) {
        console.log(`[AUTH] Initial admin login -> username: ${store.state.auth.username} | password: ${store.initialGeneratedPassword}`);
      }
    });
  })().catch((err) => {
    console.error('[server] Failed to start:', err);
    process.exit(1);
  });
}
