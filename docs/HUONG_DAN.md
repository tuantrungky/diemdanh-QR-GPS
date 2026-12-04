# Hướng dẫn triển khai & vận hành hệ thống Điểm danh QR + GPS

Tài liệu này hướng dẫn từng bước cho repository:
- GitHub: `https://github.com/tuantrungky/diemdanh-QR-GPS`
- GitHub Pages dự kiến: `https://tuantrungky.github.io/diemdanh-QR-GPS/`

---

## Phần 1 — Thiết lập Google Cloud OAuth Client ID (5 phút)

Dùng để Chủ trì (và người điểm danh khi cần) đăng nhập bằng tài khoản Google cá nhân.

1. Mở [Google Cloud Console](https://console.cloud.google.com/) → Tạo một Project mới (VD: `diemdanh-qr-gps`).
2. Vào **APIs & Services → OAuth consent screen**:
   - Chọn **External** → bấm **Create**.
   - Điền **App name** (`Điểm danh QR GPS`), **User support email**, **Developer contact information** (email Gmail của bạn) → Save and Continue.
   - Bỏ qua Scopes → ở bước **Test users**, nếu chưa Publish app thì thêm email của bạn và các chủ trì khác (hoặc bấm **Publish App** ở màn hình Audience/Consent screen để bất kỳ ai có Gmail đều đăng nhập được mà không cần thêm từng người).
3. Vào **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Name: `GitHub Pages DiemDanh`.
   - **Authorized JavaScript origins** (rất quan trọng, nhập chính xác, **không có dấu `/` ở cuối**):
     - `https://tuantrungky.github.io`
   - (Nếu muốn test local bằng Live Server thì có thể thêm `http://localhost:5500` hoặc `http://127.0.0.1:5500`).
4. Bấm **Create** → copy **Client ID** (dạng `1234567890-abcxyz.apps.googleusercontent.com`).

---

## Phần 2 — Thiết lập Google Sheet & Google Apps Script (10 phút)

### Bước 2.1. Tạo Google Sheet trung tâm
1. Vào [Google Sheets](https://sheets.google.com) → tạo bảng tính mới, đặt tên `DiemDanh_QR_GPS`.
2. Trên thanh menu của Sheet chọn **Tiện ích mở rộng (Extensions) → Apps Script**.

### Bước 2.2. Dán mã nguồn vào Apps Script
Trong trình soạn thảo Apps Script:
1. Bấm biểu tượng **Cài đặt dự án (bánh răng)** ở cột trái → tích chọn **"Hiển thị tệp kê khai 'appsscript.json' trong trình chỉnh sửa"**.
2. Quay lại mục **Trình chỉnh sửa (`<>`)**:
   - Mở `appsscript.json` → thay toàn bộ bằng nội dung file [`apps-script/appsscript.json`](../apps-script/appsscript.json).
   - Mở `Code.gs` → thay toàn bộ bằng nội dung file [`apps-script/Code.gs`](../apps-script/Code.gs).
   - Bấm dấu `+` cạnh **Tệp → Tập lệnh**, tạo lần lượt 3 file và dán nội dung tương ứng:
     - `Core` (tạo thành `Core.gs`) ← [`apps-script/Core.gs`](../apps-script/Core.gs)
     - `Sheet` (tạo thành `Sheet.gs`) ← [`apps-script/Sheet.gs`](../apps-script/Sheet.gs)
     - `Mail` (tạo thành `Mail.gs`) ← [`apps-script/Mail.gs`](../apps-script/Mail.gs)
3. Bấm **Lưu (Ctrl+S)**.

### Bước 2.3. Khởi tạo 6 bảng dữ liệu & cấu hình Script Properties
1. Ở thanh công cụ phía trên trình soạn thảo Apps Script, chọn hàm **`setupDatabase`** trong dropdown → bấm **Chạy (Run)**.
2. Google sẽ hỏi cấp quyền lần đầu: bấm **Review permissions** → chọn tài khoản Gmail → **Advanced (Nâng cao) → Go to ... (unsafe) → Allow**.
3. Kiểm tra lại Google Sheet của bạn: 6 sheet (`Hosts`, `Sessions`, `Roster`, `Attendance`, `Exceptions`, `Config`) đã được tạo tự động, và email của bạn đã có trong sheet `Hosts` với quyền `admin`.
   - Muốn cho người khác làm chủ trì: thêm dòng vào sheet `Hosts` (`Email`, `FullName`, `host`, `TRUE`).
4. Vào **Cài đặt dự án (bánh răng) → Thuộc tính tập lệnh (Script Properties) → Thêm thuộc tính tập lệnh**:
   - Property: `GOOGLE_CLIENT_ID`
   - Value: *(dán Client ID đã tạo ở Phần 1)*
   - Bấm **Lưu thuộc tính tập lệnh**.

### Bước 2.4. Triển khai Web App (Deploy)
1. Bấm **Triển khai (Deploy) → Triển khai mới (New deployment)**.
2. Biểu tượng bánh răng bên cạnh "Chọn loại" → chọn **Ứng dụng web (Web app)**.
3. Cấu hình bắt buộc:
   - **Thực thi dưới danh nghĩa (Execute as)**: **Tôi (Me)**
   - **Người có quyền truy cập (Who has access)**: **Bất kỳ ai (Anyone)**
4. Bấm **Triển khai (Deploy)** → copy **URL ứng dụng web** (có dạng `https://script.google.com/macros/s/AKfycb.../exec`).

> **Lưu ý khi cập nhật code Apps Script sau này:** Luôn chọn **Triển khai → Quản lý các lần triển khai → biểu tượng bút chì → Phiên bản mới (New version)** để giữ nguyên URL `/exec` cũ.

### Bước 2.5. Bật trigger email tự động (tuỳ chọn)
1. Ở cột trái Apps Script chọn **Trình kích hoạt (Triggers, biểu tượng đồng hồ) → Thêm trình kích hoạt**.
2. Chọn hàm: **`processScheduledTasks`** · Nguồn sự kiện: **Theo thời gian** · Loại: **Bộ hẹn giờ phút** · Khoảng thời gian: **5 phút một lần** → Lưu.

---

## Phần 3 — Đẩy code lên GitHub & bật GitHub Pages bằng GitHub Actions (giữ source sạch, không lộ `/exec`)

### Bước 3.1. Thêm Secret `API_URL` trên GitHub (không ghi cứng vào code)
1. Vào `https://github.com/tuantrungky/diemdanh-QR-GPS/settings/secrets/actions`.
2. Bấm **New repository secret**:
   - **Name**: `API_URL`
   - **Secret**: dán URL `https://script.google.com/macros/s/.../exec` của bạn → bấm **Add secret**.
*(Còn `GOOGLE_CLIENT_ID` và `EXCEPTION_FORM_URL` đã nằm trong Apps Script / Google Sheet, frontend tự động lấy qua API `getPublicConfig`.)*

### Bước 3.2. Đẩy mã nguồn từ máy lên `tuantrungky/diemdanh-QR-GPS`
Mở PowerShell tại thư mục `d:\Temp\2026\Antigravity\diemdanhQRGPS` và chạy:
```powershell
git init
git add .
git commit -m "Khoi tao he thong diem danh QR GPS"
git branch -M main
git remote add origin https://github.com/tuantrungky/diemdanh-QR-GPS.git
git push -u origin main
```
*(Nếu trên GitHub repo đã có sẵn `README.md`, chạy `git pull origin main --rebase` trước khi `git push`.)*

### Bước 3.3. Bật GitHub Pages dùng GitHub Actions
1. Vào `https://github.com/tuantrungky/diemdanh-QR-GPS/settings/pages`.
2. Mục **Build and deployment → Source**: chọn **GitHub Actions** (workflow `.github/workflows/pages.yml` có sẵn trong repo sẽ tự chạy test, bơm `API_URL` từ Secret vào bản build rồi phát hành).
3. Đợi ~1 phút cho tab **Actions** báo xanh, truy cập:
   - Trang chủ Hub: `https://tuantrungky.github.io/diemdanh-QR-GPS/`
   - Trang Chủ trì: `https://tuantrungky.github.io/diemdanh-QR-GPS/web/host.html`
   - QR Studio: `https://tuantrungky.github.io/diemdanh-QR-GPS/web/qr-studio.html`
   - Hướng dẫn: `https://tuantrungky.github.io/diemdanh-QR-GPS/web/guide.html`

> **Lưu ý khi nâng cấp từ bản cũ lên bản mới (có 2 lượt, Groups, Tổng hợp):**
> Sau khi dán 4 file `.gs` mới vào Apps Script, hãy chạy lại hàm **`setupDatabase`** 1 lần (hàm tự động nối thêm cột mới & tạo sheet `Groups` mà **không làm mất dữ liệu cũ**), sau đó Deploy → **Phiên bản mới**.

---

> **Nâng cấp bản mới (StyleJson theo phiên, đọc theo phiên, PIN 6 số, vé 90s, bỏ tín dụng GPS):**
> 1. Dán lại cả 4 file `Core.gs`, `Sheet.gs`, `Mail.gs`, `Code.gs` vào Apps Script Editor.
> 2. Chạy hàm **`setupDatabase`** 1 lần để tự nối cột `StyleJson` vào cuối sheet `Sessions` (không mất dữ liệu cũ).
> 3. Chọn **Triển khai → Quản lý các lần triển khai → biểu tượng bút chì → Phiên bản mới** để giữ nguyên link `/exec`.
> 4. **Phạm vi:** hệ thống **chỉ hỗ trợ múi giờ Việt Nam** (giờ phiên không có múi giờ hiểu là `+07:00`; `appsscript.json` đặt `Asia/Ho_Chi_Minh`) và **không có job xóa dữ liệu tự động** (`Config.RETENTION_DAYS` chỉ mang tính tham khảo; chủ sở hữu Sheet tự dọn khi cần).

---

## Phần 4 — Tích hợp Google Form phụ (tuỳ chọn)

Google Form không lấy được GPS, nên dùng để **giải trình** khi người tham dự bị lỗi GPS / ngoài vùng / mất mạng:
1. Tạo Google Form gồm các câu hỏi ngắn: `Mã phiên`, `Email`, `Mã NV/MSSV`, `Họ tên`, `Lý do giải trình`.
2. Liên kết câu trả lời của Form vào chính Google Sheet `DiemDanh_QR_GPS` (tab **Câu trả lời → Liên kết với Trang tính**).
3. Trong Apps Script → **Trình kích hoạt → Thêm trình kích hoạt**: chọn hàm **`onFormSubmit`**, nguồn sự kiện **Từ bảng tính**, loại sự kiện **Khi gửi biểu mẫu**.
4. Dán link xem Form (`https://docs.google.com/forms/d/e/.../viewform`) vào sheet `Config` dòng `EXCEPTION_FORM_URL` (và/hoặc `web/js/config.js`). Khi điểm danh bị từ chối hoặc sát biên, trang điện thoại sẽ hiện nút **"Gửi Google Form giải trình"**.

---

## Phần 5 — Lưu ý vận hành thực tế

- **Trình duyệt trong Zalo / Facebook / Messenger:** hay chặn quyền GPS. Trang `checkin.html` tự nhận diện và hiện cảnh báo kèm nút **Sao chép liên kết** để người dùng mở bằng Chrome hoặc Safari.
- **iOS (iPhone/iPad):** nhắc người dùng bật **Vị trí chính xác (Precise Location)** trong `Cài đặt → Quyền riêng tư → Dịch vụ định vị → Safari`.
- **Bán kính tối thiểu:** mặc định `30m`, tự nới theo độ chính xác GPS của **chủ trì** (tối đa `150m`). Sai số GPS do người điểm danh tự khai **không còn được bù** vào khoảng cách: `VALID` khi cách tâm ≤ (bán kính − 15m), `BORDERLINE` khi ≤ bán kính, còn lại `OUT_OF_RANGE`. Hãy lấy vị trí chủ trì ngay giữa phòng, đợi GPS ổn định rồi mới tạo phiên, đặt bán kính phù hợp (tối đa `150m`). Bản ghi điểm danh cũ **không** bị tính lại. Trong nhà bê tông, sai số GPS có thể 30–60m; nếu thấy nhiều người bị gắn `BORDERLINE` hoặc `OUT_OF_RANGE`, chủ trì bấm nút **`+20m bán kính`** ngay trong danh sách phiên hoặc duyệt tay từng ca ở tab **Báo cáo & Duyệt**.
- **Quota Gmail cá nhân:** tối đa ~100 người nhận/ngày. Nên tắt email xác nhận từng người nếu lớp đông, chỉ bật **Tự gửi email tổng kết** cho chủ trì.
- **Giới hạn trung thực:** Trình duyệt web không chặn tuyệt đối được ứng dụng giả lập GPS (mock location). Hệ thống đã gắn cờ cảnh báo (`ACC_TOO_PERFECT`, `SAME_COORD_MANY`, `SHARED_DEVICE`), nhưng với các buổi thi/kiểm tra quan trọng vẫn nên dùng **QR xoay** kết hợp điểm danh trực tiếp tại chỗ.
