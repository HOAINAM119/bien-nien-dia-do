/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — CORE: BOOTLOADER.JS (CHẶNG 6B)
   Màn hình Intro khởi động & Nền tải xuống phong cách Địa đồ Chiến lược cổ điển
   ============================================================================ */

const BOOT_QUOTES = [
  '“Địa lý là sân khấu tĩnh lặng định hình nhịp điệu chậm rãi của lịch sử.” — Fernand Braudel',
  '“Phàm đất nước có sông núi làm thành trì, gió mùa làm nhịp tiếp vận.” — Tư duy Annales',
  '“Muốn xét sự biến đổi của triều đại, trước hết phải xét đến sức dân, đê điều và kho lương.”',
  '“Biên giới không chỉ là đường vẽ trên giấy, mà là giới hạn của hậu cần và đồng thuận xã hội.”',
  '“Mọi cải cách lớn đều phải đi qua lực cản vật chất của đường biển, mùa vụ và bộ máy làng xã.”'
];

const BOOT_STAGES = [
  { threshold: 10, label: 'Cơ sở dữ liệu IndexedDB & Gói giai đoạn' },
  { threshold: 35, label: 'Bản đồ GIS Admin-1 Toàn cầu & 63 tỉnh VN' },
  { threshold: 68, label: 'Đồ thị lân cận & Bộ biểu tượng Chiến lược' },
  { threshold: 92, label: 'Hội đồng 6 Tác nhân & Khung Nhân quả 4 Tầng' }
];

let overlayEl = null;
let barEl = null;
let statusEl = null;
let pctEl = null;
let stageEls = [];
let failsafeTimer = null;

function injectBootloaderStyles() {
  if (document.getElementById('app-bootloader-styles')) return;
  const style = document.createElement('style');
  style.id = 'app-bootloader-styles';
  style.textContent = `
    #app-bootloader {
      position: fixed; inset: 0; z-index: 99999;
      background:
        radial-gradient(circle at 50% 42%, rgba(249, 241, 222, 0.96) 0%, rgba(226, 208, 172, 0.97) 58%, rgba(196, 173, 132, 0.99) 100%);
      color: #241911;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden;
      transition: opacity 0.55s ease, visibility 0.55s ease, transform 0.55s ease;
      font-family: 'Times New Roman', 'Noto Serif', Georgia, serif;
    }
    #app-bootloader.done {
      opacity: 0; visibility: hidden; pointer-events: none; transform: scale(1.02);
    }
    .boot-grid-bg {
      position: absolute; inset: 0; pointer-events: none; opacity: 0.24;
      background-image:
        linear-gradient(to right, rgba(96, 73, 40, 0.35) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(96, 73, 40, 0.35) 1px, transparent 1px);
      background-size: 64px 64px;
    }
    .boot-compass-bg {
      position: absolute; width: 560px; height: 560px;
      opacity: 0.09; pointer-events: none;
      animation: bootCompassSpin 64s linear infinite;
    }
    @keyframes bootCompassSpin {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
    .boot-frame {
      position: relative; z-index: 2;
      width: min(520px, 92vw); padding: 30px 30px 24px;
      background: linear-gradient(180deg, rgba(255, 252, 244, 0.95) 0%, rgba(246, 237, 217, 0.94) 100%);
      border: 1.5px solid #B39660;
      outline: 4px double rgba(138, 102, 46, 0.28);
      outline-offset: -8px;
      border-radius: 10px;
      box-shadow: 0 22px 54px rgba(36, 25, 17, 0.24);
      text-align: center;
    }
    .boot-emblem {
      width: 64px; height: 64px; margin: 0 auto 10px;
      display: flex; align-items: center; justify-content: center;
      border-radius: 50%;
      background: radial-gradient(circle, #FFFBF0 45%, #EFE0BE 100%);
      border: 2px solid #8F2D24;
      box-shadow: 0 0 0 4px rgba(143, 45, 36, 0.1);
    }
    .boot-ver-pill {
      display: inline-block; padding: 2px 10px; border-radius: 99px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 10.5px; font-weight: 700; letter-spacing: 0.9px;
      color: #8F2D24; background: rgba(143, 45, 36, 0.1);
      border: 1px solid rgba(143, 45, 36, 0.28);
      margin-bottom: 6px;
    }
    .boot-title {
      font-size: 24px; font-weight: 700; letter-spacing: 2.2px;
      margin: 0; color: #1F150D;
    }
    .boot-sub {
      font-size: 12.5px; color: #5E4C3A; margin: 5px 0 18px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .boot-stages {
      text-align: left; margin: 0 0 14px; padding: 10px 12px;
      background: rgba(255, 253, 247, 0.72);
      border: 1px solid #DCCAA6; border-radius: 7px;
      display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px;
      font-family: system-ui, -apple-system, sans-serif; font-size: 11px;
    }
    .boot-stage-item {
      display: flex; align-items: center; gap: 6px; color: #8A7A64;
      transition: color 0.25s ease;
    }
    .boot-stage-item.active { color: #241911; font-weight: 600; }
    .boot-stage-item.done { color: #2F6642; font-weight: 600; }
    .boot-stage-dot {
      width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0;
      background: #CFC0A1; transition: background 0.25s ease, transform 0.25s ease;
    }
    .boot-stage-item.active .boot-stage-dot {
      background: #B87324; transform: scale(1.25);
    }
    .boot-stage-item.done .boot-stage-dot { background: #2F6642; }
    .boot-track {
      width: 100%; height: 8px; border-radius: 99px; overflow: hidden;
      background: #E2D4B7; border: 1px solid #BFA676;
    }
    .boot-fill {
      width: 8%; height: 100%; border-radius: 99px;
      background: linear-gradient(90deg, #8F2D24 0%, #C78E2E 52%, #2A4D69 100%);
      transition: width 0.32s ease;
    }
    .boot-meta {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 11.5px; color: #4A3B2C; margin-top: 7px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .boot-quote {
      margin-top: 16px; padding-top: 12px; border-top: 1px dashed #CBB78E;
      font-size: 12.5px; font-style: italic; color: #544332; line-height: 1.5;
    }
  `;
  document.head.appendChild(style);
}

const COMPASS_SVG = `
  <svg class="boot-compass-bg" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="100" cy="100" r="92" stroke="#4A3620" stroke-width="1.2" stroke-dasharray="4 4"/>
    <circle cx="100" cy="100" r="76" stroke="#4A3620" stroke-width="1.5"/>
    <circle cx="100" cy="100" r="20" stroke="#4A3620" stroke-width="1"/>
    <path d="M100 8L112 88L192 100L112 112L100 192L88 112L8 100L88 88L100 8Z" fill="#4A3620"/>
    <path d="M35 35L94 92L165 35L108 94L165 165L106 108L35 165L92 106L35 35Z" fill="#7A5B32" fill-opacity="0.55"/>
  </svg>
`;

const EMBLEM_SVG = `
  <svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M5 29H31V31.5H5V29Z" fill="#8F2D24"/>
    <path d="M8 23.5H28V29H8V23.5Z" fill="#FFF8E8" stroke="#8F2D24" stroke-width="1.5"/>
    <path d="M15.5 29V25.5C15.5 24.5 16.5 24 18 24C19.5 24 20.5 24.5 20.5 25.5V29H15.5Z" fill="#8F2D24"/>
    <path d="M5 18.5C8 18.2 10 16.8 11.5 15H24.5C26 16.8 28 18.2 31 18.5L28.5 20.5H7.5L5 18.5Z" fill="#8F2D24"/>
    <path d="M11 18.5H25V23.5H11V18.5Z" fill="#D9A73E" stroke="#8F2D24" stroke-width="1.3"/>
    <path d="M8.5 11.5C11 11.2 13 9.8 14.6 7.5H21.4C23 9.8 25 11.2 27.5 11.5L25.5 13.5H10.5L8.5 11.5Z" fill="#8F2D24"/>
    <path d="M13 13.5H23V15H13V13.5Z" fill="#FFF8E8"/>
    <path d="M15.2 7.5L18 4.5L20.8 7.5H15.2Z" fill="#D9A73E" stroke="#8F2D24" stroke-width="1"/>
  </svg>
`;

export function showBootloader(initialStatus = 'Đang khởi tạo Phòng thí nghiệm Sử học Số...') {
  injectBootloaderStyles();
  if (document.getElementById('app-bootloader')) return;

  const quote = BOOT_QUOTES[Math.floor(Math.random() * BOOT_QUOTES.length)];
  const stagesHtml = BOOT_STAGES.map((st, i) => `
    <div class="boot-stage-item ${i === 0 ? 'active' : ''}" data-boot-stage="${i}">
      <span class="boot-stage-dot"></span>
      <span>${st.label}</span>
    </div>
  `).join('');

  overlayEl = document.createElement('div');
  overlayEl.id = 'app-bootloader';
  overlayEl.innerHTML = `
    <div class="boot-grid-bg"></div>
    ${COMPASS_SVG}
    <div class="boot-frame">
      <div class="boot-emblem">${EMBLEM_SVG}</div>
      <div class="boot-ver-pill">PHIÊN BẢN 1.6 • TỰ CHỦ ĐA TÁC NHÂN</div>
      <h2 class="boot-title">THIÊN DIỄN TRƯỜNG CA</h2>
      <div class="boot-sub">Phòng thí nghiệm Sử học Không gian • GIS Toàn cầu & Khung Nhân quả 4 Tầng</div>
      <div class="boot-stages">${stagesHtml}</div>
      <div class="boot-track"><div class="boot-fill" id="boot-fill"></div></div>
      <div class="boot-meta">
        <span id="boot-status">${initialStatus}</span>
        <strong id="boot-pct">10%</strong>
      </div>
      <div class="boot-quote">${quote}</div>
    </div>
  `;
  document.body.appendChild(overlayEl);

  barEl = document.getElementById('boot-fill');
  statusEl = document.getElementById('boot-status');
  pctEl = document.getElementById('boot-pct');
  stageEls = Array.from(overlayEl.querySelectorAll('.boot-stage-item'));

  /* Failsafe 12 giây (đủ thoải mái cho lần đầu giải nén tệp bản đồ Admin-1 14,5 MB) */
  clearTimeout(failsafeTimer);
  failsafeTimer = setTimeout(() => finishBootloader(), 12000);
}

export function updateBootloader(percent, statusText) {
  const safePct = Math.max(0, Math.min(100, Math.round(percent)));
  if (barEl) barEl.style.width = `${safePct}%`;
  if (pctEl) pctEl.textContent = `${safePct}%`;
  if (statusEl && statusText) statusEl.textContent = statusText;

  stageEls.forEach((el, idx) => {
    const curT = BOOT_STAGES[idx].threshold;
    const nextT = BOOT_STAGES[idx + 1]?.threshold ?? 100;
    const isDone = safePct >= nextT || safePct >= 100;
    const isActive = !isDone && safePct >= curT;
    el.classList.toggle('done', isDone);
    el.classList.toggle('active', isActive);
  });
}

export function finishBootloader() {
  clearTimeout(failsafeTimer);
  updateBootloader(100, 'Hoàn tất khởi động — mở Địa đồ Chiến lược.');
  if (!overlayEl) return;
  const el = overlayEl;
  setTimeout(() => el.classList.add('done'), 260);
  setTimeout(() => {
    el.remove();
    if (overlayEl === el) overlayEl = null;
  }, 840);
}