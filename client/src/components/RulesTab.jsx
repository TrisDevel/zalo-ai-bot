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
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
        <div className="flex items-center gap-2 mb-5">
          <Zap className="w-5 h-5 text-amber-400" />
          <h2 className="text-base font-semibold text-white">Thêm luật trả lời nhanh / Bơm ngữ cảnh</h2>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Tên luật</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Giờ làm việc"
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Kiểu khớp</label>
            <select
              value={matchType}
              onChange={(e) => setMatchType(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="contains">Chứa từ khóa (contains)</option>
              <option value="exact">Khớp chính xác (exact)</option>
              <option value="regex">Biểu thức chính quy (regex)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Từ khóa / Pattern</label>
            <input
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="VD: giờ mở cửa"
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Chế độ xử lý</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="direct">Trả lời thẳng (không tốn token AI)</option>
              <option value="context">Bơm ngữ cảnh để AI trả lời tự nhiên</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Nội dung trả lời / Ngữ cảnh bổ sung</label>
            <textarea
              rows={2}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Nhập câu trả lời hoặc thông tin để AI tham khảo..."
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Thêm luật mới
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
        <h2 className="text-base font-semibold text-white mb-4">Danh sách luật hiện có ({rules.length})</h2>
        <div className="space-y-3">
          {rules.length === 0 ? (
            <div className="text-sm text-slate-400">Chưa có luật nào.</div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-white">{r.name}</span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                      {r.matchType}
                    </span>
                    <code className="rounded bg-slate-800 px-2 py-0.5 text-xs text-blue-300">{r.pattern}</code>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.mode === 'direct'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {r.mode === 'direct' ? 'Trả lời thẳng' : 'Bơm ngữ cảnh AI'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{r.reply}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(r.enabled)}
                    onClick={() => handleToggle(r.id, !r.enabled)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                      r.enabled ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        r.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 border border-red-500/30 hover:bg-red-500/25 px-2.5 py-1.5 text-xs font-medium text-red-300 transition cursor-pointer"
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
