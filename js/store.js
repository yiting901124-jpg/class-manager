// 資料層：有 Firebase 設定時用 Google 登入 + Firestore 雲端同步；沒有設定時用示範模式（localStorage）。
// 之後要加新功能（出缺席、成績…），只要在 COLLECTIONS 加一個名稱即可。
import { firebaseConfig } from "./config.js";

export const COLLECTIONS = ["students", "counseling", "todos", "behaviors", "attendance", "subjects", "assessments", "settings"];

const DEMO_KEY = "classapp-demo-v1";

export const data = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
export const state = { mode: "loading", user: null };

let listeners = [];
let fb = null; // firebase 函式與實體

export function onChange(fn) { listeners.push(fn); }
function emit() { listeners.forEach((fn) => fn()); }

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export const isConfigured = () => Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export async function init(onAuth) {
  if (!isConfigured()) {
    state.mode = "demo";
    state.user = { displayName: "示範模式", demo: true };
    loadDemo();
    onAuth(state.user);
    return;
  }
  // Firebase SDK 13.5.1（已打包在 js/vendor/firebase.js，只在有設定時才載入）
  const sdk = await import("./vendor/firebase.js");
  const appM = sdk, authM = sdk, fsM = sdk;
  const app = appM.initializeApp(firebaseConfig);
  const auth = authM.getAuth(app);
  let db;
  try {
    db = fsM.initializeFirestore(app, {
      localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }),
    });
  } catch {
    db = fsM.getFirestore(app);
  }
  fb = { authM, fsM, auth, db, unsubs: [] };
  state.mode = "cloud";
  authM.onAuthStateChanged(auth, (user) => {
    fb.unsubs.forEach((u) => u());
    fb.unsubs = [];
    COLLECTIONS.forEach((c) => (data[c] = []));
    state.user = user;
    if (user) subscribe(user.uid);
    onAuth(user);
    emit();
  });
}

function subscribe(userId) {
  const { fsM, db } = fb;
  for (const c of COLLECTIONS) {
    const ref = fsM.collection(db, "users", userId, c);
    fb.unsubs.push(
      fsM.onSnapshot(ref, (snap) => {
        data[c] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        emit();
      }, (err) => console.error(c, err))
    );
  }
}

export async function signIn() {
  if (state.mode !== "cloud") return;
  const { authM, auth } = fb;
  const provider = new authM.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await authM.signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
      await authM.signInWithRedirect(auth, provider);
    } else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
      throw e;
    }
  }
}

export async function signOut() {
  if (state.mode === "cloud") await fb.authM.signOut(fb.auth);
}

// 新增或更新一筆資料
export async function put(col, obj) {
  const item = { ...obj, id: obj.id || uid(), updatedAt: Date.now() };
  if (!item.createdAt) item.createdAt = item.updatedAt;
  if (state.mode === "demo") {
    const list = data[col];
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item; else list.push(item);
    saveDemo();
    emit();
    return item;
  }
  const { fsM, db } = fb;
  const { id, ...rest } = item;
  // 不等待伺服器回應：離線時也能先寫入本機快取，連線後自動上傳
  fsM.setDoc(fsM.doc(db, "users", state.user.uid, col, id), rest).catch(reportError);
  return item;
}

export async function putMany(col, items) {
  if (state.mode === "demo") {
    for (const o of items) {
      const item = { ...o, id: o.id || uid(), updatedAt: Date.now() };
      if (!item.createdAt) item.createdAt = item.updatedAt;
      const i = data[col].findIndex((x) => x.id === item.id);
      if (i >= 0) data[col][i] = item; else data[col].push(item);
    }
    saveDemo();
    emit();
    return;
  }
  const { fsM, db } = fb;
  for (let s = 0; s < items.length; s += 400) {
    const batch = fsM.writeBatch(db);
    for (const o of items.slice(s, s + 400)) {
      const item = { ...o, id: o.id || uid(), updatedAt: Date.now() };
      if (!item.createdAt) item.createdAt = item.updatedAt;
      const { id, ...rest } = item;
      batch.set(fsM.doc(db, "users", state.user.uid, col, id), rest);
    }
    batch.commit().catch(reportError);
  }
}

export async function remove(col, id) {
  if (state.mode === "demo") {
    data[col] = data[col].filter((x) => x.id !== id);
    saveDemo();
    emit();
    return;
  }
  const { fsM, db } = fb;
  fsM.deleteDoc(fsM.doc(db, "users", state.user.uid, col, id)).catch(reportError);
}

function reportError(e) {
  console.error(e);
  alert("儲存失敗：" + (e.message || e));
}

function loadDemo() {
  try {
    const saved = JSON.parse(localStorage.getItem(DEMO_KEY) || "{}");
    COLLECTIONS.forEach((c) => (data[c] = saved[c] || []));
  } catch {
    /* 忽略損壞的資料 */
  }
}
function saveDemo() {
  localStorage.setItem(DEMO_KEY, JSON.stringify(data));
}

// 匯出全部資料為 JSON 備份
export function exportJSON() {
  return JSON.stringify({ exportedAt: new Date().toISOString(), ...data }, null, 2);
}

export async function importJSON(text) {
  const obj = JSON.parse(text);
  for (const c of COLLECTIONS) {
    if (Array.isArray(obj[c]) && obj[c].length) await putMany(c, obj[c]);
  }
}
