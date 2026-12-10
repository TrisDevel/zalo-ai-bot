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
      className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-800 text-slate-400'
      }`}
    >
      {ok ? 'Đã lưu' : 'Chưa có'}
    </span>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-white">Kết nối Zalo Bot Platform / Zalo OA</h2>
          <p className="text-xs text-slate-400 mt-1">
            Hỗ trợ chuẩn{' '}
            <a
              href="https://bot.zaloplatforms.com/docs/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-blue-400 hover:underline"
            >
              Zalo Bot Platform <ExternalLink className="w-3 h-3" />
            </a>{' '}
            (khuyên dùng) hoặc Zalo OA v3.
          </p>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Nền tảng kết nối</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="zalo_bot">Zalo Bot Platform (bot.zaloplatforms.com)</option>
              <option value="zalo_oa">Zalo Official Account (OA v3)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Webhook URL (HTTPS công khai)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={webhookUrl}
                readOnly
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-blue-300 font-mono"
              />
              <button
                type="button"
                onClick={copyWebhook}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Sao chép
              </button>
            </div>
          </div>

          {platform === 'zalo_bot' ? (
            <>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Zalo Bot Token (BOT_TOKEN) {badge(config?.zalo?.hasBotToken)}
                </label>
                <input
                  type="password"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="Dán Bot Token lấy từ Zalo Bot Platform để cập nhật"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Webhook Secret Token (8 - 256 ký tự, header X-Bot-Api-Secret-Token){' '}
                  {badge(config?.zalo?.hasSecretToken)}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={secretToken}
                    onChange={(e) => setSecretToken(e.target.value)}
                    placeholder="Nhập chuỗi bí mật 8-256 ký tự hoặc bấm Tạo ngẫu nhiên"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={generateSecret}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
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
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Zalo App ID</label>
                <input
                  type="text"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  placeholder="VD: 1234567890123456"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Verify Token (GET /webhook/zalo)</label>
                <input
                  type="text"
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="VD: my-zalo-verify-token"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  OA Secret Key {badge(config?.zalo?.hasOaSecretKey)}
                </label>
                <input
                  type="password"
                  value={oaSecretKey}
                  onChange={(e) => setOaSecretKey(e.target.value)}
                  placeholder="Nhập OA Secret Key mới"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  OA Access Token {badge(config?.zalo?.hasAccessToken)}
                </label>
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Nhập Access Token v3 mới"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  OA Refresh Token {badge(config?.zalo?.hasRefreshToken)}
                </label>
                <input
                  type="password"
                  value={refreshToken}
                  onChange={(e) => setRefreshToken(e.target.value)}
                  placeholder="Nhập Refresh Token (tùy chọn)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="md:col-span-2 flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-slate-200">Xác thực Secret Token / Chữ ký Webhook</div>
              <div className="text-xs text-slate-400">
                Kiểm tra <code className="text-blue-300">X-Bot-Api-Secret-Token</code> (Zalo Bot) hoặc{' '}
                <code className="text-blue-300">X-ZEvent-Signature</code> (Zalo OA).
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={verifySignature}
              onClick={() => setVerifySignature(!verifySignature)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                verifySignature ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  verifySignature ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="md:col-span-2 flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-slate-200">Chế độ Dry-Run (Không gọi Zalo API thật)</div>
              <div className="text-xs text-slate-400">
                Bật để nhận webhook &amp; ghi log trả lời AI mà không gửi tin nhắn thật ra Zalo. Tắt đi khi chạy thật.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dryRunMode}
              onClick={() => setDryRunMode(!dryRunMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                dryRunMode ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  dryRunMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="md:col-span-2 flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Lưu cấu hình Zalo
            </button>
          </div>
        </form>
      </div>

      {platform === 'zalo_bot' && (
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
          <h2 className="text-base font-semibold text-white">Thao tác nhanh với Zalo Bot API</h2>
          <p className="text-xs text-slate-400 mt-1">
            Lưu <strong>Bot Token</strong> &amp; <strong>Secret Token</strong> ở trên trước, sau đó bấm nút bên dưới để đăng ký Webhook trực tiếp lên Zalo.
          </p>
          <div className="flex flex-wrap gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/get-me')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Kiểm tra Bot (getMe)
            </button>
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/set-webhook', { url: webhookUrl })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
            >
              <Webhook className="w-3.5 h-3.5" />
              Đăng ký Webhook (setWebhook)
            </button>
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/webhook-info')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-blue-400" />
              Xem Webhook Info
            </button>
            <button
              type="button"
              onClick={() => runBotAction('/api/zalo-bot/delete-webhook')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/15 border border-red-500/30 hover:bg-red-500/25 px-4 py-2 text-xs font-semibold text-red-300 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa Webhook
            </button>
          </div>
          {apiResult && (
            <pre className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs text-cyan-300 overflow-x-auto font-mono">
              {apiResult}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
