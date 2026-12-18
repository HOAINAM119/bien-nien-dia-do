/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5.1 — CORE: BOOTLOADER.JS
   Màn hình dẫn vào hiển thị tiến trình nạp thực (IDB, Lưới Tiểu vùng, Sông ngòi)
   ============================================================================ */

const BOOT_QUOTES = [
  '“Địa lý là sân khấu tĩnh lặng định hình nhịp điệu chậm rãi của lịch sử.” — Fernand Braudel',
  '“Phàm đất nước có sông núi làm thành trì, gió mùa làm nhịp tiếp vận.” — Tư duy Annales',
  '“Muốn xét sự biến đổi của triều đại, trước hết phải xét đến sức dân, đê điều và kho lương.”',
  '“Biên giới không chỉ là đường vẽ trên giấy, mà là giới hạn của hậu cần và đồng thuận xã hội.”'
];

let overlayEl = null;
let barEl = null;
let statusEl = null;
let pctEl = null;
let failsafeTimer = null;

function injectBootloaderStyles() {
  if (document.getElementById('app-bootloader-styles')) return;
  const style = document.createElement('style');
  style.id = 'app-bootloader-styles';
  style.textContent = `
    #app-bootloader {
      position: fixed; inset: 0; z-index: 99999;
      background: radial-gradient(circle at 50% 38%, #F8F1E1 0%, #E7D8BA 72%, #D7C299 100%);
      color: #2B2118; display: flex; align-items: center; justify-content: center;
      transition: opacity 0.45s ease, visibility 0.45s ease;
      font-family: var(--font-serif, Georgia, serif);
    }
    #app-bootloader.done { opacity: 0; visibility: hidden; pointer-events: none; }
    .boot-card {
      width: min(460px, 90vw); padding: 28px 26px; text-align: center;
      background: rgba(255, 253, 247, 0.88);
      border: 1px solid #C5AF82; border-radius: 10px;
      box-shadow: 0 14px 36px rgba(43, 33, 24, 0.16);
    }
    .boot-seal {
      width: 52px; height: 52px; margin: 0 auto 10px; border-radius: 50%;
      border: 2px solid #8F2D24; color: #8F2D24; font-weight: 700; font-size: 20px;
      display: flex; align-items: center; justify-content: center;
      background: rgba(143, 45, 36, 0.06);
    }
    .boot-title { font-size: 20px; font-weight: 700; letter-spacing: 1px; margin: 0; }
    .boot-sub { font-size: 12px; color: #6E5D48; margin: 4px 0 18px; }
    .boot-track {
      width: 100%; height: 7px; border-radius: 99px; overflow: hidden;
      background: #E2D4B7; border: 1px solid #C5AF82;
    }
    .boot-fill {
      width: 8%; height: 100%; border-radius: 99px;
      background: linear-gradient(90deg, #8F2D24 0%, #9A7738 60%, #2A4D69 100%);
      transition: width 0.28s ease;
    }
    .boot-meta {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 11.5px; color: #4A3B2C; margin-top: 8px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .boot-quote {
      margin-top: 16px; padding-top: 12px; border-top: 1px dashed #D1BE96;
      font-size: 12px; font-style: italic; color: #5C4B3B; line-height: 1.5;
    }
  `;
  document.head.appendChild(style);
}

export function showBootloader(initialStatus = 'Đang khởi tạo Phòng thí nghiệm Sử học Số...') {
  injectBootloaderStyles();
  if (document.getElementById('app-bootloader')) return;

  const quote = BOOT_QUOTES[Math.floor(Math.random() * BOOT_QUOTES.length)];
  overlayEl = document.createElement('div');
  overlayEl.id = 'app-bootloader';
  overlayEl.innerHTML = `
    <div class="boot-card">
      <div class="boot-seal">SỬ</div>
      <h2 class="boot-title">BIÊN NIÊN ĐỊA ĐỒ</h2>
      <div class="boot-sub">Phiên bản 1.5.1 • Đồ thị Tiểu vùng & Khung 4 Tầng</div>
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

  /* Bảo vệ chống treo màn hình chờ quá 7 giây nếu có lỗi ngoài ý muốn */
  clearTimeout(failsafeTimer);
  failsafeTimer = setTimeout(() => finishBootloader(), 7000);
}

export function updateBootloader(percent, statusText) {
  const safePct = Math.max(0, Math.min(100, Math.round(percent)));
  if (barEl) barEl.style.width = `${safePct}%`;
  if (pctEl) pctEl.textContent = `${safePct}%`;
  if (statusEl && statusText) statusEl.textContent = statusText;
}

export function finishBootloader() {
  clearTimeout(failsafeTimer);
  updateBootloader(100, 'Sẵn sàng mô phỏng.');
  if (!overlayEl) return;
  const el = overlayEl;
  setTimeout(() => el.classList.add('done'), 220);
  setTimeout(() => {
    el.remove();
    if (overlayEl === el) overlayEl = null;
  }, 720);
}