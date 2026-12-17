import * as store from "./store.js";
import { esc, toast } from "./ui.js";
import { view as home } from "./home.js";
import { view as counseling } from "./counseling.js";
import { view as todos } from "./todos.js";
import { view as behavior } from "./behavior.js";
import { view as students } from "./students.js";
import { view as attendance } from "./attendance.js";
import { view as grades } from "./grades.js";

// 之後新增功能（出缺席、成績、作業…）只要寫一個 view 模組並加進這個陣列
const VIEWS = [home, attendance, grades, todos, counseling, behavior, students];

const settings = {
  id: "settings",
  title: "設定",
  icon: "⚙️",
  render(root) {
    const u = store.state.user;
    const cloud = store.state.mode === "cloud";
    root.innerHTML = `
      <div class="page-head"><h2>設定</h2></div>
      <div class="card">
        <h3>帳號</h3>
        ${cloud ? `<p>已用 Google 帳號登入：<b>${esc(u.email)}</b></p>
          <p class="muted">資料存在雲端，電腦和手機用同一個帳號登入就會自動同步。只有你自己的帳號能讀取這些資料。</p>
          <button class="btn ghost" data-act="logout">登出</button>`
        : `<p><b>目前是示範模式</b>：資料只存在這台裝置的瀏覽器，不會同步。</p>
          <p class="muted">完成 Firebase 設定後就能用 Google 帳號登入並同步，步驟請看 README。</p>`}
      </div>
      <div class="card">
        <h3>備份</h3>
        <p class="muted">雲端資料已自動保存。若想自己留一份，可以下載備份檔，或從備份檔還原。</p>
        <div class="actions"><button class="btn ghost" data-act="export">⬇️ 下載備份</button>
        <label class="btn ghost">⬆️ 從備份還原<input type="file" accept=".json,application/json" hidden data-act="import"></label></div>
      </div>
      <div class="card"><h3>關於</h3><p class="muted">導師班級管理：出缺席、成績、輔導紀錄、代辦與行事曆、行為管理。</p></div>`;
    const lo = root.querySelector("[data-act=logout]");
    if (lo) lo.onclick = async () => { if (confirm("確定登出？")) await store.signOut(); };
    root.querySelector("[data-act=export]").onclick = () => {
      const blob = new Blob([store.exportJSON()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `班級管理備份-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    };
    root.querySelector("[data-act=import]").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm("還原會把備份中的資料加入（同一筆會被覆蓋）。確定嗎？")) return;
      try { await store.importJSON(await file.text()); toast("已還原"); } catch (err) { alert("備份檔格式不正確：" + err.message); }
    };
  },
};

const ALL = [...VIEWS, settings];
const $ = (s) => document.querySelector(s);
let current = null;
let pendingRender = false;
document.addEventListener("focusout", (e) => {
  if (pendingRender && !e.relatedTarget?.matches?.("[data-live-input]")) setTimeout(render, 0);
});

function currentId() {
  const id = location.hash.replace("#", "");
  return ALL.some((v) => v.id === id) ? id : "home";
}
function go(id) {
  if (location.hash !== "#" + id) location.hash = id;
  else render();
}

function render() {
  const id = currentId();
  const v = ALL.find((x) => x.id === id);
  const main = $("#main");
  const changed = current !== id;
  current = id;
  // 有對話框開著時不重繪，避免打字中被打斷
  if (!changed && document.querySelector(".modal-backdrop")) return;
  // 正在連續輸入（例如登記成績）時，等離開輸入格再重繪
  const ae = document.activeElement;
  if (!changed && ae?.matches?.("[data-live-input]") && main.contains(ae)) { pendingRender = true; return; }
  pendingRender = false;
  const y = window.scrollY;
  v.render(main, go);
  if (changed) window.scrollTo(0, 0); else window.scrollTo(0, y);
  document.querySelectorAll("[data-nav-id]").forEach((a) => a.classList.toggle("on", a.dataset.navId === id));
}

function buildShell() {
  const nav = VIEWS.map((v) => `<a href="#${v.id}" data-nav-id="${v.id}"><span class="ic">${v.icon}</span><span>${v.title}</span></a>`).join("");
  $("#sidenav").innerHTML = nav + `<a href="#settings" data-nav-id="settings" class="nav-settings"><span class="ic">⚙️</span><span>設定</span></a>`;
  $("#bottomnav").innerHTML = nav;
}

function showLogin() {
  document.body.classList.remove("signed-in");
  $("#loading").hidden = true;
  $("#login").hidden = false;
  $("#app").hidden = true;
}

function showApp(user) {
  document.body.classList.add("signed-in");
  $("#loading").hidden = true;
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#user").innerHTML = user.demo
    ? `<span class="tag warn">示範模式</span>`
    : `${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer">` : ""}<span class="uname">${esc(user.displayName || user.email)}</span>`;
  render();
}

window.addEventListener("hashchange", render);
window.addEventListener("modal-closed", () => { if (store.state.user) render(); });
store.onChange(() => { if (store.state.user) render(); });

$("#signin").onclick = async () => {
  try { await store.signIn(); } catch (e) { alert("登入失敗：" + e.message); }
};
$("#user").onclick = () => go("settings");

buildShell();
store.init((user) => (user ? showApp(user) : showLogin())).catch((e) => {
  console.error(e);
  $("#loading").innerHTML = `<p>載入失敗，請檢查網路後重新整理。</p><p class="muted">${esc(e.message)}</p>`;
});
