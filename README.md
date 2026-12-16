# Hệ Thống Quản Lý Vận Hành Chuỗi Homestay

Ứng dụng web quản lý và vận hành chuỗi homestay đa cơ sở (ví dụ: Mai Châu, Mộc Châu, Sa Pa), bao phủ trọn vẹn quy trình từ **khách hàng tìm kiếm – đặt nhiều phòng – thanh toán cọc trực tuyến (VNPay / VietQR)** đến **điều hành cơ sở hằng ngày (Manager)**, **quản trị chuỗi & kiểm toán tài chính (Director)** và **quản trị tài khoản hệ thống (Admin)**.

---

## Tính năng chính theo vai trò

### 1. Khách hàng (`CUSTOMER` & Công khai)
- Khám phá homestay theo điểm đến, tra cứu phòng trống theo khoảng ngày & số khách, xem chi tiết homestay (ảnh, bản đồ, tiện nghi theo loại phòng, dịch vụ có ảnh minh họa, chính sách lưu trú).
- Đặt một hoặc nhiều phòng cùng lúc, xem bảng giá chi tiết từng đêm, điều chỉnh ngày/phòng, hủy đơn theo chính sách hoàn cọc.
- Thanh toán đặt cọc qua **VNPay Sandbox** hoặc **chuyển khoản kèm mã VietQR động & tải ảnh chứng từ**, đếm ngược thời hạn giữ chỗ (`HoldCountdown`) và thanh tiến trình trạng thái đơn (`BookingStatusStepper`).
- Đăng ký thêm / hủy dịch vụ phát sinh trong kỳ lưu trú.

### 2. Quản lý cơ sở (`MANAGER`)
- **Trung tâm điều hành (`/manager/dashboard`)**: đón/tiễn khách hôm nay & 7 ngày tới, đơn đang lưu trú, danh sách cần xử lý gấp.
- **Lịch phòng trực quan (`/manager/calendar`)**: biểu đồ Tape Chart 14 ngày theo loại phòng kèm ngăn kéo xem nhanh và tạo đặt phòng hộ trực tiếp trên ô trống.
- **Quản lý đơn đặt phòng kiểu Folio**: lọc trạng thái, đặt phòng hộ, đối chiếu/duyệt hoặc thu cọc trực tiếp, check-in, gia hạn, điều chỉnh, check-out & quyết toán kèm biểu phụ thu trả muộn, **in phiếu quyết toán chuẩn A4** (có dấu & chữ ký đại diện cơ sở).
- **Quản lý quỹ phòng, loại phòng & tiện nghi**: tiện nghi gắn đồng bộ theo loại phòng, tải lên/xóa thư viện ảnh phòng & cơ sở.
- **Quản lý dịch vụ & ảnh dịch vụ**: lưới/bảng dịch vụ kèm ảnh đại diện, bật/tắt phục vụ 1-click, quản lý danh mục dịch vụ.
- **Quy tắc giá & Chi phí vận hành**: gửi đề xuất thay đổi giá (`BASE` / `ADJUSTMENT`) lên Giám đốc; ghi nhận, chỉnh sửa, hủy khoản chi kèm tệp chứng từ bắt buộc và lưu vết audit log.
- **Báo cáo cơ sở**: tổng quan vận hành, tài chính thu – chi – lợi nhuận, công suất phòng (OCC, ADR, RevPAR).

### 3. Giám đốc công ty (`DIRECTOR`)
- **Trung tâm điều hành cấp chuỗi (`/director/dashboard`)**: 4 KPI vàng toàn chuỗi (Doanh thu thuần, Lợi nhuận & Biên LN, OCC & RevPAR, Chờ duyệt giá), khối **Cần chú ý ngay** (yêu cầu giá tồn đọng, cơ sở chưa gán quản lý, cơ sở lỗ / OCC thấp) và **Bảng xếp hạng cơ sở hợp nhất**.
- **Báo cáo toàn công ty (`/director/reports`)**: 3 tab **Tổng quan (`DIR-01`)**, **Tài chính (`DIR-02`)** (có biểu đồ so sánh doanh thu – chi phí theo cơ sở), **Công suất (`DIR-03`)** (hỗ trợ kỳ **30 ngày tới — Đặt trước**), dùng chung 1 thanh lọc Kỳ & Cơ sở xuyên suốt 3 tab và hỗ trợ **Xuất Excel (CSV UTF-8)**.
- **Quản lý cơ sở & nhân sự quản lý (`/director/homestays`)**: tạo cơ sở mới (gán quản lý ngay lúc tạo), cập nhật, luân chuyển quản lý, tạm ngừng/kích hoạt.
- **Phê duyệt quy tắc giá (`/director/price-requests`)**: đối chiếu Trước → Sau, duyệt/từ chối nguyên tử trong transaction, hiển thị badge số yêu cầu chờ duyệt trực tiếp trên sidebar.
- **Kiểm toán chi phí toàn chuỗi (`/director/expenses`)**: tra cứu phiếu chi chỉ đọc toàn chuỗi, lọc kỳ nhanh (Tháng này / Tháng trước / Quý này / Cả năm), đối soát chứng từ và xem **nhật ký kiểm toán bất biến (`CREATED` / `UPDATED` / `CANCELLED`)**.
- **Chính sách công ty (`/director/policies`)**: cấu hình tập trung 4 nhóm chính sách (Đặt phòng, Thanh toán & Cọc, Lưu trú & Nội quy, Hủy & Hoàn tiền).

### 4. Quản trị viên (`ADMIN`)
- Quản lý danh sách toàn bộ tài khoản 4 vai trò (`/admin/users`), tạo tài khoản nội bộ (`MANAGER`, `DIRECTOR`, `ADMIN`), cập nhật thông tin cơ bản, khóa/mở khóa (có cơ chế khóa ghi chống khóa nhầm Admin cuối cùng), đặt lại mật khẩu.

---

## Công nghệ sử dụng

- **Backend**: Java 21, Spring Boot 4.1.1, Spring Data JPA (Hibernate), Spring Security, JWT (`jjwt 0.12.6`), Bean Validation, Spring Mail, Springdoc OpenAPI 3.1.0 (Swagger UI)
- **Frontend**: React 19, Vite 8, React Router DOM 7, Tailwind CSS 4, Axios, Lucide Icons, Font `Be Vietnam Pro`, Oxlint
- **Database**: MySQL 8.0 (`homestayv4`)

---

## Cấu trúc dự án

```text
quan_ly_homestay/
├── database/
│   └── homestay-database.sql     # Script khởi tạo schema & dữ liệu mẫu MySQL 8.0 (homestayv4)
├── homestay-backend/             # Backend Spring Boot 4 / Java 21 (xem homestay-backend/README.md)
│   ├── src/main/java/            # 16 package theo domain nghiệp vụ (28 REST Controllers)
│   ├── src/main/resources/       # application.yaml
│   ├── src/test/java/            # 19 bộ test tích hợp & đơn vị
│   ├── .env.example              # Mẫu biến môi trường cục bộ
│   └── pom.xml
├── frontend/                     # Frontend React 19 / Vite 8 (xem frontend/README.md)
│   ├── src/features/             # 9 phân hệ (account, admin, auth, bookings, director, expenses, homestays, manager, rooms)
│   ├── src/components/           # UI dùng chung, Toast, ProtectedRoute
│   ├── src/lib/                  # API client, format, validation, VietQR, CSV export, unit tests
│   └── package.json
└── storage/                      # Thư mục lưu tệp upload runtime (ảnh homestay/phòng/dịch vụ, chứng từ)
```

Xem chi tiết kiến trúc và cấu hình tại:
- [Tài liệu Backend (`homestay-backend/README.md`)](./homestay-backend/README.md)
- [Tài liệu Frontend (`frontend/README.md`)](./frontend/README.md)

---

## Hướng dẫn cài đặt & chạy nhanh

### Yêu cầu môi trường
- **JDK 21** (bắt buộc cho Maven/Spring Boot)
- **Node.js 20+** (hoặc Node.js 18+) và **npm**
- **MySQL 8.0+**

### 1. Khởi tạo cơ sở dữ liệu
1. Mở `database/homestay-database.sql` trên MySQL Workbench hoặc CLI và thực thi để tạo database `homestayv4`.
2. Tạo tệp biến môi trường cho Backend từ tệp mẫu (`.env` đã được `.gitignore` bỏ qua):

```powershell
Copy-Item homestay-backend/.env.example homestay-backend/.env
```

3. Mở `homestay-backend/.env` và điền `DB_PASSWORD`, `JWT_SECRET`, `MAIL_*` (và tùy chọn `VNPAY_*` nếu kiểm thử cổng VNPay Sandbox). Có thể tạo `JWT_SECRET` (Base64 32 byte ngẫu nhiên) bằng PowerShell:

```powershell
$jwtBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Fill($jwtBytes)
[Convert]::ToBase64String($jwtBytes)
```

### 2. Chạy Backend (Spring Boot)

```powershell
cd homestay-backend
# Windows (đảm bảo JAVA_HOME trỏ tới JDK 21)
.\mvnw.cmd spring-boot:run

# Linux / macOS
./mvnw spring-boot:run
```

- API Base URL: `http://localhost:8080/api/v1`
- Health Check: `http://localhost:8080/api/v1/health`
- Swagger UI: `http://localhost:8080/swagger-ui/index.html`

### 3. Chạy Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

- Ứng dụng chạy tại: `http://localhost:5173`

---

## Kiểm thử nhanh

```powershell
# Backend (yêu cầu MySQL đang chạy và JAVA_HOME trỏ tới JDK 21)
cd homestay-backend
.\mvnw.cmd test

# Frontend (unit tests, lint và build production)
cd frontend
npm test
npm run lint
npm run build
```
