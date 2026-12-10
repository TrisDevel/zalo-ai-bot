import pg from 'pg';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createDefaultState, maskSecret } from './store.js';
import { hashPassword, verifyPassword } from './auth.js';

const { Pool } = pg;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  match_type TEXT NOT NULL DEFAULT 'contains',
  pattern TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'direct',
  reply TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversations (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conversations_user_created
  ON conversations (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS webhook_logs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_message TEXT NOT NULL,
  matched_rule TEXT,
  reply_source TEXT,
  ai_provider TEXT,
  reply TEXT,
  status TEXT NOT NULL DEFAULT 'ok',
  error TEXT,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  zalo_result JSONB,
  raw_event JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_created
  ON webhook_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS tools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT NOT NULL DEFAULT '',
  match_type TEXT NOT NULL DEFAULT 'regex',
  pattern TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'GET',
  url TEXT NOT NULL,
  headers JSONB NOT NULL DEFAULT '{}'::jsonb,
  body_template TEXT NOT NULL DEFAULT '',
  response_path TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export class PostgresStore {
  constructor(databaseUrl, { jsonFallbackPath, adminUser, adminPassword } = {}) {
    this.pool = new Pool({ connectionString: databaseUrl });
    this.jsonFallbackPath = jsonFallbackPath;
    this.adminUser = adminUser;
    this.adminPassword = adminPassword;
    this.state = createDefaultState();
    this.initialGeneratedPassword = null;
  }

  async init() {
    await this.pool.query(SCHEMA_SQL);

    const { rows: settingRows } = await this.pool.query('SELECT key, value FROM app_settings');
    if (settingRows.length === 0 && this.jsonFallbackPath && fs.existsSync(this.jsonFallbackPath)) {
      await this.migrateFromJsonFile(this.jsonFallbackPath);
    }

    await this.reloadAllFromDb();
    await this.ensureAuth();
  }

  async migrateFromJsonFile(filePath) {
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const defaults = createDefaultState();
      const config = { ...defaults.config, ...(raw.config || {}) };
      config.zalo = { ...defaults.config.zalo, ...(raw.config?.zalo || {}) };
      config.ai = { ...defaults.config.ai, ...(raw.config?.ai || {}) };
      config.messages = { ...defaults.config.messages, ...(raw.config?.messages || {}) };

      await this.upsertSetting('config', config);
      if (raw.auth) {
        await this.upsertSetting('auth', raw.auth);
      }
      if (raw.stats) {
        await this.upsertSetting('stats', raw.stats);
      }

      const rules = Array.isArray(raw.rules) ? raw.rules : defaults.rules;
      for (const r of rules) {
        await this.pool.query(
          `INSERT INTO rules (id, name, enabled, match_type, pattern, mode, reply)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [r.id, r.name, r.enabled !== false, r.matchType || 'contains', r.pattern, r.mode || 'direct', r.reply]
        );
      }

      if (raw.conversations && typeof raw.conversations === 'object') {
        for (const [userId, msgs] of Object.entries(raw.conversations)) {
          for (const m of msgs || []) {
            await this.pool.query(
              `INSERT INTO conversations (user_id, role, content, created_at) VALUES ($1, $2, $3, $4)`,
              [userId, m.role, m.content, m.timestamp || new Date().toISOString()]
            );
          }
        }
      }

      if (Array.isArray(raw.logs)) {
        for (const l of raw.logs.slice(0, 200)) {
          await this.pool.query(
            `INSERT INTO webhook_logs
             (id, source, user_id, user_message, matched_rule, reply_source, ai_provider, reply, status, error, latency_ms, zalo_result, raw_event, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
             ON CONFLICT (id) DO NOTHING`,
            [
              l.id || `log-${crypto.randomBytes(4).toString('hex')}`,
              l.source || 'unknown',
              l.userId || '-',
              l.userMessage || '',
              l.matchedRule || null,
              l.replySource || null,
              l.aiProvider || null,
              l.reply || '',
              l.status || 'ok',
              l.error || null,
              l.latencyMs || 0,
              JSON.stringify(l.zaloResult || null),
              JSON.stringify(l.rawEvent || null),
              l.timestamp || new Date().toISOString(),
            ]
          );
        }
      }
      console.log('[db] Migrated existing data from store.json into PostgreSQL');
    } catch (err) {
      console.error('[db] Failed to migrate store.json:', err.message);
    }
  }

  async reloadAllFromDb() {
    const defaults = createDefaultState();
    const { rows: settings } = await this.pool.query('SELECT key, value FROM app_settings');
    const settingsMap = Object.fromEntries(settings.map((r) => [r.key, r.value]));

    if (!settingsMap.config) {
      await this.upsertSetting('config', defaults.config);
      settingsMap.config = defaults.config;
    }
    if (!settingsMap.stats) {
      await this.upsertSetting('stats', defaults.stats);
      settingsMap.stats = defaults.stats;
    }

    const { rows: ruleRows } = await this.pool.query('SELECT * FROM rules ORDER BY created_at DESC');
    if (ruleRows.length === 0 && settings.length <= 2) {
      for (const r of defaults.rules) {
        await this.pool.query(
          `INSERT INTO rules (id, name, enabled, match_type, pattern, mode, reply)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
          [r.id, r.name, r.enabled, r.matchType, r.pattern, r.mode, r.reply]
        );
      }
    }
    const { rows: finalRules } = await this.pool.query('SELECT * FROM rules ORDER BY created_at DESC');

    const { rows: toolRows } = await this.pool.query('SELECT * FROM tools ORDER BY created_at DESC');
    if (toolRows.length === 0 && !settingsMap.toolsSeeded) {
      for (const t of defaults.tools || []) {
        await this.pool.query(
          `INSERT INTO tools (id, name, enabled, description, match_type, pattern, method, url, headers, body_template, response_path)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) ON CONFLICT (id) DO NOTHING`,
          [t.id, t.name, t.enabled, t.description, t.matchType, t.pattern, t.method, t.url, JSON.stringify(t.headers || {}), t.bodyTemplate || '', t.responsePath || '']
        );
      }
      await this.upsertSetting('toolsSeeded', true);
      await this.upsertSetting('funFactSeeded', true);
    } else if (!settingsMap.funFactSeeded) {
      const funFact = (defaults.tools || []).find((t) => t.id === 'tool-fun-fact');
      if (funFact) {
        await this.pool.query(
          `INSERT INTO tools (id, name, enabled, description, match_type, pattern, method, url, headers, body_template, response_path)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) ON CONFLICT (id) DO NOTHING`,
          [funFact.id, funFact.name, funFact.enabled, funFact.description, funFact.matchType, funFact.pattern, funFact.method, funFact.url, JSON.stringify(funFact.headers || {}), funFact.bodyTemplate || '', funFact.responsePath || '']
        );
      }
      await this.upsertSetting('funFactSeeded', true);
    }
    if (!settingsMap.lunchToolSeeded) {
      const lunchTool = (defaults.tools || []).find((t) => t.id === 'tool-lunch-cmt8');
      if (lunchTool) {
        await this.pool.query(
          `INSERT INTO tools (id, name, enabled, description, match_type, pattern, method, url, headers, body_template, response_path)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) ON CONFLICT (id) DO NOTHING`,
          [lunchTool.id, lunchTool.name, lunchTool.enabled, lunchTool.description, lunchTool.matchType, lunchTool.pattern, lunchTool.method, lunchTool.url, JSON.stringify(lunchTool.headers || {}), lunchTool.bodyTemplate || '', lunchTool.responsePath || '']
        );
      }
      await this.upsertSetting('lunchToolSeeded', true);
    }
    const { rows: finalTools } = await this.pool.query('SELECT * FROM tools ORDER BY created_at DESC');

    const { rows: logRows } = await this.pool.query(
      'SELECT * FROM webhook_logs ORDER BY created_at DESC LIMIT 200'
    );
    const { rows: convRows } = await this.pool.query(
      'SELECT user_id, role, content, created_at FROM conversations ORDER BY created_at ASC'
    );

    const conversations = {};
    for (const row of convRows) {
      if (!conversations[row.user_id]) conversations[row.user_id] = [];
      conversations[row.user_id].push({
        role: row.role,
        content: row.content,
        timestamp: row.created_at,
      });
    }

    this.state = {
      config: settingsMap.config,
      auth: settingsMap.auth || {},
      stats: settingsMap.stats,
      rules: finalRules.map((r) => ({
        id: r.id,
        name: r.name,
        enabled: r.enabled,
        matchType: r.match_type,
        pattern: r.pattern,
        mode: r.mode,
        reply: r.reply,
      })),
      tools: finalTools.map((t) => ({
        id: t.id,
        name: t.name,
        enabled: t.enabled,
        description: t.description || '',
        matchType: t.match_type,
        pattern: t.pattern,
        method: t.method || 'GET',
        url: t.url,
        headers: t.headers || {},
        bodyTemplate: t.body_template || '',
        responsePath: t.response_path || '',
      })),
      logs: logRows.map((l) => ({
        id: l.id,
        timestamp: l.created_at,
        source: l.source,
        userId: l.user_id,
        userMessage: l.user_message,
        matchedRule: l.matched_rule,
        replySource: l.reply_source,
        aiProvider: l.ai_provider,
        reply: l.reply,
        status: l.status,
        error: l.error,
        latencyMs: l.latency_ms,
        zaloResult: l.zalo_result,
        rawEvent: l.raw_event,
      })),
      conversations,
    };
  }

  async upsertSetting(key, value) {
    await this.pool.query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(value)]
    );
  }

  async ensureAuth() {
    let changed = false;
    if (!this.state.auth || typeof this.state.auth !== 'object') {
      this.state.auth = {};
      changed = true;
    }
    if (!this.state.auth.sessionSecret) {
      this.state.auth.sessionSecret = crypto.randomBytes(32).toString('hex');
      changed = true;
    }
    if (!this.state.auth.username) {
      this.state.auth.username = this.adminUser || process.env.ADMIN_USER || 'admin';
      changed = true;
    }
    if (!this.state.auth.passwordHash) {
      const pass = this.adminPassword || process.env.ADMIN_PASS || crypto.randomBytes(6).toString('base64url');
      this.state.auth.passwordHash = hashPassword(pass);
      this.initialGeneratedPassword = pass;
      changed = true;
    }
    if (changed) {
      await this.upsertSetting('auth', this.state.auth);
    }
  }

  verifyLogin(username, password) {
    const auth = this.state.auth || {};
    if (!username || !password) return false;
    if (String(username).trim() !== auth.username) return false;
    return verifyPassword(String(password), auth.passwordHash);
  }

  updateCredentials({ username, newPassword }) {
    if (typeof username === 'string' && username.trim()) {
      this.state.auth.username = username.trim();
    }
    if (typeof newPassword === 'string' && newPassword.length >= 6) {
      this.state.auth.passwordHash = hashPassword(newPassword);
    }
    this.upsertSetting('auth', this.state.auth).catch((e) => console.error('[db] auth save:', e.message));
  }

  getPublicConfig() {
    const { config } = this.state;
    return {
      botEnabled: config.botEnabled,
      zalo: {
        platform: config.zalo.platform || 'zalo_bot',
        botToken: maskSecret(config.zalo.botToken),
        hasBotToken: Boolean(config.zalo.botToken),
        secretToken: maskSecret(config.zalo.secretToken),
        hasSecretToken: Boolean(config.zalo.secretToken),
        appId: config.zalo.appId,
        oaSecretKey: maskSecret(config.zalo.oaSecretKey),
        hasOaSecretKey: Boolean(config.zalo.oaSecretKey),
        accessToken: maskSecret(config.zalo.accessToken),
        hasAccessToken: Boolean(config.zalo.accessToken),
        refreshToken: maskSecret(config.zalo.refreshToken),
        hasRefreshToken: Boolean(config.zalo.refreshToken),
        verifyToken: config.zalo.verifyToken,
        verifySignature: config.zalo.verifySignature,
        dryRunMode: config.zalo.dryRunMode,
      },
      ai: {
        provider: config.ai.provider,
        apiKey: maskSecret(config.ai.apiKey),
        hasApiKey: Boolean(config.ai.apiKey),
        baseUrl: config.ai.baseUrl,
        model: config.ai.model,
        systemPrompt: config.ai.systemPrompt,
        temperature: config.ai.temperature,
        maxTokens: config.ai.maxTokens,
        historyLimit: config.ai.historyLimit,
      },
      messages: { ...config.messages },
      flowEdges: Array.isArray(config.flowEdges) ? config.flowEdges : [],
    };
  }

  updateConfig(patch) {
    const next = structuredClone(this.state.config);
    if (typeof patch.botEnabled === 'boolean') next.botEnabled = patch.botEnabled;

    if (patch.zalo && typeof patch.zalo === 'object') {
      const z = patch.zalo;
      if (['zalo_bot', 'zalo_oa'].includes(z.platform)) next.zalo.platform = z.platform;
      if (typeof z.appId === 'string') next.zalo.appId = z.appId.trim();
      if (typeof z.verifyToken === 'string') next.zalo.verifyToken = z.verifyToken.trim();
      if (typeof z.verifySignature === 'boolean') next.zalo.verifySignature = z.verifySignature;
      if (typeof z.dryRunMode === 'boolean') next.zalo.dryRunMode = z.dryRunMode;
      for (const field of ['botToken', 'secretToken', 'oaSecretKey', 'accessToken', 'refreshToken']) {
        const clearKey = `clear${field[0].toUpperCase()}${field.slice(1)}`;
        if (z[clearKey]) next.zalo[field] = '';
        else if (typeof z[field] === 'string' && z[field].trim() && !z[field].includes('...')) {
          next.zalo[field] = z[field].trim();
        }
      }
    }

    if (patch.ai && typeof patch.ai === 'object') {
      const a = patch.ai;
      if (typeof a.provider === 'string') next.ai.provider = a.provider.trim();
      if (typeof a.baseUrl === 'string') next.ai.baseUrl = a.baseUrl.trim();
      if (typeof a.model === 'string') next.ai.model = a.model.trim();
      if (typeof a.systemPrompt === 'string') next.ai.systemPrompt = a.systemPrompt;
      if (Number.isFinite(Number(a.temperature))) next.ai.temperature = Math.min(2, Math.max(0, Number(a.temperature)));
      if (Number.isFinite(Number(a.maxTokens))) next.ai.maxTokens = Math.min(8192, Math.max(50, Math.round(Number(a.maxTokens))));
      if (Number.isFinite(Number(a.historyLimit))) next.ai.historyLimit = Math.min(40, Math.max(0, Math.round(Number(a.historyLimit))));
      if (a.clearApiKey) next.ai.apiKey = '';
      else if (typeof a.apiKey === 'string' && a.apiKey.trim() && !a.apiKey.includes('...')) {
        next.ai.apiKey = a.apiKey.trim();
      }
    }

    if (patch.messages && typeof patch.messages === 'object') {
      if (typeof patch.messages.welcomeMessage === 'string') next.messages.welcomeMessage = patch.messages.welcomeMessage;
      if (typeof patch.messages.fallbackMessage === 'string') next.messages.fallbackMessage = patch.messages.fallbackMessage;
    }

    if (Array.isArray(patch.flowEdges)) {
      next.flowEdges = patch.flowEdges
        .filter((e) => e && e.source && e.target)
        .map((e) => ({
          id: String(e.id || `edge-${e.source}-${e.target}`),
          source: String(e.source),
          target: String(e.target),
          sourceHandle: e.sourceHandle ? String(e.sourceHandle) : null,
          targetHandle: e.targetHandle ? String(e.targetHandle) : null,
        }));
    }

    this.state.config = next;
    this.upsertSetting('config', next).catch((e) => console.error('[db] config save:', e.message));
    return this.getPublicConfig();
  }

  getRules() {
    return this.state.rules;
  }

  addRule(input) {
    const rule = {
      id: `rule-${crypto.randomBytes(4).toString('hex')}`,
      name: String(input.name || 'Luật mới').trim(),
      enabled: input.enabled !== false,
      matchType: ['contains', 'exact', 'regex'].includes(input.matchType) ? input.matchType : 'contains',
      pattern: String(input.pattern || '').trim(),
      mode: ['direct', 'context'].includes(input.mode) ? input.mode : 'direct',
      reply: String(input.reply || '').trim(),
    };
    this.state.rules.unshift(rule);
    this.pool
      .query(
        `INSERT INTO rules (id, name, enabled, match_type, pattern, mode, reply) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [rule.id, rule.name, rule.enabled, rule.matchType, rule.pattern, rule.mode, rule.reply]
      )
      .catch((e) => console.error('[db] addRule:', e.message));
    return rule;
  }

  updateRule(id, patch) {
    const idx = this.state.rules.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const current = this.state.rules[idx];
    const updated = {
      ...current,
      name: patch.name !== undefined ? String(patch.name).trim() : current.name,
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
      matchType: ['contains', 'exact', 'regex'].includes(patch.matchType) ? patch.matchType : current.matchType,
      pattern: patch.pattern !== undefined ? String(patch.pattern).trim() : current.pattern,
      mode: ['direct', 'context'].includes(patch.mode) ? patch.mode : current.mode,
      reply: patch.reply !== undefined ? String(patch.reply).trim() : current.reply,
    };
    this.state.rules[idx] = updated;
    this.pool
      .query(
        `UPDATE rules SET name=$2, enabled=$3, match_type=$4, pattern=$5, mode=$6, reply=$7 WHERE id=$1`,
        [updated.id, updated.name, updated.enabled, updated.matchType, updated.pattern, updated.mode, updated.reply]
      )
      .catch((e) => console.error('[db] updateRule:', e.message));
    return updated;
  }

  deleteRule(id) {
    const before = this.state.rules.length;
    this.state.rules = this.state.rules.filter((r) => r.id !== id);
    if (this.state.rules.length === before) return false;
    this.pool.query('DELETE FROM rules WHERE id = $1', [id]).catch((e) => console.error('[db] deleteRule:', e.message));
    return true;
  }

  matchRule(text) {
    if (!text) return null;
    const normalized = text.trim().toLowerCase();
    for (const rule of this.state.rules) {
      if (!rule.enabled || !rule.pattern) continue;
      const pattern = rule.pattern.trim();
      if (rule.matchType === 'exact' && normalized === pattern.toLowerCase()) return rule;
      if (rule.matchType === 'contains' && normalized.includes(pattern.toLowerCase())) return rule;
      if (rule.matchType === 'regex') {
        try {
          if (new RegExp(pattern, 'i').test(text)) return rule;
        } catch {
          // ignore invalid regex
        }
      }
    }
    return null;
  }

  getTools() {
    return this.state.tools || [];
  }

  addTool(input) {
    if (!Array.isArray(this.state.tools)) this.state.tools = [];
    const tool = {
      id: `tool-${crypto.randomBytes(4).toString('hex')}`,
      name: String(input.name || 'Tool API mới').trim(),
      enabled: input.enabled !== false,
      description: String(input.description || '').trim(),
      matchType: ['contains', 'exact', 'regex'].includes(input.matchType) ? input.matchType : 'regex',
      pattern: String(input.pattern || '').trim(),
      method: ['GET', 'POST', 'PUT'].includes(String(input.method || 'GET').toUpperCase())
        ? String(input.method).toUpperCase()
        : 'GET',
      url: String(input.url || '').trim(),
      headers: input.headers && typeof input.headers === 'object' ? input.headers : {},
      bodyTemplate: String(input.bodyTemplate || ''),
      responsePath: String(input.responsePath || '').trim(),
    };
    this.state.tools.unshift(tool);
    this.pool
      .query(
        `INSERT INTO tools (id, name, enabled, description, match_type, pattern, method, url, headers, body_template, response_path)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)`,
        [tool.id, tool.name, tool.enabled, tool.description, tool.matchType, tool.pattern, tool.method, tool.url, JSON.stringify(tool.headers), tool.bodyTemplate, tool.responsePath]
      )
      .catch((e) => console.error('[db] addTool:', e.message));
    return tool;
  }

  updateTool(id, patch) {
    if (!Array.isArray(this.state.tools)) return null;
    const idx = this.state.tools.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const current = this.state.tools[idx];
    const updated = {
      ...current,
      name: patch.name !== undefined ? String(patch.name).trim() : current.name,
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
      description: patch.description !== undefined ? String(patch.description).trim() : current.description,
      matchType: ['contains', 'exact', 'regex'].includes(patch.matchType) ? patch.matchType : current.matchType,
      pattern: patch.pattern !== undefined ? String(patch.pattern).trim() : current.pattern,
      method: ['GET', 'POST', 'PUT'].includes(String(patch.method || '').toUpperCase())
        ? String(patch.method).toUpperCase()
        : current.method,
      url: patch.url !== undefined ? String(patch.url).trim() : current.url,
      headers: patch.headers && typeof patch.headers === 'object' ? patch.headers : current.headers,
      bodyTemplate: patch.bodyTemplate !== undefined ? String(patch.bodyTemplate) : current.bodyTemplate,
      responsePath: patch.responsePath !== undefined ? String(patch.responsePath).trim() : current.responsePath,
    };
    this.state.tools[idx] = updated;
    this.pool
      .query(
        `UPDATE tools SET name=$2, enabled=$3, description=$4, match_type=$5, pattern=$6, method=$7, url=$8, headers=$9::jsonb, body_template=$10, response_path=$11 WHERE id=$1`,
        [updated.id, updated.name, updated.enabled, updated.description, updated.matchType, updated.pattern, updated.method, updated.url, JSON.stringify(updated.headers), updated.bodyTemplate, updated.responsePath]
      )
      .catch((e) => console.error('[db] updateTool:', e.message));
    return updated;
  }

  deleteTool(id) {
    if (!Array.isArray(this.state.tools)) return false;
    const before = this.state.tools.length;
    this.state.tools = this.state.tools.filter((t) => t.id !== id);
    if (this.state.tools.length === before) return false;
    this.pool.query('DELETE FROM tools WHERE id = $1', [id]).catch((e) => console.error('[db] deleteTool:', e.message));
    return true;
  }

  matchTools(text) {
    if (!text) return [];
    const normalized = text.trim().toLowerCase();
    const matched = [];
    for (const tool of this.state.tools || []) {
      if (!tool.enabled || !tool.pattern || !tool.url) continue;
      const pattern = tool.pattern.trim();
      if (tool.matchType === 'exact' && normalized === pattern.toLowerCase()) matched.push(tool);
      else if (tool.matchType === 'contains' && normalized.includes(pattern.toLowerCase())) matched.push(tool);
      else if (tool.matchType === 'regex') {
        try {
          if (new RegExp(pattern, 'i').test(text)) matched.push(tool);
        } catch {
          // ignore invalid regex
        }
      }
    }
    return matched;
  }

  getHistory(userId, limit) {
    if (!limit || limit <= 0) return [];
    const list = this.state.conversations[userId] || [];
    return list.slice(-limit);
  }

  appendHistory(userId, role, content) {
    if (!this.state.conversations[userId]) this.state.conversations[userId] = [];
    this.state.conversations[userId].push({ role, content, timestamp: new Date().toISOString() });
    if (this.state.conversations[userId].length > 40) {
      this.state.conversations[userId] = this.state.conversations[userId].slice(-40);
    }
    this.pool
      .query('INSERT INTO conversations (user_id, role, content) VALUES ($1, $2, $3)', [userId, role, content])
      .catch((e) => console.error('[db] appendHistory:', e.message));
  }

  clearHistory(userId) {
    delete this.state.conversations[userId];
    this.pool
      .query('DELETE FROM conversations WHERE user_id = $1', [userId])
      .catch((e) => console.error('[db] clearHistory:', e.message));
  }

  addLog(entry) {
    const record = {
      id: `log-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.state.logs.unshift(record);
    if (this.state.logs.length > 200) this.state.logs = this.state.logs.slice(0, 200);

    this.state.stats.totalMessages += 1;
    if (entry.status === 'error') this.state.stats.errors += 1;
    else if (entry.replySource === 'rule') this.state.stats.ruleHits += 1;
    else if (entry.replySource === 'ai' || entry.replySource === 'welcome') this.state.stats.aiReplies += 1;

    this.pool
      .query(
        `INSERT INTO webhook_logs
         (id, source, user_id, user_message, matched_rule, reply_source, ai_provider, reply, status, error, latency_ms, zalo_result, raw_event, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          record.id,
          record.source || 'unknown',
          record.userId || '-',
          record.userMessage || '',
          record.matchedRule || null,
          record.replySource || null,
          record.aiProvider || null,
          record.reply || '',
          record.status || 'ok',
          record.error || null,
          record.latencyMs || 0,
          JSON.stringify(record.zaloResult || null),
          JSON.stringify(record.rawEvent || null),
          record.timestamp,
        ]
      )
      .catch((e) => console.error('[db] addLog:', e.message));
    this.upsertSetting('stats', this.state.stats).catch((e) => console.error('[db] stats save:', e.message));
    return record;
  }

  clearLogs() {
    this.state.logs = [];
    this.pool.query('DELETE FROM webhook_logs').catch((e) => console.error('[db] clearLogs:', e.message));
  }

  getStats() {
    return {
      ...this.state.stats,
      activeUsers: Object.keys(this.state.conversations).length,
      rulesCount: this.state.rules.filter((r) => r.enabled).length,
    };
  }

  async close() {
    await this.pool.end();
  }
}
