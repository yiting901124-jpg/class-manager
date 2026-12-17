import { data, put, remove } from "./store.js";
import { esc, openForm, toast, emptyState, today, fmtDate, ymd, WEEK } from "./ui.js";
import { studentLabel } from "./students.js";
import { editCounseling } from "./counseling.js";

export const TODO_CATS = ["行政", "教學", "親師", "活動", "會議", "其他"];
const now = new Date();
const ui = { y: now.getFullYear(), m: now.getMonth(), sel: today(), filter: "open" };

export function editTodo(t = {}) {
  openForm({
    title: t.id ? "編輯代辦事項" : "新增代辦事項",
    fields: [
      { name: "title", label: "事項", required: true, value: t.title, placeholder: "例如：繳交月考成績" },
      { name: "date", label: "日期（留空表示沒有期限）", type: "date", value: t.id ? t.date : t.date ?? ui.sel },
      { name: "time", label: "時間", type: "time", value: t.time },
      { name: "category", label: "分類", type: "select", options: TODO_CATS, value: t.category },
      { name: "note", label: "備註", type: "textarea", rows: 3, value: t.note },
      { name: "done", label: "已完成", type: "checkbox", value: t.done },
    ],
    onSubmit: (v) => { put("todos", { ...t, ...v, doneAt: v.done ? t.doneAt || Date.now() : null }); toast("已儲存"); },
    onDelete: t.id ? () => remove("todos", t.id) : null,
  });
}

export function toggleTodo(id) {
  const t = data.todos.find((x) => x.id === id);
  if (t) put("todos", { ...t, done: !t.done, doneAt: !t.done ? Date.now() : null });
}

// 某一天的所有項目（代辦 + 輔導追蹤）
export function itemsOn(date) {
  const todos = data.todos.filter((t) => t.date === date).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  const follow = data.counseling.filter((r) => r.followUp === date && r.status !== "已結案");
  return { todos, follow };
}

export function todoRow(t) {
  const overdue = !t.done && t.date && t.date < today();
  return `<li class="todo ${t.done ? "is-done" : ""}" data-id="${esc(t.id)}">
    <button class="check" data-toggle aria-label="完成">${t.done ? "✓" : ""}</button>
    <div class="todo-main" data-edit>
      <div class="todo-title">${esc(t.title)}</div>
      <div class="todo-meta">
        ${t.date ? `<span class="${overdue ? "danger-text" : ""}">${fmtDate(t.date)}${t.time ? " " + esc(t.time) : ""}${overdue ? " 已過期" : ""}</span>` : '<span class="muted">無期限</span>'}
        ${t.category ? `<span class="tag">${esc(t.category)}</span>` : ""}
      </div>
    </div>
  </li>`;
}

export function bindTodoRows(root) {
  root.querySelectorAll("li.todo").forEach((li) => {
    li.querySelector("[data-toggle]").onclick = (e) => { e.stopPropagation(); toggleTodo(li.dataset.id); };
    li.querySelector("[data-edit]").onclick = () => editTodo(data.todos.find((t) => t.id === li.dataset.id));
  });
}

function calendarHTML() {
  const first = new Date(ui.y, ui.m, 1);
  const start = new Date(ui.y, ui.m, 1 - first.getDay());
  const t = today();
  let cells = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = ymd(d);
    const { todos, follow } = itemsOn(key);
    const items = [
      ...todos.map((x) => `<span class="ev ${x.done ? "ev-done" : ""}">${esc(x.title)}</span>`),
      ...follow.map((r) => `<span class="ev ev-follow">追蹤 ${esc((r.studentIds || []).map(studentLabel).join("、"))}</span>`),
    ];
    const dots = todos.filter((x) => !x.done).length + follow.length;
    cells += `<button class="day ${d.getMonth() !== ui.m ? "other" : ""} ${key === t ? "today" : ""} ${key === ui.sel ? "sel" : ""} ${d.getDay() % 6 === 0 ? "weekend" : ""}" data-date="${key}">
      <span class="num">${d.getDate()}</span>
      <span class="evs">${items.slice(0, 3).join("")}${items.length > 3 ? `<span class="more">+${items.length - 3}</span>` : ""}</span>
      ${dots ? `<span class="dot-count">${dots}</span>` : ""}
    </button>`;
    if (i === 34 && d.getMonth() !== ui.m) break; // 只需要 5 週時不顯示第 6 週
  }
  return `<div class="card calendar">
    <div class="cal-head">
      <button class="icon-btn" data-nav="-1" aria-label="上個月">‹</button>
      <h3>${ui.y} 年 ${ui.m + 1} 月</h3>
      <button class="icon-btn" data-nav="1" aria-label="下個月">›</button>
      <button class="btn small ghost" data-nav="0">今天</button>
    </div>
    <div class="cal-grid">${WEEK.map((w, i) => `<div class="wk ${i % 6 === 0 ? "weekend" : ""}">${w}</div>`).join("")}${cells}</div>
  </div>`;
}

function dayPanelHTML() {
  const { todos, follow } = itemsOn(ui.sel);
  return `<div class="card day-panel">
    <div class="panel-head"><h3>${fmtDate(ui.sel)}</h3><button class="btn small primary" data-act="add">＋ 這天的代辦</button></div>
    ${todos.length ? `<ul class="todo-list">${todos.map(todoRow).join("")}</ul>` : '<p class="muted">這天沒有代辦事項</p>'}
    ${follow.length ? `<h4>輔導追蹤</h4><ul class="follow-list">${follow.map((r) => `<li data-cid="${esc(r.id)}">💬 ${esc((r.studentIds || []).map(studentLabel).join("、"))}<span class="muted">（${esc(r.category || "輔導")}）</span></li>`).join("")}</ul>` : ""}
  </div>`;
}

function listHTML() {
  const f = ui.filter;
  const t = today();
  let list = [...data.todos];
  if (f === "open") list = list.filter((x) => !x.done);
  if (f === "done") list = list.filter((x) => x.done);
  list.sort((a, b) => {
    if (f === "done") return (b.doneAt || 0) - (a.doneAt || 0);
    return (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "99").localeCompare(b.time || "99");
  });
  const overdue = data.todos.filter((x) => !x.done && x.date && x.date < t).length;
  return `<div class="card">
    <div class="panel-head">
      <h3>代辦清單${overdue ? ` <span class="tag danger">${overdue} 項過期</span>` : ""}</h3>
      <div class="seg">${[["open", "未完成"], ["done", "已完成"], ["all", "全部"]].map(([k, v]) => `<button data-filter="${k}" class="${f === k ? "on" : ""}">${v}</button>`).join("")}</div>
    </div>
    ${list.length ? `<ul class="todo-list">${list.map(todoRow).join("")}</ul>` : '<p class="muted">沒有項目</p>'}
  </div>`;
}

export const view = {
  id: "todos",
  title: "行事曆",
  icon: "📅",
  render(root) {
    root.innerHTML = `
      <div class="page-head">
        <h2>代辦與行事曆</h2>
        <div class="actions"><button class="btn primary" data-act="add">＋ 新增代辦</button></div>
      </div>
      <div class="cal-layout">
        <div>${calendarHTML()}</div>
        <div class="side">${dayPanelHTML()}${listHTML()}</div>
      </div>`;
    root.querySelectorAll("[data-act=add]").forEach((b) => (b.onclick = () => editTodo()));
    root.querySelectorAll("[data-nav]").forEach((b) => (b.onclick = () => {
      const n = Number(b.dataset.nav);
      if (n === 0) { const d = new Date(); ui.y = d.getFullYear(); ui.m = d.getMonth(); ui.sel = today(); }
      else { const d = new Date(ui.y, ui.m + n, 1); ui.y = d.getFullYear(); ui.m = d.getMonth(); }
      view.render(root);
    }));
    root.querySelectorAll(".day").forEach((b) => (b.onclick = () => {
      ui.sel = b.dataset.date;
      const [y, m] = ui.sel.split("-").map(Number);
      ui.y = y; ui.m = m - 1;
      view.render(root);
      if (window.matchMedia("(max-width: 799px)").matches) root.querySelector(".day-panel").scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    root.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { ui.filter = b.dataset.filter; view.render(root); }));
    root.querySelectorAll("[data-cid]").forEach((li) => (li.onclick = () => editCounseling(data.counseling.find((r) => r.id === li.dataset.cid))));
    bindTodoRows(root);
  },
};

