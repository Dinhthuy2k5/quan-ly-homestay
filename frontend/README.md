# Frontend — Hệ Thống Quản Lý Homestay

Ứng dụng web một trang (SPA) xây dựng bằng **React 19**, **Vite 8**, **React Router DOM 7**, **Tailwind CSS 4** và **Axios**, phục vụ đầy đủ 4 vai trò (`CUSTOMER`, `MANAGER`, `DIRECTOR`, `ADMIN`) với bộ giao diện đồng nhất trên phông chữ **Be Vietnam Pro**.

---

## Công nghệ & Hệ thống thiết kế

- **Core**: React 19.2, Vite 8.3, React Router DOM 7.18, Axios 1.20
- **UI & Styling**: Tailwind CSS 4 (`@tailwindcss/postcss`), `lucide-react`, `@fontsource/be-vietnam-pro` (bundle cục bộ), CSS design tokens trong `src/styles/tokens.css`
- **Thông báo & Tiện ích**: Hệ thống Toast toàn cục (`ToastProvider` / `useToast`), VietQR động, chuyển tiền bằng chữ tiếng Việt cho hóa đơn A4, xuất CSV UTF-8 BOM cho Excel (`src/lib/exportCsv.js`)
- **Chất lượng mã nguồn**: `oxlint` và unit test thuần Node (`node --test`)

---

## Cấu hình & Chạy ứng dụng

Yêu cầu **Node.js 18+** (khuyến nghị 20+).

```bash
npm install        # Cài đặt thư viện
npm run dev        # Chạy dev server tại http://localhost:5173
npm run build      # Đóng gói bản production vào thư mục dist/
npm run preview    # Xem trước bản build production
npm run lint       # Kiểm tra mã nguồn bằng oxlint
npm test           # Chạy unit test (src/lib/__tests__/lib.test.js)
```

### Biến môi trường (tùy chọn)
Tạo tệp `frontend/.env` nếu cần đổi địa chỉ Backend API:

```env
VITE_API_BASE_URL=http://localhost:8080/api/v1
```

Mặc định ứng dụng gọi `http://localhost:8080/api/v1` (xem `src/lib/api/client.js`).

---

## Cấu trúc thư mục

```text
frontend/src/
├── main.jsx                 # Điểm khởi chạy, nạp font Be Vietnam Pro & CSS nền
├── App.jsx                  # Khai báo toàn bộ route theo 4 phân hệ & ProtectedRoute
├── layouts/                 # PublicLayout (header/footer dùng chung)
├── components/
│   ├── auth/                # ProtectedRoute (kiểm tra đăng nhập & allowedRoles)
│   └── ui/                  # Button, StatusBadge, EmptyState, ErrorBanner, PhotoGallery, Toast, BankSelect...
├── lib/
│   ├── api/                 # Axios client, tự động gắn JWT & refresh token khi 401, helper fileUrl()
│   ├── __tests__/           # Unit test (format, validation, VietQR, vndToVietnameseWords, pricing...)
│   ├── format.js            # Định dạng tiền tệ, ngày/giờ Việt Nam, số tiền bằng chữ
│   ├── validation.js        # Kiểm tra email, SĐT, tài khoản ngân hàng
│   ├── vietqr.js            # Tạo liên kết mã QR NAPAS VietQR động
│   ├── exportCsv.js         # Xuất bảng báo cáo ra CSV chuẩn UTF-8 BOM cho Excel
│   └── errors.js, status.js, pricing.js, amenities.js, services.js
├── styles/tokens.css        # Biến màu sắc, bo góc, bóng đổ dùng chung toàn hệ thống
└── features/
    ├── auth/                # Đăng nhập, đăng ký, quên/đặt lại mật khẩu, AuthProvider
    ├── account/             # Trang hồ sơ & đổi mật khẩu cá nhân
    ├── homestays/           # Trang chủ, tìm kiếm, chi tiết homestay (ảnh, tiện nghi theo loại phòng, dịch vụ, bản đồ, đặt nhiều phòng)
    ├── rooms/               # Chi tiết phòng, lịch phòng trống theo ngày, đặt phòng
    ├── bookings/            # Chuyến đi của khách, chi tiết đơn (BookingStatusStepper, HoldCountdown, VietQR/VNPay, dịch vụ), điều chỉnh đơn
    ├── manager/             # Trung tâm điều hành, Lịch phòng (Tape Chart), Đơn đặt phòng (Folio + In hóa đơn A4), Phòng, Loại phòng, Quy tắc giá, Dịch vụ (kèm ảnh & bật/tắt 1-click), Báo cáo cơ sở
    ├── expenses/            # Danh sách & ghi nhận chi phí vận hành của Manager
    ├── director/            # Trung tâm điều hành chuỗi, Báo cáo 3 tab (bộ lọc dùng chung, Xuất Excel, biểu đồ Tài chính/Công suất), Cơ sở, Duyệt giá, Kiểm toán chi phí (audit drawer), Chính sách công ty
    └── admin/               # Quản lý toàn bộ tài khoản người dùng
```

---

## Bản đồ Route chính (`src/App.jsx`)

| Phân hệ | Đường dẫn | Quyền truy cập |
|---|---|---|
| **Công khai** | `/`, `/search`, `/homestays/:homestayId`, `/homestays/:homestayId/book`, `/rooms/:roomId`, `/login`, `/register`, `/forgot-password`, `/reset-password` | Tất cả |
| **Tài khoản** | `/account` | Đã đăng nhập |
| **Khách hàng** | `/customer/bookings`, `/customer/bookings/:bookingId`, `/customer/bookings/:bookingId/adjust` | `CUSTOMER` |
| **Quản lý cơ sở** | `/manager/dashboard`, `/manager/calendar`, `/manager/homestay`, `/manager/bookings/**`, `/manager/rooms/**`, `/manager/room-types`, `/manager/price-rules`, `/manager/services/**`, `/manager/expenses/**`, `/manager/reports` | `MANAGER` |
| **Giám đốc** | `/director/dashboard`, `/director/reports`, `/director/homestays`, `/director/price-requests`, `/director/expenses`, `/director/policies` | `DIRECTOR` |
| **Quản trị viên** | `/admin/users` | `ADMIN` |

---

## Quy ước giao diện

Xem thêm `FRONTEND_GUIDELINES.md` trong thư mục `frontend/` để nắm chi tiết quy chuẩn bố cục, màu sắc và trải nghiệm người dùng của dự án.
