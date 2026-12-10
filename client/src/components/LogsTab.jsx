import React from 'react';
import { RefreshCw, Trash2, ScrollText } from 'lucide-react';

export default function LogsTab({ logs, onRefresh, onClear }) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5">
          <ScrollText className="w-5 h-5 text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-white">Nhật ký Webhook &amp; Hội thoại</h2>
            <p className="text-xs text-slate-400">Hiển thị tối đa 200 sự kiện gần nhất từ Zalo Webhook và Simulator</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/15 border border-red-500/30 hover:bg-red-500/25 px-3.5 py-2 text-xs font-semibold text-red-300 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa log
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-3.5 py-3 font-semibold">Thời gian</th>
              <th className="px-3.5 py-3 font-semibold">Nguồn</th>
              <th className="px-3.5 py-3 font-semibold">User ID</th>
              <th className="px-3.5 py-3 font-semibold">Tin nhắn khách</th>
              <th className="px-3.5 py-3 font-semibold">Bot trả lời</th>
              <th className="px-3.5 py-3 font-semibold">Xử lý</th>
              <th className="px-3.5 py-3 font-semibold">Độ trễ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 bg-slate-950/30">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Chưa có nhật ký nào.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-800/30 transition">
                  <td className="px-3.5 py-3 whitespace-nowrap text-slate-400">
                    {new Date(l.timestamp).toLocaleTimeString('vi-VN')}
                  </td>
                  <td className="px-3.5 py-3">
                    <code className="rounded bg-slate-800 px-1.5 py-0.5 text-blue-300">{l.source}</code>
                  </td>
                  <td className="px-3.5 py-3">
                    <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">{l.userId}</code>
                  </td>
                  <td className="px-3.5 py-3 text-slate-200 max-w-[200px] break-words">{l.userMessage}</td>
                  <td className="px-3.5 py-3 text-slate-300 max-w-[260px] break-words">
                    {l.reply || l.error || '-'}
                  </td>
                  <td className="px-3.5 py-3 whitespace-nowrap">
                    {l.status === 'error' ? (
                      <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 font-semibold text-red-300">Lỗi</span>
                    ) : l.replySource === 'rule' ? (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                        Rule
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-300">
                        {l.aiProvider || l.replySource}
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-3 whitespace-nowrap text-slate-400">{l.latencyMs ?? 0}ms</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
