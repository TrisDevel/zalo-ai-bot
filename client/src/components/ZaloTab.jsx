import React, { useState, useEffect } from 'react';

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
      zalo: {
        platform,
        appId,
        verifyToken,
        verifySignature,
        dryRunMode,
      },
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
      showToast(`Lỗi lưu cấu hình: ${err.message}`);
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
      showToast(err.message);
    }
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    showToast('Đã sao chép Webhook URL!');
  };

  return (
    <section className="tab-panel active">
      <div className="card">
        <h2>Kết nối Zalo Bot Platform / Zalo OA</h2>
        <p className="muted">
          Chuẩn{' '}
          <a href="https://bot.zaloplatforms.com/docs/" target="_blank" rel="noreferrer">
            Zalo Bot Platform
          </a>{' '}
          (khuyên dùng) hoặc Zalo OA v3.
        </p>

        <form className="form-grid" onSubmit={handleSave}>
          <div className="field">
            <label>Nền tảng kết nối</label>
            <select className="input" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="zalo_bot">Zalo Bot Platform (bot.zaloplatforms.com)</option>
              <option value="zalo_oa">Zalo Official Account (OA v3)</option>
            </select>
          </div>

          <div className="field">
            <label>Webhook URL (HTTPS công khai)</label>
            <div className="copy-row">
              <input type="text" className="input" value={webhookUrl} readOnly />
              <button type="button" className="btn" onClick={copyWebhook}>
                Sao chép
              </button>
            </div>
          </div>

          {platform === 'zalo_bot' ? (
            <>
              <div className="field full">
                <label>
                  Zalo Bot Token (BOT_TOKEN){' '}
                  <span className={`badge ${config?.zalo?.hasBotToken ? 'ok' : ''}`}>
                    {config?.zalo?.hasBotToken ? 'Đã lưu' : 'Chưa có'}
                  </span>
                </label>
                <input
                  type="password"
                  className="input"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder="Dán Bot Token lấy từ Zalo Bot Platform để cập nhật"
                />
              </div>

              <div className="field full">
                <label>
                  Webhook Secret Token (8 - 256 ký tự, header X-Bot-Api-Secret-Token){' '}
                  <span className={`badge ${config?.zalo?.hasSecretToken ? 'ok' : ''}`}>
                    {config?.zalo?.hasSecretToken ? 'Đã lưu' : 'Chưa có'}
                  </span>
                </label>
                <div className="copy-row">
                  <input
                    type="text"
                    className="input"
                    value={secretToken}
                    onChange={(e) => setSecretToken(e.target.value)}
                    placeholder="Nhập chuỗi bí mật 8-256 ký tự hoặc bấm Tạo ngẫu nhiên"
                  />
                  <button type="button" className="btn" onClick={generateSecret}>
                    Tạo ngẫu nhiên
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label>Zalo App ID</label>
                <input
                  type="text"
                  className="input"
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  placeholder="VD: 1234567890123456"
                />
              </div>

              <div className="field">
                <label>Verify Token (tùy chọn cho GET /webhook/zalo)</label>
                <input
                  type="text"
                  className="input"
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="VD: my-zalo-verify-token"
                />
              </div>

              <div className="field">
                <label>
                  OA Secret Key{' '}
                  <span className={`badge ${config?.zalo?.hasOaSecretKey ? 'ok' : ''}`}>
                    {config?.zalo?.hasOaSecretKey ? 'Đã lưu' : 'Chưa có'}
                  </span>
                </label>
                <input
                  type="password"
                  className="input"
                  value={oaSecretKey}
                  onChange={(e) => setOaSecretKey(e.target.value)}
                  placeholder="Nhập OA Secret Key mới"
                />
              </div>

              <div className="field">
                <label>
                  OA Access Token{' '}
                  <span className={`badge ${config?.zalo?.hasAccessToken ? 'ok' : ''}`}>
                    {config?.zalo?.hasAccessToken ? 'Đã lưu' : 'Chưa có'}
                  </span>
                </label>
                <input
                  type="password"
                  className="input"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Nhập Access Token v3 mới"
                />
              </div>

              <div className="field full">
                <label>
                  OA Refresh Token{' '}
                  <span className={`badge ${config?.zalo?.hasRefreshToken ? 'ok' : ''}`}>
                    {config?.zalo?.hasRefreshToken ? 'Đã lưu' : 'Chưa có'}
                  </span>
                </label>
                <input
                  type="password"
                  className="input"
                  value={refreshToken}
                  onChange={(e) => setRefreshToken(e.target.value)}
                  placeholder="Nhập Refresh Token (tùy chọn)"
                />
              </div>
            </>
          )}

          <div className="field toggle-field">
            <div>
              <strong>Xác thực Secret Token / Chữ ký Webhook</strong>
              <div className="muted">
                Kiểm tra <code>X-Bot-Api-Secret-Token</code> (Zalo Bot) hoặc <code>X-ZEvent-Signature</code> (Zalo OA).
              </div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={verifySignature}
                onChange={(e) => setVerifySignature(e.target.checked)}
              />
              <span className="slider"></span>
            </label>
          </div>

          <div className="field toggle-field">
            <div>
              <strong>Chế độ Dry-Run (Không gọi Zalo API thật)</strong>
              <div className="muted">
                Bật để nhận webhook &amp; ghi log trả lời AI mà không gửi tin nhắn thật ra Zalo. Tắt đi khi chạy thật.
              </div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={dryRunMode}
                onChange={(e) => setDryRunMode(e.target.checked)}
              />
              <span className="slider"></span>
            </label>
          </div>

          <div className="form-actions full">
            <button type="submit" className="btn btn-primary">
              Lưu cấu hình Zalo
            </button>
          </div>
        </form>
      </div>

      {platform === 'zalo_bot' && (
        <div className="card">
          <h2>Thao tác nhanh với Zalo Bot API</h2>
          <p className="muted">
            Lưu <strong>Bot Token</strong> &amp; <strong>Secret Token</strong> ở trên trước, sau đó bấm nút bên dưới để đăng ký Webhook trực tiếp lên Zalo.
          </p>
          <div className="row-actions" style={{ flexWrap: 'wrap', marginTop: 12 }}>
            <button type="button" className="btn" onClick={() => runBotAction('/api/zalo-bot/get-me')}>
              Kiểm tra Bot (getMe)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runBotAction('/api/zalo-bot/set-webhook', { url: webhookUrl })}
            >
              Đăng ký Webhook (setWebhook)
            </button>
            <button type="button" className="btn" onClick={() => runBotAction('/api/zalo-bot/webhook-info')}>
              Xem Webhook Info
            </button>
            <button type="button" className="btn btn-danger" onClick={() => runBotAction('/api/zalo-bot/delete-webhook')}>
              Xóa Webhook
            </button>
          </div>
          {apiResult && <pre className="code-output">{apiResult}</pre>}
        </div>
      )}
    </section>
  );
}
