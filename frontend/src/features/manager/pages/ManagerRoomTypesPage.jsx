import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Edit3,
  Inbox,
  LoaderCircle,
  Plus,
  RefreshCw,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import {
  createManagerRoomTypeApi,
  deleteManagerRoomTypeApi,
  getManagerRoomsApi,
  getManagerRoomTypesApi,
  updateManagerRoomTypeApi,
} from '../api';
import { AmenityBadge } from '../components/AmenityIcon';
import { AmenityPicker } from '../components/AmenityPicker';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import { useToast } from '../../../components/ui/toastContext';

function requestMessage(error) {
  const code = error.response?.data?.error?.code;
  if (code === 'ROOM_TYPE_NAME_EXISTS') return 'Tên loại phòng này đã được sử dụng.';
  if (code === 'ROOM_TYPE_IN_USE') return 'Không thể xóa loại phòng đang được phòng sử dụng.';
  return error.response?.data?.error?.message || 'Không thể hoàn tất thao tác.';
}

const ROOM_DOT_CLASS = {
  ACTIVE: 'bg-emerald-500',
  LOCKED: 'bg-amber-500',
  INACTIVE: 'bg-slate-400',
};

export default function ManagerRoomTypesPage() {
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Create / Edit modal state (tách riêng lỗi modalError khỏi trang chính)
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', amenities: [] });
  const [customAmenityInput, setCustomAmenityInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Delete confirm modal state (tách riêng lỗi deleteError khỏi trang chính)
  const [confirmDeleteType, setConfirmDeleteType] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  // Tải song song danh sách loại phòng và danh sách phòng (size: 100)
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getManagerRoomTypesApi(),
      getManagerRoomsApi({ size: 100 }),
    ])
      .then(([typesResult, roomsResult]) => {
        if (!active) return;
        if (typesResult.status === 'fulfilled') {
          setItems(typesResult.value || []);
          setLoadError('');
        } else {
          setLoadError(requestMessage(typesResult.reason));
        }

        if (roomsResult.status === 'fulfilled') {
          setRooms(roomsResult.value?.items || []);
        } else {
          setRooms([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!modalOpen && !confirmDeleteType) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (modalOpen && !saving) setModalOpen(false);
      if (confirmDeleteType && !deletingId) setConfirmDeleteType(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, saving, confirmDeleteType, deletingId]);

  // Nhóm phòng theo roomTypeId để hiển thị số phòng, trạng thái mở bán và chip phòng trực thuộc
  const roomsByTypeId = useMemo(() => {
    const map = new Map();
    for (const room of rooms) {
      const key = String(room.roomTypeId);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(room);
    }
    return map;
  }, [rooms]);

  // 3 chỉ số tóm tắt gọn
  const summary = useMemo(() => {
    let usedTypes = 0;
    for (const rt of items) {
      if ((roomsByTypeId.get(String(rt.id)) || []).length > 0) {
        usedTypes += 1;
      }
    }
    return {
      totalTypes: items.length,
      usedTypes,
      unusedTypes: Math.max(0, items.length - usedTypes),
      totalRooms: rooms.length,
    };
  }, [items, roomsByTypeId, rooms.length]);

  const handleRefresh = () => {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', description: '', amenities: ['Wifi tốc độ cao', 'Điều hòa 2 chiều'] });
    setCustomAmenityInput('');
    setModalError('');
    setModalOpen(true);
  };

  const openEdit = (roomType) => {
    setEditing(roomType);
    setForm({
      name: roomType.name || '',
      description: roomType.description || '',
      amenities: Array.isArray(roomType.amenities) ? roomType.amenities : [],
    });
    setCustomAmenityInput('');
    setModalError('');
    setModalOpen(true);
  };

  const closeEditModal = () => {
    if (saving) return;
    setModalOpen(false);
    setModalError('');
  };

  const addCustomAmenity = () => {
    const trimmed = customAmenityInput.trim();
    if (!trimmed) return;
    setForm((current) =>
      current.amenities.includes(trimmed)
        ? current
        : { ...current, amenities: [...current.amenities, trimmed] }
    );
    setCustomAmenityInput('');
  };

  const save = async (event) => {
    event.preventDefault();
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      amenities: form.amenities,
    };
    if (!payload.name) {
      setModalError('Tên loại phòng không được để trống.');
      return;
    }
    setSaving(true);
    setModalError('');
    try {
      const saved = editing
        ? await updateManagerRoomTypeApi(editing.id, payload)
        : await createManagerRoomTypeApi(payload);

      setItems((current) =>
        editing
          ? current
              .map((item) => (item.id === saved.id ? saved : item))
              .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
          : [...current, saved].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      );

      setModalOpen(false);
      toast.success({
        title: editing
          ? `Đã cập nhật loại phòng "${saved.name}"`
          : `Đã thêm loại phòng "${saved.name}"`,
        description: editing
          ? 'Tiện nghi và thông tin mới đã tự động áp dụng cho toàn bộ phòng thuộc hạng này.'
          : 'Bạn có thể gắn các phòng mới hoặc hiện có vào loại phòng này.',
      });
    } catch (error) {
      setModalError(requestMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const openDeleteConfirm = (roomType) => {
    setDeleteError('');
    setConfirmDeleteType(roomType);
  };

  const closeDeleteConfirm = () => {
    if (deletingId) return;
    setConfirmDeleteType(null);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    if (!confirmDeleteType) return;
    setDeletingId(confirmDeleteType.id);
    setDeleteError('');
    try {
      await deleteManagerRoomTypeApi(confirmDeleteType.id);
      const deletedName = confirmDeleteType.name;
      setItems((current) => current.filter((item) => item.id !== confirmDeleteType.id));
      setConfirmDeleteType(null);
      toast.success({
        title: `Đã xóa loại phòng "${deletedName}"`,
      });
    } catch (error) {
      setDeleteError(requestMessage(error));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
      {/* ── Page Header (đồng bộ ManagerDashboardPage & ManagerServicesPage) ── */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Tags className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Quản lý loại phòng
            </h1>
            <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
              Cấu hình hạng phòng và tiện nghi dùng chung cho tất cả các phòng thuộc cùng loại.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-primary)] px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Thêm loại phòng</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--color-border)] bg-white px-3 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
            title="Tải lại danh sách loại phòng"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden md:inline">Làm mới</span>
          </button>
        </div>
      </header>

      {/* ── 3 Thẻ tóm tắt nhỏ gọn ── */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Tổng loại phòng</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Tags className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--color-ink)]">{summary.totalTypes}</span>
            <span className="text-xs text-[var(--color-muted)]">hạng phòng đang cấu hình</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Đã gắn phòng</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">{summary.usedTypes}</span>
            <span className="text-xs text-[var(--color-muted)]">
              loại · {summary.totalRooms} phòng trực thuộc
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Chưa sử dụng</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Inbox className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700">{summary.unusedTypes}</span>
            <span className="text-xs text-[var(--color-muted)]">loại chưa có phòng nào</span>
          </div>
        </div>
      </div>

      {/* ── Main Content ── */}
      {loading ? (
        <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-white p-6">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-14 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
          ))}
        </div>
      ) : loadError ? (
        <ErrorBanner
          message={loadError}
          action={
            <button type="button" onClick={handleRefresh} className="text-xs font-semibold underline hover:no-underline">
              Tải lại
            </button>
          }
        />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-white px-6 py-12 text-center">
          <Tags aria-hidden="true" className="mx-auto h-8 w-8 text-[var(--color-muted)]" />
          <p className="mt-3 font-semibold text-[var(--color-ink)]">Chưa có loại phòng</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Tạo danh mục đầu tiên để phân loại phòng và tiện nghi dùng chung của homestay.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[var(--color-primary-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm loại phòng đầu tiên</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <tr>
                  <th scope="col" className="px-5 py-3.5">Loại phòng</th>
                  <th scope="col" className="px-5 py-3.5">Phòng trực thuộc</th>
                  <th scope="col" className="px-5 py-3.5">Tiện nghi đi kèm</th>
                  <th scope="col" className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {items.map((roomType) => {
                  const amenities = Array.isArray(roomType.amenities) ? roomType.amenities : [];
                  const assignedRooms = roomsByTypeId.get(String(roomType.id)) || [];
                  const activeRoomsCount = assignedRooms.filter((r) => r.status === 'ACTIVE').length;
                  const inUse = assignedRooms.length > 0;

                  return (
                    <tr key={roomType.id} className="align-top transition-colors hover:bg-[var(--color-surface)]/60">
                      {/* Cột 1: Tên & Mô tả */}
                      <td className="max-w-xs px-5 py-4">
                        <div className="font-bold text-[var(--color-ink)]">{roomType.name}</div>
                        {roomType.description ? (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)]">
                            {roomType.description}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs italic text-gray-400">Chưa có mô tả</p>
                        )}
                      </td>

                      {/* Cột 2: Số phòng trực thuộc + Chip phòng + Link lọc sẵn */}
                      <td className="px-5 py-4">
                        {inUse ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
                                <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {assignedRooms.length} phòng · {activeRoomsCount} mở bán
                                </span>
                              </span>
                              <Link
                                to={`/manager/rooms?roomTypeId=${roomType.id}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                              >
                                <span>Xem danh sách phòng</span>
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </Link>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {assignedRooms.slice(0, 5).map((room) => (
                                <Link
                                  key={room.id}
                                  to={`/manager/rooms/${room.id}`}
                                  title={`Mở chi tiết ${room.name}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-2 py-0.5 text-xs font-medium text-[var(--color-ink)] transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      ROOM_DOT_CLASS[room.status] || 'bg-slate-400'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span>{room.name}</span>
                                </Link>
                              ))}
                              {assignedRooms.length > 5 && (
                                <Link
                                  to={`/manager/rooms?roomTypeId=${roomType.id}`}
                                  className="inline-flex items-center rounded-lg bg-[var(--color-surface-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                                >
                                  +{assignedRooms.length - 5} phòng
                                </Link>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-[var(--color-surface-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-muted)]">
                            Chưa có phòng
                          </span>
                        )}
                      </td>

                      {/* Cột 3: Tiện nghi đi kèm */}
                      <td className="px-5 py-4">
                        {amenities.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {amenities.slice(0, 4).map((item) => (
                              <AmenityBadge key={item} name={item} />
                            ))}
                            {amenities.length > 4 && (
                              <span
                                title={amenities.slice(4).join(', ')}
                                className="inline-flex items-center rounded-lg bg-[var(--color-surface-soft)] px-2 py-1 text-xs font-semibold text-[var(--color-muted)]"
                              >
                                +{amenities.length - 4}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic text-gray-400">Chưa thiết lập</span>
                        )}
                      </td>

                      {/* Cột 4: Thao tác (Khóa thông minh nút Xóa khi đang có phòng dùng) */}
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(roomType)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] shadow-xs transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                          >
                            <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Sửa</span>
                          </button>

                          <button
                            type="button"
                            disabled={inUse || deletingId === roomType.id}
                            onClick={() => openDeleteConfirm(roomType)}
                            title={
                              inUse
                                ? `Đang có ${assignedRooms.length} phòng sử dụng — không thể xóa`
                                : `Xóa loại phòng ${roomType.name}`
                            }
                            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                              inUse
                                ? 'cursor-not-allowed border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] opacity-60'
                                : 'border-[var(--color-border)] bg-white text-[var(--color-danger)] shadow-xs hover:border-rose-300 hover:bg-[var(--color-danger-soft)] disabled:opacity-50'
                            }`}
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal Thêm / Chỉnh sửa loại phòng ── */}
      {modalOpen && (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditModal();
          }}
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="room-type-modal-title"
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-2)]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
              <h3 id="room-type-modal-title" className="text-lg font-bold text-[var(--color-ink)]">
                {editing ? `Chỉnh sửa loại phòng — ${editing.name}` : 'Thêm loại phòng mới'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={closeEditModal}
                aria-label="Đóng"
                className="rounded-full p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={save} className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <div>
                  <label htmlFor="room-type-name" className="mb-1.5 block text-sm font-semibold text-[var(--color-ink)]">
                    Tên loại phòng <span className="text-[var(--color-danger)]">*</span>
                  </label>
                  <input
                    id="room-type-name"
                    required
                    maxLength={100}
                    autoFocus
                    value={form.name}
                    onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                    placeholder="VD: Standard, Deluxe, Family..."
                    className="min-h-11 w-full rounded-xl border border-[var(--color-border)] px-3.5 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                  />
                </div>

                <div>
                  <label htmlFor="room-type-description" className="mb-1.5 block text-sm font-semibold text-[var(--color-ink)]">
                    Mô tả
                  </label>
                  <textarea
                    id="room-type-description"
                    maxLength={255}
                    rows={2}
                    value={form.description}
                    onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                    placeholder="Mô tả ngắn gọn về hạng phòng này..."
                    className="w-full rounded-xl border border-[var(--color-border)] p-3 text-sm focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                  />
                  <p className="mt-1 text-right text-xs text-[var(--color-muted)]">
                    {form.description.length}/255
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[var(--color-ink)]">
                      Tiện nghi đi kèm loại phòng
                    </h4>
                    <span className="rounded-full bg-[var(--color-surface-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-body)]">
                      Đã chọn {form.amenities.length}
                    </span>
                  </div>
                  <p className="mb-3 mt-1 text-xs text-[var(--color-muted)]">
                    Mọi phòng thuộc loại phòng này sẽ tự động sử dụng chung danh sách tiện nghi dưới đây.
                  </p>
                  <AmenityPicker
                    value={form.amenities}
                    onChange={(amenities) => setForm((current) => ({ ...current, amenities }))}
                  />
                  <div className="mt-4 flex gap-2">
                    <input
                      type="text"
                      value={customAmenityInput}
                      onChange={(event) => setCustomAmenityInput(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && (event.preventDefault(), addCustomAmenity())}
                      placeholder="Nhập tiện nghi khác..."
                      className="flex-1 rounded-xl border border-[var(--color-border)] px-3.5 py-2 text-xs focus:border-[var(--color-ink)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addCustomAmenity}
                      className="inline-flex items-center gap-1 rounded-xl bg-[var(--color-surface-soft)] px-4 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-border)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Thêm</span>
                    </button>
                  </div>
                </div>

                {modalError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{modalError}</span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--color-border)] bg-white px-6 py-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeEditModal}
                  className="min-h-10 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
                >
                  {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  <span>{saving ? 'Đang lưu…' : 'Lưu loại phòng'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ── Modal xác nhận xóa loại phòng ── */}
      {confirmDeleteType && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDeleteConfirm();
          }}
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-room-type-title"
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-[var(--shadow-2)]"
          >
            <div className="flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-600">
                <Trash2 className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="delete-room-type-title" className="text-lg font-bold text-[var(--color-ink)]">
                  Xóa loại phòng?
                </h3>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  Bạn có chắc chắn muốn xóa loại phòng{' '}
                  <strong className="text-[var(--color-ink)]">&ldquo;{confirmDeleteType.name}&rdquo;</strong>? Hành động này không thể hoàn tác.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={closeDeleteConfirm}
                aria-label="Đóng"
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={closeDeleteConfirm}
                className="min-h-10 rounded-xl border border-gray-300 px-4 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={confirmDelete}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingId ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    <span>Đang xóa…</span>
                  </>
                ) : (
                  <span>Xác nhận xóa</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
