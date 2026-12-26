// =====================================================================
//  DEMO duomenų bazė (be Firebase).
//  Imituoja naudojamą Firebase Realtime Database API dalį per localStorage,
//  todėl TV ir pulteliai veikia skirtinguose to paties kompiuterio skirtukuose.
// =====================================================================

const KEY = "protmusis-demo-db";
const listeners = new Set();
const disconnectOps = new Map();
let data = read();

function read() {
  try {
    const s = localStorage.getItem(KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    console.warn("DEMO DB: nepavyko įrašyti", e);
  }
}

const split = (p) => String(p || "").split("/").filter(Boolean);
const clone = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));

function getAt(path) {
  let cur = data;
  for (const k of split(path)) {
    if (cur === null || typeof cur !== "object") return null;
    cur = cur[k];
  }
  return cur === undefined ? null : cur;
}

function resolve(v) {
  if (v === undefined || v === null) return null;
  if (Array.isArray(v)) return v.map(resolve);
  if (typeof v === "object") {
    if (v[".sv"] === "timestamp") return Date.now();
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      const r = resolve(x);
      if (r !== null) o[k] = r;
    }
    return Object.keys(o).length ? o : null;
  }
  return v;
}

function prune(obj) {
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    for (const k of Object.keys(obj)) {
      obj[k] = prune(obj[k]);
      if (obj[k] === null || obj[k] === undefined) delete obj[k];
    }
    return Object.keys(obj).length ? obj : null;
  }
  return obj;
}

function setAt(path, value) {
  const v = resolve(clone(value) ?? value);
  const ks = split(path);
  if (!ks.length) {
    data = v;
    return;
  }
  if (data === null || typeof data !== "object") data = {};
  let cur = data;
  for (let i = 0; i < ks.length - 1; i++) {
    const k = ks[i];
    if (cur[k] === null || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  }
  const last = ks[ks.length - 1];
  if (v === null) delete cur[last];
  else cur[last] = v;
  data = prune(data);
}

function snap(path, v) {
  const val = clone(v);
  return {
    key: split(path).pop() || null,
    val: () => clone(val),
    exists: () => val !== null
  };
}

function fire(l) {
  const v = getAt(l.path);
  const s = JSON.stringify(v);
  if (s === l.last) return;
  l.last = s;
  try {
    l.cb(snap(l.path, v));
  } catch (e) {
    console.error(e);
  }
}

function notify() {
  for (const l of [...listeners]) fire(l);
}

function begin() {
  data = read();
}

function commit() {
  write();
  queueMicrotask(notify);
}

window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    data = read();
    notify();
  }
});

window.addEventListener("pagehide", () => {
  if (!disconnectOps.size) return;
  begin();
  for (const [p, v] of disconnectOps) setAt(p, v);
  write();
});

// ---------------- Viešas API (Firebase suderinamas) ----------------
export function getDatabase() {
  return { demo: true };
}

export function ref(_db, path = "") {
  const p = split(path).join("/");
  return { path: p, key: split(p).pop() || null };
}

export function child(parent, path) {
  return ref(null, `${parent.path}/${path}`);
}

export function onValue(r, cb) {
  if (r.path === ".info/connected") {
    setTimeout(() => cb(snap(r.path, true)), 0);
    return () => {};
  }
  if (r.path === ".info/serverTimeOffset") {
    setTimeout(() => cb(snap(r.path, 0)), 0);
    return () => {};
  }
  const l = { path: r.path, cb, last: undefined };
  listeners.add(l);
  setTimeout(() => fire(l), 0);
  return () => listeners.delete(l);
}

export async function set(r, value) {
  begin();
  setAt(r.path, value);
  commit();
}

export async function update(r, values) {
  begin();
  for (const [k, v] of Object.entries(values)) setAt(`${r.path}/${k}`, v);
  commit();
}

export async function get(r) {
  begin();
  return snap(r.path, getAt(r.path));
}

export async function remove(r) {
  return set(r, null);
}

export async function runTransaction(r, fn) {
  begin();
  const cur = getAt(r.path);
  const next = fn(clone(cur));
  if (next === undefined) return { committed: false, snapshot: snap(r.path, cur) };
  setAt(r.path, next);
  commit();
  return { committed: true, snapshot: snap(r.path, getAt(r.path)) };
}

export function serverTimestamp() {
  return { ".sv": "timestamp" };
}

export function onDisconnect(r) {
  return {
    set(v) { disconnectOps.set(r.path, v); return Promise.resolve(); },
    remove() { disconnectOps.set(r.path, null); return Promise.resolve(); },
    cancel() { disconnectOps.delete(r.path); return Promise.resolve(); }
  };
}
