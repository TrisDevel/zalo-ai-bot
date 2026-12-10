import React, { useState, useEffect, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import {
  Bot,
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
  { id: 'overview', label: 'Tổng quan & Test Bot', icon: LayoutDashboard },
  { id: 'zalo', label: 'Zalo Webhook & Key', icon: Webhook },
  { id: 'ai', label: 'Cấu hình AI & Prompt', icon: Sparkles },
  { id: 'rules', label: 'Luật trả lời nhanh', icon: Zap },
  { id: 'logs', label: 'Nhật ký Webhook', icon: ScrollText },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('admin');
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState(null);
  const [stats, setStats] = useState({ totalMessages: 0, aiReplies: 0, ruleHits: 0, activeUsers: 0, errors: 0 });
  const [rules, setRules] = useState([]);
  const [logs, setLogs] = useState([]);

  const [copied, setCopied] = useState(false);
  const [changePassOpen, setChangePassOpen] = useState(false);

  const webhookUrl = `${window.location.origin}/webhook/zalo`;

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
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-400">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <>
        <Toaster richColors position="bottom-right" theme="dark" />
        <LoginScreen onLogin={handleLogin} />
      </>
    );
  }

  const currentTabObj = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <>
      <Toaster richColors position="bottom-right" theme="dark" />
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
        {/* Mobile header */}
        <div className="lg:hidden flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm">Zalo AI Bot</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-72 shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-slate-900/60 backdrop-blur-xl p-5 gap-6`}
        >
          <div className="hidden lg:flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-600/25">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight text-white">Zalo AI Bot</div>
              <div className="text-xs text-slate-400">Webhook &amp; AI Studio</div>
            </div>
          </div>

          <nav className="flex flex-col gap-1.5">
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
                    if (t.id === 'rules') loadRules();
                    if (t.id === 'overview') loadStats();
                  }}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30 shadow-sm'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Trạng thái Bot</span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config?.botEnabled)}
                onClick={() => handleToggleBot(!config?.botEnabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                  config?.botEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    config?.botEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  config?.botEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
              />
              <span>{config?.botEnabled ? 'Bot đang BẬT (tự động trả lời)' : 'Bot đang TẠM TẮT'}</span>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400 truncate">{username}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChangePassOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" />
                  Đổi MK
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 border border-red-500/30 px-2 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/25 transition cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  Thoát
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-5 lg:p-8 max-w-6xl w-full mx-auto">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">{currentTabObj.label}</h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Quản lý webhook Zalo Bot, API key AI, prompt tùy biến và kiểm thử trực tiếp
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs">
              <span className="text-slate-400 font-medium">Webhook:</span>
              <code className="text-blue-300 font-mono truncate max-w-[220px] sm:max-w-xs">{webhookUrl}</code>
              <button
                type="button"
                onClick={copyWebhook}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 font-medium text-slate-200 transition cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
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
    </>
  );
}
