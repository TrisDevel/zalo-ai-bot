# Zalo AI Bot Studio (ReactJS + Node.js)

Hệ thống kết nối **Zalo Bot Platform** (`bot.zaloplatforms.com`) & **Zalo OA v3** với **Custom AI** (Google Gemini, OpenAI/Compatible, Ollama) kèm giao diện quản lý bằng **ReactJS (Vite)** và xác thực đăng nhập.

## Cấu trúc dự án
- `client/` — Giao diện quản lý ReactJS + Vite (`src/components/*`)
- `src/` — Backend Node.js (`server.js`, `zalo.js`, `ai.js`, `auth.js`, `store.js`)
- `test/` — Bộ kiểm thử tự động (`node --test`)

## Cài đặt & Chạy
```bash
# 1. Cài dependencies cho ReactJS client
npm --prefix client install

# 2. Build giao diện React
npm run build

# 3. Chạy server (mặc định port 3005)
PORT=3005 npm start
```

### Chế độ phát triển (Dev)
- Terminal 1: `PORT=3005 npm start`
- Terminal 2: `npm run dev:client` (Vite dev server ở `http://localhost:5173`, tự proxy `/api` & `/webhook` sang `3005`)

### Chạy Test
```bash
npm test
```

## Bảo mật
- Mọi dữ liệu cấu hình, API key và mật khẩu quản trị được lưu tại `data/store.json` (đã được loại trừ trong `.gitignore`).
- Lần đầu khởi động nếu chưa có mật khẩu, hệ thống sẽ tự sinh mật khẩu ngẫu nhiên và in ra console (`[AUTH] Initial admin login`). Có thể đặt sẵn qua biến môi trường `ADMIN_USER` và `ADMIN_PASS`.
