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
            ? `Khớp Rule: ${data.matchedRule} (${data.log?.latencyMs ?? 0}ms)`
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
    { label: 'Tổng tin nhắn', value: stats.totalMessages, icon: MessageSquare, color: 'text-blue-400 bg-blue-500/10' },
    { label: 'AI đã trả lời', value: stats.aiReplies, icon: Sparkles, color: 'text-purple-400 bg-purple-500/10' },
    { label: 'Khớp Rule nhanh', value: stats.ruleHits, icon: Zap, color: 'text-emerald-400 bg-emerald-500/10' },
    {
      label: 'Người dùng / Lỗi',
      value: (
        <>
          {stats.activeUsers} <span className="text-sm font-normal text-slate-400">/ {stats.errors}</span>
        </>
      ),
      icon: Users,
      color: 'text-amber-400 bg-amber-500/10',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div
              key={idx}
              className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-medium text-slate-400">{s.label}</div>
                <div className="text-2xl font-bold text-white mt-1.5">{s.value}</div>
              </div>
              <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${s.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-white">Kiểm thử Bot trực tiếp (Simulator)</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Giả lập tin nhắn từ khách hàng Zalo để kiểm tra Rule + AI Prompt ngay lập tức
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Zalo User ID"
              className="w-36 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleClearHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa trí nhớ
            </button>
          </div>
        </div>

        <div
          ref={chatBoxRef}
          className="h-80 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-4 flex flex-col gap-3 mb-4"
        >
          {messages.length === 0 ? (
            <div className="m-auto text-center text-sm text-slate-500 max-w-md">
              Hãy gửi tin nhắn thử bên dưới (ví dụ:{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-blue-300">bảng giá</code> hoặc{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-blue-300">/hotline</code> hoặc hỏi bất kỳ điều gì).
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`flex items-end gap-2 max-w-[82%] ${
                  m.role === 'user' ? 'self-end flex-row-reverse' : 'self-start'
                }`}
              >
                <div
                  className={`h-7 w-7 rounded-full shrink-0 flex items-center justify-center ${
                    m.role === 'user' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-blue-400'
                  }`}
                >
                  {m.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                </div>
                <div
                  className={`rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white rounded-br-sm'
                      : 'bg-slate-900 border border-slate-800 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  <div>{m.text}</div>
                  {m.meta && <div className="text-[11px] text-slate-400 mt-1.5">{m.meta}</div>}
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
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
          />
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Đang gửi...' : 'Gửi thử'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
