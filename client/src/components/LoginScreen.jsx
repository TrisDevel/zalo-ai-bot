import React, { useState } from 'react';
import { Terminal, Lock, User, ArrowRight, AlertCircle } from 'lucide-react';

export default function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLogin(username.trim(), password);
      setPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg)' }}>
      <form onSubmit={handleSubmit} className="os-panel w-full max-w-md p-8">
        <div className="flex items-center gap-3.5 pb-6 mb-6" style={{ borderBottom: '1px solid var(--hairline)' }}>
          <div
            className="h-10 w-10 rounded flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', border: '1px solid var(--accent-border)', color: 'var(--accent-strong)' }}
          >
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <div className="os-label">ZALO BOT SPEC // AUTH</div>
            <h1 className="text-lg font-semibold tracking-tight mt-0.5">Zalo AI Bot Studio</h1>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="os-label block mb-1.5">Tên đăng nhập</label>
            <div className="relative">
              <User className="w-4 h-4 os-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
                className="os-input w-full pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="os-label block mb-1.5">Mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 os-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu quản trị"
                autoComplete="current-password"
                required
                className="os-input w-full pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {error && (
          <div
            className="mt-4 flex items-center gap-2 rounded px-3 py-2 text-xs"
            style={{ border: '1px solid rgba(239, 68, 68, 0.4)', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#f87171' }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="os-btn-primary mt-6 w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
        >
          <span>{loading ? 'Đang xác thực...' : 'Đăng nhập'}</span>
          {!loading && <ArrowRight className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
}
