/* صور الأطعمة التي يضيفها المستخدم من هاتفه: تُصغّر وتُحفظ في IndexedDB */
'use strict';
const Photos = (() => {
  const DB = 'ghithai';
  const STORE = 'photos';
  const urls = new Map();
  let dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function write(fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      fn(t.objectStore(STORE));
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  async function all() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const out = [];
      const req = db.transaction(STORE).objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return resolve(out);
        out.push([c.key, c.value]);
        c.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  function forget(id) {
    const u = urls.get(String(id));
    if (u) URL.revokeObjectURL(u);
    urls.delete(String(id));
  }

  function remember(id, blob) {
    forget(id);
    urls.set(String(id), URL.createObjectURL(blob));
  }

  async function init() {
    try {
      for (const [id, blob] of await all()) remember(id, blob);
    } catch {
      /* المتصفح لا يدعم IndexedDB (مثلًا في التصفح الخاص) */
    }
    return urls.size;
  }

  async function put(id, blob) {
    await write((s) => s.put(blob, String(id)));
    remember(id, blob);
  }

  async function remove(id) {
    await write((s) => s.delete(String(id)));
    forget(id);
  }

  async function clear() {
    await write((s) => s.clear());
    [...urls.keys()].forEach(forget);
  }

  const toDataURL = (blob) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });

  async function exportAll() {
    const out = {};
    for (const [id, blob] of await all()) out[id] = await toDataURL(blob);
    return out;
  }

  async function importAll(map) {
    await clear();
    for (const [id, data] of Object.entries(map)) {
      if (typeof data !== 'string' || !data.startsWith('data:image/')) continue;
      await put(id, await (await fetch(data)).blob());
    }
  }

  const loadImage = (file) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      const u = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(u);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(u);
        reject(new Error('تعذّر فتح الصورة'));
      };
      img.src = u;
    });

  /* قص مربع من المنتصف وتصغير إلى 640 بكسل */
  async function resize(file, size = 640) {
    let src;
    try {
      src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      src = await loadImage(file);
    }
    const side = Math.min(src.width, src.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(size, side);
    canvas.getContext('2d').drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('تعذّر معالجة الصورة'))), 'image/jpeg', 0.84));
  }

  const url = (id) => (id === undefined || id === null ? null : urls.get(String(id)) || null);

  return { init, put, remove, clear, url, resize, exportAll, importAll };
})();
