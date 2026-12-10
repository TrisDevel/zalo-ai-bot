import React, { useState, useEffect } from 'react';
import { RefreshCw, Save, Sparkles } from 'lucide-react';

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
      showToast(err.message, 'error');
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
      messages: { welcomeMessage, fallbackMessage },
    };
    if (apiKey.trim()) payload.ai.apiKey = apiKey.trim();

    try {
      await api('/api/config', { method: 'POST', body: JSON.stringify(payload) });
      await onSaved();
      showToast('Đã lưu cấu hình AI & Prompt!');
    } catch (err) {
      showToast(`Lỗi lưu cấu hình AI: ${err.message}`, 'error');
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
      <div className="flex items-center gap-2 mb-5">
        <Sparkles className="w-5 h-5 text-purple-400" />
        <h2 className="text-base font-semibold text-white">Cấu hình AI Provider &amp; Prompt tùy biến</h2>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Nhà cung cấp AI (Provider)</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI / Tương thích OpenAI (Groq, DeepSeek...)</option>
            <option value="ollama">Ollama Local (http://localhost:11434)</option>
            <option value="mock">Mock / Thử nghiệm (Không cần API Key)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Model</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="VD: gemini-2.5-flash, gpt-4o-mini, llama3.1"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleLoadModels}
              disabled={loadingModels}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
              <span>{loadingModels ? 'Đang tải...' : 'Lấy danh sách'}</span>
            </button>
          </div>
          {modelsList.length > 0 && (
            <select
              className="mt-2 w-full rounded-xl border border-blue-500/40 bg-slate-950 px-3.5 py-2 text-xs text-blue-200 focus:border-blue-500 focus:outline-none"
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
          {modelHint && <p className="mt-1.5 text-xs text-slate-400">{modelHint}</p>}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            AI API Key
            <span
              className={`ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                config?.ai?.hasApiKey ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config?.ai?.hasApiKey ? 'Đã lưu' : 'Chưa có'}
            </span>
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Nhập API Key mới để cập nhật"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Base URL (OpenAI-compatible / Ollama)</label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Temperature (0.0 - 2.0)</label>
          <input
            type="number"
            step="0.1"
            min="0"
            max="2"
            value={temperature}
            onChange={(e) => setTemperature(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Số tin nhắn nhớ ngữ cảnh</label>
          <input
            type="number"
            min="0"
            max="40"
            value={historyLimit}
            onChange={(e) => setHistoryLimit(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="text-xs font-medium text-slate-300">System Prompt (Tính cách &amp; kiến thức Bot)</label>
            <div className="flex gap-1.5">
              {[
                { key: 'cskh', label: 'Mẫu CSKH' },
                { key: 'sales', label: 'Mẫu Bán hàng' },
                { key: 'tech', label: 'Mẫu Kỹ thuật' },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setSystemPrompt(PRESETS[p.key]);
                    showToast(`Đã áp dụng ${p.label}`);
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={5}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Tin nhắn chào mừng (Follow OA)</label>
          <textarea
            rows={2}
            value={welcomeMessage}
            onChange={(e) => setWelcomeMessage(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Tin nhắn dự phòng (khi AI lỗi)</label>
          <textarea
            rows={2}
            value={fallbackMessage}
            onChange={(e) => setFallbackMessage(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2 flex justify-end pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Lưu cấu hình AI
          </button>
        </div>
      </form>
    </div>
  );
}
