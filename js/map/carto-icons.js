/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.6 — MAP: CARTO-ICONS.JS (CHẶNG 6B.3)
   Bộ biểu tượng chiến lược SVG nét mực cổ phân 4 cấp thành theo tầm quan trọng:
   - Cấp 4: palace         (Hoàng thành đa lầu gác — Kinh đô)
   - Cấp 3: major_citadel  (Cung điện 2 tầng — Thành trì lớn / Cố đô / Đại trấn)
   - Cấp 2: medium_citadel (Tòa lầu gác — Thành trì vừa / Phủ lỵ / Nội thành)
   - Cấp 1: fortress       (Thành lỗ châu mai — Pháo đài / Biên trấn / Đồn ải)
   Cùng: battle, port, disaster, revolt, reform, diplomacy
   ============================================================================ */

import { escapeHtml } from '../core/utils.js';

export const CARTO_DEFAULTS = {
  palace:         { size: 44, color: '#1A110A', accent: '#E0AE3E', halo: '#FFF8E3', label: 'Kinh đô' },
  major_citadel:  { size: 34, color: '#241911', accent: '#CFA044', halo: '#FFFBF0', label: 'Thành trì lớn' },
  medium_citadel: { size: 27, color: '#2F2318', accent: '#C49A52', halo: '#FFFDF5', label: 'Thành trì vừa' },
  fortress:       { size: 21, color: '#382B1F', accent: '#A8824A', halo: '#FAF4E6', label: 'Pháo đài / Biên trấn' },
  citadel:        { size: 27, color: '#2F2318', accent: '#C49A52', halo: '#FFFDF5', label: 'Thành trì' }, // Tương thích ngược
  battle:         { size: 35, color: '#8F1D18', accent: '#E0B454', halo: '#FFF3E8', label: 'Chiến sự' },
  port:           { size: 25, color: '#1E4663', accent: '#75A8C7', halo: '#F2F8FC', label: 'Thương cảng' },
  disaster:       { size: 30, color: '#A84316', accent: '#E89B3C', halo: '#FFF6EA', label: 'Thiên tai' },
  revolt:         { size: 30, color: '#9E241C', accent: '#F0A43A', halo: '#FFF2EB', label: 'Bất ổn / Khởi nghĩa' },
  reform:         { size: 26, color: '#3E5C45', accent: '#D6B15E', halo: '#F7FAF4', label: 'Cải cách' },
  diplomacy:      { size: 26, color: '#5E3B6E', accent: '#D9B266', halo: '#FAF5FC', label: 'Ngoại giao' }
};

export function normalizeCartoType(rawType = '') {
  const t = String(rawType || '').trim().toLowerCase();
  if (t === 'citadel') return 'medium_citadel';
  if (CARTO_DEFAULTS[t]) return t;
  return 'medium_citadel';
}

export function injectCartoIconStyles() {
  if (document.getElementById('carto-icons-styles')) return;
  const style = document.createElement('style');
  style.id = 'carto-icons-styles';
  style.textContent = `
    .carto-marker-wrap {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      pointer-events: auto;
      transform: translate(-50%, -50%);
      transition: transform 0.16s ease;
    }
    .carto-marker-wrap:hover {
      transform: translate(-50%, -50%) scale(1.13);
      z-index: 920 !important;
    }
    .carto-svg-holder {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      filter: drop-shadow(0 0 2.5px rgba(255, 251, 238, 0.96))
              drop-shadow(0 1.5px 3px rgba(30, 22, 16, 0.35));
    }
    .carto-marker-wrap.is-battle .carto-svg-holder::before {
      content: '';
      position: absolute;
      inset: -5px;
      border-radius: 50%;
      border: 2px solid rgba(168, 32, 24, 0.72);
      background: radial-gradient(circle, rgba(168, 32, 24, 0.22) 0%, rgba(168, 32, 24, 0) 70%);
      animation: cartoBattlePulse 1.85s ease-out infinite;
      pointer-events: none;
    }
    .carto-marker-wrap.is-disaster .carto-svg-holder::before,
    .carto-marker-wrap.is-revolt .carto-svg-holder::before {
      content: '';
      position: absolute;
      inset: -4px;
      border-radius: 50%;
      border: 1.5px dashed rgba(181, 82, 24, 0.7);
      animation: cartoBattlePulse 2.3s ease-out infinite;
      pointer-events: none;
    }
    @keyframes cartoBattlePulse {
      0%   { transform: scale(0.84); opacity: 0.9; }
      75%  { transform: scale(1.42); opacity: 0.15; }
      100% { transform: scale(1.52); opacity: 0; }
    }
    .carto-label-tag {
      margin-top: -2px;
      padding: 0.5px 5px;
      border-radius: 3px;
      font-family: 'Times New Roman', 'Noto Serif', serif;
      font-size: 10px;
      font-weight: 700;
      line-height: 1.25;
      color: #21170F;
      background: rgba(255, 252, 243, 0.88);
      border: 1px solid rgba(110, 82, 42, 0.42);
      white-space: nowrap;
      box-shadow: 0 1px 3px rgba(30, 22, 16, 0.16);
      pointer-events: none;
    }
    .carto-marker-wrap.is-palace .carto-label-tag {
      font-size: 11.5px;
      letter-spacing: 0.5px;
      color: #1A110A;
      background: rgba(255, 247, 220, 0.96);
      border: 1.2px solid #9A742B;
    }
    .carto-marker-wrap.is-major_citadel .carto-label-tag {
      font-size: 10.5px;
      color: #241911;
      background: rgba(255, 251, 240, 0.93);
      border-color: rgba(138, 102, 46, 0.62);
    }
    .carto-marker-wrap.is-fortress .carto-label-tag {
      font-size: 9.5px;
      color: #3D3024;
      background: rgba(250, 245, 234, 0.86);
    }
    .carto-marker-wrap.is-battle .carto-label-tag {
      color: #7A1611;
      background: rgba(255, 244, 240, 0.94);
      border-color: rgba(143, 29, 24, 0.55);
    }
    .carto-marker-wrap.is-neighbor {
      opacity: 0.76;
    }
    .carto-marker-wrap.is-neighbor .carto-label-tag {
      font-size: 9.5px;
      color: #4A3D30;
      background: rgba(252, 248, 238, 0.8);
    }
  `;
  document.head.appendChild(style);
}

/* Sinh SVG vector sắc nét phân 4 cấp thành + các biểu tượng chiến lược */
export function getCartoSvg(rawType = 'medium_citadel', opts = {}) {
  const type = normalizeCartoType(rawType);
  const def = CARTO_DEFAULTS[type] || CARTO_DEFAULTS.medium_citadel;
  const size = Number(opts.size || def.size);
  const c = opts.color || def.color;
  const a = opts.accent || def.accent;
  const h = opts.halo || def.halo;

  switch (type) {
    /* CẤP 4 — KINH ĐÔ: Hoàng thành uy nghiêm nhiều lầu gác (Chính điện 3 tầng + 2 lầu gác tả hữu + cổng tam quan) */
    case 'palace':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <!-- Nền thành đá & bậc tam cấp -->
          <path d="M4 40.5H44V43.5H4V40.5Z" fill="${c}"/>
          <path d="M7 33.5H41V40.5H7V33.5Z" fill="${h}" stroke="${c}" stroke-width="1.6"/>
          <!-- Ba cổng vòm Hoàng thành -->
          <path d="M21 40.5V36C21 34.7 22.3 33.9 24 33.9C25.7 33.9 27 34.7 27 36V40.5H21Z" fill="${c}"/>
          <path d="M12.5 40.5V37C12.5 36.2 13.3 35.7 14.3 35.7C15.3 35.7 16.1 36.2 16.1 37V40.5H12.5Z" fill="${c}"/>
          <path d="M31.9 40.5V37C31.9 36.2 32.7 35.7 33.7 35.7C34.7 35.7 35.5 36.2 35.5 37V40.5H31.9Z" fill="${c}"/>
          <!-- Lầu gác bên trái -->
          <rect x="6.5" y="25.8" width="7.2" height="7.7" fill="${a}" stroke="${c}" stroke-width="1.3"/>
          <path d="M3.2 26.2C5.2 25.9 6.6 24.8 7.6 23.2H12.8C13.8 24.8 15 25.8 16.5 26.2L15 27.9H5.2L3.2 26.2Z" fill="${c}"/>
          <path d="M5.6 21.8C7.2 21.5 8.4 20.5 9.2 19.2H11.2C12 20.5 13.2 21.5 14.8 21.8L13.5 23.2H6.9L5.6 21.8Z" fill="${c}"/>
          <!-- Lầu gác bên phải -->
          <rect x="34.3" y="25.8" width="7.2" height="7.7" fill="${a}" stroke="${c}" stroke-width="1.3"/>
          <path d="M31.5 26.2C33 25.8 34.2 24.8 35.2 23.2H40.4C41.4 24.8 42.8 25.9 44.8 26.2L42.8 27.9H33L31.5 26.2Z" fill="${c}"/>
          <path d="M33.2 21.8C34.8 21.5 36 20.5 36.8 19.2H38.8C39.6 20.5 40.8 21.5 42.4 21.8L41.1 23.2H34.5L33.2 21.8Z" fill="${c}"/>
          <!-- Tòa Chính điện trung tâm (3 tầng mái đao) -->
          <rect x="14.5" y="24" width="19" height="9.5" fill="${a}" stroke="${c}" stroke-width="1.5"/>
          <line x1="19" y1="24.5" x2="19" y2="33" stroke="${c}" stroke-width="1.2"/>
          <line x1="24" y1="24.5" x2="24" y2="33" stroke="${c}" stroke-width="1.2"/>
          <line x1="29" y1="24.5" x2="29" y2="33" stroke="${c}" stroke-width="1.2"/>
          <path d="M9.8 24.6C13 24.3 15.2 22.8 16.8 20.4H31.2C32.8 22.8 35 24.3 38.2 24.6L35.8 26.8H12.2L9.8 24.6Z" fill="${c}"/>
          <rect x="17" y="15.8" width="14" height="4.8" fill="${h}" stroke="${c}" stroke-width="1.3"/>
          <path d="M12.2 16.4C15.2 16 17.4 14.5 18.8 12.2H29.2C30.6 14.5 32.8 16 35.8 16.4L33.5 18.4H14.5L12.2 16.4Z" fill="${c}"/>
          <rect x="19.8" y="9.2" width="8.4" height="3.2" fill="${a}" stroke="${c}" stroke-width="1.2"/>
          <path d="M15.8 9.8C18.2 9.4 20 8.2 21.4 6.2H26.6C28 8.2 29.8 9.4 32.2 9.8L30.2 11.4H17.8L15.8 9.8Z" fill="${c}"/>
          <path d="M21.6 6.2L24 3L26.4 6.2H21.6Z" fill="${a}" stroke="${c}" stroke-width="1.1"/>
        </svg>`;

    /* CẤP 3 — THÀNH TRÌ LỚN (Biểu tượng cung điện 2 tầng mái cong cũ) */
    case 'major_citadel':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M5 30H31V32.5H5V30Z" fill="${c}"/>
          <path d="M7.5 25H28.5V30H7.5V25Z" fill="${h}" stroke="${c}" stroke-width="1.5"/>
          <path d="M15.5 30V26.8C15.5 25.8 16.5 25.2 18 25.2C19.5 25.2 20.5 25.8 20.5 26.8V30H15.5Z" fill="${c}"/>
          <path d="M10.5 18.5H25.5V24.5H10.5V18.5Z" fill="${a}" stroke="${c}" stroke-width="1.4"/>
          <path d="M4.5 19.8C7.5 19.6 9.5 18.2 11 16.2H25C26.5 18.2 28.5 19.6 31.5 19.8L29.2 21.8H6.8L4.5 19.8Z" fill="${c}"/>
          <path d="M12.5 11.5H23.5V16H12.5V11.5Z" fill="${h}" stroke="${c}" stroke-width="1.3"/>
          <path d="M7.5 12.2C10.5 11.8 12.8 10.2 14.4 7.8H21.6C23.2 10.2 25.5 11.8 28.5 12.2L26.2 14.2H9.8L7.5 12.2Z" fill="${c}"/>
          <path d="M15 7.8L18 4.8L21 7.8H15Z" fill="${a}" stroke="${c}" stroke-width="1.1"/>
          <line x1="14" y1="19" x2="14" y2="24.2" stroke="${c}" stroke-width="1.2"/>
          <line x1="18" y1="19" x2="18" y2="24.2" stroke="${c}" stroke-width="1.2"/>
          <line x1="22" y1="19" x2="22" y2="24.2" stroke="${c}" stroke-width="1.2"/>
        </svg>`;

    /* CẤP 2 — THÀNH TRÌ VỪA: Tòa lầu gác / Vọng lâu thanh thoát trên bệ thành */
    case 'medium_citadel':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M7 29.5H29V32H7V29.5Z" fill="${c}"/>
          <path d="M9.5 23.5H26.5V29.5H9.5V23.5Z" fill="${h}" stroke="${c}" stroke-width="1.5"/>
          <path d="M15.8 29.5V26.2C15.8 25.2 16.7 24.6 18 24.6C19.3 24.6 20.2 25.2 20.2 26.2V29.5H15.8Z" fill="${c}"/>
          <!-- Tầng lầu gác thanh mảnh -->
          <rect x="12.2" y="15.2" width="11.6" height="8.3" fill="${a}" stroke="${c}" stroke-width="1.4"/>
          <line x1="15.5" y1="15.6" x2="15.5" y2="23.2" stroke="${c}" stroke-width="1.1"/>
          <line x1="20.5" y1="15.6" x2="20.5" y2="23.2" stroke="${c}" stroke-width="1.1"/>
          <!-- Mái lầu cong -->
          <path d="M7.5 16.2C10.5 15.8 12.6 14 14.2 11.4H21.8C23.4 14 25.5 15.8 28.5 16.2L26.2 18H9.8L7.5 16.2Z" fill="${c}"/>
          <path d="M14.8 11.4L18 7.5L21.2 11.4H14.8Z" fill="${a}" stroke="${c}" stroke-width="1.1"/>
        </svg>`;

    /* CẤP 1 — PHÁO ĐÀI / BIÊN TRẤN: Biểu tượng thành trì lỗ châu mai & lá cờ gốc */
    case 'fortress':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M6 29.5H30V32H6V29.5Z" fill="${c}"/>
          <path d="M8 14H12V17H15.5V14H20.5V17H24V14H28V29.5H8V14Z" fill="${h}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M14.5 29.5V22.8C14.5 20.9 16 19.5 18 19.5C20 19.5 21.5 20.9 21.5 22.8V29.5H14.5Z" fill="${c}"/>
          <rect x="11" y="21" width="2" height="3.2" fill="${a}"/>
          <rect x="23" y="21" width="2" height="3.2" fill="${a}"/>
          <path d="M18 14V6.5" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M18 7L25 9.2L18 11.5V7Z" fill="${a}" stroke="${c}" stroke-width="1.1" stroke-linejoin="round"/>
        </svg>`;

    /* CHIẾN SỰ: Hai thanh kiếm giao đấu sắc bén + tia va chạm */
    case 'battle':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="18" cy="18" r="14.5" fill="${h}" fill-opacity="0.88" stroke="${c}" stroke-width="1.6"/>
          <path d="M10.5 25.5L24.5 9.5L26.8 9.2L26.2 11.8L12.5 27.2L10.5 25.5Z" fill="${c}" stroke="#241911" stroke-width="1"/>
          <path d="M25.5 25.5L11.5 9.5L9.2 9.2L9.8 11.8L23.5 27.2L25.5 25.5Z" fill="${c}" stroke="#241911" stroke-width="1"/>
          <path d="M8.5 22.8L14.2 27.8" stroke="${a}" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M27.5 22.8L21.8 27.8" stroke="${a}" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M7.8 27.6L10.8 24.8" stroke="#241911" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M28.2 27.6L25.2 24.8" stroke="#241911" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M18 6.5L19.1 9.5L22 10.2L19.1 11.1L18 14L16.9 11.1L14 10.2L16.9 9.5L18 6.5Z" fill="${a}" stroke="${c}" stroke-width="0.9"/>
        </svg>`;

    /* THƯƠNG CẢNG / HẢI QUÂN: Mỏ neo cổ */
    case 'port':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="18" cy="18" r="13.5" fill="${h}" fill-opacity="0.9" stroke="${c}" stroke-width="1.5"/>
          <circle cx="18" cy="10.5" r="2.4" stroke="${c}" stroke-width="1.8"/>
          <line x1="18" y1="13" x2="18" y2="26.5" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>
          <line x1="13" y1="16" x2="23" y2="16" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
          <path d="M10.5 21.5C11.5 25.2 14.4 27 18 27C21.6 27 24.5 25.2 25.5 21.5" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M9.5 22.8L10.8 20.5L12.8 22.2" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M26.5 22.8L25.2 20.5L23.2 22.2" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;

    /* THIÊN TAI / LŨ LỤT / HẠN HÁN */
    case 'disaster':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M18 5.5L31 28.5H5L18 5.5Z" fill="${h}" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M18 11.5C18 11.5 13.5 16.3 13.5 19.6C13.5 22.1 15.5 24 18 24C20.5 24 22.5 22.1 22.5 19.6C22.5 16.3 18 11.5 18 11.5Z" fill="${a}" stroke="${c}" stroke-width="1.3"/>
          <path d="M11 26.2C13 24.8 15.5 24.8 18 26.2C20.5 27.6 23 27.6 25 26.2" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>
        </svg>`;

    /* KHỞI NGHĨA / BẤT ỔN DÂN SINH */
    case 'revolt':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="${h}" fill-opacity="0.9" stroke="${c}" stroke-width="1.5"/>
          <path d="M18 7.5C21.2 11 22.5 13.8 21.8 16.8C21.3 18.8 19.8 20 18 20C15.6 20 14 18.1 14.3 15.4C14.6 12.8 16.5 10.6 18 7.5Z" fill="${a}" stroke="${c}" stroke-width="1.3"/>
          <path d="M15.2 20H20.8L19.6 28.5H16.4L15.2 20Z" fill="${c}"/>
          <line x1="14.2" y1="20.5" x2="21.8" y2="20.5" stroke="#241911" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`;

    /* CẢI CÁCH / HÀNH CHÍNH */
    case 'reform':
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="18" cy="18" r="13.5" fill="${h}" fill-opacity="0.92" stroke="${c}" stroke-width="1.5"/>
          <rect x="11" y="10.5" width="14" height="15" rx="2" fill="#FFFDF5" stroke="${c}" stroke-width="1.6"/>
          <line x1="14" y1="14.5" x2="22" y2="14.5" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="14" y1="18" x2="21" y2="18" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>
          <circle cx="21.5" cy="22" r="2.7" fill="${a}" stroke="${c}" stroke-width="1.1"/>
        </svg>`;

    /* NGOẠI GIAO */
    case 'diplomacy':
    default:
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="18" cy="18" r="13.5" fill="${h}" fill-opacity="0.92" stroke="${c}" stroke-width="1.5"/>
          <line x1="13" y1="9" x2="13" y2="27" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
          <path d="M13 10.5C16.5 9.5 20.5 12 24.5 10.5V19.5C20.5 21 16.5 18.5 13 19.5V10.5Z" fill="${a}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round"/>
        </svg>`;
  }
}

/* Tạo Leaflet divIcon sẵn dùng kèm nhãn tùy chọn */
export function createCartoLeafletIcon(rawType = 'medium_citadel', {
  label = '',
  size = null,
  color = null,
  accent = null,
  isNeighbor = false
} = {}) {
  injectCartoIconStyles();
  const type = normalizeCartoType(rawType);
  const def = CARTO_DEFAULTS[type] || CARTO_DEFAULTS.medium_citadel;
  const finalSize = Number(size || def.size);
  const svg = getCartoSvg(type, { size: finalSize, color, accent });
  const labelHtml = label ? `<div class="carto-label-tag">${escapeHtml(label)}</div>` : '';
  const extraClass = `is-${type}${isNeighbor ? ' is-neighbor' : ''}`;

  return L.divIcon({
    className: '',
    html: `<div class="carto-marker-wrap ${extraClass}"><div class="carto-svg-holder">${svg}</div>${labelHtml}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -Math.round(finalSize * 0.55)]
  });
}

/* Suy luận chính xác loại & cấp bậc biểu tượng từ bản vá / sự kiện / JSON AI */
export function inferCartoTypeFromPatch(item = {}) {
  const explicit = String(item.cartoType || '').trim().toLowerCase();
  if (explicit && CARTO_DEFAULTS[explicit]) return normalizeCartoType(explicit);

  const kind = String(item.kind || '').toLowerCase();
  const hay = `${item.name || ''} ${item.title || ''} ${item.reason || ''} ${item.category || ''} ${item.shortTerm || ''}`.toLowerCase();

  if (kind === 'blockade' || /(chiến|giao tranh|tấn công|phong tỏa|xâm lược|nổ súng|trận|đánh|vây|xung đột)/.test(hay)) {
    return 'battle';
  }
  if (/(khởi nghĩa|nổi dậy|bạo loạn|phản kháng|lưu dân|bất ổn)/.test(hay)) {
    return 'revolt';
  }
  if (/(thiên tai|hạn hán|vỡ đê|lũ lụt|bão|mất mùa|dịch bệnh|nạn đói)/.test(hay)) {
    return 'disaster';
  }
  if (/(kinh đô|hoàng thành|đế đô|dời đô|tử cấm thành)/.test(hay)) {
    return 'palace';
  }
  if (/(cảng|thương thuyền|tàu|hải quân|thủy sư|cửa biển|đóng tàu|hải trình)/.test(hay)) {
    return 'port';
  }
  if (/(pháo đài|biên trấn|đồn|cửa ải|lũy|trấn hải đài|biên ải|căn cứ quân sự|tiền đồn)/.test(hay)) {
    return 'fortress';
  }
  if (/(thành lớn|đại thành|bắc thành|gia định thành|thành hoàng đế|cố đô|đại bản doanh|tổng trấn)/.test(hay)) {
    return 'major_citadel';
  }
  if (/(thành|nội thành|phủ lỵ|tỉnh thành|trấn lỵ|lầu)/.test(hay)) {
    return 'medium_citadel';
  }
  if (/(ngoại giao|sứ thần|hòa ước|liên minh|triều cống)/.test(hay)) {
    return 'diplomacy';
  }
  return 'reform';
}