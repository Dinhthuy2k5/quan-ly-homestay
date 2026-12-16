import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useParams } from 'react-router-dom';
import ScrollToTop from './components/common/ScrollToTop';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider } from './features/auth/context/AuthContext';
import PublicLayout from './layouts/PublicLayout';
import HomePage from './features/homestays/pages/HomePage';
import HomestayDetailPage from './features/homestays/pages/HomestayDetailPage';
import MultiRoomBookingPage from './features/homestays/pages/MultiRoomBookingPage';
import SearchResultsPage from './features/homestays/pages/SearchResultsPage';
import RoomDetailPage from './features/rooms/pages/RoomDetailPage';
import LoginPage from './features/auth/pages/LoginPage';
import RegisterPage from './features/auth/pages/RegisterPage';
import ForgotPasswordPage from './features/auth/pages/ForgotPasswordPage';
import ResetPasswordPage from './features/auth/pages/ResetPasswordPage';
import AccountPage from './features/account/pages/AccountPage';
import CustomerBookingsPage from './features/bookings/pages/CustomerBookingsPage';
import CustomerBookingDetailPage from './features/bookings/pages/CustomerBookingDetailPage';
import CustomerAdjustBookingPage from './features/bookings/pages/CustomerAdjustBookingPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import ForbiddenPage from './pages/ForbiddenPage';

import ManagerLayout from './features/manager/layouts/ManagerLayout';
import ManagerHomestayPage from './features/manager/pages/ManagerHomestayPage';
import ManagerRoomsPage from './features/manager/pages/ManagerRoomsPage';
import ManagerRoomDetailPage from './features/manager/pages/ManagerRoomDetailPage';
import ManagerRoomTypesPage from './features/manager/pages/ManagerRoomTypesPage';
import ManagerPriceRulesPage from './features/manager/pages/ManagerPriceRulesPage';
import ManagerBookingsPage from './features/manager/pages/ManagerBookingsPage';
import ManagerCreateBookingPage from './features/manager/pages/ManagerCreateBookingPage';
import ManagerBookingDetailPage from './features/manager/pages/ManagerBookingDetailPage';
import ManagerAdjustBookingPage from './features/manager/pages/ManagerAdjustBookingPage';
import ManagerCheckOutBookingPage from './features/manager/pages/ManagerCheckOutBookingPage';
import ManagerServicesPage from './features/manager/pages/ManagerServicesPage';
import ManagerCreateServicePage from './features/manager/pages/ManagerCreateServicePage';
import ManagerEditServicePage from './features/manager/pages/ManagerEditServicePage';
import ManagerServiceCategoriesPage from './features/manager/pages/ManagerServiceCategoriesPage';
import ManagerExpensesPage from './features/manager/pages/ManagerExpensesPage';
import ManagerExpenseListPage from './features/manager/pages/ManagerExpenseListPage';
import ManagerDashboardPage from './features/manager/pages/ManagerDashboardPage';
import ManagerRoomCalendarPage from './features/manager/pages/ManagerRoomCalendarPage';
import ManagerReportOverviewPage from './features/manager/pages/ManagerReportOverviewPage';
import DirectorLayout from './features/director/layouts/DirectorLayout';
import DirectorDashboardPage from './features/director/pages/DirectorDashboardPage';
import DirectorHomestaysPage from './features/director/pages/DirectorHomestaysPage';
import DirectorPriceRequestsPage from './features/director/pages/DirectorPriceRequestsPage';
import DirectorPoliciesPage from './features/director/pages/DirectorPoliciesPage';
import DirectorReportsPage from './features/director/pages/DirectorReportsPage';
import DirectorExpensesPage from './features/director/pages/DirectorExpensesPage';
import AdminLayout from './features/admin/layouts/AdminLayout';
import AdminUsersPage from './features/admin/pages/AdminUsersPage';

function SearchResultsRoute() {
  const location = useLocation();
  return <SearchResultsPage key={location.search} />;
}

function HomestayDetailRoute() {
  const { homestayId } = useParams();
  return <HomestayDetailPage key={homestayId} />;
}

function RoomDetailRoute() {
  const { roomId } = useParams();
  return <RoomDetailPage key={roomId} />;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ToastProvider>
        <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            {/* Trang chủ & Danh sách homestay */}
            <Route path="/" element={<HomePage />} />
            <Route path="/homestays" element={<Navigate to="/search" replace />} />

            {/* Tra cứu homestay (API-PUB-05) */}
            <Route path="/search" element={<SearchResultsRoute />} />

            {/* Chi tiết homestay (API-PUB-02, room-types) */}
            <Route path="/homestays/:homestayId" element={<HomestayDetailRoute />} />
            <Route path="/homestays/:homestayId/book" element={<MultiRoomBookingPage />} />

            {/* Chi tiết phòng & Giá cơ bản (API-PUB-06) */}
            <Route path="/rooms/:roomId" element={<RoomDetailRoute />} />

            {/* Xác thực (Tuần 2) */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Hồ sơ cá nhân được bảo vệ (Tuần 2) */}
            <Route
              path="/account"
              element={
                <ProtectedRoute>
                  <AccountPage />
                </ProtectedRoute>
              }
            />

            {/* Chuyến đi / Booking của khách hàng (API-CUS-02 & CUS-03) */}
            <Route
              path="/customer/bookings"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customer/bookings/:bookingId"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerBookingDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customer/bookings/:bookingId/adjust"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerAdjustBookingPage />
                </ProtectedRoute>
              }
            />
            <Route path="/bookings" element={<Navigate to="/customer/bookings" replace />} />

            {/* Khu vực Quản lý Homestay & Phòng (Tuần 3: API-MGR-01 đến 07) */}
            <Route
              path="/manager"
              element={
                <ProtectedRoute allowedRoles={['MANAGER']}>
                  <ManagerLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<ManagerDashboardPage />} />
              <Route path="calendar" element={<ManagerRoomCalendarPage />} />
              <Route path="homestay" element={<ManagerHomestayPage />} />
              <Route path="bookings" element={<ManagerBookingsPage />} />
              <Route path="bookings/create" element={<ManagerCreateBookingPage />} />
              <Route path="bookings/:bookingId" element={<ManagerBookingDetailPage />} />
              <Route path="bookings/:bookingId/adjust" element={<ManagerAdjustBookingPage />} />
              <Route path="bookings/:bookingId/check-out" element={<ManagerCheckOutBookingPage />} />
              <Route path="rooms" element={<ManagerRoomsPage />} />
              <Route path="rooms/:roomId" element={<ManagerRoomDetailPage />} />
              <Route path="room-types" element={<ManagerRoomTypesPage />} />
              <Route path="price-rules" element={<ManagerPriceRulesPage />} />
              <Route path="services" element={<ManagerServicesPage />} />
              <Route path="services/create" element={<ManagerCreateServicePage />} />
              <Route path="services/:serviceId/edit" element={<ManagerEditServicePage />} />
              <Route path="services/categories" element={<ManagerServiceCategoriesPage />} />
              <Route path="expenses" element={<ManagerExpenseListPage />} />
              <Route path="expenses/create" element={<ManagerExpensesPage />} />
              <Route path="reports" element={<ManagerReportOverviewPage />} />
            </Route>

            {/* Khu vực Giám đốc (Director: API-DIR-HS, API-DIR-PRICE, API-DIR-POL, API-REPORT-DIR) */}
            <Route
              path="/director"
              element={
                <ProtectedRoute allowedRoles={['DIRECTOR']}>
                  <DirectorLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<DirectorDashboardPage />} />
              <Route path="reports" element={<DirectorReportsPage />} />
              <Route path="homestays" element={<DirectorHomestaysPage />} />
              <Route path="price-requests" element={<DirectorPriceRequestsPage />} />
              <Route path="expenses" element={<DirectorExpensesPage />} />
              <Route path="policies" element={<DirectorPoliciesPage />} />
            </Route>

            {/* Khu vực Quản trị viên (Admin: quản lý tài khoản toàn hệ thống) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="users" replace />} />
              <Route path="users" element={<AdminUsersPage />} />
            </Route>

            {/* Trang 403 Forbidden */}
            <Route path="/403" element={<ForbiddenPage />} />

            {/* 404 Fallback */}
            <Route
              path="*"
              element={
                <div className="py-20 text-center space-y-4">
                  <h1 className="text-4xl font-bold text-[var(--color-ink)]">404</h1>
                  <p className="text-base text-[var(--color-muted)]">
                    Trang bạn đang tìm kiếm không tồn tại hoặc đã được di chuyển.
                  </p>
                  <div>
                    <Link
                      to="/"
                      className="inline-flex items-center justify-center h-10 px-5 rounded-[var(--radius-sm)] bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] transition-colors"
                    >
                      Về trang chủ
                    </Link>
                  </div>
                </div>
              }
            />
          </Route>
        </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
