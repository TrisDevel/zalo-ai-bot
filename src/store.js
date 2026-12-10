import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { hashPassword, verifyPassword } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_FILE = path.join(__dirname, '..', 'data', 'store.json');

const DEFAULT_SYSTEM_PROMPT = `Bạn là trợ lý AI chăm sóc khách hàng trên Zalo.
Hãy trả lời ngắn gọn, lịch sự, tự nhiên bằng tiếng Việt, đúng trọng tâm và hữu ích.`;

export function createDefaultState() {
  return {
    config: {
      botEnabled: true,
      zalo: {
        platform: 'zalo_bot',
        botToken: '',
        secretToken: '',
        appId: '',
        oaSecretKey: '',
        accessToken: '',
        refreshToken: '',
        verifyToken: '',
        verifySignature: false,
        dryRunMode: true,
      },
      ai: {
        provider: 'gemini',
        apiKey: '',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gemini-2.5-flash',
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
        temperature: 0.7,
        maxTokens: 600,
        historyLimit: 10,
      },
      messages: {
        welcomeMessage: 'Xin chào! Tôi là trợ lý AI. Bạn cần hỗ trợ thông tin gì ạ?',
        fallbackMessage: 'Xin lỗi, hệ thống AI đang bận. Vui lòng thử lại sau ít phút.',
      },
      flowEdges: [],
    },
    rules: [
      {
        id: 'rule-price',
        name: 'Hỏi bảng giá',
        enabled: true,
        matchType: 'contains',
        pattern: 'bảng giá',
        mode: 'context',
        reply: 'Khách đang hỏi về bảng giá. Hãy giới thiệu ngắn gọn các gói dịch vụ và mời khách để lại SĐT/nhu cầu cụ thể để tư vấn chi tiết.',
      },
      {
        id: 'rule-hotline',
        name: 'Hotline hỗ trợ',
        enabled: true,
        matchType: 'exact',
        pattern: '/hotline',
        mode: 'direct',
        reply: 'Hotline hỗ trợ trực tiếp: 1900 0000 (8:00 - 21:00 hàng ngày).',
      },
    ],
    tools: [
      {
        id: 'tool-weather-hcm',
        name: 'Thời tiết TP.HCM (Open-Meteo)',
        enabled: true,
        description: 'Lấy nhiệt độ, độ ẩm, tốc độ gió hiện tại tại TP.HCM (miễn phí, không cần API key)',
        matchType: 'regex',
        pattern: '(thời tiết|nhiệt độ|trời mưa|nắng|weather)',
        method: 'GET',
        url: 'https://api.open-meteo.com/v1/forecast?latitude=10.7769&longitude=106.7009&current=temperature_2m,relative_humidity_2m,apparent_temperature,rain,wind_speed_10m&timezone=Asia%2FHo_Chi_Minh',
        headers: {},
        bodyTemplate: '',
        responsePath: 'current',
      },
      {
        id: 'tool-fun-fact',
        name: 'Sự thật thú vị (Useless Facts)',
        enabled: true,
        description: 'Lấy một sự thật thú vị ngẫu nhiên để AI dịch sang tiếng Việt kể lại',
        matchType: 'regex',
        pattern: '(fact|sự thật|fun fact|thú vị|kể gì đi)',
        method: 'GET',
        url: 'https://uselessfacts.jsph.pl/api/v2/facts/random?language=en',
        headers: {},
        bodyTemplate: '',
        responsePath: 'text',
      },
      {
        id: 'tool-lunch-cmt8',
        name: 'Gợi ý ăn trưa 285 CMT8 (≤ 500m)',
        enabled: true,
        description: 'Random quán ăn trưa thật trong bán kính đi bộ <= 500m quanh Viettel Complex 285 CMT8',
        matchType: 'regex',
        pattern: '(antrua|ăn trưa|ăn gì|trưa nay|chốt quán|đói bụng)',
        method: 'GET',
        url: 'http://127.0.0.1:3005/api/public/lunch-cmt8',
        headers: {},
        bodyTemplate: '',
        responsePath: '',
      },
    ],
    logs: [],
    conversations: {},
    stats: {
      totalMessages: 0,
      aiReplies: 0,
      ruleHits: 0,
      errors: 0,
    },
  };
}

function deepMerge(target, source) {
  const result = { ...target };
  for (const [key, value] of Object.entries(source || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = deepMerge(result[key] || {}, value);
    } else if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export function maskSecret(value) {
  if (!value || typeof value !== 'string') return '';
  if (value.length <= 8) return '********';
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

export class Store {
  constructor(filePath = DEFAULT_DATA_FILE, { adminUser, adminPassword } = {}) {
    this.filePath = filePath;
    this.state = this.load();
    this.initialGeneratedPassword = null;
    this.ensureAuth({ adminUser, adminPassword });
  }

  ensureAuth({ adminUser, adminPassword } = {}) {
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
      this.state.auth.username = adminUser || process.env.ADMIN_USER || 'admin';
      changed = true;
    }
    if (!this.state.auth.passwordHash) {
      const pass = adminPassword || process.env.ADMIN_PASS || crypto.randomBytes(6).toString('base64url');
      this.state.auth.passwordHash = hashPassword(pass);
      this.initialGeneratedPassword = pass;
      changed = true;
    }
    if (changed) {
      this.save();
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
      // Rotate sessionSecret if desired, or keep current session valid
    }
    this.save();
  }

  load() {
    const defaults = createDefaultState();
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return deepMerge(defaults, parsed);
      }
    } catch (err) {
      console.error('[store] Failed to load store, using defaults:', err.message);
    }
    return defaults;
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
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
    if (typeof patch.botEnabled === 'boolean') {
      next.botEnabled = patch.botEnabled;
    }

    if (patch.zalo && typeof patch.zalo === 'object') {
      const z = patch.zalo;
      if (['zalo_bot', 'zalo_oa'].includes(z.platform)) next.zalo.platform = z.platform;
      if (typeof z.appId === 'string') next.zalo.appId = z.appId.trim();
      if (typeof z.verifyToken === 'string') next.zalo.verifyToken = z.verifyToken.trim();
      if (typeof z.verifySignature === 'boolean') next.zalo.verifySignature = z.verifySignature;
      if (typeof z.dryRunMode === 'boolean') next.zalo.dryRunMode = z.dryRunMode;
      // Only update secret fields if user provided a non-masked value (or explicitly cleared via clear*)
      for (const field of ['botToken', 'secretToken', 'oaSecretKey', 'accessToken', 'refreshToken']) {
        const clearKey = `clear${field[0].toUpperCase()}${field.slice(1)}`;
        if (z[clearKey]) {
          next.zalo[field] = '';
        } else if (typeof z[field] === 'string' && z[field].trim() && !z[field].includes('...')) {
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
      if (Number.isFinite(Number(a.temperature))) {
        next.ai.temperature = Math.min(2, Math.max(0, Number(a.temperature)));
      }
      if (Number.isFinite(Number(a.maxTokens))) {
        next.ai.maxTokens = Math.min(8192, Math.max(50, Math.round(Number(a.maxTokens))));
      }
      if (Number.isFinite(Number(a.historyLimit))) {
        next.ai.historyLimit = Math.min(40, Math.max(0, Math.round(Number(a.historyLimit))));
      }
      if (a.clearApiKey) {
        next.ai.apiKey = '';
      } else if (typeof a.apiKey === 'string' && a.apiKey.trim() && !a.apiKey.includes('...')) {
        next.ai.apiKey = a.apiKey.trim();
      }
    }

    if (patch.messages && typeof patch.messages === 'object') {
      if (typeof patch.messages.welcomeMessage === 'string') {
        next.messages.welcomeMessage = patch.messages.welcomeMessage;
      }
      if (typeof patch.messages.fallbackMessage === 'string') {
        next.messages.fallbackMessage = patch.messages.fallbackMessage;
      }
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
    this.save();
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
    this.save();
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
    this.save();
    return updated;
  }

  deleteRule(id) {
    const before = this.state.rules.length;
    this.state.rules = this.state.rules.filter((r) => r.id !== id);
    if (this.state.rules.length === before) return false;
    this.save();
    return true;
  }

  matchRule(text) {
    if (!text) return null;
    const normalized = text.trim().toLowerCase();
    for (const rule of this.state.rules) {
      if (!rule.enabled || !rule.pattern) continue;
      const pattern = rule.pattern.trim();
      if (rule.matchType === 'exact') {
        if (normalized === pattern.toLowerCase()) return rule;
      } else if (rule.matchType === 'contains') {
        if (normalized.includes(pattern.toLowerCase())) return rule;
      } else if (rule.matchType === 'regex') {
        try {
          const re = new RegExp(pattern, 'i');
          if (re.test(text)) return rule;
        } catch {
          // Ignore invalid regex patterns safely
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
    this.save();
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
    this.save();
    return updated;
  }

  deleteTool(id) {
    if (!Array.isArray(this.state.tools)) return false;
    const before = this.state.tools.length;
    this.state.tools = this.state.tools.filter((t) => t.id !== id);
    if (this.state.tools.length === before) return false;
    this.save();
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
    if (!this.state.conversations[userId]) {
      this.state.conversations[userId] = [];
    }
    this.state.conversations[userId].push({
      role,
      content,
      timestamp: new Date().toISOString(),
    });
    if (this.state.conversations[userId].length > 40) {
      this.state.conversations[userId] = this.state.conversations[userId].slice(-40);
    }
    this.save();
  }

  clearHistory(userId) {
    delete this.state.conversations[userId];
    this.save();
  }

  addLog(entry) {
    const record = {
      id: `log-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.state.logs.unshift(record);
    if (this.state.logs.length > 200) {
      this.state.logs = this.state.logs.slice(0, 200);
    }
    this.state.stats.totalMessages += 1;
    if (entry.status === 'error') {
      this.state.stats.errors += 1;
    } else if (entry.replySource === 'rule') {
      this.state.stats.ruleHits += 1;
    } else if (entry.replySource === 'ai' || entry.replySource === 'welcome') {
      this.state.stats.aiReplies += 1;
    }
    this.save();
    return record;
  }

  clearLogs() {
    this.state.logs = [];
    this.save();
  }

  getStats() {
    return {
      ...this.state.stats,
      activeUsers: Object.keys(this.state.conversations).length,
      rulesCount: this.state.rules.filter((r) => r.enabled).length,
    };
  }
}
