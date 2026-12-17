import { data, put, remove } from "./store.js";
import { esc, openForm, toast, emptyState, today, fmtDate } from "./ui.js";
import { students, studentLabel } from "./students.js";

export const CATEGORIES = ["學業", "人際關係", "情緒", "家庭", "行為", "生活常規", "健康", "其他"];
export const METHODS = ["個別晤談", "團體輔導", "電話聯繫家長", "家長到校", "家庭訪問", "聯絡簿", "轉介輔導室", "其他"];

const ui = { student: "", category: "", status: "", q: "", reveal: new Set(), showAll: false };

export function editCounseling(r = {}) {
  openForm({
    title: r.id ? "編輯輔導紀錄" : "新增輔導紀錄",
    fields: [
      { name: "date", label: "日期", type: "date", required: true, value: r.date || today() },
      { name: "studentIds", label: "學生（可多選）", type: "students", required: true, options: students(), value: r.studentIds || (ui.student ? [ui.student] : []) },
      { name: "category", label: "類別", type: "select", options: CATEGORIES, value: r.category },
      { name: "method", label: "方式", type: "select", options: METHODS, value: r.method },
      { name: "content", label: "內容與觀察", type: "textarea", rows: 6, required: true, value: r.content, tools: true },
      { name: "action", label: "處理方式與後續", type: "textarea", rows: 3, value: r.action, tools: true },
      { name: "followUp", label: "追蹤日期（會顯示在行事曆上）", type: "date", value: r.followUp },
      { name: "status", label: "狀態", type: "select", options: ["追蹤中", "已結案"], value: r.status || "追蹤中" },
    ],
    onSubmit: (v) => { put("counseling", { ...r, ...v }); toast("已儲存"); },
    onDelete: r.id ? () => remove("counseling", r.id) : null,
  });
}

function filtered() {
  const q = ui.q.toLowerCase();
  return [...data.counseling]
    .filter((r) => !ui.student || (r.studentIds || []).includes(ui.student))
    .filter((r) => !ui.category || r.category === ui.category)
    .filter((r) => !ui.status || r.status === ui.status)
    .filter((r) => !q || [r.content, r.action, r.category, r.method, ...(r.studentIds || []).map(studentLabel)].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);
}

export const view = {
  id: "counseling",
  title: "輔導",
  icon: "💬",
  render(root) {
    const list = filtered();
    const st = students();
    const open = data.counseling.filter((r) => r.status !== "已結案").length;
    root.innerHTML = `
      <div class="page-head">
        <h2>輔導紀錄 <span class="muted">追蹤中 ${open} 件</span></h2>
        <div class="actions">
          <button class="btn ghost" data-act="toggle">${ui.showAll ? "🙈 隱藏全部內容" : "👁 顯示全部內容"}</button>
          <button class="btn primary" data-act="add">＋ 新增紀錄</button>
        </div>
      </div>
      <div class="filters">
        <select data-f="student"><option value="">全部學生</option>${st.map((s) => `<option value="${esc(s.id)}"${ui.student === s.id ? " selected" : ""}>${esc(s.seat)} ${esc(s.name)}</option>`).join("")}</select>
        <select data-f="category"><option value="">全部類別</option>${CATEGORIES.map((c) => `<option${ui.category === c ? " selected" : ""}>${c}</option>`).join("")}</select>
        <select data-f="status"><option value="">全部狀態</option>${["追蹤中", "已結案"].map((c) => `<option${ui.status === c ? " selected" : ""}>${c}</option>`).join("")}</select>
        <input data-f="q" type="search" placeholder="搜尋內容…" value="${esc(ui.q)}">
      </div>
      <p class="hint">🔒 為保護隱私，內容預設模糊顯示，點一下才會顯示（投影或旁人在場時比較安心）。</p>
      ${list.length ? `<div class="records">${list.map(card).join("")}</div>`
        : emptyState(data.counseling.length ? "沒有符合條件的紀錄" : "還沒有輔導紀錄", `<button class="btn primary" data-act="add">＋ 新增紀錄</button>`)}
    `;
    root.querySelectorAll("[data-act=add]").forEach((b) => (b.onclick = () => editCounseling()));
    root.querySelector("[data-act=toggle]").onclick = () => { ui.showAll = !ui.showAll; ui.reveal.clear(); view.render(root); };
    root.querySelectorAll("select[data-f]").forEach((el) => (el.onchange = () => { ui[el.dataset.f] = el.value; view.render(root); }));
    const q = root.querySelector("input[data-f=q]");
    q.oninput = () => { ui.q = q.value; const pos = q.selectionStart; view.render(root); const n = root.querySelector("input[data-f=q]"); n.focus(); n.setSelectionRange(pos, pos); };
    root.querySelectorAll(".record").forEach((el) => {
      const id = el.dataset.id;
      el.querySelector(".secret").onclick = () => { ui.reveal.has(id) ? ui.reveal.delete(id) : ui.reveal.add(id); view.render(root); };
      el.querySelector("[data-edit]").onclick = () => editCounseling(data.counseling.find((r) => r.id === id));
      const done = el.querySelector("[data-close]");
      if (done) done.onclick = () => { const r = data.counseling.find((x) => x.id === id); put("counseling", { ...r, status: "已結案" }); toast("已結案"); };
    });
  },
};

function card(r) {
  const shown = ui.showAll || ui.reveal.has(r.id);
  const overdue = r.status !== "已結案" && r.followUp && r.followUp < today();
  return `<article class="card record ${r.status === "已結案" ? "closed" : ""}" data-id="${esc(r.id)}">
    <div class="record-head">
      <span class="date">${fmtDate(r.date)}</span>
      <b>${(r.studentIds || []).map((id) => esc(studentLabel(id))).join("、")}</b>
      ${r.category ? `<span class="tag">${esc(r.category)}</span>` : ""}
      ${r.method ? `<span class="tag outline">${esc(r.method)}</span>` : ""}
      ${r.status === "已結案" ? '<span class="stamp small">結案</span>' : '<span class="tag warn">追蹤中</span>'}
    </div>
    <div class="secret ${shown ? "" : "blur"}" title="點一下顯示／隱藏">
      <p class="pre">${esc(r.content)}</p>
      ${r.action ? `<p class="pre muted"><b>處理與後續：</b>${esc(r.action)}</p>` : ""}
    </div>
    <div class="record-foot">
      ${r.followUp ? `<span class="${overdue ? "danger-text" : "muted"}">📅 追蹤：${fmtDate(r.followUp)}${overdue ? "（已過期）" : ""}</span>` : "<span></span>"}
      <span class="spacer"></span>
      ${r.status !== "已結案" ? `<button class="btn small ghost" data-close>結案</button>` : ""}
      <button class="btn small ghost" data-edit>編輯</button>
    </div>
  </article>`;
}
