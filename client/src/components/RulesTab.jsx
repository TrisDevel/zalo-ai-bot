import React, { useState } from 'react';
import { Plus, Trash2, Zap } from 'lucide-react';

export default function RulesTab({ rules, api, onReload, showToast }) {
  const [name, setName] = useState('');
  const [matchType, setMatchType] = useState('contains');
  const [pattern, setPattern] = useState('');
  const [mode, setMode] = useState('direct');
  const [reply, setReply] = useState('');

  const handleAdd = async (e) => {
    e.preventDefault();
    await api('/api/rules', {
      method: 'POST',
      body: JSON.stringify({ name, matchType, pattern, mode, reply }),
    });
    setName('');
    setPattern('');
    setReply('');
    showToast('Đã thêm luật mới!');
    onReload();
  };

  const handleToggle = async (id, enabled) => {
    await api(`/api/rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    });
    showToast('Đã cập nhật trạng thái luật');
    onReload();
  };

  const handleDelete = async (id) => {
    await api(`/api/rules/${id}`, { method: 'DELETE' });
    showToast('Đã xóa luật');
    onReload();
  };

  return (
    <div className="space-y-6">
      <div className="os-panel p-6">
        <div className="flex items-center gap-2 mb-5">
          <Zap className="w-4 h-4 os-accent" />
          <div>
            <div className="os-label">RULES // CREATE</div>
            <h2 className="text-base font-semibold">Thêm luật trả lời nhanh / Bơm ngữ cảnh</h2>
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="os-label block mb-1.5">Tên luật</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Giờ làm việc"
              required
              className="os-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="os-label block mb-1.5">Kiểu khớp</label>
            <select value={matchType} onChange={(e) => setMatchType(e.target.value)} className="os-input w-full px-3 py-2 text-sm">
              <option value="contains">Chứa từ khóa (contains)</option>
              <option value="exact">Khớp chính xác (exact)</option>
              <option value="regex">Biểu thức chính quy (regex)</option>
            </select>
          </div>
          <div>
            <label className="os-label block mb-1.5">Từ khóa / Pattern</label>
            <input
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="VD: giờ mở cửa"
              required
              className="os-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="os-label block mb-1.5">Chế độ xử lý</label>
            <select value={mode} onChange={(e) => setMode(e.target.value)} className="os-input w-full px-3 py-2 text-sm">
              <option value="direct">Trả lời thẳng (không tốn token AI)</option>
              <option value="context">Bơm ngữ cảnh để AI trả lời tự nhiên</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="os-label block mb-1.5">Nội dung trả lời / Ngữ cảnh bổ sung</label>
            <textarea
              rows={2}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Nhập câu trả lời hoặc thông tin để AI tham khảo..."
              required
              className="os-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              className="os-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-wider"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm luật mới
            </button>
          </div>
        </form>
      </div>

      <div className="os-panel p-6">
        <div className="os-label mb-1">RULES // LIST ({rules.length})</div>
        <h2 className="text-base font-semibold mb-4">Danh sách luật hiện có</h2>
        <div className="space-y-3">
          {rules.length === 0 ? (
            <div className="text-xs os-muted">Chưa có luật nào.</div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="os-subpanel flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{r.name}</span>
                    <span className="rounded px-1.5 py-0.5 text-[10px] uppercase os-muted" style={{ border: '1px solid var(--hairline)' }}>
                      {r.matchType}
                    </span>
                    <code className="os-accent text-xs">{r.pattern}</code>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                      style={
                        r.mode === 'direct'
                          ? { backgroundColor: 'rgba(34, 197, 94, 0.14)', color: '#4ade80' }
                          : { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }
                      }
                    >
                      {r.mode === 'direct' ? 'DIRECT' : 'CONTEXT'}
                    </span>
                  </div>
                  <p className="text-xs os-muted">{r.reply}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(r.enabled)}
                    onClick={() => handleToggle(r.id, !r.enabled)}
                    className="relative inline-flex h-5 w-10 items-center rounded-full transition cursor-pointer"
                    style={{ backgroundColor: r.enabled ? 'var(--accent)' : 'var(--hairline)' }}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                        r.enabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="os-btn-danger inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
