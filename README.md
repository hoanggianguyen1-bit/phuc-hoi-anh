# Studio Phục Hồi & Ảnh Thẻ AI

Ứng dụng Fullstack phục hồi ảnh cũ và tạo ảnh thẻ chuẩn ICAO 300–600 DPI:
- **Frontend:** React 18 + Vite + Tailwind CSS
- **Backend:** Node.js + Express + Gemini API (`gemini-3.1-flash-image` & `gemini-3-flash-preview`)
- **Database:** PostgreSQL (lưu lịch sử xử lý ảnh `photo_jobs` và preset `prompt_presets`)

## Cấu trúc thư mục

```text
phục hồi ảnh/
├── frontend/          # ReactJS (Vite + Tailwind) — sẵn sàng deploy Vercel
├── backend/           # Node.js + Express + PostgreSQL — sẵn sàng deploy Render
│   └── src/db/schema.sql
├── docker-compose.yml # PostgreSQL 16 chạy local nhanh bằng Docker
└── render.yaml        # Blueprint deploy Render + PostgreSQL
```

## Chạy thử trên máy (Local)

### 1. Khởi chạy PostgreSQL
Cách 1 (khuyên dùng — Docker Desktop):
```bash
docker compose up -d
```
Cách 2 (Neon.tech miễn phí): tạo database trên https://neon.tech rồi dán `DATABASE_URL` vào `backend/.env` và đặt `PGSSL=true`.

### 2. Cấu hình biến môi trường Backend
Mở `backend/.env` và điền `GEMINI_API_KEY` (lấy tại https://aistudio.google.com/apikey):
```env
PORT=4000
CORS_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/phuc_hoi_anh
PGSSL=false
GEMINI_API_KEY=AIza...
```

### 3. Chạy Backend & Frontend
Mở 2 terminal:
```bash
# Terminal 1 — Backend (http://localhost:4000)
cd backend
npm install
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

*(Schema PostgreSQL tự động tạo bảng khi Backend khởi động, hoặc chạy thủ công bằng `npm --prefix backend run db:init`.)*

---

## Hướng dẫn Deploy: Vercel (Frontend) + Render / Neon (Backend + PostgreSQL)

### Bước 1: Deploy Backend + PostgreSQL trên Render
1. Truy cập https://dashboard.render.com → **New** → **Blueprint** → chọn repo GitHub này.
2. Render tự đọc file `render.yaml` và tạo sẵn **Web Service (`phuc-hoi-anh-api`)** + **PostgreSQL (`phuc-hoi-anh-db`)**.
   - Nếu muốn dùng **Neon PostgreSQL**, chỉ cần thay biến `DATABASE_URL` bằng connection string của Neon và giữ `PGSSL=true`.
3. Điền biến `GEMINI_API_KEY` và tạm đặt `CORS_ORIGIN=*` (sau khi có link Vercel thì đổi lại thành domain Vercel).
4. Copy URL backend sau khi deploy (ví dụ `https://phuc-hoi-anh-api.onrender.com`).

### Bước 2: Deploy Frontend trên Vercel
1. Truy cập https://vercel.com/new → Import repo GitHub này.
2. Trong mục **Root Directory**, chọn **`frontend`**.
3. Thêm Environment Variable:
   - `VITE_API_URL` = `https://phuc-hoi-anh-api.onrender.com` *(URL Backend từ Bước 1, không có dấu `/` ở cuối)*
4. Nhấn **Deploy**.
5. Quay lại Render cập nhật `CORS_ORIGIN` = URL Vercel của bạn (ví dụ `https://phuc-hoi-anh.vercel.app`).
