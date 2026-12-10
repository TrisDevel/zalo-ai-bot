import React, { useState } from 'react';

export default function ChangePasswordModal({ open, onClose, onSubmit }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSubmit({
        currentPassword,
        newUsername: newUsername.trim(),
        newPassword,
      });
      setCurrentPassword('');
      setNewUsername('');
      setNewPassword('');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-overlay">
      <form className="login-card" onSubmit={handleSubmit}>
        <h2 style={{ margin: '0 0 12px' }}>Đổi mật khẩu quản trị</h2>
        <div className="field" style={{ marginBottom: 10 }}>
          <label>Mật khẩu hiện tại</label>
          <input
            type="password"
            className="input"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div className="field" style={{ marginBottom: 10 }}>
          <label>Tên đăng nhập mới (để trống nếu giữ nguyên)</label>
          <input
            type="text"
            className="input"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="admin"
          />
        </div>
        <div className="field" style={{ marginBottom: 14 }}>
          <label>Mật khẩu mới (tối thiểu 6 ký tự)</label>
          <input
            type="password"
            className="input"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={6}
            required
          />
        </div>
        <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Đang lưu...' : 'Cập nhật'}
          </button>
        </div>
      </form>
    </div>
  );
}
