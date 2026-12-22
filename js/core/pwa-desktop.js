/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5.1 — MÔ-ĐUN CÀI ĐẶT DESKTOP (PWA STANDALONE)
   ============================================================================ */

let deferredPrompt = null;

function notify(msg) {
  if (typeof window.showToast === 'function') {
    window.showToast(msg);
    return;
  }
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._pwaTimer);
  el._pwaTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

export function isStandaloneDesktop() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
}

function syncInstallButton() {
  const btn = document.getElementById('btn-install-desktop');
  if (!btn) return;

  if (isStandaloneDesktop()) {
    btn.style.display = 'none';
    return;
  }

  btn.style.display = 'inline-flex';
  btn.title = deferredPrompt
    ? 'Cài THIÊN DIỄN TRƯỜNG CA ra màn hình Desktop ngay'
    : 'Hướng dẫn cài ra màn hình Desktop (Chrome / Edge)';
}

export function initDesktopInstall() {
  syncInstallButton();

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    syncInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    syncInstallButton();
    notify('Đã cài THIÊN DIỄN TRƯỜNG CA ra màn hình Desktop thành công!');
  });
}

export async function installToDesktop() {
  if (isStandaloneDesktop()) {
    notify('Ứng dụng đang chạy ở chế độ Desktop độc lập.');
    return;
  }

  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    syncInstallButton();
    if (outcome === 'accepted') {
      notify('Đang tạo biểu tượng THIÊN DIỄN TRƯỜNG CA ngoài Desktop...');
    }
    return;
  }

  notify('Hãy bấm biểu tượng cài đặt ở góc phải thanh địa chỉ Chrome/Edge (hoặc Menu ⋮ → Ứng dụng → Cài đặt).');
}