const DB_NAME = 'coverage_reports';
const DB_VERSION = 1;
const STORE = 'reports';
const FALLBACK_KEY = 'coverage_reports.fallback.v1';

let dbPromise = null;
let useFallback = false;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(function (resolve, reject) {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB 不可用')); return; }
    var req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); }
    catch (e) { reject(e); return; }

    req.onupgradeneeded = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        var store = db.createObjectStore(STORE, {keyPath:'id'});
        store.createIndex('savedAt', 'savedAt');
      }
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('无法打开数据库')); };
    req.onblocked = function () { reject(new Error('数据库被其他标签页占用')); };
  });
  return dbPromise;
}

function readFallback() {
  try { return JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]') || []; }
  catch (e) { return []; }
}

function writeFallback(list) {
  try { localStorage.setItem(FALLBACK_KEY, JSON.stringify(list)); }
  catch (e) {}
}

function run(mode, fn) {
  return openDB().then(function (db) {
    return new Promise(function (resolve, reject) {
      var t = db.transaction(STORE, mode);
      var store = t.objectStore(STORE);
      var out;
      try { out = fn(store); } catch (e) { reject(e); return; }
      t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
      t.onerror = function () { reject(t.error); };
      t.onabort = function () { reject(t.error || new Error('事务中止')); };
    });
  });
}

export function isFallback() { return useFallback; }

function degrade(err) {
  if (useFallback) return;
  useFallback = true;
  console.warn('[db] IndexedDB 不可用，已降级到 localStorage：', err && err.message);
}

export function addReport(report) {
  return run('readwrite', function (store) { store.put(report); })
    .catch(function (err) { degrade(err); writeFallback(readFallback().concat([report])); });
}

export function listReports() {
  var p = run('readonly', function (store) { return store.getAll(); })
    .then(function (rows) {
      return (rows || []).filter(Boolean).sort(function (a, b) { return b.savedAt - a.savedAt; });
    })
    .catch(function (err) {
      degrade(err);
      return readFallback().slice().sort(function (a, b) { return b.savedAt - a.savedAt; });
    });
  return p;
}

export function deleteReport(id) {
  return run('readwrite', function (store) { store.delete(id); })
    .catch(function (err) {
      degrade(err);
      writeFallback(readFallback().filter(function (r) { return r.id !== id; }));
    });
}

export function clearReports() {
  return run('readwrite', function (store) { store.clear(); })
    .catch(function (err) { degrade(err); writeFallback([]); });
}
