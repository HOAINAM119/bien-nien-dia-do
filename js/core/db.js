/* ================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5 — CORE: DB.JS
   IndexedDB v3 đa bảng:
   - branches_meta   : Thông tin gọn từng nhánh (hỗ trợ cây cha-con 1.5b)
   - branch_payloads : Dữ liệu chi tiết từng nhánh (chỉ ghi nhánh đang sửa)
   - media_blobs     : Ảnh chân dung & tư liệu dạng nhị phân Blob
   - articles_store  : Bài phân tích nhân quả dài (cho 1.5c & 2.0)
   - workspaces      : Giữ lại bảng v2 để tự động chuyển đổi dữ liệu cũ
================================================================ */

const DB_NAME = 'BienNienDiaDo_DB';
const DB_VERSION = 3;

export const STORES = {
  META: 'branches_meta',
  PAYLOADS: 'branch_payloads',
  MEDIA: 'media_blobs',
  ARTICLES: 'articles_store',
  LEGACY: 'workspaces'
};

let dbInstance = null;

export function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PAYLOADS)) {
        db.createObjectStore(STORES.PAYLOADS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.MEDIA)) {
        db.createObjectStore(STORES.MEDIA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.ARTICLES)) {
        db.createObjectStore(STORES.ARTICLES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.LEGACY)) {
        db.createObjectStore(STORES.LEGACY);
      }
    };

    req.onblocked = () => {
      reject(new Error('IndexedDB đang bị khóa bởi một tab Biên Niên Địa Đồ khác. Hãy đóng các tab thừa rồi tải lại trang.'));
    };

    req.onsuccess = e => {
      dbInstance = e.target.result;
      dbInstance.onversionchange = () => {
        dbInstance.close();
        dbInstance = null;
      };
      dbInstance.onclose = () => {
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    req.onerror = e => reject(e.target.error);
  });
}

async function txStore(storeName, mode, operation) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = operation(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* --- Thao tác Nhánh (Meta & Payload tách riêng) --- */
export const dbAPI = {
  getAllBranchesMeta: () => txStore(STORES.META, 'readonly', s => s.getAll()),

  getBranchPayload: id => txStore(STORES.PAYLOADS, 'readonly', s => s.get(id)),

  async saveBranch(branchObj) {
    const meta = {
      id: branchObj.id,
      name: branchObj.name || 'Nhánh chưa đặt tên',
      parentBranchId: branchObj.parentBranchId || null,
      forkYear: branchObj.forkYear ?? null,
      forkReason: branchObj.forkReason || '',
      updatedAt: Date.now()
    };
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.META, STORES.PAYLOADS], 'readwrite');
      tx.objectStore(STORES.META).put(meta);
      tx.objectStore(STORES.PAYLOADS).put({ ...branchObj, updatedAt: meta.updatedAt });
      tx.oncomplete = () => resolve(meta);
      tx.onerror = () => reject(tx.error);
    });
  },

  async deleteBranch(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.META, STORES.PAYLOADS], 'readwrite');
      tx.objectStore(STORES.META).delete(id);
      tx.objectStore(STORES.PAYLOADS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },

  /* --- Lưu & đọc ảnh nhị phân Blob --- */
  saveMediaBlob: (id, blob, meta = {}) =>
    txStore(STORES.MEDIA, 'readwrite', s => s.put({ id, blob, ...meta, savedAt: Date.now() })),

  getMediaBlob: id => txStore(STORES.MEDIA, 'readonly', s => s.get(id)),

  deleteMediaBlob: id => txStore(STORES.MEDIA, 'readwrite', s => s.delete(id)),

  /* --- Lưu & đọc bài phân tích dài (1.5c & 2.0) --- */
  saveArticle: article =>
    txStore(STORES.ARTICLES, 'readwrite', s => s.put({ ...article, updatedAt: Date.now() })),

  getArticle: id => txStore(STORES.ARTICLES, 'readonly', s => s.get(id)),

  /* --- Tự động chuyển đổi dữ liệu cũ từ Bản 1.4.4 (v2) sang v3 --- */
  async migrateFromLegacyIfNeeded() {
    const existingMeta = await this.getAllBranchesMeta();
    if (existingMeta.length > 0) return false;

    const legacy = await txStore(STORES.LEGACY, 'readonly', s => s.get('main_workspace'));
    if (!legacy || !legacy.branches) return false;

    const list = Array.isArray(legacy.branches)
      ? legacy.branches
      : Object.values(legacy.branches);

    for (const br of list) {
      if (br && br.id) await this.saveBranch(br);
    }
    return list.length > 0;
  }
};