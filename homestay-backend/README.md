# Backend — Hệ Thống Quản Lý Homestay

REST API backend xây dựng trên **Java 21** và **Spring Boot 4.1.1**, kết nối **MySQL 8.0 (`homestayv4`)** với Spring Data JPA, Spring Security (JWT Access/Refresh Token), Bean Validation, Spring Mail và Swagger UI (Springdoc OpenAPI 3.1.0).

---

## Kiến trúc module (`vn.edu.hust.homestay`)

Mã nguồn được tổ chức theo từng domain nghiệp vụ độc lập (`controller`, `service`, `repository`, `entity`, `dto`):

| Package | Vai trò chính |
|---|---|
| `auth`, `user`, `security` | Đăng nhập/đăng xuất, cấp mới JWT (`access` 1 giờ / `refresh` 7 ngày), quên/đặt lại mật khẩu qua email, hồ sơ cá nhân, quản lý tài khoản của `ADMIN`. |
| `homestay` | Tra cứu công khai homestay, cập nhật hồ sơ cơ sở của `MANAGER`, tạo/cập nhật/bật-tắt/gán quản lý cơ sở của `DIRECTOR`. |
| `room` | Quản lý phòng & loại phòng (tiện nghi gắn theo `room_types`), tra cứu phòng trống theo khoảng ngày & sức chứa. |
| `pricing` | Quy tắc giá `BASE` và `ADJUSTMENT`, tính giá nhiều đêm theo độ ưu tiên, luồng Manager gửi yêu cầu đổi giá → Director phê duyệt/từ chối nguyên tử. |
| `booking` | Đặt 1 hoặc nhiều phòng, giữ chỗ tự động hết hạn (`BookingHoldExpirationService`), điều chỉnh, hủy & tính hoàn cọc theo chính sách, check-in, gia hạn, check-out & tính phụ thu trả muộn. |
| `payment` | Thanh toán cọc trực tuyến **VNPay Sandbox** (HMAC-SHA512, IPN idempotent, `querydr`), gửi chứng từ chuyển khoản, Manager xác minh/thu tiền/hoàn cọc. |
| `service` | Danh mục & dịch vụ bổ trợ tại cơ sở, đặt dịch vụ cho đơn phòng (khách & quản lý), xác nhận sử dụng/hủy dịch vụ. |
| `expense` | Quản lý danh mục chi phí, ghi nhận/cập nhật/hủy khoản chi kèm tệp chứng từ bắt buộc; **nhật ký kiểm toán (`expense_audit_logs`) bất biến** và API kiểm toán toàn chuỗi cho `DIRECTOR`. |
| `policy` | Chính sách toàn công ty (`policy_settings`: `BOOKING`, `PAYMENT`, `STAY`, `CANCELLATION`) có khóa ghi nhóm chống lệch ràng buộc chéo. |
| `media` | Tải lên/xóa ảnh & video cho `HOMESTAY`, `ROOM`, `SERVICE` (kiểm tra magic bytes, giới hạn 5 MB/tệp, phục vụ qua `/files/**`). |
| `report` | Báo cáo vận hành, tài chính và công suất (OCC, ADR, RevPAR) cho cả `MANAGER` (theo cơ sở) và `DIRECTOR` (toàn chuỗi, đối soát khớp 100%). |
| `common`, `config` | Chuẩn hóa phản hồi `ApiResponse` / `PageMeta`, xử lý lỗi tập trung `GlobalExceptionHandler`, `ValidationConstants`, cấu hình CORS & static file serving. |

---

## Nhóm API chính (`/api/v1`)

Toàn bộ đặc tả tương tác được xuất bản tự động tại `http://localhost:8080/swagger-ui/index.html` (28 REST Controllers):

- **Công khai (`/public/**`, `/health`)**: tra cứu homestay, chi tiết homestay/phòng/loại phòng/chính sách/dịch vụ kèm ảnh, tìm phòng trống theo ngày, IPN từ VNPay.
- **Xác thực & Tài khoản (`/auth/**`, `/users/me`)**: đăng ký, đăng nhập, refresh token, đăng xuất, quên/đặt lại mật khẩu, đổi mật khẩu & hồ sơ cá nhân.
- **Khách hàng (`/customer/**`)**: tạo đơn đặt phòng, danh sách & chi tiết đơn, gửi chứng từ cọc, khởi tạo/xác minh thanh toán VNPay, điều chỉnh/hủy đơn, đăng ký/hủy dịch vụ.
- **Quản lý cơ sở (`/manager/**`)**: tự động giới hạn dữ liệu theo `homestayId` của tài khoản đăng nhập — quản lý homestay, phòng, loại phòng, media, quy tắc giá, booking (đặt hộ, duyệt cọc, thu tiền, hoàn tiền, check-in, check-out, điều chỉnh), dịch vụ, chi phí & báo cáo cơ sở.
- **Giám đốc (`/director/**`)**:
  - `GET /director/reports/{overview,finance,occupancy}`: báo cáo tổng quan, tài chính, công suất toàn chuỗi.
  - `GET/POST/PATCH /director/homestays/**` & `/director/managers`: quản lý cơ sở và phân công quản lý.
  - `GET/POST /director/price-rule-change-requests/**`: xem & phê duyệt/từ chối đề xuất thay đổi giá.
  - `GET /director/expenses`, `/summary`, `/categories`, `/{expenseId}/history`: kiểm toán chi phí toàn chuỗi (chỉ đọc) và lịch sử audit log.
  - `GET/PUT /director/policies/**`: xem & cập nhật chính sách toàn công ty.
- **Quản trị viên (`/admin/users/**`)**: danh sách tài khoản 4 vai trò, tạo tài khoản nội bộ, sửa thông tin, khóa/mở khóa, đặt lại mật khẩu.

---

## Biến môi trường & Cấu hình

Spring Boot tự động nạp `homestay-backend/.env` (xem `src/main/resources/application.yaml` và `.env.example`):

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | Có | Kết nối MySQL 8.0 (mặc định database `homestayv4`, `hibernate.ddl-auto=validate`). |
| `JWT_SECRET` | Có | Khóa bí mật ký JWT dạng Base64 tối thiểu 32 byte ngẫu nhiên. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | Tùy chọn | Cấu hình SMTP (Gmail dùng App Password) cho chức năng quên mật khẩu / gửi thông báo. |
| `FRONTEND_URL` | Tùy chọn | URL frontend (mặc định `http://localhost:5173`) dùng cho link đặt lại mật khẩu và return URL thanh toán. |
| `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` | Tùy chọn | Thông tin merchant VNPay Sandbox (mặc định trỏ tới `sandbox.vnpayment.vn`). |
| `BOOKING_HOLD_EXPIRATION_FIXED_DELAY_MS` | Tùy chọn | Chu kỳ job tự động hủy đơn hết hạn giữ chỗ (mặc định `30000` ms). |

---

## Chạy ứng dụng & Kiểm thử

Yêu cầu **JDK 21** và MySQL `homestayv4` đã được khởi tạo từ `database/homestay-database.sql`.

```powershell
# Chạy máy chủ (mặc định cổng 8080)
.\mvnw.cmd spring-boot:run

# Chạy toàn bộ 19 bộ test (Spring Boot Integration + Service Unit Tests)
.\mvnw.cmd test

# Chạy riêng một bộ test cụ thể (lưu ý ngoặc kép trên PowerShell khi có dấu phẩy)
.\mvnw.cmd test "-Dtest=DirectorReportTests,DirectorExpenseAuditTests"

# Đóng gói JAR
.\mvnw.cmd clean package -DskipTests
```

> **Lưu ý trên Windows**: Nếu biến môi trường hệ thống mặc định là JDK 17, cần trỏ `JAVA_HOME` tới JDK 21 trước khi chạy `.\mvnw.cmd` (ví dụ: `$env:JAVA_HOME='C:\path\to\jdk-21'`).
