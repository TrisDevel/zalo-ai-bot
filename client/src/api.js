export async function apiRequest(url, options = {}, onUnauthorized) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    if (onUnauthorized) onUnauthorized();
    throw new Error(data.error || 'Phiên đăng nhập hết hạn.');
  }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Lỗi HTTP ${res.status}`);
  }
  return data;
}
