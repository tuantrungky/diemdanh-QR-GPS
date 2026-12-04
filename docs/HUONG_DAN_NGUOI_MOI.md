# Hướng dẫn sử dụng Hệ thống Điểm danh QR + GPS (Dành cho người mới)

Tài liệu này hướng dẫn từng nút bấm theo đúng trình tự từ lúc thiết lập 1 lần ban đầu cho đến khi Chủ trì tạo buổi họp/học và Người tham dự quét mã QR điểm danh.

---

## PHẦN 1 — Thiết lập 1 lần để điện thoại quét QR KHÔNG bị hỏi link `/exec`

### Tại sao lúc quét QR lần đầu bạn thấy app hỏi nhập link `.../exec`?
- Trang web trên GitHub Pages (`https://tuantrungky.github.io/diemdanh-QR-GPS/`) là mã nguồn chung, chưa biết URL Web App Apps Script riêng của Google Sheet nhà bạn là gì.
- Nếu bạn chỉ nhập URL `/exec` trên trình duyệt máy tính của mình, URL đó chỉ lưu trong bộ nhớ trình duyệt (`localStorage`) của riêng máy tính đó — điện thoại người khác quét QR mở ra vẫn trống.

### Cách xử lý dứt điểm (chỉ làm 1 lần):
1. Mở file `web/js/config.js` trong thư mục dự án.
2. Dán đúng **URL `/exec` của Apps Script** và **Google Client ID** của bạn vào phần `DEFAULTS`:
   ```js
   var DEFAULTS = {
     apiUrl: 'https://script.google.com/macros/s/DÁN_MÃ_CỦA_BẠN/exec',
     googleClientId: '1234567890-abc.apps.googleusercontent.com',
     exceptionFormUrl: '' // Link Google Form giải trình (nếu có)
   };
   ```
3. Đẩy code cập nhật lên GitHub (`git add .` → `git commit -m "Cau hinh API mac dinh"` → `git push`).
4. Sau 1 phút, **mọi điện thoại** quét mã QR sẽ vào thẳng trang điểm danh, không bao giờ hỏi nhập link `/exec` nữa.

---

## PHẦN 2 — Trình tự thao tác cho CHỦ TRÌ / GIẢNG VIÊN

### Bước 1: Đăng nhập
1. Mở `https://tuantrungky.github.io/diemdanh-QR-GPS/` → bấm **Mở trang Chủ trì** (`host.html`).
2. Bấm nút **Đăng nhập bằng Google** ở góc trên bên phải.
3. *(Lưu ý: Email Gmail của bạn phải có trong sheet `Hosts` của Google Sheet. Nếu là email của chủ trì khác, admin chỉ cần thêm 1 dòng email của họ vào sheet `Hosts`.)*

### Bước 2: Tạo phiên điểm danh mới (ngay tại phòng họp / lớp học)
Ở tab **Tạo phiên mới**:
1. **Bước 1 trên màn hình:** Nhập **Tên buổi học / cuộc họp** và **Tên phòng / địa điểm**.
2. **Bước 2 trên màn hình (Chọn vị trí):**
   - Cách nhanh và chuẩn nhất: đứng tại phòng họp/lớp và bấm nút đỏ **Tôi đang ở đây (Lấy GPS 8s)**, chờ 8 giây để máy đo mẫu chính xác nhất.
   - Hoặc bấm trực tiếp lên bản đồ / gõ địa chỉ vào ô tìm kiếm rồi bấm **Tìm**.
   - Bán kính mặc định là `30m` (nếu GPS tại chỗ sai số cao hơn, hệ thống tự nới lên mức an toàn tối đa `150m`).
3. **Bước 3 trên màn hình (Chọn kiểu QR & Đối tượng):**
   - **Nếu phòng có máy chiếu / TV:** chọn **QR xoay chiếu màn hình** (chu kỳ 30 giây).
   - **Nếu in giấy dán tường / không có máy chiếu:** chọn **QR cố định** và bấm **Ngẫu nhiên** để tạo mã **PIN 6 số** (tới giờ họp bạn đọc to mã PIN này cho người có mặt nhập).
   - **Đối tượng:** chọn **Phiên mở** (ai cũng nhập Tên + Mã để điểm danh) hoặc **Theo danh sách (Roster)** (dán danh sách `Email, MãNV/MSSV, Họ tên, Đơn vị` vào ô bên dưới).
   - Điền **Giờ kết thúc** nếu muốn hệ thống tự gửi email tổng kết sau khi buổi họp/học xong.
4. **Bước 4 trên màn hình (Email):**
   - Mặc định hệ thống **tắt** email xác nhận từng người và **bật** *Tự gửi email tổng kết cho chủ trì khi kết thúc*.
   - Bấm nút đỏ **Tạo phiên điểm danh**.

### Bước 3: Chiếu mã QR hoặc in Poster
Sau khi tạo xong, hệ thống tự chuyển sang tab **Danh sách phiên**:
- **Cách A (Chiếu màn hình QR xoay):** bấm nút **Chiếu QR xoay** → trang `display.html` mở ra → bấm nút **Toàn màn hình** để chiếu lên TV/máy chiếu. Mã QR tự đổi mỗi 30 giây.
- **Cách B (In Poster / Lưu ảnh đẹp có logo):** tại phiên cần thiết kế trong tab **Danh sách phiên**, bấm nút **Thiết kế QR / Poster** → hệ thống khóa sẵn thông tin phiên của bạn → chọn màu sắc, gắn logo ở tab **Logo** → bấm **Quét thử** ở cột phải để kiểm tra chắc chắn quét được → bấm **Lưu kiểu cho phiên này**, rồi bấm **Tải PNG** hoặc **In / Xuất PDF Poster (A4 · A5 · Standee)** (chỉ áp dụng với phiên QR cố định). *(Lưu ý: Trang **Công cụ QR chung** từ Trang chủ dùng để tạo QR liên kết, Wi-Fi, danh thiếp… độc lập với các buổi điểm danh.)*

### Bước 4: Theo dõi, duyệt ca sát biên & xuất báo cáo
1. Trong tab **Danh sách phiên**, nếu thấy nhiều người bị báo ngoài vùng do GPS trong nhà yếu, bấm nút **`+20m bán kính`** ngay tại phiên đó.
2. Bấm **Báo cáo & Duyệt** để xem số lượng Hợp lệ / Sát biên (`BORDERLINE`) / Vắng mặt:
   - Các ca `BORDERLINE` hoặc có giải trình chính đáng: bấm nút **Duyệt** ngay ở cuối dòng.
   - Bấm **Xuất CSV**, **Xuất Excel (.xlsx)**, **Xuất PDF** hoặc **Gửi email tổng kết ngay** để lưu hồ sơ.
   - Bấm **← Danh sách phiên** để quay về danh sách hoặc **Đóng phiên** khi buổi họp kết thúc.

---

## PHẦN 3 — Trình tự thao tác cho NGƯỜI THAM DỰ

1. **Quét mã QR** bằng Camera mặc định của điện thoại (hoặc Zalo).
2. **Quan trọng nếu quét bằng Zalo / Facebook / Messenger:**
   - Khi thấy thanh cảnh báo màu vàng *"Bạn đang mở bằng trình duyệt trong Zalo/Facebook"*, hãy bấm menu góc trên chọn **"Mở bằng Chrome / Safari"** (hoặc bấm **Sao chép liên kết** rồi dán vào Chrome/Safari) vì Zalo hay chặn quyền GPS.
3. Trên trang điểm danh (`checkin.html`), làm theo 3 bước:
   - **Bước 1:** Đăng nhập Google (nếu muốn) hoặc nhập **Họ và tên** + **Mã NV / MSSV / SĐT**.
   - **Bước 2:** Nhập **Mã PIN 6 số** (nếu chủ trì đọc) và tick **Đồng ý cung cấp toạ độ GPS**.
   - **Bước 3:** Bấm **Lấy vị trí GPS & Điểm danh ngay**, đứng yên 4 giây chờ máy đo GPS chính xác nhất.
4. **Nếu bị báo "Ngoài phạm vi" hoặc "GPS chưa đủ chính xác":**
   - Kiểm tra xem điện thoại đã bật **Vị trí (Location)** chưa (trên iPhone vào *Cài đặt → Quyền riêng tư → Dịch vụ định vị → Safari* và bật **Vị trí chính xác / Precise Location**).
   - Di chuyển lại gần cửa sổ hơn một chút rồi bấm **Thử lại**.
   - Nếu vẫn không được, bấm nút **Gửi Google Form giải trình** để gửi lý do cho chủ trì duyệt tay.

---

## PHẦN 4 — Hỏi đáp nhanh
- **Google Form giải trình có cần tạo lại mỗi buổi không?** → **Không.** Chỉ tạo 1 Form duy nhất (có câu hỏi `Mã phiên`), dùng chung cho mọi buổi học/họp.
- **QR xoay rồi có cần GPS nữa không?** → **Có.** QR xoay chống chụp ảnh gửi qua mạng, nhưng nếu người ở phòng chụp/gọi video cho bạn ở nhà quét trong 5–10 giây đầu thì GPS sẽ chặn người ở xa; ngược lại GPS có thể bị ứng dụng giả lập qua mặt thì QR xoay chặn lại.
- **Sau khi sửa code Apps Script nhớ làm gì?** → Luôn chọn **Triển khai → Quản lý các lần triển khai → biểu tượng bút chì → Phiên bản mới (New version)** để giữ nguyên link `/exec` cũ.
