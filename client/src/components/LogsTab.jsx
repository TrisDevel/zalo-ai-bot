import React from 'react';

export default function LogsTab({ logs, onRefresh, onClear }) {
  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Nhật ký Webhook &amp; Hội thoại</h2>
            <p className="muted">Hiển thị tối đa 200 sự kiện gần nhất từ Zalo Webhook và Simulator</p>
          </div>
          <div className="row-actions">
            <button type="button" className="btn btn-sm" onClick={onRefresh}>
              Làm mới
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={onClear}>
              Xóa log
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="logs-table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Nguồn</th>
                <th>User ID</th>
                <th>Tin nhắn khách</th>
                <th>Bot trả lời</th>
                <th>Xử lý</th>
                <th>Độ trễ</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted">
                    Chưa có nhật ký nào.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td>{new Date(l.timestamp).toLocaleTimeString('vi-VN')}</td>
                    <td>
                      <code>{l.source}</code>
                    </td>
                    <td>
                      <code>{l.userId}</code>
                    </td>
                    <td>{l.userMessage}</td>
                    <td>{l.reply || l.error || '-'}</td>
                    <td>
                      {l.status === 'error' ? (
                        <span className="badge err">Lỗi</span>
                      ) : l.replySource === 'rule' ? (
                        <span className="badge ok">Rule</span>
                      ) : (
                        <span className="badge warn">{l.aiProvider || l.replySource}</span>
                      )}
                    </td>
                    <td>{l.latencyMs ?? 0}ms</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
