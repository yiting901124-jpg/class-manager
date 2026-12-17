import { data, put } from "./store.js";
import { esc, toast, emptyState, today, fmtDate, addDays, openForm } from "./ui.js";
import { students, studentLabel } from "./students.js";

// 出席不另外存，只存「非出席」的學生
export const STATUSES = [
  { key: "遲到", cls: "late" },
  { key: "早退", cls: "late" },
  { key: "病假", cls: "leave" },
  { key: "事假", cls: "leave" },
  { key: "公假", cls: "duty" },
  { key: "喪假", cls: "leave" },
  { key: "曠課", cls: "absent" },
];
const clsOf = (k) => STATUSES.find((s) => s.key === k)?.cls || "";

const ui = { date: today(), selected: new Set(), tab: "daily", month: today().slice(0, 7), statStudent: "" };

const docId = (date) => "att-" + date;
export const dayDoc = (date) => data.attendance.find((d) => d.id === docId(date));
export const dayRecords = (date) => dayDoc(date)?.records || {};

function saveDay(date, records, taken = true) {
  const old = dayDoc(date) || { id: docId(date), date };
  put("attendance", { ...old, date, records, taken });
}

function setStatus(ids, status, note = "") {
  const rec = { ...dayRecords(ui.date) };
  for (const id of ids) {
    if (status === "出席") delete rec[id];
    else rec[id] = { status, note: note || rec[id]?.note || "" };
  }
  saveDay(ui.date, rec);
  toast(`${ids.length > 1 ? ids.length + " 位學生" : studentLabel(ids[0])}：${status}`);
}

function editNote(id) {
  const r = dayRecords(ui.date)[id];
  openForm({
    title: `${studentLabel(id)}　${fmtDate(ui.date)}`,
    fields: [
      { name: "status", label: "狀態", type: "select", options: ["出席", ...STATUSES.map((s) => s.key)], value: r?.status || "出席" },
      { name: "note", label: "備註（例如：發燒、家長來電請假、9:10 到校）", type: "textarea", rows: 3, value: r?.note },
    ],
    onSubmit: (v) => setStatus([id], v.status, v.note),
  });
}

function dailyHTML() {
  const st = students();
  if (!st.length) return emptyState("請先到「學生」頁面新增學生名單");
  const doc = dayDoc(ui.date);
  const rec = dayRecords(ui.date);
  const absent = Object.keys(rec).filter((id) => st.some((s) => s.id === id));
  const sel = ui.selected;
  return `
    <div class="card date-bar">
      <button class="icon-btn" data-day="-1" aria-label="前一天">‹</button>
      <div class="date-mid">
        <input type="date" data-act="date" value="${ui.date}">
        <span class="muted">${fmtDate(ui.date)}${ui.date === today() ? "・今天" : ""}</span>
      </div>
      <button class="icon-btn" data-day="1" aria-label="後一天">›</button>
    </div>
    <div class="att-summary">
      <span>應到 <b>${st.length}</b></span>
      <span>實到 <b>${st.length - absent.filter((id) => !["遲到", "早退"].includes(rec[id].status)).length}</b></span>
      ${STATUSES.map((s) => { const n = absent.filter((id) => rec[id].status === s.key).length; return n ? `<span class="att-pill ${s.cls}">${s.key} ${n}</span>` : ""; }).join("")}
      <span class="spacer"></span>
      ${doc?.taken ? '<span class="stamp small" title="今天已點名">已點名</span>' : `<button class="btn small primary" data-act="allin">✓ 全班到齊</button>`}
    </div>
    <p class="hint">預設全部出席。點選缺席、遲到的學生（可多選），再按下方的假別。點「備註」可以補充說明。</p>
    <div class="board-tools"><span class="spacer"></span><button class="btn small ghost" data-act="all">${sel.size === st.length ? "取消全選" : "全選"}</button></div>
    <div class="board att-board">${st.map((s) => {
      const r = rec[s.id];
      return `<div class="stu att ${sel.has(s.id) ? "sel" : ""} ${r ? "st-" + clsOf(r.status) : ""}" data-sid="${esc(s.id)}" role="button" tabindex="0">
        <span class="seat">${esc(s.seat)}</span>
        <span class="name">${esc(s.name)}</span>
        <span class="att-status">${r ? esc(r.status) : "出席"}</span>
        ${r?.note ? `<span class="att-note" title="${esc(r.note)}">📝</span>` : ""}
        <button class="note-btn" data-note="${esc(s.id)}">備註</button>
      </div>`;
    }).join("")}</div>
    <div class="action-bar ${sel.size ? "show" : ""}">
      <div class="ab-head"><b>已選 ${sel.size} 位</b><button class="btn small ghost" data-act="clear">取消</button></div>
      <div class="presets">
        <button class="preset pos" data-status="出席">出席</button>
        ${STATUSES.map((s) => `<button class="preset att-${s.cls}" data-status="${s.key}">${s.key}</button>`).join("")}
      </div>
    </div>`;
}

export function statsFor(from, to) {
  const map = {};
  for (const d of data.attendance) {
    if ((from && d.date < from) || (to && d.date > to)) continue;
    for (const [id, r] of Object.entries(d.records || {})) {
      const m = (map[id] ||= {});
      m[r.status] = (m[r.status] || 0) + 1;
    }
  }
  return map;
}

function statsHTML() {
  const st = students();
  if (!st.length) return emptyState("請先新增學生名單");
  const all = ui.month === "all";
  const from = all ? "" : ui.month + "-01";
  const to = all ? "" : ui.month + "-31";
  const map = statsFor(from, to);
  const days = data.attendance.filter((d) => d.taken && (all || d.date.startsWith(ui.month))).length;
  const [y, m] = (all ? today().slice(0, 7) : ui.month).split("-").map(Number);
  const prev = `${new Date(y, m - 2, 1).getFullYear()}-${String(new Date(y, m - 2, 1).getMonth() + 1).padStart(2, "0")}`;
  const next = `${new Date(y, m, 1).getFullYear()}-${String(new Date(y, m, 1).getMonth() + 1).padStart(2, "0")}`;
  return `
    <div class="board-tools">
      ${all ? "" : `<button class="icon-btn" data-month="${prev}" aria-label="上個月">‹</button><b>${y} 年 ${m} 月</b><button class="icon-btn" data-month="${next}" aria-label="下個月">›</button>`}
      <span class="muted">點名 ${days} 天</span>
      <span class="spacer"></span>
      <div class="seg"><button data-month="${today().slice(0, 7)}" class="${all ? "" : "on"}">每月</button><button data-month="all" class="${all ? "on" : ""}">全部</button></div>
    </div>
    <div class="card"><table class="table">
      <thead><tr><th>學生</th>${STATUSES.map((s) => `<th>${s.key}</th>`).join("")}<th>合計</th></tr></thead>
      <tbody>${st.map((s) => {
        const c = map[s.id] || {};
        const total = Object.values(c).reduce((a, b) => a + b, 0);
        return `<tr data-stat="${esc(s.id)}"><td>${esc(s.seat)} ${esc(s.name)}</td>${STATUSES.map((x) => `<td class="${c[x.key] ? "att-num " + x.cls : "muted"}">${c[x.key] || "-"}</td>`).join("")}<td><b>${total || ""}</b></td></tr>`;
      }).join("")}</tbody></table></div>
    ${ui.statStudent ? detailHTML(ui.statStudent, from, to) : '<p class="hint">點一位學生可以看每一筆的日期和備註。</p>'}`;
}

function detailHTML(id, from, to) {
  const rows = data.attendance
    .filter((d) => (!from || d.date >= from) && (!to || d.date <= to) && d.records?.[id])
    .sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="card"><div class="panel-head"><h3>${esc(studentLabel(id))} 的紀錄</h3><button class="btn small ghost" data-act="closedetail">關閉</button></div>
    ${rows.length ? `<ul class="follow-list">${rows.map((d) => `<li data-goto="${d.date}"><span class="muted">${fmtDate(d.date)}</span><span class="att-pill ${clsOf(d.records[id].status)}">${esc(d.records[id].status)}</span>${esc(d.records[id].note || "")}</li>`).join("")}</ul>` : '<p class="muted">這段期間全勤 🎉</p>'}</div>`;
}

export const view = {
  id: "attendance",
  title: "出缺席",
  icon: "📋",
  render(root) {
    const rerender = () => view.render(root);
    root.innerHTML = `
      <div class="page-head"><h2>出缺席紀錄</h2></div>
      <div class="tabs">${[["daily", "每日點名"], ["stats", "統計"]].map(([k, v]) => `<button data-tab="${k}" class="${ui.tab === k ? "on" : ""}">${v}</button>`).join("")}</div>
      ${ui.tab === "daily" ? dailyHTML() : statsHTML()}`;
    root.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { ui.tab = b.dataset.tab; ui.selected.clear(); rerender(); }));
    root.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => { ui.date = addDays(ui.date, Number(b.dataset.day)); ui.selected.clear(); rerender(); }));
    const dateIn = root.querySelector("[data-act=date]");
    if (dateIn) dateIn.onchange = () => { if (dateIn.value) { ui.date = dateIn.value; ui.selected.clear(); rerender(); } };
    root.querySelectorAll("[data-sid]").forEach((el) => (el.onclick = (e) => {
      if (e.target.closest("[data-note]")) return;
      const id = el.dataset.sid;
      ui.selected.has(id) ? ui.selected.delete(id) : ui.selected.add(id);
      rerender();
    }));
    root.querySelectorAll("[data-note]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); editNote(b.dataset.note); }));
    const all = root.querySelector("[data-act=all]");
    if (all) all.onclick = () => {
      const st = students();
      if (ui.selected.size === st.length) ui.selected.clear(); else st.forEach((s) => ui.selected.add(s.id));
      rerender();
    };
    const clear = root.querySelector("[data-act=clear]");
    if (clear) clear.onclick = () => { ui.selected.clear(); rerender(); };
    root.querySelectorAll("[data-status]").forEach((b) => (b.onclick = () => {
      setStatus([...ui.selected], b.dataset.status);
      ui.selected.clear();
      rerender();
    }));
    const allin = root.querySelector("[data-act=allin]");
    if (allin) allin.onclick = () => { saveDay(ui.date, dayRecords(ui.date)); toast("已完成點名"); };
    root.querySelectorAll("[data-month]").forEach((b) => (b.onclick = () => { ui.month = b.dataset.month; rerender(); }));
    root.querySelectorAll("[data-stat]").forEach((tr) => (tr.onclick = () => { ui.statStudent = tr.dataset.stat; rerender(); }));
    const cd = root.querySelector("[data-act=closedetail]");
    if (cd) cd.onclick = () => { ui.statStudent = ""; rerender(); };
    root.querySelectorAll("[data-goto]").forEach((li) => (li.onclick = () => { ui.date = li.dataset.goto; ui.tab = "daily"; rerender(); window.scrollTo(0, 0); }));
  },
};
