import { data, put, putMany, remove } from "./store.js";
import { esc, openForm, toast, emptyState, today, fmtDate, addDays } from "./ui.js";
import { students, studentLabel } from "./students.js";

export const DEFAULT_PRESETS = [
  { label: "上課專心", points: 1 },
  { label: "主動幫助同學", points: 1 },
  { label: "作業認真", points: 1 },
  { label: "熱心服務", points: 2 },
  { label: "進步很多", points: 2 },
  { label: "上課講話", points: -1 },
  { label: "未交作業", points: -1 },
  { label: "秩序不佳", points: -1 },
  { label: "與同學衝突", points: -2 },
];

const ui = { selected: new Set(), period: "week", tab: "board", logStudent: "" };

export function presets() {
  const s = data.settings.find((x) => x.id === "behaviorPresets");
  return s?.items?.length ? s.items : DEFAULT_PRESETS;
}

function periodStart() {
  const t = today();
  if (ui.period === "today") return t;
  if (ui.period === "week") { const d = new Date(); return addDays(t, -((d.getDay() + 6) % 7)); } // 週一開始
  if (ui.period === "month") return t.slice(0, 8) + "01";
  return "";
}

export function totals(from = periodStart()) {
  const map = {};
  for (const r of data.behaviors) {
    if (from && r.date < from) continue;
    const m = (map[r.studentId] ||= { pos: 0, neg: 0 });
    if (r.points >= 0) m.pos += r.points; else m.neg += r.points;
  }
  return map;
}

function give(ids, preset, note = "") {
  const date = today();
  putMany("behaviors", ids.map((studentId) => ({ studentId, date, label: preset.label, points: Number(preset.points), note })));
  toast(`${ids.length > 1 ? ids.length + " 位學生" : studentLabel(ids[0])}：${preset.label} ${preset.points > 0 ? "+" : ""}${preset.points}`);
}

function customGive(ids) {
  openForm({
    title: `自訂紀錄（${ids.length} 位學生）`,
    fields: [
      { name: "label", label: "行為", required: true, list: presets().map((p) => p.label) },
      { name: "points", label: "點數（正數加分、負數扣分）", type: "number", value: 1, required: true },
      { name: "note", label: "備註", type: "textarea", rows: 2 },
    ],
    onSubmit: (v) => { give(ids, v, v.note); ui.selected.clear(); },
  });
}

function editPresets(rerender) {
  const text = presets().map((p) => `${p.label} ${p.points > 0 ? "+" : ""}${p.points}`).join("\n");
  openForm({
    title: "設定常用行為按鈕",
    fields: [{ name: "text", label: "每行一個：行為名稱 點數（例如「上課專心 +1」、「未交作業 -1」）", type: "textarea", rows: 12, value: text, required: true }],
    onSubmit: (v) => {
      const items = v.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
        const m = l.match(/^(.+?)\s*([+-]?\d+)$/);
        return m ? { label: m[1].trim(), points: Number(m[2]) } : { label: l, points: 1 };
      });
      put("settings", { id: "behaviorPresets", items });
      toast("已更新按鈕");
      rerender();
    },
  });
}

function boardHTML() {
  const st = students();
  if (!st.length) return emptyState("請先到「學生」頁面新增學生名單");
  const tot = totals();
  const sel = ui.selected;
  const ps = presets();
  return `
    <div class="board-tools">
      <div class="seg">${[["today", "今天"], ["week", "本週"], ["month", "本月"], ["all", "全部"]].map(([k, v]) => `<button data-period="${k}" class="${ui.period === k ? "on" : ""}">${v}</button>`).join("")}</div>
      <span class="spacer"></span>
      <button class="btn small ghost" data-act="all">${sel.size === st.length ? "取消全選" : "全選"}</button>
    </div>
    <div class="board">${st.map((s) => {
      const t = tot[s.id] || { pos: 0, neg: 0 };
      const net = t.pos + t.neg;
      return `<button class="stu ${sel.has(s.id) ? "sel" : ""}" data-sid="${esc(s.id)}">
        <span class="seat">${esc(s.seat)}</span>
        <span class="name">${esc(s.name)}</span>
        <span class="score ${net > 0 ? "pos" : net < 0 ? "neg" : ""}">${net > 0 ? "+" : ""}${net}</span>
        <span class="split"><span class="pos">+${t.pos}</span> <span class="neg">${t.neg}</span></span>
      </button>`;
    }).join("")}</div>
    <div class="action-bar ${sel.size ? "show" : ""}">
      <div class="ab-head"><b>已選 ${sel.size} 位</b><button class="btn small ghost" data-act="clear">取消</button></div>
      <div class="presets">
        ${ps.map((p, i) => `<button class="preset ${p.points >= 0 ? "pos" : "neg"}" data-preset="${i}">${esc(p.label)} <b>${p.points > 0 ? "+" : ""}${p.points}</b></button>`).join("")}
        <button class="preset" data-act="custom">✏️ 自訂</button>
      </div>
    </div>`;
}

function logHTML() {
  const st = students();
  const list = [...data.behaviors]
    .filter((r) => !ui.logStudent || r.studentId === ui.logStudent)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .slice(0, 300);
  return `
    <div class="filters">
      <select data-f="logStudent"><option value="">全部學生</option>${st.map((s) => `<option value="${esc(s.id)}"${ui.logStudent === s.id ? " selected" : ""}>${esc(s.seat)} ${esc(s.name)}</option>`).join("")}</select>
    </div>
    ${list.length ? `<div class="card"><table class="table">
      <thead><tr><th>日期</th><th>學生</th><th>行為</th><th>點數</th><th>備註</th><th></th></tr></thead>
      <tbody>${list.map((r) => `<tr>
        <td>${fmtDate(r.date)}</td><td>${esc(studentLabel(r.studentId))}</td><td>${esc(r.label)}</td>
        <td class="${r.points >= 0 ? "pos" : "neg"}"><b>${r.points > 0 ? "+" : ""}${r.points}</b></td>
        <td class="muted clip">${esc(r.note)}</td>
        <td><button class="btn small ghost" data-del="${esc(r.id)}" aria-label="刪除">刪除</button></td></tr>`).join("")}
      </tbody></table></div>` : emptyState("還沒有行為紀錄")}`;
}

function summaryHTML() {
  const st = students();
  const month = totals(today().slice(0, 8) + "01");
  const all = totals("");
  const counts = {};
  for (const r of data.behaviors) {
    const c = (counts[r.studentId] ||= {});
    c[r.label] = (c[r.label] || 0) + 1;
  }
  const top = (id) => Object.entries(counts[id] || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc(k)}×${v}`).join("、");
  return st.length ? `<div class="card"><table class="table">
    <thead><tr><th>學生</th><th>本月</th><th>累計加分</th><th>累計扣分</th><th>累計淨分</th><th>最常見行為</th></tr></thead>
    <tbody>${st.map((s) => {
      const m = month[s.id] || { pos: 0, neg: 0 };
      const a = all[s.id] || { pos: 0, neg: 0 };
      return `<tr><td>${esc(s.seat)} ${esc(s.name)}</td><td>${m.pos + m.neg}</td><td class="pos">+${a.pos}</td><td class="neg">${a.neg}</td><td><b>${a.pos + a.neg}</b></td><td class="muted">${top(s.id)}</td></tr>`;
    }).join("")}</tbody></table></div>` : emptyState("請先新增學生名單");
}

export const view = {
  id: "behavior",
  title: "行為",
  icon: "⭐",
  render(root) {
    const rerender = () => view.render(root);
    root.innerHTML = `
      <div class="page-head">
        <h2>行為管理</h2>
        <div class="actions"><button class="btn ghost" data-act="presets">⚙️ 設定按鈕</button></div>
      </div>
      <div class="tabs">${[["board", "點名加分"], ["log", "紀錄明細"], ["summary", "統計"]].map(([k, v]) => `<button data-tab="${k}" class="${ui.tab === k ? "on" : ""}">${v}</button>`).join("")}</div>
      ${ui.tab === "board" ? `<p class="hint">點選學生（可多選），再按下方的行為按鈕記錄。</p>` + boardHTML() : ui.tab === "log" ? logHTML() : summaryHTML()}`;
    root.querySelector("[data-act=presets]").onclick = () => editPresets(rerender);
    root.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { ui.tab = b.dataset.tab; rerender(); }));
    root.querySelectorAll("[data-period]").forEach((b) => (b.onclick = () => { ui.period = b.dataset.period; rerender(); }));
    root.querySelectorAll("[data-sid]").forEach((b) => (b.onclick = () => {
      const id = b.dataset.sid;
      ui.selected.has(id) ? ui.selected.delete(id) : ui.selected.add(id);
      rerender();
    }));
    const all = root.querySelector("[data-act=all]");
    if (all) all.onclick = () => {
      const st = students();
      if (ui.selected.size === st.length) ui.selected.clear(); else st.forEach((s) => ui.selected.add(s.id));
      rerender();
    };
    const clear = root.querySelector("[data-act=clear]");
    if (clear) clear.onclick = () => { ui.selected.clear(); rerender(); };
    root.querySelectorAll("[data-preset]").forEach((b) => (b.onclick = () => {
      give([...ui.selected], presets()[Number(b.dataset.preset)]);
      ui.selected.clear();
      rerender();
    }));
    const custom = root.querySelector("[data-act=custom]");
    if (custom) custom.onclick = () => customGive([...ui.selected]);
    root.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { if (confirm("刪除這筆紀錄？")) remove("behaviors", b.dataset.del); }));
    root.querySelectorAll("select[data-f]").forEach((el) => (el.onchange = () => { ui[el.dataset.f] = el.value; rerender(); }));
  },
};

