import React, { useState, useEffect } from 'react';
import { Copy, Shuffle, Save, CheckCircle2, Webhook, Trash2, Info, ExternalLink } from 'lucide-react';

export default function ZaloTab({ config, webhookUrl, api, onSaved, showToast }) {
  const [platform, setPlatform] = useState('zalo_bot');
  const [botToken, setBotToken] = useState('');
  const [secretToken, setSecretToken] = useState('');
  const [appId, setAppId] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [oaSecretKey, setOaSecretKey] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [verifySignature, setVerifySignature] = useState(false);
  const [dryRunMode, setDryRunMode] = useState(true);
  const [apiResult, setApiResult] = useState('');

  useEffect(() => {
    if (!config?.zalo) return;
    const z = config.zalo;
    setPlatform(z.platform || 'zalo_bot');
    setBotToken(z.botToken || '');
    setSecretToken(z.secretToken || '');
    setAppId(z.appId || '');
    setVerifyToken(z.verifyToken || '');
    setOaSecretKey(z.oaSecretKey || '');
    setAccessToken(z.accessToken || '');
    setRefreshToken(z.refreshToken || '');
    setVerifySignature(Boolean(z.verifySignature));
    setDryRunMode(Boolean(z.dryRunMode));
  }, [config]);

  const generateSecret = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    const arr = new Uint8Array(24);
    crypto.getRandomValues(arr);
    let token = '';
    for (const b of arr) token += chars[b % chars.length];
    setSecretToken(token);
    showToast('Đã tạo Secret Token ngẫu nhiên (nhớ bấm Lưu)');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      zalo: { platform, appId, verifyToken, verifySignature, dryRunMode },
    };
    if (botToken.trim()) payload.zalo.botToken = botToken.trim();
    if (secretToken.trim()) payload.zalo.secretToken = secretToken.trim();
    if (oaSecretKey.trim()) payload.zalo.oaSecretKey = oaSecretKey.trim();
    if (accessToken.trim()) payload.zalo.accessToken = accessToken.trim();
    if (refreshToken.trim()) payload.zalo.refreshToken = refreshToken.trim();

    try {
      await api('/api/config', { method: 'POST', body: JSON.stringify(payload) });
      await onSaved();
      showToast('Đã lưu cấu hình Zalo!');
    } catch (err) {
      showToast(`Lỗi lưu cấu hình: ${err.message}`, 'error');
    }
  };

  const runBotAction = async (endpoint, body = {}) => {
    setApiResult('Đang gọi Zalo Bot API...');
    try {
      const data = await api(endpoint, { method: 'POST', body: JSON.stringify(body) });
      setApiResult(JSON.stringify(data.result, null, 2));
      showToast('Gọi Zalo Bot API thành công!');
    } catch (err) {
      setApiResult(`Lỗi: ${err.message}`);
      showToast(err.message, 'error');
    }
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    showToast('Đã sao chép Webhook URL!');
  };

  const badge = (ok) => (
    <span
      className="ml-2 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
      style={
        ok
          ? { backgroundColor: 'rgba(34, 197, 94, 0.14)', color: '#4ade80', border: '1px solid rgba(34, 197, 94, 0.3)' }
          : { backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-dim)', border: '1px solid var(--hairline)' }
      }
    >
      {ok ? 'SAVED' : 'EMPTY'}
    </span>
  );

  return (
    <div className="space-y-6">
      <div className="os-panel p-6">
        <div className="mb-5">
          <div className="os-label">INTEGRATION // CREDENTIALS</div>
          <h2 className="text-base font-semibold mt-0.5">Kết nối Zalo Bot Platform / Zalo OA</h2>
          <p className="text-xs os-muted mt-1">
            Hỗ trợ chuẩn{' '}
            <a
              href="https://bot.zaloplatforms.com/docs/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 os-accent hover:underline"
            >
              Zalo Bot Platform <ExternalLink className="w-3 h-3" />
            </a>{' '}
            hoặc Zalo OA v3.
          </p>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="os-label block mb-1.5">Nền tảng kết nối</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="os-input w-full px-3 py-2 text-sm"
            >
              <option value="zalo_bot">Zalo Bot Platform (bot.zaloplatforms.com)</option>
              <option value="zalo_oa">Zalo Official Account (OA v3)</option>
            </select>
          </div>

          <div>
            <label className="os-label block mb-1.5">Webhook URL (HTTPS)</label>
            <div className="flex gap-2">
              <input type="text" value={webhookUrl} readOnly className="os-input flex-1 px-3 py-2 text-xs os-accent" />
              <button
                type="button"
                onClick={copyWebhook}
                className="os-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
              >
                <Copy className="w-3.5 h-3.5" />
                Sao chép
              </button>
            </div>
          </div>

          {platform === 'zalo_bot' ? (
            <>
              <div className="md:col-span-2">
                <label className="os-label block mb-1.5">
                  Zalo Bot Token (BOT_TOKEN) {badge(config?.zalo?.hasBotToken)}
                </label>
                <input
                  type="password"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="Dán Bot Token lấy từ Zalo Bot Platform"
                  className="os-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="os-label block mb-1.5">
                  Webhook Secret Token (X-Bot-Api-Secret-Token) {badge(config?.zalo?.hasSecretToken)}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={secretToken}
                    onChange={(e) => setSecretToken(e.target.value)}
                    placeholder="8-256 ký tự hoặc bấm Tạo ngẫu nhiên"
                    className="os-input flex-1 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={generateSecret}
                    className="os-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Tạo ngẫu nhiên
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="os-label block mb-1.5">Zalo App ID</label>
                <input
                  type="text"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  placeholder="1234567890123456"
                  className="os-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="os-label block mb-1.5">Verify Token</label>
                <input
                  type="text"
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="my-zalo-verify-token"
                  className="os-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="os-label block mb-1.5">
                  OA Secret Key {badge(config?.zalo?.hasOaSecretKey)}
                </label>
                <input
                  type="password"
                  value={oaSecretKey}
                  onChange={(e) => setOaSecretKey(e.target.value)}
                  placeholder="Nhập OA Secret Key mới"
                  className="os-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="os-label block mb-1.5">
                  OA Access Token {badge(config?.zalo?.hasAccessToken)}
                </label>
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Nhập Access Token v3 mới"
                  className="os-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="os-label block mb-1.5">
                  OA Refresh Token {badge(config?.zalo?.hasRefreshToken)}
                </label>
                <input
                  type="password"
                  value={refreshToken}
                  onChange={(e) => setRefreshToken(e.target.value)}
                  placeholder="Nhập Refresh Token (tùy chọn)"
                  className="os-input w-full px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          <div className="md:col-span-2 os-subpanel flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-xs font-semibold">Xác thực Secret Token / Chữ ký Webhook</div>
              <div className="text-xs os-muted mt-0.5">
                Kiểm tra <code className="os-accent">X-Bot-Api-Secret-Token</code> hoặc{' '}
                <code className="os-accent">X-ZEvent-Signature</code>.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={verifySignature}
              onClick={() => setVerifySignature(!verifySignature)}
              className="relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition cursor-pointer"
              style={{ backgroundColor: verifySignature ? 'var(--accent)' : 'var(--hairline)' }}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                  verifySignature ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="md:col-span-2 os-subpanel flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-xs font-semibold">Chế độ Dry-Run (Không gọi Zalo API thật)</div>
              <div className="text-xs os-muted mt-0.5">
                Bật để test &amp; ghi log trả lời AI mà không gửi tin nhắn thật ra Zalo. Tắt đi khi chạy thật.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dryRunMode}
              onClick={() => setDryRunMode(!dryRunMode)}
              className="relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition cursor-pointer"
              style={{ backgroundColor: dryRunMode ? 'var(--accent)' : 'var(--hairline)' }}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                  dryRunMode ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="md:col-span-2 flex justify-end pt-2">
            <button
              type="submit"
              className="os-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu cấu hình Zalo
            </button>
          </div>
        </form>
      </div>

      {platform === 'zalo_bot' && (
        <div className="os-panel p-6">
          <div className="os-label">ZALO BOT API // ACTIONS</div>
          <h2 className="text-base font-semibold mt-0.5">Thao tác nhanh với Zalo Bot API</h2>
          <p className="text-xs os-muted mt-1">
            Lưu <strong>Bot Token</strong> &amp; <strong>Secret Token</strong> ở trên trước, sau đó bấm nút bên dưới để đăng ký Webhook lên Zalo.
          </p>
          <div className="flex flex-wrap gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/get-me')}
              className="os-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
            >
              <CheckCircle2 className="w-3.5 h-3.5 os-accent" />
              Kiểm tra Bot (getMe)
            </button>
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/set-webhook', { url: webhookUrl })}
              className="os-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
            >
              <Webhook className="w-3.5 h-3.5" />
              Đăng ký Webhook (setWebhook)
            </button>
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/webhook-info')}
              className="os-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
            >
              <Info className="w-3.5 h-3.5 os-accent" />
              Xem Webhook Info
            </button>
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/delete-webhook')}
              className="os-btn-danger inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa Webhook
            </button>
          </div>
          {apiResult && (
            <pre
              className="mt-4 rounded p-4 text-xs overflow-x-auto"
              style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--hairline)', color: 'var(--accent-strong)' }}
            >
              {apiResult}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
