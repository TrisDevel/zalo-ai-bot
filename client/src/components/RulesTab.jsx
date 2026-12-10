import React, { useState } from 'react';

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
    <section className="tab-panel active">
      <div className="card">
        <h2>Thêm luật trả lời nhanh / Bơm ngữ cảnh</h2>
        <form className="form-grid" onSubmit={handleAdd}>
          <div className="field">
            <label>Tên luật</label>
            <input
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Giờ làm việc"
              required
            />
          </div>
          <div className="field">
            <label>Kiểu khớp</label>
            <select className="input" value={matchType} onChange={(e) => setMatchType(e.target.value)}>
              <option value="contains">Chứa từ khóa (contains)</option>
              <option value="exact">Khớp chính xác (exact)</option>
              <option value="regex">Biểu thức chính quy (regex)</option>
            </select>
          </div>
          <div className="field">
            <label>Từ khóa / Pattern</label>
            <input
              type="text"
              className="input"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="VD: giờ mở cửa"
              required
            />
          </div>
          <div className="field">
            <label>Chế độ xử lý</label>
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="direct">Trả lời thẳng (không tốn token AI)</option>
              <option value="context">Bơm ngữ cảnh để AI trả lời tự nhiên</option>
            </select>
          </div>
          <div className="field full">
            <label>Nội dung trả lời / Ngữ cảnh bổ sung</label>
            <textarea
              rows={2}
              className="input textarea"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Nhập câu trả lời hoặc thông tin để AI tham khảo..."
              required
            />
          </div>
          <div className="form-actions full">
            <button type="submit" className="btn btn-primary">
              Thêm luật mới
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Danh sách luật hiện có</h2>
        <div className="rules-list">
          {rules.length === 0 ? (
            <div className="muted">Chưa có luật nào.</div>
          ) : (
            rules.map((r) => (
              <div key={r.id} className="rule-item">
                <div>
                  <div className="rule-title">
                    <span>{r.name}</span>
                    <span className="badge">{r.matchType}</span>
                    <code>{r.pattern}</code>
                    <span className={`badge ${r.mode === 'direct' ? 'ok' : 'warn'}`}>
                      {r.mode === 'direct' ? 'Trả lời thẳng' : 'Bơm ngữ cảnh AI'}
                    </span>
                  </div>
                  <div className="rule-reply">{r.reply}</div>
                </div>
                <div className="row-actions">
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={Boolean(r.enabled)}
                      onChange={(e) => handleToggle(r.id, e.target.checked)}
                    />
                    <span className="slider"></span>
                  </label>
                  <button type="button" className="btn btn-danger btn-xs" onClick={() => handleDelete(r.id)}>
                    Xóa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
