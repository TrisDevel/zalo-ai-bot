import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form onSubmit={handleSubmit} className="os-panel w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 mb-5" style={{ borderBottom: '1px solid var(--hairline)' }}>
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 os-accent" />
            <h2 className="text-sm font-semibold uppercase tracking-wider">Đổi mật khẩu quản trị</h2>
          </div>
          <button type="button" onClick={onClose} className="os-btn p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="os-label block mb-1">Mật khẩu hiện tại</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="os-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="os-label block mb-1">Tên đăng nhập mới (để trống nếu giữ nguyên)</label>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="admin"
              className="os-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="os-label block mb-1">Mật khẩu mới (tối thiểu 6 ký tự)</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              required
              className="os-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="os-btn px-4 py-2 text-xs font-semibold uppercase tracking-wider">
            Hủy
          </button>
          <button
            type="submit"
            disabled={loading}
            className="os-btn-primary px-4 py-2 text-xs font-semibold uppercase tracking-wider disabled:opacity-60"
          >
            {loading ? 'Đang lưu...' : 'Cập nhật'}
          </button>
        </div>
      </form>
    </div>
  );
}
