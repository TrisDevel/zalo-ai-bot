import React, { useState, useEffect, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import {
  Terminal,
  LayoutDashboard,
  Webhook,
  Sparkles,
  Zap,
  ScrollText,
  Copy,
  Check,
  KeyRound,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { apiRequest } from './api.js';
import LoginScreen from './components/LoginScreen.jsx';
import ChangePasswordModal from './components/ChangePasswordModal.jsx';
import OverviewTab from './components/OverviewTab.jsx';
import ZaloTab from './components/ZaloTab.jsx';
import AiTab from './components/AiTab.jsx';
import RulesTab from './components/RulesTab.jsx';
import LogsTab from './components/LogsTab.jsx';

const TABS = [
  { id: 'overview', code: '01', label: 'Tổng quan & Test Bot', icon: LayoutDashboard },
  { id: 'zalo', code: '02', label: 'Zalo Webhook & Key', icon: Webhook },
  { id: 'ai', code: '03', label: 'Cấu hình AI & Prompt', icon: Sparkles },
  { id: 'rules', code: '04', label: 'Luật trả lời nhanh', icon: Zap },
  { id: 'logs', code: '05', label: 'Nhật ký Webhook', icon: ScrollText },
];

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('zalo_bot_theme') || 'dark');
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('admin');
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState({ totalMessages: 0, aiReplies: 0, ruleHits: 0, activeUsers: 0, errors: 0 });
  const [rules, setRules] = useState([]);
  const [tools, setTools] = useState([]);
  const [logs, setLogs] = useState([]);

  const [copied, setCopied] = useState(false);
  const [changePassOpen, setChangePassOpen] = useState(false);

  const webhookUrl = `${window.location.origin}/webhook/zalo`;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('zalo_bot_theme', theme);
  }, [theme]);

  const showToast = useCallback((msg, type = 'success') => {
    if (type === 'error') toast.error(msg);
    else toast.success(msg);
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

  const loadTools = useCallback(async () => {
    const data = await api('/api/tools');
    setTools(data.tools || []);
  }, [api]);

  const loadLogs = useCallback(async () => {
    const data = await api('/api/logs');
    setLogs(data.logs || []);
  }, [api]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadConfig(), loadStats(), loadRules(), loadTools(), loadLogs()]);
  }, [loadConfig, loadStats, loadRules, loadTools, loadLogs]);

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
    toast.success('Đăng nhập thành công!');
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
    toast.success('Đã đăng xuất');
  };

  const handleToggleBot = async (enabled) => {
    await api('/api/config', {
      method: 'POST',
      body: JSON.stringify({ botEnabled: enabled }),
    });
    await loadConfig();
    toast.success(enabled ? 'Đã BẬT bot' : 'Đã TẮT bot');
  };

  const handleChangePassword = async (payload) => {
    try {
      const data = await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (data.username) setUsername(data.username);
      toast.success('Đã cập nhật mật khẩu!');
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    toast.success('Đã sao chép Webhook URL!');
    setTimeout(() => setCopied(false), 1800);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs os-muted uppercase tracking-widest">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <>
        <Toaster richColors position="bottom-right" theme={theme} />
        <LoginScreen onLogin={handleLogin} />
      </>
    );
  }

  const currentTabObj = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <>
      <Toaster richColors position="bottom-right" theme={theme} />
      <div className="min-h-screen flex flex-col lg:flex-row">
        {/* Mobile header */}
        <div
          className="lg:hidden flex items-center justify-between px-4 py-3"
          style={{ borderBottom: '1px solid var(--hairline)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center gap-2.5">
            <Terminal className="w-4 h-4 os-accent" />
            <span className="font-semibold text-sm">Zalo AI Bot</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="os-btn p-1.5"
              title="Đổi giao diện Sáng / Tối"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="os-btn p-1.5"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Sidebar */}
        <aside
          className={`${mobileMenuOpen ? 'flex' : 'hidden'} lg:flex w-full lg:w-72 shrink-0 flex-col p-5 gap-6`}
          style={{
            borderRight: '1px solid var(--hairline)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div className="hidden lg:flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="h-9 w-9 rounded flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent-strong)',
                }}
              >
                <Terminal className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-sm tracking-tight">Zalo AI Bot</div>
                <div className="os-label" style={{ fontSize: '10px' }}>
                  SPEC // STUDIO
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="os-btn p-1.5"
              title="Đổi giao diện Sáng / Tối"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          <nav className="flex flex-col gap-1">
            <div className="os-label px-2 mb-1.5">Điều hướng</div>
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setMobileMenuOpen(false);
                    if (t.id === 'logs') loadLogs();
                    if (t.id === 'rules') {
                      loadRules();
                      loadTools();
                    }
                    if (t.id === 'overview') loadStats();
                  }}
                  className="flex items-center gap-2.5 rounded px-3 py-2 text-xs font-medium transition cursor-pointer text-left"
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          border: '1px solid var(--accent-border)',
                          color: 'var(--accent-strong)',
                        }
                      : {
                          border: '1px solid transparent',
                          color: 'var(--ink-dim)',
                        }
                  }
                >
                  <span className="text-[10px] opacity-60">{t.code}</span>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto os-subpanel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="os-label">Trạng thái Bot</span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config?.botEnabled)}
                onClick={() => handleToggleBot(!config?.botEnabled)}
                className="relative inline-flex h-5 w-10 items-center rounded-full transition cursor-pointer"
                style={{ backgroundColor: config?.botEnabled ? 'var(--accent)' : 'var(--hairline)' }}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                    config?.botEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs os-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: config?.botEnabled ? '#22c55e' : 'var(--ink-dim)' }}
              />
              <span>{config?.botEnabled ? 'ONLINE // Tự động trả lời' : 'PAUSED // Tạm tắt'}</span>
            </div>

            <div
              className="pt-3 flex items-center justify-between gap-2"
              style={{ borderTop: '1px solid var(--frame-line)' }}
            >
              <span className="text-xs os-muted truncate">{username}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChangePassOpen(true)}
                  className="os-btn inline-flex items-center gap-1 px-2 py-1 text-[11px]"
                >
                  <KeyRound className="w-3 h-3" />
                  Đổi MK
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="os-btn-danger inline-flex items-center gap-1 px-2 py-1 text-[11px]"
                >
                  <LogOut className="w-3 h-3" />
                  Thoát
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main
          className={`flex-1 p-5 lg:p-8 w-full mx-auto ${
            activeTab === 'rules' ? 'max-w-none' : 'max-w-6xl'
          }`}
        >
          <header
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-7"
            style={{ borderBottom: '1px solid var(--hairline)' }}
          >
            <div>
              <div className="os-label mb-1">
                SECTION {currentTabObj.code} // ZALO BOT PLATFORM
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">{currentTabObj.label}</h1>
            </div>
            <div className="os-panel flex items-center gap-2 px-3 py-1.5 text-xs">
              <span className="os-label">WEBHOOK</span>
              <code className="os-accent truncate max-w-[200px] sm:max-w-xs">{webhookUrl}</code>
              <button type="button" onClick={copyWebhook} className="os-btn inline-flex items-center gap-1 px-2 py-1 text-[11px]">
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Đã chép' : 'Copy'}</span>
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
            <RulesTab
              rules={rules}
              tools={tools}
              config={config}
              api={api}
              onReload={loadRules}
              onReloadTools={loadTools}
              onConfigSaved={loadConfig}
              showToast={showToast}
            />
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
    </>
  );
}
