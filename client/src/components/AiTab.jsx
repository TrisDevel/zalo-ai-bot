import React, { useState, useEffect } from 'react';

const PRESETS = {
  cskh: `Bạn là nhân viên chăm sóc khách hàng chuyên nghiệp trên Zalo OA.\nLuôn chào hỏi lịch sự, trả lời ngắn gọn, dễ hiểu bằng tiếng Việt. Nếu không chắc chắn, hãy mời khách để lại số điện thoại để nhân viên hỗ trợ trực tiếp.`,
  sales: `Bạn là chuyên viên tư vấn bán hàng thân thiện trên Zalo.\nHãy hỏi thăm nhu cầu của khách, gợi ý sản phẩm/gói dịch vụ phù hợp nhất và kêu gọi khách chốt đơn hoặc đặt lịch tư vấn.`,
  tech: `Bạn là kỹ sư hỗ trợ kỹ thuật.\nHãy hướng dẫn khách từng bước rõ ràng, đánh số 1-2-3 dễ làm theo, tránh thuật ngữ phức tạp.`,
};

export default function AiTab({ config, api, onSaved, showToast }) {
  const [provider, setProvider] = useState('gemini');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [temperature, setTemperature] = useState(0.7);
  const [historyLimit, setHistoryLimit] = useState(10);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [fallbackMessage, setFallbackMessage] = useState('');

  const [modelsList, setModelsList] = useState([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelHint, setModelHint] = useState('');

  useEffect(() => {
    if (!config?.ai) return;
    const a = config.ai;
    setProvider(a.provider || 'gemini');
    setModel(a.model || '');
    setApiKey(a.apiKey || '');
    setBaseUrl(a.baseUrl || '');
    setTemperature(a.temperature ?? 0.7);
    setHistoryLimit(a.historyLimit ?? 10);
    setSystemPrompt(a.systemPrompt || '');
    setWelcomeMessage(config.messages?.welcomeMessage || '');
    setFallbackMessage(config.messages?.fallbackMessage || '');
  }, [config]);

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setModelHint('Đang lấy danh sách model...');
    try {
      const data = await api('/api/ai/models');
      const list = data.models || [];
      setModelsList(list);
      setModelHint(`Đã tải ${list.length} model. Chọn ở ô phía trên rồi bấm "Lưu cấu hình AI".`);
      showToast(`Đã tải ${list.length} model!`);
    } catch (err) {
      setModelHint(`Lỗi: ${err.message}`);
      showToast(err.message);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      ai: {
        provider,
        model,
        baseUrl,
        temperature: Number(temperature),
        historyLimit: Number(historyLimit),
        systemPrompt,
      },
      messages: {
        welcomeMessage,
        fallbackMessage,
      },
    };
    if (apiKey.trim()) payload.ai.apiKey = apiKey.trim();

    try {
      await api('/api/config', { method: 'POST', body: JSON.stringify(payload) });
      await onSaved();
      showToast('Đã lưu cấu hình AI & Prompt!');
    } catch (err) {
      showToast(`Lỗi lưu cấu hình AI: ${err.message}`);
    }
  };

  return (
    <section className="tab-panel active">
      <div className="card">
        <h2>Cấu hình AI Provider &amp; Prompt tùy biến</h2>
        <form className="form-grid" onSubmit={handleSave}>
          <div className="field">
            <label>Nhà cung cấp AI (Provider)</label>
            <select className="input" value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI / Tương thích OpenAI (Groq, DeepSeek...)</option>
              <option value="ollama">Ollama Local (http://localhost:11434)</option>
              <option value="mock">Mock / Thử nghiệm (Không cần API Key)</option>
            </select>
          </div>

          <div className="field">
            <label>Model</label>
            <div className="copy-row">
              <input
                type="text"
                className="input"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="VD: gemini-2.5-flash, gpt-4o-mini, llama3.1"
              />
              <button type="button" className="btn btn-sm" onClick={handleLoadModels} disabled={loadingModels}>
                {loadingModels ? 'Đang tải...' : 'Lấy danh sách'}
              </button>
            </div>
            {modelsList.length > 0 && (
              <select
                className="input"
                style={{ marginTop: 6 }}
                value={modelsList.includes(model) ? model : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    setModel(e.target.value);
                    showToast(`Đã chọn model: ${e.target.value} (nhớ bấm Lưu)`);
                  }
                }}
              >
                <option value="">-- Chọn nhanh trong {modelsList.length} model --</option>
                {modelsList.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
            {modelHint && <small className="hint">{modelHint}</small>}
          </div>

          <div className="field">
            <label>
              AI API Key{' '}
              <span className={`badge ${config?.ai?.hasApiKey ? 'ok' : ''}`}>
                {config?.ai?.hasApiKey ? 'Đã lưu' : 'Chưa có'}
              </span>
            </label>
            <input
              type="password"
              className="input"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Nhập API Key mới để cập nhật"
            />
          </div>

          <div className="field">
            <label>Base URL (cho OpenAI-compatible / Ollama)</label>
            <input
              type="text"
              className="input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
            />
          </div>

          <div className="field">
            <label>Temperature (0.0 - 2.0)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="2"
              className="input"
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Số tin nhắn nhớ ngữ cảnh (History Limit)</label>
            <input
              type="number"
              min="0"
              max="40"
              className="input"
              value={historyLimit}
              onChange={(e) => setHistoryLimit(e.target.value)}
            />
          </div>

          <div className="field full">
            <div className="label-row">
              <label>System Prompt (Tính cách &amp; kiến thức của Bot)</label>
              <div className="preset-group">
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    setSystemPrompt(PRESETS.cskh);
                    showToast('Đã áp dụng mẫu CSKH');
                  }}
                >
                  Mẫu CSKH
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    setSystemPrompt(PRESETS.sales);
                    showToast('Đã áp dụng mẫu Bán hàng');
                  }}
                >
                  Mẫu Bán hàng
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    setSystemPrompt(PRESETS.tech);
                    showToast('Đã áp dụng mẫu Kỹ thuật');
                  }}
                >
                  Mẫu Hỗ trợ kỹ thuật
                </button>
              </div>
            </div>
            <textarea
              rows={5}
              className="input textarea"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Tin nhắn chào mừng (khi khách Follow OA)</label>
            <textarea
              rows={2}
              className="input textarea"
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Tin nhắn dự phòng (khi AI lỗi)</label>
            <textarea
              rows={2}
              className="input textarea"
              value={fallbackMessage}
              onChange={(e) => setFallbackMessage(e.target.value)}
            />
          </div>

          <div className="form-actions full">
            <button type="submit" className="btn btn-primary">
              Lưu cấu hình AI
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
