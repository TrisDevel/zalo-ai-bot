import React, { useState, useRef, useEffect } from 'react';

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

  return (
    <section className="tab-panel active">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Tổng tin nhắn</div>
          <div className="stat-value">{stats.totalMessages}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">AI đã trả lời</div>
          <div className="stat-value">{stats.aiReplies}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Khớp Rule nhanh</div>
          <div className="stat-value">{stats.ruleHits}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Người dùng / Lỗi</div>
          <div className="stat-value">
            {stats.activeUsers} <small className="muted">/ {stats.errors}</small>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Kiểm thử Bot trực tiếp (Simulator)</h2>
            <p className="muted">Giả lập tin nhắn từ khách hàng Zalo để kiểm tra Rule + AI Prompt ngay lập tức</p>
          </div>
          <div className="row-actions">
            <input
              type="text"
              className="input input-sm"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Zalo User ID"
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleClearHistory}>
              Xóa trí nhớ user
            </button>
          </div>
        </div>

        <div className="chat-box" ref={chatBoxRef}>
          {messages.length === 0 ? (
            <div className="chat-empty">
              Hãy gửi tin nhắn thử bên dưới (ví dụ: <code>bảng giá</code> hoặc <code>/hotline</code> hoặc hỏi bất kỳ điều gì).
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                {m.text}
                {m.meta && <div className="msg-meta">{m.meta}</div>}
              </div>
            ))
          )}
        </div>

        <form className="chat-input-row" onSubmit={handleSend}>
          <input
            type="text"
            className="input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Nhập tin nhắn giả lập khách hàng Zalo..."
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary" disabled={sending}>
            {sending ? 'Đang gửi...' : 'Gửi thử'}
          </button>
        </form>
      </div>
    </section>
  );
}
