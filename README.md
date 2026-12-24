<a id="top"></a>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:E00B41,50:FF385C,100:FF7A8A&height=210&section=header&text=Homestay%20Management&fontSize=44&fontColor=FFFFFF&fontAlignY=38&desc=Multi-Branch%20Homestay%20Booking%20%26%20Operations%20Platform&descAlignY=60&descSize=16&animation=fadeIn" alt="Homestay Management Banner" width="100%" />
</p>

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Be+Vietnam+Pro&weight=600&size=20&duration=3200&pause=1200&color=FF385C&center=true&vCenter=true&width=720&height=42&lines=%C4%90%E1%BA%B7t+nhi%E1%BB%81u+ph%C3%B2ng+%C2%B7+Thanh+to%C3%A1n+VNPay+%26+VietQR+%C4%91%E1%BB%99ng;L%E1%BB%8Bch+ph%C3%B2ng+Tape+Chart+%C2%B7+Quy%E1%BA%BFt+to%C3%A1n+Folio+chu%E1%BA%A9n+A4;B%C3%A1o+c%C3%A1o+to%C3%A0n+chu%E1%BB%97i+OCC%2C+ADR%2C+RevPAR+%26+Ki%E1%BB%83m+to%C3%A1n+chi+ph%C3%AD" alt="Typing SVG" />
</p>

<p align="center">
  <a href="https://github.com/Dinhthuy2k5/quan-ly-homestay/actions/workflows/ci.yml"><img src="https://github.com/Dinhthuy2k5/quan-ly-homestay/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java-21-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" alt="Java 21" />
  <img src="https://img.shields.io/badge/Spring_Boot-4.1.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white" alt="Spring Boot 4.1.1" />
  <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/MySQL-8.0-4479A1?style=for-the-badge&logo=mysql&logoColor=white" alt="MySQL 8.0" />
</p>

<p align="center">
  <a href="#gioi-thieu">Giới thiệu</a> &nbsp;•&nbsp;
  <a href="#giao-dien">Giao diện</a> &nbsp;•&nbsp;
  <a href="#tinh-nang">Tính năng</a> &nbsp;•&nbsp;
  <a href="#kien-truc">Kiến trúc</a> &nbsp;•&nbsp;
  <a href="#cong-nghe">Công nghệ</a> &nbsp;•&nbsp;
  <a href="#cai-dat">Cài đặt nhanh</a> &nbsp;•&nbsp;
  <a href="#kiem-thu">Kiểm thử</a> &nbsp;•&nbsp;
  <a href="#tai-lieu">Tài liệu con</a>
</p>

---

<a id="gioi-thieu"></a>
## 🏡 Giới thiệu

**Hệ Thống Quản Lý Vận Hành Chuỗi Homestay** là nền tảng web toàn diện dành cho chuỗi cơ sở lưu trú nghỉ dưỡng (như *Mai Châu*, *Mộc Châu*, *Sa Pa*...), kết nối mượt mà từ trải nghiệm **khách hàng tìm kiếm & đặt phòng trực tuyến** đến **điều phối lễ tân hằng ngày**, **quản trị doanh thu – kiểm toán cấp chuỗi** và **quản trị định danh hệ thống**.

> [!NOTE]
> Dự án được xây dựng theo kiến trúc **Full-stack tách biệt (SPA + REST API)**, tuân thủ phân quyền chặt chẽ theo 4 vai trò (`CUSTOMER`, `MANAGER`, `DIRECTOR`, `ADMIN`), hỗ trợ đối soát báo cáo chính xác từ từng cơ sở lên toàn chuỗi và tích hợp sẵn **VNPay Sandbox** cùng **VietQR động**.

### Tổng quan nhanh 4 phân hệ

| Vai trò | Phạm vi phụ trách | Điểm nhấn nổi bật |
| :--- | :--- | :--- |
| 🧳 **Khách hàng** (`CUSTOMER`) | Khám phá, đặt phòng & theo dõi kỳ nghỉ | Đặt nhiều phòng cùng lúc, thanh toán **VNPay / VietQR**, đếm ngược giữ chỗ, đặt thêm dịch vụ |
| 🛎️ **Quản lý cơ sở** (`MANAGER`) | Vận hành hằng ngày tại 1 cơ sở được giao | **Lịch phòng Tape Chart 14 ngày**, đơn đặt phòng kiểu **Folio + in hóa đơn A4**, quản lý phòng/dịch vụ/chi phí |
| 📊 **Giám đốc** (`DIRECTOR`) | Quản trị chuỗi, duyệt giá & kiểm toán | **Trung tâm điều hành chuỗi**, báo cáo **OCC / ADR / RevPAR**, xuất Excel CSV, **kiểm toán chi phí bất biến** |
| 🛡️ **Quản trị viên** (`ADMIN`) | Quản lý tài khoản & an toàn truy cập | Quản trị toàn bộ 4 vai trò, khóa/mở khóa chống khóa nhầm Admin cuối, đặt lại mật khẩu |

---

<a id="giao-dien"></a>
## 📸 Giao diện sản phẩm

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./assets/screenshots/01-public-home.jpg" alt="Trang chủ & Tìm phòng trống" />
      <br /><sub><b>Trang chủ & Tìm kiếm phòng trống</b> (<code>/</code>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="./assets/screenshots/02-customer-booking-detail.png" alt="Chi tiết đơn đặt phòng & Đếm ngược giữ chỗ" />
      <br /><sub><b>Chi tiết đơn đặt & Đếm ngược giữ chỗ</b> (<code>/customer/bookings/:id</code>)</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./assets/screenshots/03-manager-dashboard.png" alt="Trung tâm điều hành Quản lý cơ sở" />
      <br /><sub><b>Trung tâm điều hành Quản lý</b> (<code>/manager/dashboard</code>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="./assets/screenshots/04-manager-calendar.png" alt="Lịch phòng trực quan Tape Chart" />
      <br /><sub><b>Lịch phòng trực quan Tape Chart</b> (<code>/manager/calendar</code>)</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./assets/screenshots/05-manager-services.jpg" alt="Quản lý dịch vụ có ảnh" />
      <br /><sub><b>Quản lý dịch vụ kèm hình ảnh</b> (<code>/manager/services</code>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="./assets/screenshots/06-manager-reports.png" alt="Báo cáo cơ sở" />
      <br /><sub><b>Báo cáo cơ sở (Tổng quan · Tài chính · Công suất)</b> (<code>/manager/reports</code>)</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./assets/screenshots/07-director-price-requests.png" alt="Giám đốc phê duyệt quy tắc giá" />
      <br /><sub><b>Giám đốc đối chiếu & phê duyệt giá</b> (<code>/director/price-requests</code>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="./assets/screenshots/08-director-policies.png" alt="Chính sách toàn công ty" />
      <br /><sub><b>Cấu hình 4 nhóm chính sách toàn chuỗi</b> (<code>/director/policies</code>)</sub>
    </td>
  </tr>
</table>

---

<a id="tinh-nang"></a>
## ✨ Tính năng theo vai trò

<details open>
<summary><h3>🧳 1. Khách hàng (<code>CUSTOMER</code> & Công khai)</h3></summary>

- **Khám phá & tìm kiếm linh hoạt**: duyệt homestay theo điểm đến nổi bật, lọc phòng trống theo ngày nhận/trả và số khách, xem chi tiết cơ sở (thư viện ảnh, bản đồ, tiện nghi gắn theo từng loại phòng, danh sách dịch vụ có ảnh minh họa, chính sách lưu trú).
- **Đặt một hoặc nhiều phòng cùng lúc**: bảng tính giá chi tiết từng đêm theo quy tắc giá, hỗ trợ điều chỉnh ngày/phòng hoặc hủy đơn với mức hoàn cọc tính tự động theo chính sách.
- **Thanh toán cọc đa kênh**: tích hợp **VNPay Sandbox** và **chuyển khoản kèm mã VietQR động** (tải ảnh chứng từ trực tiếp), hiển thị đồng hồ đếm ngược giữ chỗ (`HoldCountdown`) và thanh tiến trình trạng thái (`BookingStatusStepper`).
- **Tiện ích trong kỳ lưu trú**: đăng ký thêm hoặc hủy dịch vụ bổ trợ ngay trên trang chi tiết đơn.

</details>

<details open>
<summary><h3>🛎️ 2. Quản lý cơ sở (<code>MANAGER</code>)</h3></summary>

- **Trung tâm điều hành (`/manager/dashboard`)**: nắm bắt tức thì lượt đón/tiễn hôm nay & 7 ngày tới, đoàn đang lưu trú và các đầu việc cần xử lý gấp (cơ sở chưa được phân công sẽ hiển thị trạng thái chờ rõ ràng).
- **Lịch phòng trực quan (`/manager/calendar`)**: biểu đồ **Tape Chart 14 ngày** gom theo loại phòng, bấm thanh đơn mở ngăn kéo xem nhanh hoặc bấm ô trống để tạo đơn đặt phòng hộ ngay lập tức.
- **Quản lý đơn kiểu Folio (`/manager/bookings`)**: đặt phòng hộ, đối chiếu/duyệt cọc hoặc thu tiền trực tiếp, check-in, gia hạn, điều chỉnh, check-out & quyết toán kèm biểu phụ thu trả muộn, **in phiếu quyết toán chuẩn A4** có dấu và chữ ký đại diện cơ sở.
- **Quản lý quỹ phòng, loại phòng & media**: quản lý tiện nghi đồng bộ theo loại phòng, xem danh sách phòng trực thuộc từng hạng phòng, tải lên/xóa thư viện ảnh phòng & cơ sở.
- **Quản lý dịch vụ có ảnh (`/manager/services`)**: quản lý danh mục & dịch vụ kèm ảnh minh họa, bật/tắt trạng thái phục vụ 1-click.
- **Quy tắc giá & Chi phí vận hành**: gửi đề xuất đổi giá (`BASE` / `ADJUSTMENT`) lên Giám đốc; ghi nhận, chỉnh sửa, hủy khoản chi kèm tệp chứng từ bắt buộc và tự động lưu lịch sử kiểm toán.
- **Báo cáo cơ sở (`/manager/reports`)**: tổng quan vận hành, tài chính thu – chi – lợi nhuận và công suất phòng.

</details>

<details open>
<summary><h3>📊 3. Giám đốc công ty (<code>DIRECTOR</code>)</h3></summary>

- **Trung tâm điều hành cấp chuỗi (`/director/dashboard`)**: 4 KPI vàng toàn chuỗi (*Doanh thu thuần*, *Lợi nhuận & Biên LN*, *OCC & RevPAR*, *Chờ duyệt giá*), khối **Cần chú ý ngay** (yêu cầu giá tồn đọng, cơ sở chưa gán quản lý, cơ sở lỗ hoặc OCC thấp) và **Bảng xếp hạng cơ sở hợp nhất**.
- **Báo cáo toàn công ty (`/director/reports`)**: 3 tab **Tổng quan (`DIR-01`)**, **Tài chính (`DIR-02`)** (biểu đồ so sánh Doanh thu – Chi phí theo cơ sở) và **Công suất (`DIR-03`)** (hỗ trợ kỳ **30 ngày tới — Đặt trước**), dùng chung 1 thanh lọc Kỳ & Cơ sở xuyên suốt 3 tab và hỗ trợ **Xuất Excel (CSV UTF-8)**.
- **Quản lý cơ sở & nhân sự (`/director/homestays`)**: tạo cơ sở mới (cho phép gán quản lý ngay lúc tạo), cập nhật, luân chuyển quản lý và bật/tắt hoạt động.
- **Phê duyệt quy tắc giá (`/director/price-requests`)**: đối chiếu trực quan Trước → Sau, duyệt/từ chối nguyên tử trong transaction, gắn badge đếm số yêu cầu chờ duyệt ngay trên sidebar.
- **Kiểm toán chi phí toàn chuỗi (`/director/expenses`)**: tra cứu phiếu chi chỉ đọc toàn hệ thống theo kỳ nhanh (*Tháng này*, *Tháng trước*, *Quý này*, *Cả năm*), xem chứng từ và **nhật ký kiểm toán bất biến (`CREATED` / `UPDATED` / `CANCELLED`)**.
- **Chính sách công ty (`/director/policies`)**: cấu hình tập trung 4 nhóm chính sách (*Đặt phòng*, *Thanh toán & Cọc*, *Lưu trú & Nội quy*, *Hủy & Hoàn tiền*) với khóa ghi chống lệch ràng buộc chéo.

</details>

<details open>
<summary><h3>🛡️ 4. Quản trị viên (<code>ADMIN</code>)</h3></summary>

- **Quản lý toàn bộ tài khoản (`/admin/users`)**: tra cứu, lọc theo vai trò/trạng thái và tìm kiếm cả 4 vai trò; hiển thị kèm cơ sở phụ trách (chỉ đọc) của Quản lý.
- **Nghiệp vụ tài khoản an toàn**: tạo tài khoản nội bộ (`MANAGER`, `DIRECTOR`, `ADMIN`), đặt lại mật khẩu và khóa/mở khóa tài khoản có cơ chế khóa ghi DB chống khóa nhầm Admin cuối cùng (hồ sơ cá nhân do chính chủ tài khoản tự cập nhật).

</details>

---

<a id="kien-truc"></a>
## 🧭 Kiến trúc & Luồng nghiệp vụ

### Kiến trúc hệ thống

```mermaid
flowchart LR
    User["Nguoi dung (4 vai tro)"] --> FE["Frontend SPA - React 19 / Vite 8 / Tailwind 4"]
    FE -->|"REST API + JWT Bearer"| BE["Backend - Spring Boot 4.1.1 / Java 21"]

    subgraph Core ["Backend Domain Modules (16 packages · 28 controllers)"]
        BE --> Auth["Auth & RBAC Security"]
        BE --> Ops["Booking · Pricing · Room · Service"]
        BE --> Fin["Payment · Expense Audit · Reports"]
    end

    BE --> DB[("MySQL 8.0 - homestayv4")]
    BE --> FS["Local Storage - Anh & Chung tu"]
    BE -.->|"HMAC-SHA512 / IPN"| VNPAY["VNPay Sandbox"]
    BE -.->|"SMTP"| MAIL["Email Service"]
    FE -.->|"Dynamic QR"| VIETQR["NAPAS VietQR"]
```

### Vòng đời đơn đặt phòng & thanh toán

```mermaid
flowchart LR
    A["Tao don & Giu cho"] --> B["Thanh toan coc (VNPay / VietQR)"]
    B --> C["Duyet coc & Xac nhan"]
    C --> D["Check-in & Dich vu phat sinh"]
    D --> E["Check-out & Quyet toan Folio A4"]
    A -.->|"Het han giu cho"| F["Tu dong huy don"]
    C -.->|"Huy theo chinh sach"| G["Hoan coc / Huy don"]
```

---

<a id="cong-nghe"></a>
## 🛠️ Công nghệ sử dụng

| Tầng | Công nghệ & Thư viện |
| :--- | :--- |
| **Backend** | ![Java](https://img.shields.io/badge/Java_21-ED8B00?style=flat-square&logo=openjdk&logoColor=white) ![Spring Boot](https://img.shields.io/badge/Spring_Boot_4.1.1-6DB33F?style=flat-square&logo=springboot&logoColor=white) ![Spring Security](https://img.shields.io/badge/Spring_Security-6DB33F?style=flat-square&logo=springsecurity&logoColor=white) ![JWT](https://img.shields.io/badge/JWT_0.12.6-000000?style=flat-square&logo=jsonwebtokens&logoColor=white) ![Swagger](https://img.shields.io/badge/OpenAPI_3.1-85EA2D?style=flat-square&logo=swagger&logoColor=black) Spring Data JPA · Bean Validation · Spring Mail |
| **Frontend** | ![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=flat-square&logo=vite&logoColor=white) ![React Router](https://img.shields.io/badge/React_Router_7-CA4245?style=flat-square&logo=reactrouter&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) ![Axios](https://img.shields.io/badge/Axios-5A29E4?style=flat-square&logo=axios&logoColor=white) Lucide Icons · `Be Vietnam Pro` · Oxlint |
| **Dữ liệu & Tích hợp** | ![MySQL](https://img.shields.io/badge/MySQL_8.0-4479A1?style=flat-square&logo=mysql&logoColor=white) Hibernate Validate · VNPay Sandbox · NAPAS VietQR · UTF-8 BOM CSV Export |

---

## 📂 Cấu trúc dự án

```text
quan_ly_homestay/
├── .github/workflows/ci.yml      # GitHub Actions CI (Frontend test/lint/build & Backend compile)
├── assets/screenshots/           # Ảnh chụp màn hình sản phẩm hiển thị trên README
├── database/
│   └── homestay-database.sql     # Script khởi tạo schema & dữ liệu mẫu MySQL 8.0 (homestayv4)
├── homestay-backend/             # Backend Spring Boot 4 / Java 21
│   ├── src/main/java/            # 16 domain packages · 28 REST Controllers · 112 REST APIs
│   ├── src/main/resources/       # application.yaml
│   ├── src/test/java/            # 19 bộ kiểm thử tích hợp & đơn vị (347 @Test)
│   ├── .env.example              # Mẫu biến môi trường cục bộ
│   └── README.md                 # Tài liệu chi tiết Backend
├── frontend/                     # Frontend React 19 / Vite 8
│   ├── src/features/             # 9 phân hệ (account, admin, auth, bookings, director, expenses, homestays, manager, rooms)
│   ├── src/components/           # UI dùng chung, Toast, ProtectedRoute
│   ├── src/lib/                  # API client, format, validation, VietQR, CSV export, unit tests
│   └── README.md                 # Tài liệu chi tiết Frontend
├── LICENSE                       # Giấy phép MIT
└── storage/                      # Thư mục lưu tệp tải lên runtime (ảnh cơ sở/phòng/dịch vụ, chứng từ)
```

---

<a id="cai-dat"></a>
## 🚀 Cài đặt & Chạy nhanh

### Yêu cầu môi trường

- **JDK 21** *(bắt buộc cho Maven & Spring Boot)*
- **Node.js 20+** *(hoặc 18+)* và **npm**
- **MySQL 8.0+**

### Bước 1 — Khởi tạo cơ sở dữ liệu

Mở và thực thi tệp [`database/homestay-database.sql`](./database/homestay-database.sql) trên MySQL Workbench hoặc CLI để tạo database `homestayv4` kèm dữ liệu mẫu.

### Bước 2 — Cấu hình biến môi trường Backend

Tạo tệp `.env` từ mẫu sẵn có *(tệp `.env` đã được `.gitignore` bảo vệ)*:

```powershell
Copy-Item homestay-backend/.env.example homestay-backend/.env
```

Mở `homestay-backend/.env` và cập nhật `DB_PASSWORD`, `JWT_SECRET`, `MAIL_*` *(và tùy chọn `VNPAY_*` nếu kiểm thử cổng VNPay Sandbox)*.

<details>
<summary>🔑 Mẹo tạo nhanh <code>JWT_SECRET</code> ngẫu nhiên 32 byte (PowerShell)</summary>

```powershell
$jwtBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Fill($jwtBytes)
[Convert]::ToBase64String($jwtBytes)
```

</details>

### Bước 3 — Khởi chạy Backend

```powershell
cd homestay-backend

# Windows
.\mvnw.cmd spring-boot:run

# Linux / macOS
./mvnw spring-boot:run
```

> [!TIP]
> Trên Windows, nếu máy có cài song song JDK 17 và JDK 21, hãy đảm bảo `JAVA_HOME` đang trỏ đúng tới **JDK 21** trước khi chạy `.\mvnw.cmd`.

### Bước 4 — Khởi chạy Frontend

```bash
cd frontend
npm install
npm run dev
```

### Địa chỉ truy cập sau khi khởi chạy

| Dịch vụ | URL mặc định |
| :--- | :--- |
| 🌐 **Ứng dụng Web (Frontend)** | `http://localhost:5173` |
| ⚙️ **REST API (Backend)** | `http://localhost:8080/api/v1` |
| 🩺 **Health Check** | `http://localhost:8080/api/v1/health` |
| 📘 **Swagger UI (OpenAPI)** | `http://localhost:8080/swagger-ui/index.html` |

---

<a id="kiem-thu"></a>
## 🧪 Kiểm thử

```powershell
# Backend — chạy toàn bộ 19 bộ test tích hợp & đơn vị (yêu cầu MySQL đang chạy)
cd homestay-backend
.\mvnw.cmd test

# Frontend — chạy unit tests, kiểm tra lint và đóng gói production
cd frontend
npm test
npm run lint
npm run build
```

---

<a id="tai-lieu"></a>
## 📚 Tài liệu chi tiết

Để xem sâu hơn về danh sách package, bảng biến môi trường, bản đồ route và quy ước thiết kế giao diện, hãy xem thêm hai tài liệu thành phần:

- 📘 **[Tài liệu Backend (`homestay-backend/README.md`)](./homestay-backend/README.md)** — Kiến trúc 16 package, 28 REST Controllers, cấu hình `.env` & lệnh Maven.
- 🎨 **[Tài liệu Frontend (`frontend/README.md`)](./frontend/README.md)** — Hệ thống thiết kế `Be Vietnam Pro`, cấu trúc 9 phân hệ, bản đồ route đầy đủ & lệnh npm.

---

<p align="center">
  <a href="#top">⬆️ Quay lại đầu trang</a>
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:FF7A8A,50:FF385C,100:E00B41&height=110&section=footer" alt="Footer Banner" width="100%" />
</p>
