import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Sparkles, Zap, Users, Send, Trash2, Bot, User } from 'lucide-react';

export default function OverviewTab({ stats, api, onRefreshStats, showToast }) {
  const [userId, setUserId] = useState('demo-user-01');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const chatBoxRef = useRef(null);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setSending(true);
    try {
      const data = await api('/api/test-chat', {
        method: 'POST',
        body: JSON.stringify({ userId: userId.trim() || 'demo-user-01', message: text }),
      });
      if (data.skipped) {
        setMessages((prev) => [...prev, { role: 'bot', text: `[Bỏ qua] ${data.reason}` }]);
      } else {
        const meta =
          data.replySource === 'rule'
            ? `RULE: ${data.matchedRule} (${data.log?.latencyMs ?? 0}ms)`
            : `${data.aiMeta?.provider || 'AI'} · ${data.aiMeta?.model || ''} (${data.log?.latencyMs ?? 0}ms)`;
        setMessages((prev) => [...prev, { role: 'bot', text: data.reply, meta }]);
      }
      onRefreshStats();
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'bot', text: `Lỗi: ${err.message}` }]);
    } finally {
      setSending(false);
    }
  };

  const handleClearHistory = async () => {
    const uid = userId.trim() || 'demo-user-01';
    await api(`/api/conversations/${encodeURIComponent(uid)}/clear`, { method: 'POST' });
    setMessages([]);
    showToast('Đã xóa trí nhớ hội thoại');
  };

  const statCards = [
    { label: 'Tổng tin nhắn', value: stats.totalMessages, icon: MessageSquare },
    { label: 'AI đã trả lời', value: stats.aiReplies, icon: Sparkles },
    { label: 'Khớp Rule nhanh', value: stats.ruleHits, icon: Zap },
    {
      label: 'Users / Lỗi',
      value: (
        <>
          {stats.activeUsers} <span className="text-xs font-normal os-muted">/ {stats.errors}</span>
        </>
      ),
      icon: Users,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div key={idx} className="os-panel p-5 flex items-center justify-between">
              <div>
                <div className="os-label">{s.label}</div>
                <div className="text-2xl font-semibold mt-2 tabular-nums">{s.value}</div>
              </div>
              <div
                className="h-9 w-9 rounded flex items-center justify-center"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
              >
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="os-panel p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <div className="os-label">SIMULATOR // LIVE TEST</div>
            <h2 className="text-base font-semibold mt-0.5">Kiểm thử Bot trực tiếp</h2>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Zalo User ID"
              className="os-input w-36 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={handleClearHistory}
              className="os-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa trí nhớ
            </button>
          </div>
        </div>

        <div
          ref={chatBoxRef}
          className="os-subpanel h-80 overflow-y-auto p-4 flex flex-col gap-3 mb-4"
        >
          {messages.length === 0 ? (
            <div className="m-auto text-center text-xs os-muted max-w-md leading-relaxed">
              Gửi tin nhắn thử bên dưới (ví dụ: <code className="os-accent">bảng giá</code> hoặc{' '}
              <code className="os-accent">/hotline</code> hoặc hỏi bất kỳ điều gì).
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`flex items-end gap-2.5 max-w-[82%] ${
                  m.role === 'user' ? 'self-end flex-row-reverse' : 'self-start'
                }`}
              >
                <div
                  className="h-7 w-7 rounded shrink-0 flex items-center justify-center"
                  style={
                    m.role === 'user'
                      ? { backgroundColor: 'var(--accent)', color: '#fffaf5' }
                      : { backgroundColor: 'var(--bg)', border: '1px solid var(--hairline)', color: 'var(--accent-strong)' }
                  }
                >
                  {m.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                </div>
                <div
                  className="rounded px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap"
                  style={
                    m.role === 'user'
                      ? { backgroundColor: 'var(--accent)', color: '#fffaf5' }
                      : { backgroundColor: 'var(--bg)', border: '1px solid var(--hairline)' }
                  }
                >
                  <div>{m.text}</div>
                  {m.meta && <div className="text-[10px] os-muted mt-1.5 uppercase tracking-wider">{m.meta}</div>}
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSend} className="flex gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Nhập tin nhắn giả lập khách hàng Zalo..."
            autoComplete="off"
            className="os-input flex-1 px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={sending}
            className="os-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Đang gửi...' : 'Gửi thử'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
