import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../src/server.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zalo-bot-test-'));
  const storePath = path.join(tmpDir, 'store.json');
  const { server } = createAppServer({ storePath, adminUser: 'admin', adminPassword: 'test-password-123' });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          }),
      });
    });
  });
}

test('health, config masking, rules, simulator, and Zalo webhook signature', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Health check (public)
    const healthRes = await fetch(`${ctx.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    // 1b. Unauthenticated /api/config must return 401
    const unauthRes = await fetch(`${ctx.baseUrl}/api/config`);
    assert.equal(unauthRes.status, 401);

    // 1c. Wrong password returns 401
    const badLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrong' }),
    });
    assert.equal(badLoginRes.status, 401);

    // 1d. Valid login returns Set-Cookie
    const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'test-password-123' }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    const cookieHeader = setCookie.split(';')[0];
    assert.match(cookieHeader, /^zalo_bot_session=/);

    // 2. Save Zalo OA config & verify secret masking
    const cfgRes = await fetch(`${ctx.baseUrl}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        zalo: {
          platform: 'zalo_oa',
          appId: 'app-123',
          oaSecretKey: 'super-secret-oa-key',
          verifySignature: true,
          dryRunMode: true,
        },
        ai: {
          provider: 'mock',
        },
      }),
    });
    assert.equal(cfgRes.status, 200);
    const cfgData = await cfgRes.json();
    assert.equal(cfgData.config.zalo.hasOaSecretKey, true);
    assert.notEqual(cfgData.config.zalo.oaSecretKey, 'super-secret-oa-key');

    // 3. Simulator direct rule hit (/hotline)
    const simRuleRes = await fetch(`${ctx.baseUrl}/api/test-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ userId: 'u1', message: '/hotline' }),
    });
    const simRule = await simRuleRes.json();
    assert.equal(simRule.replySource, 'rule');
    assert.match(simRule.reply, /1900 0000/);

    // 4. Simulator mock AI reply
    const simAiRes = await fetch(`${ctx.baseUrl}/api/test-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ userId: 'u1', message: 'Xin chào shop' }),
    });
    const simAi = await simAiRes.json();
    assert.equal(simAi.replySource, 'ai');
    assert.match(simAi.reply, /Xin chào shop/);

    // 5. Zalo webhook rejects invalid signature
    const webhookBody = JSON.stringify({
      app_id: 'app-123',
      event_name: 'user_send_text',
      timestamp: '1700000000000',
      sender: { id: 'zalo-user-99' },
      message: { text: '/hotline', msg_id: 'm1' },
    });

    const badSigRes = await fetch(`${ctx.baseUrl}/webhook/zalo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ZEvent-Signature': 'mac=invalid',
      },
      body: webhookBody,
    });
    assert.equal(badSigRes.status, 401);

    // 6. Zalo webhook accepts valid v3 signature
    const validMac = crypto
      .createHash('sha256')
      .update(`app-123${webhookBody}1700000000000super-secret-oa-key`)
      .digest('hex');

    const goodSigRes = await fetch(`${ctx.baseUrl}/webhook/zalo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ZEvent-Signature': `mac=${validMac}`,
      },
      body: webhookBody,
    });
    assert.equal(goodSigRes.status, 200);
    const goodSigData = await goodSigRes.json();
    assert.equal(goodSigData.ok, true);
    assert.equal(goodSigData.replySource, 'rule');
    assert.equal(goodSigData.zaloResult.dryRun, true);

    // 7. Switch to Zalo Bot Platform & verify X-Bot-Api-Secret-Token + message.text.received
    await fetch(`${ctx.baseUrl}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        zalo: {
          platform: 'zalo_bot',
          botToken: '123456:bot-token-abc',
          secretToken: 'my-bot-secret-12345',
          verifySignature: true,
          dryRunMode: true,
        },
      }),
    });

    const botPayload = JSON.stringify({
      event_name: 'message.text.received',
      message: {
        message_id: 'msg-bot-1',
        date: 1750316131602,
        message_type: 'CHAT_TEXT',
        from: { id: 'chat-999', display_name: 'Ted', is_bot: false },
        chat: { id: 'chat-999', chat_type: 'PRIVATE' },
        text: 'Xin chào bot',
      },
    });

    const badBotRes = await fetch(`${ctx.baseUrl}/webhook/zalo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bot-Api-Secret-Token': 'wrong-secret',
      },
      body: botPayload,
    });
    assert.equal(badBotRes.status, 403);

    const goodBotRes = await fetch(`${ctx.baseUrl}/webhook/zalo`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bot-Api-Secret-Token': 'my-bot-secret-12345',
      },
      body: botPayload,
    });
    assert.equal(goodBotRes.status, 200);
    const goodBotData = await goodBotRes.json();
    assert.equal(goodBotData.ok, true);
    assert.equal(goodBotData.replySource, 'ai');
    assert.match(goodBotData.reply, /Xin chào bot/);
  } finally {
    await ctx.close();
  }
});
