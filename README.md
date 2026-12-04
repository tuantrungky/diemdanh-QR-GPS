# Điểm danh QR + GPS (`diemdanh-QR-GPS`)

Hệ thống điểm danh bằng mã QR và định vị GPS, không cần máy chủ riêng hay bước build.

## Kiến trúc

```
Trình duyệt (GitHub Pages, HTML + JS thuần ES5)  ──POST text/plain──►  Google Apps Script Web App  ──►  Google Sheet
   web/index.html      Trang chủ (Hub)
   web/host.html       Chủ trì: đăng nhập Google, tạo/sửa phiên, báo cáo, nhóm lớp, tổng hợp
   web/qr-studio.html  Thiết kế QR/poster (công cụ độc lập + tùy biến kiểu cho từng phiên)
   web/checkin.html    Người tham dự điểm danh trên điện thoại
   web/display.html    Màn hình chiếu QR xoay (token đổi mỗi 30–60s)
   apps-script/*.gs    Backend: Code.gs (API), Core.gs (logic thuần), Sheet.gs (schema), Mail.gs
```

## Chạy cục bộ & Kiểm tra

Chạy toàn bộ bộ test (không cần tài khoản Google):

```bash
node tests/core.test.js
node tests/qr-engine.test.js
node tests/audit-links.test.js
node tests/code.test.js
```

Mở giao diện xem trước cục bộ:

```bash
python3 -m http.server 8080
# Mở http://localhost:8080/web/index.html
```

## Triển khai

Xem hướng dẫn chi tiết từng bước tại:
- [docs/HUONG_DAN.md](docs/HUONG_DAN.md) — thiết lập OAuth, Google Sheet, Apps Script, và GitHub Pages (`API_URL` secret).
- [docs/HUONG_DAN_NGUOI_MOI.md](docs/HUONG_DAN_NGUOI_MOI.md) — hướng dẫn thao tác cho chủ trì và người tham dự.

## Phạm vi vận hành

- **Múi giờ:** Hệ thống chỉ hỗ trợ múi giờ Việt Nam (`+07:00`, `appsscript.json` đặt `Asia/Ho_Chi_Minh`). Thời gian phiên không kèm múi giờ được hiểu theo `+07:00`.
- **Lưu trữ dữ liệu:** Không có tác vụ xóa dữ liệu tự động (`Config.RETENTION_DAYS` chỉ mang tính tham khảo; chủ sở hữu Google Sheet tự dọn khi cần).

## Quy tắc đóng góp

- Giữ JS thuần kiểu ES5 (`var`, IIFE), không thêm bundler hoặc framework.
- Giữ `apps-script/Core.gs` thuần (không gọi dịch vụ Google) để chạy được trong `tests/core.test.js`.
- Chỉ nối thêm cột mới ở cuối mảng trong `SCHEMA` (`apps-script/Sheet.gs`), không chèn giữa hoặc đổi thứ tự.
- Không sửa dòng `apiUrl: ''` trong `web/js/config.js` và không commit URL `/exec` hay Client ID thật.
- Chạy đủ 4 file test trong `tests/` trước khi push.
