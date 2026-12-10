import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from './api.js';
import LoginScreen from './components/LoginScreen.jsx';
import ChangePasswordModal from './components/ChangePasswordModal.jsx';
import OverviewTab from './components/OverviewTab.jsx';
import ZaloTab from './components/ZaloTab.jsx';
import AiTab from './components/AiTab.jsx';
import RulesTab from './components/RulesTab.jsx';
import LogsTab from './components/LogsTab.jsx';

const TABS = [
  { id: 'overview', label: 'Tổng quan & Test Bot' },
  { id: 'zalo', label: 'Zalo Webhook & Key' },
  { id: 'ai', label: 'Cấu hình AI & Prompt' },
  { id: 'rules', label: 'Luật trả lời nhanh' },
  { id: 'logs', label: 'Nhật ký Webhook' },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('admin');
  const [activeTab, setActiveTab] = useState('overview');

  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState({ totalMessages: 0, aiReplies: 0, ruleHits: 0, activeUsers: 0, errors: 0 });
  const [rules, setRules] = useState([]);
  const [logs, setLogs] = useState([]);

  const [toast, setToast] = useState('');
  const [changePassOpen, setChangePassOpen] = useState(false);

  const webhookUrl = `${window.location.origin}/webhook/zalo`;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  }, []);

  const handleUnauthorized = useCallback(() => {
    setAuthenticated(false);
  }, []);

  const api = useCallback(
    (url, options) => apiRequest(url, options, handleUnauthorized),
    [handleUnauthorized]
  );

  const loadConfig = useCallback(async () => {
    const data = await api('/api/config');
    setConfig(data.config);
  }, [api]);

  const loadStats = useCallback(async () => {
    const data = await api('/api/stats');
    setStats(data.stats);
  }, [api]);

  const loadRules = useCallback(async () => {
    const data = await api('/api/rules');
    setRules(data.rules || []);
  }, [api]);

  const loadLogs = useCallback(async () => {
    const data = await api('/api/logs');
    setLogs(data.logs || []);
  }, [api]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadConfig(), loadStats(), loadRules(), loadLogs()]);
  }, [loadConfig, loadStats, loadRules, loadLogs]);

  useEffect(() => {
    (async () => {
      try {
        const status = await apiRequest('/api/auth/status');
        if (status.authenticated) {
          setAuthenticated(true);
          setUsername(status.username || 'admin');
        }
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (authenticated) {
      loadAll().catch(() => {});
    }
  }, [authenticated, loadAll]);

  const handleLogin = async (user, password) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: user, password }),
    });
    setUsername(data.username || 'admin');
    setAuthenticated(true);
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
    showToast('Đã đăng xuất');
  };

  const handleToggleBot = async (enabled) => {
    await api('/api/config', {
      method: 'POST',
      body: JSON.stringify({ botEnabled: enabled }),
    });
    await loadConfig();
    showToast(enabled ? 'Đã BẬT bot' : 'Đã TẮT bot');
  };

  const handleChangePassword = async (payload) => {
    const data = await api('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.username) setUsername(data.username);
    showToast('Đã cập nhật mật khẩu!');
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    showToast('Đã sao chép Webhook URL!');
  };

  if (!authChecked) {
    return <div className="login-overlay"><div className="muted">Đang tải...</div></div>;
  }

  if (!authenticated) {
    return (
      <>
        <LoginScreen onLogin={handleLogin} />
        <div className={`toast ${toast ? 'show' : ''}`}>{toast}</div>
      </>
    );
  }

  const currentTabObj = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-badge">Z</div>
            <div>
              <div className="brand-title">Zalo AI Bot</div>
              <div className="brand-sub">Webhook &amp; AI Studio</div>
            </div>
          </div>

          <nav className="nav">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`nav-item ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(t.id);
                  if (t.id === 'logs') loadLogs();
                  if (t.id === 'rules') loadRules();
                  if (t.id === 'overview') loadStats();
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <div className="status-row">
              <span>Trạng thái Bot</span>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={Boolean(config?.botEnabled)}
                  onChange={(e) => handleToggleBot(e.target.checked)}
                />
                <span className="slider"></span>
              </label>
            </div>
            <div className="status-hint">
              {config?.botEnabled ? 'Bot đang BẬT (tự động trả lời)' : 'Bot đang TẠM TẮT'}
            </div>
            <div className="auth-footer">
              <span className="muted">{username}</span>
              <div className="row-actions">
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => setChangePassOpen(true)}>
                  Đổi MK
                </button>
                <button type="button" className="btn btn-xs btn-danger" onClick={handleLogout}>
                  Đăng xuất
                </button>
              </div>
            </div>
          </div>
        </aside>

        <main className="main">
          <header className="topbar">
            <div>
              <h1>{currentTabObj.label}</h1>
              <p className="subtitle">Quản lý webhook Zalo Bot, API key AI, prompt tùy biến và kiểm thử trực tiếp</p>
            </div>
            <div className="webhook-pill">
              <span className="pill-label">Webhook:</span>
              <code>{webhookUrl}</code>
              <button type="button" className="btn btn-sm" onClick={copyWebhook}>
                Copy
              </button>
            </div>
          </header>

          {activeTab === 'overview' && (
            <OverviewTab stats={stats} api={api} onRefreshStats={loadStats} showToast={showToast} />
          )}
          {activeTab === 'zalo' && (
            <ZaloTab config={config} webhookUrl={webhookUrl} api={api} onSaved={loadConfig} showToast={showToast} />
          )}
          {activeTab === 'ai' && (
            <AiTab config={config} api={api} onSaved={loadConfig} showToast={showToast} />
          )}
          {activeTab === 'rules' && (
            <RulesTab rules={rules} api={api} onReload={loadRules} showToast={showToast} />
          )}
          {activeTab === 'logs' && (
            <LogsTab
              logs={logs}
              onRefresh={loadLogs}
              onClear={async () => {
                await api('/api/logs', { method: 'DELETE' });
                loadLogs();
                showToast('Đã xóa nhật ký');
              }}
            />
          )}
        </main>
      </div>

      <ChangePasswordModal
        open={changePassOpen}
        onClose={() => setChangePassOpen(false)}
        onSubmit={handleChangePassword}
      />
      <div className={`toast ${toast ? 'show' : ''}`}>{toast}</div>
    </>
  );
}
