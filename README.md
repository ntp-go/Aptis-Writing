# APTIS Writing B1 Trainer (Web luyện gõ & chấm văn mẫu)

Ứng dụng web chạy local để luyện thuộc **26 khung văn cốt lõi** và thi thử **47 bộ đề APTIS Writing B1** từ thư mục `../Writing`.

## Cách chạy (chỉ 2 dòng lệnh)

Mở Terminal / PowerShell tại thư mục `F:\XPS SV\APTIS\aptis-trainer-web` và chạy:

```powershell
cd "F:\XPS SV\APTIS\aptis-trainer-web"
npm run dev
```

Sau đó mở trình duyệt vào: **http://localhost:5173**

> **Lưu ý:** Mỗi lần chạy `npm run dev`, web sẽ tự động chạy `scripts/sync-data.mjs` để cập nhật lại dữ liệu mới nhất từ `../Writing/01_BO_KHUNG_VAN_DUNG_CHUNG.md` và các file `../Writing/02_GIAI_DE_*.md` → `06_GIAI_DE_*.md`.
