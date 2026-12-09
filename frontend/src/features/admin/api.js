import apiClient from '../../lib/api/client';

/**
 * API-ADM-01 (GET): Danh sách toàn bộ tài khoản toàn hệ thống (CUSTOMER, MANAGER, ADMIN, DIRECTOR)
 * kèm cơ sở đang phụ trách (chỉ đọc) đối với tài khoản MANAGER.
 */
export async function getAdminUsersApi({
  role,
  status,
  keyword,
  page = 0,
  size = 15,
  signal,
} = {}) {
  const params = { page, size };
  if (role) params.role = role;
  if (status) params.status = status;
  if (keyword?.trim()) params.keyword = keyword.trim();

  const res = await apiClient.get('/admin/users', { params, signal });
  return {
    items: Array.isArray(res.data?.data) ? res.data.data : [],
    meta: res.data?.meta || {
      page,
      size,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true,
    },
  };
}

/**
 * API-ADM-02 (POST): Tạo mới tài khoản nội bộ (MANAGER, ADMIN, DIRECTOR).
 * Không gán homestay trong API này; Giám đốc thực hiện phân công cơ sở cho Manager.
 */
export async function createAdminUserApi({ email, password, fullName, phone, role }) {
  const trimmedPhone = phone?.trim();
  const res = await apiClient.post('/admin/users', {
    email: email?.trim().toLowerCase(),
    password,
    fullName: fullName?.trim(),
    phone: trimmedPhone ? trimmedPhone : null,
    role,
  });
  return res.data?.data || null;
}
