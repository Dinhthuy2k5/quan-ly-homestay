import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileText, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../auth/context/useAuth';
import {
  formatDate,
  formatDateTime,
  formatVnd,
  nightsBetween,
  vndToVietnameseWords,
} from '../../../lib/format';
import { getStatusInfo } from '../../../lib/status';

const PAYMENT_METHOD_LABELS = {
  VNPAY: 'VNPay',
  BANK_TRANSFER: 'Chuyển khoản',
  CASH: 'Tiền mặt',
};

const PAYMENT_TYPE_LABELS = {
  DEPOSIT: 'Tiền đặt cọc',
  FINAL_SETTLEMENT: 'Thanh toán quyết toán',
  BALANCE: 'Thanh toán quyết toán',
  REFUND: 'Hoàn tiền',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMethodLabel(method) {
  return PAYMENT_METHOD_LABELS[method] || method || 'Khác';
}

function getPaymentTypeLabel(type) {
  return PAYMENT_TYPE_LABELS[type] || 'Thanh toán trả phòng';
}

function getDocumentTitles(status) {
  if (status === 'CHECKED_OUT') {
    return {
      vi: 'PHIẾU QUYẾT TOÁN THANH TOÁN',
      en: 'GUEST FOLIO · SETTLEMENT RECEIPT',
    };
  }
  if (status === 'CANCELLED') {
    return {
      vi: 'BIÊN BẢN ĐỐI SOÁT HỦY ĐƠN',
      en: 'CANCELLATION FOLIO STATEMENT',
    };
  }
  return {
    vi: 'PHIẾU TẠM TÍNH CÔNG NỢ LƯU TRÚ',
    en: 'PRO-FORMA GUEST FOLIO',
  };
}

/**
 * Định dạng dòng địa danh & ngày tháng chuẩn văn bản Việt Nam.
 * Ví dụ: "Hòa Bình, ngày 12 tháng 12 năm 2026" hoặc "Ngày 12 tháng 12 năm 2026".
 */
function formatPlaceDateLine(province, dateObj) {
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  const cleanProvince = typeof province === 'string' ? province.trim() : '';
  if (cleanProvince) {
    return `${cleanProvince}, ngày ${day} tháng ${month} năm ${year}`;
  }
  return `Ngày ${day} tháng ${month} năm ${year}`;
}

function formatStampArcText(text, maxLen = 28) {
  const upper = String(text || 'HOMESTAY').trim().toUpperCase();
  if (upper.length <= maxLen) return upper;
  return `${upper.slice(0, maxLen - 1).trim()}…`;
}

/**
 * Tạo SVG con dấu tròn đỏ + chữ ký tay mực xanh chuẩn văn bản khách sạn/doanh nghiệp Việt Nam
 * (con dấu tròn đóng trùm nhẹ 1/3 phía bên trái chữ ký).
 */
function buildStampAndSignatureSvgHtml({ homestayName, province }) {
  const stampTextTop = escapeHtml(formatStampArcText(homestayName, 26));
  const stampTextBottom = escapeHtml(
    formatStampArcText(province ? `★ ${province} ★` : '★ VIỆT NAM ★', 22)
  );

  return `
    <svg width="194" height="76" viewBox="0 0 210 84" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;margin:0 auto;overflow:visible;">
      <defs>
        <path id="printStampTopArc" d="M 16,42 A 28,28 0 1,1 72,42" />
        <path id="printStampBotArc" d="M 72,42 A 28,28 0 1,1 16,42" />
      </defs>
      <!-- Con dấu tròn đỏ đặt lệch trái -->
      <g transform="translate(26, 0) rotate(-9 44 42)" opacity="0.88">
        <circle cx="44" cy="42" r="38" stroke="#b91c1c" stroke-width="2.1" fill="rgba(185, 28, 28, 0.025)" />
        <circle cx="44" cy="42" r="34" stroke="#b91c1c" stroke-width="0.85" />
        <circle cx="44" cy="42" r="22.5" stroke="#b91c1c" stroke-width="0.85" />
        <text fill="#b91c1c" font-family="'Segoe UI', Arial, sans-serif" font-size="6.1" font-weight="700" letter-spacing="0.55">
          <textPath href="#printStampTopArc" startOffset="50%" text-anchor="middle">${stampTextTop}</textPath>
        </text>
        <text fill="#b91c1c" font-family="'Segoe UI', Arial, sans-serif" font-size="5.8" font-weight="700" letter-spacing="0.5">
          <textPath href="#printStampBotArc" startOffset="50%" text-anchor="middle">${stampTextBottom}</textPath>
        </text>
        <text x="44" y="39.5" text-anchor="middle" fill="#b91c1c" font-family="'Segoe UI', Arial, sans-serif" font-size="6.5" font-weight="800" letter-spacing="0.4">XÁC NHẬN</text>
        <line x1="27" y1="43" x2="61" y2="43" stroke="#b91c1c" stroke-width="0.7" />
        <text x="44" y="50.5" text-anchor="middle" fill="#b91c1c" font-family="'Segoe UI', Arial, sans-serif" font-size="5.5" font-weight="700" letter-spacing="0.5">LƯU TRÚ</text>
      </g>
      <!-- Chữ ký tay mực xanh thanh thoát (chồng nhẹ 1/3 mép phải con dấu) -->
      <g transform="translate(66, 12)">
        <path
          d="M 10 42 C 18 16, 26 4, 30 14 C 33 22, 24 44, 34 38 C 43 32, 50 16, 56 24 C 60 30, 56 41, 66 34 C 76 27, 83 18, 90 25 C 95 30, 99 35, 112 28 C 120 24, 126 22, 132 23"
          stroke="#1e3a8a"
          stroke-width="2.15"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M 22 49 C 54 43, 94 40, 134 41"
          stroke="#1e3a8a"
          stroke-width="1.35"
          stroke-linecap="round"
          opacity="0.85"
        />
      </g>
    </svg>
  `;
}

/**
 * Component SVG con dấu tròn + chữ ký tay mực xanh hiển thị trên bản xem trước.
 */
function OfficialStampAndSignature({ homestayName, province }) {
  const uid = useId();
  const topArcId = `${uid}-top`;
  const botArcId = `${uid}-bot`;
  const stampTextTop = formatStampArcText(homestayName, 26);
  const stampTextBottom = formatStampArcText(province ? `★ ${province} ★` : '★ VIỆT NAM ★', 22);

  return (
    <svg
      viewBox="0 0 210 84"
      fill="none"
      aria-label="Con dấu và chữ ký xác nhận của cơ sở"
      className="mx-auto block h-[78px] w-[198px] overflow-visible select-none"
    >
      <defs>
        <path id={topArcId} d="M 16,42 A 28,28 0 1,1 72,42" />
        <path id={botArcId} d="M 72,42 A 28,28 0 1,1 16,42" />
      </defs>

      {/* Con dấu tròn đỏ chuẩn doanh nghiệp Việt Nam */}
      <g transform="translate(26, 0) rotate(-9 44 42)" opacity="0.88">
        <circle cx="44" cy="42" r="38" stroke="#b91c1c" strokeWidth="2.1" fill="rgba(185, 28, 28, 0.025)" />
        <circle cx="44" cy="42" r="34" stroke="#b91c1c" strokeWidth="0.85" />
        <circle cx="44" cy="42" r="22.5" stroke="#b91c1c" strokeWidth="0.85" />
        <text
          fill="#b91c1c"
          fontSize="6.1"
          fontWeight="700"
          letterSpacing="0.55"
        >
          <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
            {stampTextTop}
          </textPath>
        </text>
        <text
          fill="#b91c1c"
          fontSize="5.8"
          fontWeight="700"
          letterSpacing="0.5"
        >
          <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
            {stampTextBottom}
          </textPath>
        </text>
        <text
          x="44"
          y="39.5"
          textAnchor="middle"
          fill="#b91c1c"
          fontSize="6.5"
          fontWeight="800"
          letterSpacing="0.4"
        >
          XÁC NHẬN
        </text>
        <line x1="27" y1="43" x2="61" y2="43" stroke="#b91c1c" strokeWidth="0.7" />
        <text
          x="44"
          y="50.5"
          textAnchor="middle"
          fill="#b91c1c"
          fontSize="5.5"
          fontWeight="700"
          letterSpacing="0.5"
        >
          LƯU TRÚ
        </text>
      </g>

      {/* Chữ ký tay mực xanh thanh thoát (chồng nhẹ 1/3 mép phải con dấu) */}
      <g transform="translate(66, 12)">
        <path
          d="M 10 42 C 18 16, 26 4, 30 14 C 33 22, 24 44, 34 38 C 43 32, 50 16, 56 24 C 60 30, 56 41, 66 34 C 76 27, 83 18, 90 25 C 95 30, 99 35, 112 28 C 120 24, 126 22, 132 23"
          stroke="#1e3a8a"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 22 49 C 54 43, 94 40, 134 41"
          stroke="#1e3a8a"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.85"
        />
      </g>
    </svg>
  );
}

/**
 * Tạo HTML độc lập chuẩn in 1 trang A4 để in qua iframe ẩn,
 * tuân theo bố cục Guest Folio / Phiếu quyết toán lưu trú của khách sạn, resort & homestay Việt Nam.
 */
function buildPrintableHtml({
  homestay,
  booking,
  balance,
  effectivePolicy,
  nights,
  roomTotal,
  serviceTotal,
  lateFee,
  grandTotal,
  paidAmount,
  refundedAmount,
  outstandingAmount,
  amountInWords,
  billableServices,
  confirmedPayments,
  printedAt,
  placeDateLine,
  autoSign,
  signerName,
  homestayDisplayName,
}) {
  const titles = getDocumentTitles(booking.status);
  const statusLabel = getStatusInfo('booking', booking.status).label;
  const roomNamesList = (booking.rooms || [])
    .map((r) => r.roomName || r.name || `Phòng #${r.roomId}`)
    .join(', ');

  const roomRowsHtml = (booking.rooms || [])
    .map((room, index) => {
      const roomNights = Array.isArray(room.nights) ? room.nights : [];
      const roomSubtotal = roomNights.reduce((sum, n) => sum + Number(n.nightlyPrice || 0), 0);
      const avgPrice = roomNights.length > 0 ? Math.round(roomSubtotal / roomNights.length) : 0;
      const nightDetails =
        roomNights.length > 0
          ? `<div class="subline">${roomNights
              .map(
                (n) =>
                  `${escapeHtml(formatDate(n.stayDate))}: ${escapeHtml(formatVnd(n.nightlyPrice))}` +
                  (n.appliedRuleName ? ` (${escapeHtml(n.appliedRuleName)})` : '')
              )
              .join(' · ')}</div>`
          : '';

      return `
        <tr>
          <td class="c">${index + 1}</td>
          <td>
            <div class="bold">Tiền phòng — ${escapeHtml(room.roomName || room.name || `Phòng #${room.roomId}`)}</div>
            ${room.roomTypeName ? `<div class="muted">${escapeHtml(room.roomTypeName)}</div>` : ''}
            ${nightDetails}
          </td>
          <td class="c">Đêm</td>
          <td class="c num">${roomNights.length || nights}</td>
          <td class="r num">${escapeHtml(formatVnd(avgPrice))}</td>
          <td class="r num bold">${escapeHtml(formatVnd(roomSubtotal))}</td>
        </tr>
      `;
    })
    .join('');

  const serviceRowsHtml = billableServices
    .map((svc, idx) => {
      const stLabel = svc.status === 'USED' ? 'Đã sử dụng' : 'Đã đăng ký';
      return `
        <tr>
          <td class="c">${(booking.rooms?.length || 0) + idx + 1}</td>
          <td>
            <div class="bold">${escapeHtml(svc.serviceName)}</div>
            <div class="muted">
              ${escapeHtml(svc.roomName || `Phòng #${svc.roomId}`)}
              ${svc.serviceDate ? ` · ${escapeHtml(formatDate(svc.serviceDate))}` : ''}
              · ${escapeHtml(stLabel)}
              ${svc.note ? ` · ${escapeHtml(svc.note)}` : ''}
            </div>
          </td>
          <td class="c">${escapeHtml(svc.unit || 'Lần')}</td>
          <td class="c num">${escapeHtml(svc.quantity)}</td>
          <td class="r num">${escapeHtml(formatVnd(svc.unitPrice))}</td>
          <td class="r num bold">${escapeHtml(formatVnd(svc.totalPrice))}</td>
        </tr>
      `;
    })
    .join('');

  const lateFeeRowHtml =
    lateFee > 0
      ? `
        <tr>
          <td class="c">${(booking.rooms?.length || 0) + billableServices.length + 1}</td>
          <td>
            <div class="bold">Phụ thu trả phòng muộn</div>
            <div class="muted">Quá giờ trả phòng quy định (${escapeHtml(effectivePolicy?.checkOutDeadline || '12:00')})</div>
          </td>
          <td class="c">Lần</td>
          <td class="c num">1</td>
          <td class="r num">${escapeHtml(formatVnd(lateFee))}</td>
          <td class="r num bold">${escapeHtml(formatVnd(lateFee))}</td>
        </tr>
      `
      : '';

  const paymentsHtml = confirmedPayments.length
    ? `
      <div class="section">
        <div class="section-title">III. Lịch sử giao dịch đã xác nhận</div>
        <table class="tbl compact">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Khoản mục</th>
              <th>Hình thức</th>
              <th>Mã tham chiếu</th>
              <th class="r">Số tiền (VNĐ)</th>
            </tr>
          </thead>
          <tbody>
            ${confirmedPayments
              .map((p) => {
                const isRefund = p.paymentType === 'REFUND';
                const sign = isRefund ? '−' : '+';
                return `
                  <tr>
                    <td class="num">${escapeHtml(formatDateTime(p.confirmedAt || p.createdAt))}</td>
                    <td>${escapeHtml(getPaymentTypeLabel(p.paymentType))}</td>
                    <td>${escapeHtml(getMethodLabel(p.paymentMethod))}</td>
                    <td class="mono">${escapeHtml(p.providerTransId || p.referenceCode || '—')}</td>
                    <td class="r num bold">${sign}${escapeHtml(formatVnd(p.amount))}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
    : '';

  const addressLine = [homestay?.address, homestay?.district, homestay?.province]
    .filter(Boolean)
    .join(', ');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Folio #${escapeHtml(booking.code)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 12mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Be Vietnam Pro', 'Segoe UI', Roboto, Arial, sans-serif;
      color: #1f2937;
      margin: 0;
      font-size: 11.5px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      border-bottom: 2px solid #222222;
      padding-bottom: 10px;
      margin-bottom: 11px;
    }
    .brand-name {
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.01em;
      text-transform: uppercase;
      color: #111827;
      margin: 0 0 2px;
    }
    .brand-meta {
      font-size: 10.5px;
      color: #4b5563;
      margin: 1px 0 0;
    }
    .folio-meta {
      text-align: right;
      font-size: 10.5px;
      color: #374151;
      flex-shrink: 0;
    }
    .folio-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13.5px;
      font-weight: 800;
      color: #111827;
    }
    .doc-title-wrap {
      text-align: center;
      margin: 8px 0 11px;
    }
    .doc-title {
      font-size: 15.5px;
      font-weight: 800;
      letter-spacing: 0.04em;
      color: #111827;
      margin: 0;
    }
    .doc-subtitle {
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.14em;
      color: #6b7280;
      margin-top: 2px;
    }
    .section { margin-top: 10px; }
    .section-title {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #111827;
      margin-bottom: 4px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .info-box {
      border: 1px solid #d1d5db;
      border-radius: 6px;
      padding: 8px 11px;
      background: #f9fafb;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 2px;
    }
    .info-row:first-child { margin-top: 0; }
    .info-row span:first-child { color: #6b7280; }
    .info-row span:last-child { font-weight: 600; color: #111827; text-align: right; }
    table.tbl {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #d1d5db;
    }
    table.tbl th, table.tbl td {
      border-bottom: 1px solid #e5e7eb;
      padding: 5px 7px;
      vertical-align: top;
      text-align: left;
    }
    table.tbl thead th {
      background: #f3f4f6;
      font-weight: 700;
      font-size: 10.5px;
      color: #1f2937;
      border-bottom: 1px solid #d1d5db;
    }
    table.tbl.compact th, table.tbl.compact td {
      padding: 4.5px 6px;
      font-size: 10px;
    }
    .c { text-align: center !important; }
    .r { text-align: right !important; }
    .bold { font-weight: 700; color: #111827; }
    .muted { color: #6b7280; font-size: 9.5px; }
    .subline { color: #4b5563; font-size: 9px; margin-top: 2px; }
    .num { font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .summary-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 9px;
    }
    .summary-box {
      width: 48%;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      padding: 8px 11px;
      background: #ffffff;
    }
    .sum-line {
      display: flex;
      justify-content: space-between;
      padding: 1.5px 0;
    }
    .sum-line.total {
      border-top: 1px solid #d1d5db;
      margin-top: 3px;
      padding-top: 4px;
      font-weight: 700;
      font-size: 12.5px;
    }
    .sum-line.balance {
      border-top: 1.5px solid #111827;
      margin-top: 3px;
      padding-top: 5px;
      font-weight: 800;
      font-size: 13px;
      color: #111827;
    }
    .in-words {
      margin-top: 8px;
      padding: 6px 10px;
      border-radius: 5px;
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      font-size: 11px;
      color: #374151;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 18px;
      text-align: center;
      page-break-inside: avoid;
    }
    .sig-date {
      font-style: italic;
      font-size: 11px;
      color: #374151;
      min-height: 16px;
      margin-bottom: 3px;
    }
    .sig-title {
      font-weight: 700;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #111827;
    }
    .sig-hint {
      font-size: 9.5px;
      color: #6b7280;
      font-style: italic;
      margin-top: 1px;
    }
    .sig-visual {
      height: 78px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 3px 0;
    }
    .sig-name {
      font-weight: 700;
      font-size: 12px;
      color: #111827;
    }
    .sig-org {
      font-size: 10.5px;
      color: #4b5563;
      margin-top: 1px;
    }
    .footer-note {
      margin-top: 14px;
      border-top: 1px dashed #d1d5db;
      padding-top: 6px;
      text-align: center;
      font-size: 9.5px;
      color: #6b7280;
      line-height: 1.45;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="brand-name">${escapeHtml(homestayDisplayName)}</p>
      ${addressLine ? `<p class="brand-meta">Địa chỉ: ${escapeHtml(addressLine)}</p>` : ''}
      ${homestay?.contactPhone ? `<p class="brand-meta">Hotline: ${escapeHtml(homestay.contactPhone)}</p>` : ''}
    </div>
    <div class="folio-meta">
      <div class="folio-code">Số Folio: #${escapeHtml(booking.code)}</div>
      <div>Trạng thái: <strong>${escapeHtml(statusLabel)}</strong></div>
      <div>Thu ngân / Lập phiếu: <strong>${escapeHtml(signerName)}</strong></div>
      <div class="num">Thời điểm in: ${escapeHtml(printedAt)}</div>
    </div>
  </div>

  <div class="doc-title-wrap">
    <h1 class="doc-title">${escapeHtml(titles.vi)}</h1>
    <div class="doc-subtitle">${escapeHtml(titles.en)}</div>
  </div>

  <div class="section">
    <div class="section-title">I. Thông tin khách hàng & Lưu trú</div>
    <div class="info-grid">
      <div class="info-box">
        <div class="info-row"><span>Họ tên khách:</span><span>${escapeHtml(booking.contactName)}</span></div>
        <div class="info-row"><span>Số điện thoại:</span><span class="num">${escapeHtml(booking.contactPhone)}</span></div>
        ${booking.contactEmail ? `<div class="info-row"><span>Email:</span><span>${escapeHtml(booking.contactEmail)}</span></div>` : ''}
        <div class="info-row"><span>Số lượng khách:</span><span>${escapeHtml(booking.guestCount)} khách</span></div>
      </div>
      <div class="info-box">
        <div class="info-row"><span>Phòng lưu trú:</span><span>${escapeHtml(roomNamesList || '—')}</span></div>
        <div class="info-row"><span>Nhận phòng:</span><span class="num">${escapeHtml(formatDate(booking.checkInDate))} (${escapeHtml(effectivePolicy?.checkInTime || '14:00')})</span></div>
        <div class="info-row"><span>Trả phòng:</span><span class="num">${escapeHtml(formatDate(booking.checkOutDate))} (${escapeHtml(effectivePolicy?.checkOutDeadline || '12:00')})</span></div>
        <div class="info-row"><span>Thời lượng:</span><span>${nights} đêm · ${booking.rooms?.length || 0} phòng</span></div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">II. Chi tiết các khoản phát sinh</div>
    <table class="tbl">
      <thead>
        <tr>
          <th class="c" style="width: 32px;">STT</th>
          <th>Nội dung / Diễn giải</th>
          <th class="c" style="width: 48px;">ĐVT</th>
          <th class="c" style="width: 38px;">SL</th>
          <th class="r" style="width: 92px;">Đơn giá</th>
          <th class="r" style="width: 102px;">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        ${roomRowsHtml}
        ${serviceRowsHtml}
        ${lateFeeRowHtml}
      </tbody>
    </table>
  </div>

  <div class="summary-wrap">
    <div class="summary-box">
      <div class="sum-line"><span>Tiền phòng (${nights} đêm)</span><span class="num bold">${escapeHtml(formatVnd(roomTotal))}</span></div>
      ${serviceTotal > 0 ? `<div class="sum-line"><span>Tiền dịch vụ</span><span class="num bold">${escapeHtml(formatVnd(serviceTotal))}</span></div>` : ''}
      ${lateFee > 0 ? `<div class="sum-line"><span>Phụ thu trả phòng muộn</span><span class="num bold">${escapeHtml(formatVnd(lateFee))}</span></div>` : ''}
      <div class="sum-line total"><span>Tổng cộng thanh toán</span><span class="num">${escapeHtml(formatVnd(grandTotal))}</span></div>
      <div class="sum-line"><span>Đã đặt cọc / Thanh toán</span><span class="num bold">${escapeHtml(formatVnd(paidAmount))}</span></div>
      ${refundedAmount > 0 ? `<div class="sum-line"><span>Đã hoàn tiền</span><span class="num bold">−${escapeHtml(formatVnd(refundedAmount))}</span></div>` : ''}
      <div class="sum-line balance">
        <span>${booking.status === 'CANCELLED' || booking.status === 'EXPIRED' ? 'Số dư cần thanh toán' : 'Còn phải thanh toán'}</span>
        <span class="num">${booking.status === 'CANCELLED' || booking.status === 'EXPIRED' ? '0 ₫' : escapeHtml(formatVnd(outstandingAmount))}</span>
      </div>
      ${Number(balance?.refundPendingAmount || 0) > 0 ? `<div class="sum-line"><span>Tiền hoàn chờ chi trả</span><span class="num bold">${escapeHtml(formatVnd(balance.refundPendingAmount))}</span></div>` : ''}
    </div>
  </div>

  ${amountInWords ? `<div class="in-words"><strong>Tổng cộng viết bằng chữ:</strong> <em>${escapeHtml(amountInWords)}</em></div>` : ''}

  ${paymentsHtml}

  <div class="signatures">
    <div>
      <div class="sig-date">&nbsp;</div>
      <div class="sig-title">Khách hàng</div>
      <div class="sig-hint">(Ký, ghi rõ họ tên)</div>
      <div class="sig-visual"></div>
      <div class="sig-name">${escapeHtml(booking.contactName)}</div>
    </div>
    <div>
      <div class="sig-date">${escapeHtml(placeDateLine)}</div>
      <div class="sig-title">Đại diện cơ sở</div>
      <div class="sig-hint">(Ký, đóng dấu, ghi rõ họ tên)</div>
      <div class="sig-visual">
        ${autoSign ? buildStampAndSignatureSvgHtml({ homestayName: homestayDisplayName, province: homestay?.province }) : ''}
      </div>
      <div class="sig-name">${escapeHtml(signerName)}</div>
      <div class="sig-org">${escapeHtml(homestayDisplayName)}</div>
    </div>
  </div>

  <div class="footer-note">
    Quý khách vui lòng kiểm tra kỹ thông tin và các khoản chi phí trước khi ký xác nhận.<br/>
    Phiếu này là bảng kê chi tiết lưu trú (Guest Folio); nếu Quý khách có nhu cầu xuất <strong>Hóa đơn điện tử GTGT (VAT)</strong>, vui lòng liên hệ lễ tân trước khi rời cơ sở. Xin trân trọng cảm ơn!
  </div>
</body>
</html>`;
}

/**
 * Modal Xem trước & In Phiếu quyết toán / Hóa đơn lưu trú chuẩn 1 trang A4.
 */
export default function BookingFolioInvoiceModal({
  open,
  onClose,
  booking,
  balance,
  homestay,
  effectivePolicy,
}) {
  const { user } = useAuth();
  const [autoSign, setAutoSign] = useState(true);
  const [nowSnapshot] = useState(() => new Date());
  const iframeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !booking) return null;

  const printedAt = formatDateTime(nowSnapshot.toISOString());
  const placeDateLine = formatPlaceDateLine(homestay?.province, nowSnapshot);

  const nights =
    booking.checkInDate && booking.checkOutDate
      ? nightsBetween(booking.checkInDate, booking.checkOutDate)
      : 0;

  const billableServices = (booking.services || []).filter((svc) =>
    booking.status === 'CHECKED_OUT' ? svc.status === 'USED' : svc.status !== 'CANCELLED'
  );
  const roomTotal = Number(balance?.roomTotalPrice ?? booking.roomTotalPrice ?? 0);
  const serviceTotal = Number(
    balance?.serviceTotalPrice ??
      billableServices.reduce((sum, s) => sum + Number(s.totalPrice || 0), 0)
  );
  const lateFee = Number(balance?.lateCheckoutFee ?? booking.lateCheckoutFee ?? 0);
  const grandTotal = roomTotal + serviceTotal + lateFee;
  const paidAmount = Number(balance?.paidAmount ?? booking.paidAmount ?? 0);
  const refundedAmount = Number(balance?.refundedAmount ?? 0);
  const outstandingAmount = Number(balance?.outstandingAmount ?? booking.outstandingAmount ?? 0);
  const amountInWords = vndToVietnameseWords(grandTotal);
  const confirmedPayments = (booking.payments || []).filter((p) => p.status === 'CONFIRMED');

  const titles = getDocumentTitles(booking.status);
  const statusLabel = getStatusInfo('booking', booking.status).label;
  const homestayDisplayName =
    homestay?.name || booking.homestayName || `Homestay #${booking.homestayId}`;
  const signerName = user?.fullName || homestay?.managerName || homestayDisplayName;
  const roomNamesList = (booking.rooms || [])
    .map((r) => r.roomName || r.name || `Phòng #${r.roomId}`)
    .join(', ');
  const addressLine = [homestay?.address, homestay?.district, homestay?.province]
    .filter(Boolean)
    .join(', ');

  const handlePrint = () => {
    const html = buildPrintableHtml({
      homestay,
      booking,
      balance,
      effectivePolicy,
      nights,
      roomTotal,
      serviceTotal,
      lateFee,
      grandTotal,
      paidAmount,
      refundedAmount,
      outstandingAmount,
      amountInWords,
      billableServices,
      confirmedPayments,
      printedAt,
      placeDateLine,
      autoSign,
      signerName,
      homestayDisplayName,
    });

    const iframe = iframeRef.current;
    if (!iframe) return;
    const doc = iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 120);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-3 sm:p-6 backdrop-blur-[1px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="folio-print-modal-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-2)]"
      >
        {/* Top Controls */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <FileText className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="folio-print-modal-title" className="text-base font-bold text-[var(--color-ink)]">
                In hóa đơn / Phiếu quyết toán
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Folio #{booking.code} · Mẫu chứng từ lưu trú chuẩn 1 trang A4
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className="inline-flex h-9 cursor-pointer select-none items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] transition-colors"
              title="Tự động đóng dấu tròn và chữ ký đại diện cơ sở lên phiếu in"
            >
              <input
                type="checkbox"
                checked={autoSign}
                onChange={(e) => setAutoSign(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-primary)] cursor-pointer"
              />
              <span>Ký & đóng dấu sẵn</span>
            </label>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>In phiếu (A4)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước"
              className="grid h-9 w-9 place-items-center rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>

        {/* Live A4 Paper Preview */}
        <div className="flex-1 overflow-y-auto bg-[var(--color-surface-soft)] p-4 sm:p-6">
          <div className="mx-auto max-w-[780px] rounded-xl border border-[var(--color-border)] bg-white p-7 sm:p-9 text-xs sm:text-sm leading-relaxed text-[var(--color-ink)] shadow-[var(--shadow-1)]">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[var(--color-ink)] pb-4">
              <div>
                <h3 className="text-xl font-bold uppercase tracking-tight text-[var(--color-ink)]">
                  {homestayDisplayName}
                </h3>
                {addressLine && (
                  <p className="mt-0.5 text-xs text-[var(--color-body)]">Địa chỉ: {addressLine}</p>
                )}
                {homestay?.contactPhone && (
                  <p className="text-xs text-[var(--color-body)]">Hotline: {homestay.contactPhone}</p>
                )}
              </div>
              <div className="text-right text-xs text-[var(--color-body)] space-y-0.5">
                <p className="font-mono text-sm font-bold text-[var(--color-ink)]">
                  Số Folio: #{booking.code}
                </p>
                <p>
                  Trạng thái: <strong className="text-[var(--color-ink)]">{statusLabel}</strong>
                </p>
                <p>
                  Thu ngân / Lập phiếu: <strong className="text-[var(--color-ink)]">{signerName}</strong>
                </p>
                <p className="tabular-nums text-[var(--color-muted)]">Thời điểm in: {printedAt}</p>
              </div>
            </div>

            {/* Title */}
            <div className="my-5 text-center">
              <p className="text-lg font-bold tracking-wide text-[var(--color-ink)]">
                {titles.vi}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold tracking-[0.14em] text-[var(--color-muted)]">
                {titles.en}
              </p>
              {booking.status === 'CHECKED_OUT' && outstandingAmount <= 0 && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-success)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Đã quyết toán đầy đủ
                </span>
              )}
            </div>

            {/* Section I: Guest & Stay Info */}
            <div className="mb-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--color-ink)]">
                I. Thông tin khách hàng & Lưu trú
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Họ tên khách:</span>
                    <span className="font-semibold text-right">{booking.contactName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Số điện thoại:</span>
                    <span className="font-semibold tabular-nums">{booking.contactPhone}</span>
                  </div>
                  {booking.contactEmail && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--color-muted)]">Email:</span>
                      <span className="font-medium truncate">{booking.contactEmail}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Số lượng khách:</span>
                    <span className="font-semibold">{booking.guestCount} khách</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Phòng lưu trú:</span>
                    <span className="font-semibold text-right">{roomNamesList || '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Nhận phòng:</span>
                    <span className="font-semibold tabular-nums">
                      {formatDate(booking.checkInDate)} ({effectivePolicy?.checkInTime || '14:00'})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Trả phòng:</span>
                    <span className="font-semibold tabular-nums">
                      {formatDate(booking.checkOutDate)} ({effectivePolicy?.checkOutDeadline || '12:00'})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-muted)]">Thời lượng:</span>
                    <span className="font-semibold">
                      {nights} đêm · {booking.rooms?.length || 0} phòng
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section II: Statement of Account */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--color-ink)]">
                II. Chi tiết các khoản phát sinh
              </p>
              <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-[var(--color-surface-soft)] text-xs font-semibold text-[var(--color-body)]">
                    <tr>
                      <th className="px-2.5 py-2 text-center w-10">STT</th>
                      <th className="px-2.5 py-2">Nội dung / Diễn giải</th>
                      <th className="px-2.5 py-2 text-center w-14">ĐVT</th>
                      <th className="px-2.5 py-2 text-center w-12">SL</th>
                      <th className="px-2.5 py-2 text-right w-24">Đơn giá</th>
                      <th className="px-2.5 py-2 text-right w-28">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {(booking.rooms || []).map((room, index) => {
                      const roomNights = Array.isArray(room.nights) ? room.nights : [];
                      const roomSubtotal = roomNights.reduce((sum, n) => sum + Number(n.nightlyPrice || 0), 0);
                      const avgPrice = roomNights.length > 0 ? Math.round(roomSubtotal / roomNights.length) : 0;
                      return (
                        <tr key={room.roomId}>
                          <td className="px-2.5 py-2 text-center">{index + 1}</td>
                          <td className="px-2.5 py-2">
                            <div className="font-semibold text-[var(--color-ink)]">
                              Tiền phòng — {room.roomName || room.name || `Phòng #${room.roomId}`}
                            </div>
                            {room.roomTypeName && (
                              <div className="text-xs text-[var(--color-muted)]">{room.roomTypeName}</div>
                            )}
                            {roomNights.length > 0 && (
                              <div className="mt-0.5 text-xs tabular-nums text-[var(--color-muted)]">
                                {roomNights
                                  .map((n) => `${formatDate(n.stayDate)}: ${formatVnd(n.nightlyPrice)}`)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-center">Đêm</td>
                          <td className="px-2.5 py-2 text-center tabular-nums">
                            {roomNights.length || nights}
                          </td>
                          <td className="px-2.5 py-2 text-right tabular-nums">{formatVnd(avgPrice)}</td>
                          <td className="px-2.5 py-2 text-right tabular-nums font-bold">
                            {formatVnd(roomSubtotal)}
                          </td>
                        </tr>
                      );
                    })}

                    {billableServices.map((svc, idx) => (
                      <tr key={svc.id}>
                        <td className="px-2.5 py-2 text-center">{(booking.rooms?.length || 0) + idx + 1}</td>
                        <td className="px-2.5 py-2">
                          <div className="font-semibold text-[var(--color-ink)]">{svc.serviceName}</div>
                          <div className="text-xs text-[var(--color-muted)]">
                            {svc.roomName || `Phòng #${svc.roomId}`}
                            {svc.serviceDate ? ` · ${formatDate(svc.serviceDate)}` : ''}
                            {' · '}
                            {svc.status === 'USED' ? 'Đã sử dụng' : 'Đã đăng ký'}
                          </div>
                        </td>
                        <td className="px-2.5 py-2 text-center">{svc.unit || 'Lần'}</td>
                        <td className="px-2.5 py-2 text-center tabular-nums">{svc.quantity}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{formatVnd(svc.unitPrice)}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums font-bold">
                          {formatVnd(svc.totalPrice)}
                        </td>
                      </tr>
                    ))}

                    {lateFee > 0 && (
                      <tr>
                        <td className="px-2.5 py-2 text-center">
                          {(booking.rooms?.length || 0) + billableServices.length + 1}
                        </td>
                        <td className="px-2.5 py-2">
                          <div className="font-semibold text-[var(--color-ink)]">Phụ thu trả phòng muộn</div>
                          <div className="text-xs text-[var(--color-muted)]">
                            Quá giờ trả phòng quy định ({effectivePolicy?.checkOutDeadline || '12:00'})
                          </div>
                        </td>
                        <td className="px-2.5 py-2 text-center">Lần</td>
                        <td className="px-2.5 py-2 text-center tabular-nums">1</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{formatVnd(lateFee)}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums font-bold">{formatVnd(lateFee)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Financial totals */}
            <div className="mt-4 flex justify-end">
              <div className="w-full sm:w-84 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--color-body)]">Tiền phòng ({nights} đêm)</span>
                  <span className="tabular-nums font-semibold">{formatVnd(roomTotal)}</span>
                </div>
                {serviceTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-body)]">Tiền dịch vụ</span>
                    <span className="tabular-nums font-semibold">{formatVnd(serviceTotal)}</span>
                  </div>
                )}
                {lateFee > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-body)]">Phụ thu trả muộn</span>
                    <span className="tabular-nums font-semibold">{formatVnd(lateFee)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--color-border)] pt-2 font-bold text-[var(--color-ink)]">
                  <span>Tổng cộng thanh toán</span>
                  <span className="tabular-nums">{formatVnd(grandTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-body)]">Đã đặt cọc / Thanh toán</span>
                  <span className="tabular-nums font-semibold text-[var(--color-success)]">
                    {formatVnd(paidAmount)}
                  </span>
                </div>
                {refundedAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-body)]">Đã hoàn tiền</span>
                    <span className="tabular-nums font-semibold text-[var(--color-danger)]">
                      −{formatVnd(refundedAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t-2 border-[var(--color-ink)] pt-2 text-sm font-bold text-[var(--color-ink)]">
                  <span>Còn phải thanh toán</span>
                  <span className="tabular-nums">
                    {booking.status === 'CANCELLED' || booking.status === 'EXPIRED'
                      ? '0 ₫'
                      : formatVnd(outstandingAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Amount in Vietnamese words */}
            {amountInWords && (
              <div className="mt-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 px-3.5 py-2 text-xs sm:text-sm text-[var(--color-body)]">
                <strong className="font-semibold text-[var(--color-ink)]">Tổng cộng viết bằng chữ:</strong>{' '}
                <em className="italic">{amountInWords}</em>
              </div>
            )}

            {/* Section III: Confirmed payments */}
            {confirmedPayments.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--color-ink)]">
                  III. Lịch sử giao dịch đã xác nhận
                </p>
                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[var(--color-surface-soft)] text-[var(--color-body)] font-semibold">
                      <tr>
                        <th className="px-3 py-2">Thời gian</th>
                        <th className="px-3 py-2">Khoản mục</th>
                        <th className="px-3 py-2">Hình thức</th>
                        <th className="px-3 py-2 text-right">Số tiền (VNĐ)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {confirmedPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2 tabular-nums">
                            {formatDateTime(p.confirmedAt || p.createdAt)}
                          </td>
                          <td className="px-3 py-2">{getPaymentTypeLabel(p.paymentType)}</td>
                          <td className="px-3 py-2">{getMethodLabel(p.paymentMethod)}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-bold">
                            {p.paymentType === 'REFUND' ? '−' : '+'}
                            {formatVnd(p.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Section IV: Place, Date & Signatures (Vietnamese Standard) */}
            <div className="mt-7 grid grid-cols-2 gap-6 text-center items-start">
              {/* Cột trái: Khách hàng */}
              <div>
                <p className="min-h-[1.25rem] text-xs italic text-transparent select-none" aria-hidden="true">
                  &nbsp;
                </p>
                <p className="mt-1 font-bold uppercase tracking-wide text-[var(--color-ink)]">
                  Khách hàng
                </p>
                <p className="text-xs italic text-[var(--color-muted)]">(Ký, ghi rõ họ tên)</p>
                <div className="h-[84px]" />
                <p className="font-bold text-[var(--color-ink)]">{booking.contactName}</p>
              </div>

              {/* Cột phải: Địa danh + Ngày tháng -> Đại diện cơ sở -> Con dấu & Chữ ký -> Tên người ký -> Tên cơ sở */}
              <div>
                <p className="min-h-[1.25rem] text-xs italic text-[var(--color-body)]">
                  {placeDateLine}
                </p>
                <p className="mt-1 font-bold uppercase tracking-wide text-[var(--color-ink)]">
                  Đại diện cơ sở
                </p>
                <p className="text-xs italic text-[var(--color-muted)]">
                  (Ký, đóng dấu, ghi rõ họ tên)
                </p>

                <div className="flex h-[84px] items-center justify-center">
                  {autoSign && (
                    <OfficialStampAndSignature
                      homestayName={homestayDisplayName}
                      province={homestay?.province}
                    />
                  )}
                </div>

                <p className="font-bold text-[var(--color-ink)]">{signerName}</p>
                <p className="text-xs text-[var(--color-muted)]">{homestayDisplayName}</p>
              </div>
            </div>

            <p className="mt-6 border-t border-dashed border-[var(--color-border)] pt-3 text-center text-xs text-[var(--color-muted)] leading-relaxed">
              Quý khách vui lòng kiểm tra kỹ thông tin và các khoản chi phí trước khi ký xác nhận.
              <br />
              Phiếu này là bảng kê chi tiết lưu trú (Guest Folio); nếu Quý khách có nhu cầu xuất{' '}
              <strong className="font-semibold text-[var(--color-body)]">Hóa đơn điện tử GTGT (VAT)</strong>,
              vui lòng liên hệ lễ tân trước khi rời cơ sở. Xin trân trọng cảm ơn!
            </p>
          </div>
        </div>

        {/* Hidden iframe dedicated for clean A4/A5 printing */}
        <iframe
          ref={iframeRef}
          title="Folio Print Frame"
          className="hidden"
          aria-hidden="true"
        />
      </section>
    </div>,
    document.body
  );
}
