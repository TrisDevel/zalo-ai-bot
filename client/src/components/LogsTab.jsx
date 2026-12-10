import React from 'react';
import { RefreshCw, Trash2, ScrollText } from 'lucide-react';

export default function LogsTab({ logs, onRefresh, onClear }) {
  return (
    <div className="os-panel p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5">
          <ScrollText className="w-4 h-4 os-accent" />
          <div>
            <div className="os-label">LOGS // WEBHOOK &amp; CHAT</div>
            <h2 className="text-base font-semibold">Nhật ký Webhook &amp; Hội thoại</h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="os-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={onClear}
            className="os-btn-danger inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa log
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded" style={{ border: '1px solid var(--hairline)' }}>
        <table className="w-full text-left text-xs">
          <thead style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--hairline)' }}>
            <tr>
              <th className="px-3.5 py-2.5 os-label">Thời gian</th>
              <th className="px-3.5 py-2.5 os-label">Nguồn</th>
              <th className="px-3.5 py-2.5 os-label">User ID</th>
              <th className="px-3.5 py-2.5 os-label">Tin nhắn khách</th>
              <th className="px-3.5 py-2.5 os-label">Bot trả lời</th>
              <th className="px-3.5 py-2.5 os-label">Xử lý</th>
              <th className="px-3.5 py-2.5 os-label">Độ trễ</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center os-muted">
                  Chưa có nhật ký nào.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} style={{ borderBottom: '1px solid var(--frame-line)' }}>
                  <td className="px-3.5 py-3 whitespace-nowrap os-muted">
                    {new Date(l.timestamp).toLocaleTimeString('vi-VN')}
                  </td>
                  <td className="px-3.5 py-3">
                    <code className="os-accent">{l.source}</code>
                  </td>
                  <td className="px-3.5 py-3">
                    <code className="os-muted">{l.userId}</code>
                  </td>
                  <td className="px-3.5 py-3 max-w-[200px] break-words">{l.userMessage}</td>
                  <td className="px-3.5 py-3 os-muted max-w-[260px] break-words">{l.reply || l.error || '-'}</td>
                  <td className="px-3.5 py-3 whitespace-nowrap">
                    {l.status === 'error' ? (
                      <span className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ backgroundColor: 'rgba(239,68,68,0.14)', color: '#f87171' }}>
                        ERROR
                      </span>
                    ) : l.replySource === 'rule' ? (
                      <span className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ backgroundColor: 'rgba(34,197,94,0.14)', color: '#4ade80' }}>
                        RULE
                      </span>
                    ) : (
                      <span className="rounded px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>
                        {l.aiProvider || l.replySource}
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-3 whitespace-nowrap os-muted tabular-nums">{l.latencyMs ?? 0}ms</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
