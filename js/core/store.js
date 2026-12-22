/* ================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — CORE: STORE.JS
   Trạng thái tập trung + Hệ thống phát/nhận sự kiện (Event Bus)
   Giúp các mô-đun giao tiếp sạch, không dùng biến toàn cục
================================================================ */

class AppStore {
  constructor() {
    this.listeners = new Map();
    this.state = {
      currentYear: 1854,
      timelineMin: 1802,
      timelineMax: 1865,
      activeBranchId: 'root_history',
      branchesMeta: [],      // Danh sách gọn các nhánh (id, name, parentBranchId, forkYear...)
      activeBranch: null,    // Dữ liệu đầy đủ của nhánh đang mở
      activeView: 'map',     // 'map' | 'chronicle'
      baseMapMode: 'relief', // 'relief' | 'physical' | 'light' | 'ocean'
      showBaseVietnam: true,
      showRivers: true,
      isPlaying: false,
      playSpeed: 3,
      printMode: false
    };
  }

  /* Đăng ký lắng nghe sự kiện (VD: 'year:changed', 'branch:loaded') */
  on(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(callback);
    return () => this.off(eventName, callback);
  }

  off(eventName, callback) {
    const set = this.listeners.get(eventName);
    if (set) set.delete(callback);
  }

  /* Phát tín hiệu tới các mô-đun đang lắng nghe */
  emit(eventName, payload) {
    const set = this.listeners.get(eventName);
    if (!set) return;
    set.forEach(cb => {
      try {
        cb(payload, this.state);
      } catch (err) {
        console.error(`[Store] Lỗi xử lý sự kiện "${eventName}":`, err);
      }
    });
  }

  /* Cập nhật một phần trạng thái và phát tín hiệu tương ứng */
  setState(partial, eventName = 'state:updated') {
    Object.assign(this.state, partial);
    if (eventName) this.emit(eventName, partial);
  }

  get(key) {
    return key ? this.state[key] : this.state;
  }
}

export const store = new AppStore();