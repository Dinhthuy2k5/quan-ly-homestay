import apiClient from '../../lib/api/client';

/**
 * API-DIR-HS-01 (GET): Danh sách toàn bộ homestay của công ty cho Giám đốc.
 */
export async function getDirectorHomestaysApi({
  status,
  province,
  keyword,
  page = 0,
  size = 20,
  signal,
} = {}) {
  const params = { page, size };
  if (status) params.status = status;
  if (province?.trim()) params.province = province.trim();
  if (keyword?.trim()) params.keyword = keyword.trim();

  const res = await apiClient.get('/director/homestays', { params, signal });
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
 * API-DIR-HS-01 (POST): Tạo cơ sở homestay mới (bắt buộc hotlinePhone, mặc định ACTIVE,
 * hỗ trợ tùy chọn gán managerId ngay trong cùng transaction).
 */
export async function createDirectorHomestayApi({
  name,
  province,
  address,
  hotlinePhone,
  description,
  managerId,
}) {
  const payload = {
    name: name?.trim(),
    province: province?.trim(),
    address: address?.trim(),
    hotlinePhone: hotlinePhone?.trim(),
    description: description?.trim() ? description.trim() : null,
  };
  if (managerId !== undefined && managerId !== null && String(managerId).trim() !== '') {
    payload.managerId = Number(managerId);
  }

  const res = await apiClient.post('/director/homestays', payload);
  return res.data?.data || null;
}

/**
 * API-DIR-HS-02 (PATCH): Cập nhật từng phần thông tin cơ sở, hotline hoặc trạng thái ACTIVE/INACTIVE.
 * Chỉ gửi các trường khác undefined để giữ đúng ngữ nghĩa partial update.
 */
export async function updateDirectorHomestayApi(homestayId, patchPayload) {
  const payload = {};
  if (patchPayload.name !== undefined) payload.name = patchPayload.name;
  if (patchPayload.province !== undefined) payload.province = patchPayload.province;
  if (patchPayload.address !== undefined) payload.address = patchPayload.address;
  if (patchPayload.hotlinePhone !== undefined) payload.hotlinePhone = patchPayload.hotlinePhone;
  if (patchPayload.description !== undefined) payload.description = patchPayload.description;
  if (patchPayload.status !== undefined) payload.status = patchPayload.status;

  const res = await apiClient.patch(`/director/homestays/${homestayId}`, payload);
  return res.data?.data || null;
}

/**
 * API phụ trợ chỉ đọc: Danh sách tài khoản MANAGER toàn công ty để Giám đốc phân công cơ sở.
 */
export async function getDirectorManagersApi({
  status,
  unassignedOnly,
  keyword,
  signal,
} = {}) {
  const params = {};
  if (status) params.status = status;
  if (unassignedOnly) params.unassignedOnly = true;
  if (keyword?.trim()) params.keyword = keyword.trim();

  const res = await apiClient.get('/director/managers', { params, signal });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

/**
 * API-DIR-HS-03 (PUT): Gán, thay thế hoặc gỡ Manager phụ trách homestay (managerId = null để gỡ).
 */
export async function assignHomestayManagerApi(homestayId, managerId) {
  const res = await apiClient.put(`/director/homestays/${homestayId}/manager`, {
    managerId: managerId ?? null,
  });
  return res.data?.data || null;
}

/**
 * API-DIR-PRICE-01 (GET): Danh sách yêu cầu phê duyệt thay đổi quy tắc giá toàn công ty.
 */
export async function getDirectorPriceRequestsApi({
  status,
  homestayId,
  fromDate,
  toDate,
  page = 0,
  size = 20,
  sort = 'requestedAt,desc',
  signal,
} = {}) {
  const params = { page, size, sort };
  if (status) params.status = status;
  if (homestayId) params.homestayId = Number(homestayId);
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;

  const res = await apiClient.get('/director/price-rule-change-requests', { params, signal });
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
 * API-DIR-PRICE-02 (GET): Xem chi tiết yêu cầu phê duyệt thay đổi quy tắc giá
 * kèm quy tắc hiện hành, hồ sơ phòng/toàn cơ sở và các quy tắc đang áp dụng.
 */
export async function getDirectorPriceRequestDetailApi(requestId, { signal } = {}) {
  const res = await apiClient.get(`/director/price-rule-change-requests/${requestId}`, { signal });
  return res.data?.data || null;
}

/**
 * API-DIR-PRICE-03 (POST): Phê duyệt yêu cầu thay đổi quy tắc giá.
 * Trong cùng transaction ở backend: chuyển yêu cầu sang APPROVED và tạo/cập nhật/ngừng price_rules.
 */
export async function approveDirectorPriceRequestApi(requestId) {
  const res = await apiClient.post(`/director/price-rule-change-requests/${requestId}/approve`);
  return res.data?.data || null;
}

/**
 * API-DIR-PRICE-04 (POST): Từ chối yêu cầu thay đổi quy tắc giá kèm lý do bắt buộc.
 * Không làm thay đổi quy tắc giá đang áp dụng trong bảng price_rules.
 */
export async function rejectDirectorPriceRequestApi(requestId, reason) {
  const res = await apiClient.post(`/director/price-rule-change-requests/${requestId}/reject`, {
    reason: reason?.trim() ?? '',
  });
  return res.data?.data || null;
}

/**
 * API-DIR-POL-01 (GET): Lấy danh sách chính sách toàn công ty (policy_settings),
 * gom nhóm theo policyGroup và hỗ trợ lọc tùy chọn theo ?policyGroup=...
 */
export async function getDirectorPoliciesApi({ policyGroup, signal } = {}) {
  const params = {};
  if (policyGroup?.trim()) {
    params.policyGroup = policyGroup.trim();
  }
  const res = await apiClient.get('/director/policies', { params, signal });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

/**
 * API-DIR-POL-02 (PUT): Cập nhật giá trị và mô tả (tùy chọn) cho một chính sách toàn công ty.
 * Backend giữ nguyên valueType bất biến và kiểm tra miền giá trị cùng ràng buộc chéo liên key.
 */
export async function updateDirectorPolicyApi(policyGroup, policyKey, { valueType, policyValue, description }) {
  const payload = {
    policyValue: policyValue ?? '',
  };
  if (valueType) {
    payload.valueType = valueType;
  }
  if (description !== undefined) {
    payload.description = description;
  }
  const res = await apiClient.put(
    `/director/policies/${encodeURIComponent(policyGroup)}/${encodeURIComponent(policyKey)}`,
    payload
  );
  return res.data?.data || null;
}

/**
 * API-REPORT-DIR-01 (GET): Báo cáo tổng quan toàn công ty theo kỳ [fromDate, toDate],
 * hỗ trợ lọc tùy chọn theo homestayId và trả phân rã theo từng cơ sở (byHomestay).
 */
export async function getDirectorReportOverviewApi({
  fromDate,
  toDate,
  homestayId,
  signal,
} = {}) {
  const params = {};
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;
  if (homestayId) params.homestayId = Number(homestayId);

  const res = await apiClient.get('/director/reports/overview', { params, signal });
  return res.data?.data || null;
}

/**
 * API-REPORT-DIR-02 (GET): Báo cáo tài chính toàn công ty theo kỳ [fromDate, toDate],
 * hỗ trợ lọc tùy chọn theo homestayId và categoryId.
 */
export async function getDirectorReportFinanceApi({
  fromDate,
  toDate,
  homestayId,
  categoryId,
  signal,
} = {}) {
  const params = {};
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;
  if (homestayId) params.homestayId = Number(homestayId);
  if (categoryId) params.categoryId = Number(categoryId);

  const res = await apiClient.get('/director/reports/finance', { params, signal });
  return res.data?.data || null;
}

/**
 * API-REPORT-DIR-03 (GET): Báo cáo công suất theo ngày, theo hạng phòng và theo cơ sở toàn chuỗi.
 */
export async function getDirectorReportOccupancyApi({
  fromDate,
  toDate,
  homestayId,
  roomTypeId,
  signal,
} = {}) {
  const params = {};
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;
  if (homestayId) params.homestayId = Number(homestayId);
  if (roomTypeId) params.roomTypeId = Number(roomTypeId);

  const res = await apiClient.get('/director/reports/occupancy', { params, signal });
  return res.data?.data || null;
}

/**
 * API-DIR-EXP-01 (GET): Danh sách khoản chi toàn chuỗi (chỉ đọc) phục vụ kiểm toán của Giám đốc.
 */
export async function getDirectorExpensesApi({
  homestayId,
  categoryId,
  status,
  fromDate,
  toDate,
  page = 0,
  size = 15,
  sort = 'expenseDate,desc',
  signal,
} = {}) {
  const params = { page, size, sort };
  if (homestayId) params.homestayId = Number(homestayId);
  if (categoryId) params.categoryId = Number(categoryId);
  if (status && status !== 'ALL') params.status = status;
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;

  const res = await apiClient.get('/director/expenses', { params, signal });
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
 * API-DIR-EXP-02 (GET): Tổng hợp số lượng và số tiền hiệu lực / đã hủy theo bộ lọc kiểm toán hiện tại.
 */
export async function getDirectorExpensesSummaryApi({
  homestayId,
  categoryId,
  fromDate,
  toDate,
  signal,
} = {}) {
  const params = {};
  if (homestayId) params.homestayId = Number(homestayId);
  if (categoryId) params.categoryId = Number(categoryId);
  if (fromDate) params.fromDate = fromDate;
  if (toDate) params.toDate = toDate;

  const res = await apiClient.get('/director/expenses/summary', { params, signal });
  return res.data?.data || {
    totalCount: 0,
    activeCount: 0,
    cancelledCount: 0,
    activeAmount: 0,
    cancelledAmount: 0,
  };
}

/**
 * API-DIR-EXP-03 (GET): Danh mục chi phí theo cơ sở (hoặc toàn chuỗi) phục vụ lọc kiểm toán.
 */
export async function getDirectorExpenseCategoriesApi({ homestayId, signal } = {}) {
  const params = {};
  if (homestayId) params.homestayId = Number(homestayId);
  const res = await apiClient.get('/director/expenses/categories', { params, signal });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}

/**
 * API-DIR-EXP-AUDIT-01 (GET): Lịch sử tạo / chỉnh sửa / hủy (append-only audit log) của một khoản chi.
 */
export async function getDirectorExpenseHistoryApi(expenseId, { signal } = {}) {
  const res = await apiClient.get(`/director/expenses/${expenseId}/history`, { signal });
  return Array.isArray(res.data?.data) ? res.data.data : [];
}
