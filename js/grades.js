import { data, put, putMany, remove, uid } from "./store.js";
import { esc, toast, emptyState, today, fmtDate, openForm } from "./ui.js";
import { students, studentLabel } from "./students.js";

// 資料結構
// subjects:    { id, name, order, components: [{ id, name, weight }] }   weight 為百分比
// assessments: { id, term, subjectId, componentId, title, date, max, scores: { studentId: number } }

const DEFAULT_COMPONENTS = [
  ["平時測驗", 30], ["作業", 10], ["期中評量", 30], ["期末評量", 30],
];
const DEFAULT_SUBJECTS = ["國語", "數學", "英語", "自然", "社會"];

// 學期：8 月到隔年 1 月是上學期，2 到 7 月是下學期（民國年）
export function currentTerm(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1;
  if (m >= 8) return `${y - 1911}上`;
  if (m === 1) return `${y - 1912}上`;
  return `${y - 1912}下`;
}

const ui = { tab: "summary", term: currentTerm(), subjectId: "", assessmentId: "", detail: "" };

export const subjects = () => [...data.subjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
const subjectById = (id) => data.subjects.find((s) => s.id === id);
const termAssessments = () => data.assessments.filter((a) => (a.term || currentTerm()) === ui.term);

function terms() {
  const set = new Set([currentTerm(), ui.term, ...data.assessments.map((a) => a.term).filter(Boolean)]);
  return [...set].sort().reverse();
}

const fmt = (n) => (n == null || Number.isNaN(n) ? "–" : (Math.round(n * 10) / 10).toString());

// 計算某科某生的成績
export function subjectScore(subject, studentId, list = termAssessments()) {
  const parts = [];
  for (const c of subject.components || []) {
    const vals = list
      .filter((a) => a.subjectId === subject.id && a.componentId === c.id)
      .map((a) => {
        const v = a.scores?.[studentId];
        return v === undefined || v === null || v === "" ? null : (Number(v) / (Number(a.max) || 100)) * 100;
      })
      .filter((v) => v !== null && !Number.isNaN(v));
    parts.push({ c, avg: vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null, n: vals.length });
  }
  const used = parts.filter((p) => p.avg !== null && Number(p.c.weight) > 0);
  const w = used.reduce((x, p) => x + Number(p.c.weight), 0);
  const total = w ? used.reduce((x, p) => x + p.avg * Number(p.c.weight), 0) / w : null;
  return { parts, total, partial: used.length > 0 && used.length < parts.filter((p) => Number(p.c.weight) > 0).length };
}

function ensureDefaults() {
  if (data.subjects.length) return;
  putMany("subjects", DEFAULT_SUBJECTS.map((name, i) => ({
    name, order: i, components: DEFAULT_COMPONENTS.map(([n, w]) => ({ id: uid(), name: n, weight: w })),
  })));
  toast("已建立預設科目，可以到「科目設定」修改");
}

// ---------- 科目設定 ----------
function editSubject(s = {}) {
  const comps = (s.components?.length ? s.components : DEFAULT_COMPONENTS.map(([name, weight]) => ({ id: uid(), name, weight }))).map((c) => ({ ...c }));
  const rowsHTML = () => comps.map((c, i) => `
    <div class="comp-row" data-i="${i}">
      <input class="cn" value="${esc(c.name)}" placeholder="項目名稱，例如：作業" aria-label="項目名稱">
      <div class="cw"><input class="cwv" type="number" inputmode="decimal" min="0" max="100" value="${esc(c.weight)}" aria-label="占比"><span>%</span></div>
      <button type="button" class="icon-btn small-x" data-rm="${i}" aria-label="刪除這個項目">✕</button>
    </div>`).join("");
  const { form } = openForm({
    title: s.id ? `編輯科目：${s.name}` : "新增科目",
    fields: [{ name: "name", label: "科目名稱", required: true, value: s.name, placeholder: "例如：國語" }],
    extraHTML: `<div class="field"><label>成績項目與占比</label>
      <div class="comps"></div>
      <div class="comp-foot"><button type="button" class="btn small ghost" data-addc>＋ 新增項目</button><span class="wsum"></span></div>
      <p class="hint">占比合計需為 100%。某項目還沒有成績時，會用其他項目的占比重新換算。</p></div>`,
    onSubmit: (v) => {
      sync();
      const list = comps.filter((c) => c.name.trim());
      if (!list.length) { alert("請至少設定一個成績項目"); return false; }
      const sum = list.reduce((x, c) => x + Number(c.weight || 0), 0);
      if (Math.abs(sum - 100) > 0.01) { alert(`占比合計是 ${sum}%，請調整成 100%`); return false; }
      put("subjects", { ...s, name: v.name, order: s.order ?? data.subjects.length, components: list.map((c) => ({ id: c.id, name: c.name.trim(), weight: Number(c.weight) })) });
      toast("已儲存科目");
    },
    onDelete: s.id ? () => {
      const n = data.assessments.filter((a) => a.subjectId === s.id).length;
      if (n && !confirm(`這個科目有 ${n} 筆成績，會一起刪除。確定嗎？`)) return;
      data.assessments.filter((a) => a.subjectId === s.id).forEach((a) => remove("assessments", a.id));
      remove("subjects", s.id);
    } : null,
  });
  const box = form.querySelector(".comps");
  const sumEl = form.querySelector(".wsum");
  function sync() {
    box.querySelectorAll(".comp-row").forEach((r) => {
      const c = comps[Number(r.dataset.i)];
      c.name = r.querySelector(".cn").value;
      c.weight = r.querySelector(".cwv").value;
    });
  }
  function showSum() {
    sync();
    const sum = comps.filter((c) => c.name.trim()).reduce((x, c) => x + Number(c.weight || 0), 0);
    sumEl.textContent = `合計 ${fmt(sum)}%`;
    sumEl.className = "wsum " + (Math.abs(sum - 100) < 0.01 ? "ok" : "bad");
  }
  function draw() {
    box.innerHTML = rowsHTML();
    box.querySelectorAll("input").forEach((el) => (el.oninput = showSum));
    box.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { sync(); comps.splice(Number(b.dataset.rm), 1); draw(); }));
    showSum();
  }
  form.querySelector("[data-addc]").onclick = () => { sync(); comps.push({ id: uid(), name: "", weight: 0 }); draw(); box.querySelector(".comp-row:last-child .cn").focus(); };
  draw();
}

function moveSubject(id, dir) {
  const list = subjects();
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  putMany("subjects", list.map((s, k) => ({ ...s, order: k })));
}

function settingsHTML() {
  const list = subjects();
  return `
    <div class="board-tools"><p class="hint" style="margin:0">科目和占比是全學期共用的設定。</p><span class="spacer"></span><button class="btn primary" data-act="addsub">＋ 新增科目</button></div>
    ${list.length ? `<div class="subject-list">${list.map((s, i) => {
      const sum = (s.components || []).reduce((x, c) => x + Number(c.weight || 0), 0);
      return `<div class="card subject-card">
        <div class="panel-head"><h3>${esc(s.name)}</h3>
          <div class="actions">
            <button class="icon-btn" data-move="${esc(s.id)}" data-dir="-1" aria-label="往上移"${i === 0 ? " disabled" : ""}>↑</button>
            <button class="icon-btn" data-move="${esc(s.id)}" data-dir="1" aria-label="往下移"${i === list.length - 1 ? " disabled" : ""}>↓</button>
            <button class="btn small ghost" data-editsub="${esc(s.id)}">編輯</button>
          </div></div>
        <div class="wline">${(s.components || []).filter((c) => Number(c.weight) > 0).map((c, k) => `<span class="wseg c${k % 4}" style="flex:${Number(c.weight)}"></span>`).join("")}</div>
        <ul class="wlist">${(s.components || []).map((c, k) => `<li class="${Number(c.weight) > 0 ? "" : "zero"}"><i class="c${(s.components || []).filter((x) => Number(x.weight) > 0).indexOf(c) % 4}"></i>${esc(c.name)}<b>${fmt(Number(c.weight))}%</b></li>`).join("")}</ul>
        ${Math.abs(sum - 100) > 0.01 ? `<p class="danger-text small">占比合計 ${fmt(sum)}%，請調整成 100%</p>` : ""}
      </div>`;
    }).join("")}</div>` : emptyState("還沒有科目", `<button class="btn primary" data-act="defaults">建立預設科目（國語、數學、英語、自然、社會）</button>`)}`;
}

// ---------- 登記成績 ----------
function editAssessment(a = {}) {
  const sub = subjectById(a.subjectId || ui.subjectId);
  if (!sub) return;
  openForm({
    title: a.id ? "編輯評量" : `新增評量：${sub.name}`,
    fields: [
      { name: "componentId", label: "成績項目", type: "select", options: (sub.components || []).map((c) => [c.id, `${c.name}（${fmt(Number(c.weight))}%）`]), value: a.componentId },
      { name: "title", label: "名稱", required: true, value: a.title, placeholder: "例如：第三課小考" },
      { name: "date", label: "日期", type: "date", value: a.date || today() },
      { name: "max", label: "滿分", type: "number", value: a.max ?? 100, required: true },
    ],
    onSubmit: (v) => {
      if (!(v.max > 0)) { alert("滿分要大於 0"); return false; }
      const id = a.id || uid();
      ui.assessmentId = id;
      put("assessments", { ...a, ...v, id, subjectId: sub.id, term: a.term || ui.term, scores: a.scores || {} });
      toast(a.id ? "已儲存" : "已新增，請輸入成績");
    },
    onDelete: a.id ? () => { remove("assessments", a.id); ui.assessmentId = ""; } : null,
  });
}

function entryHTML() {
  const subs = subjects();
  if (!subs.length) return emptyState("請先到「科目設定」新增科目", `<button class="btn primary" data-tab="settings">前往科目設定</button>`);
  if (!subjectById(ui.subjectId)) ui.subjectId = subs[0].id;
  const sub = subjectById(ui.subjectId);
  const list = termAssessments().filter((a) => a.subjectId === sub.id)
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);
  const comp = (id) => sub.components?.find((c) => c.id === id);
  const cur = list.find((a) => a.id === ui.assessmentId);
  const st = students();
  return `
    <div class="chips-row">${subs.map((s) => `<button class="pill ${s.id === sub.id ? "on" : ""}" data-sub="${esc(s.id)}">${esc(s.name)}</button>`).join("")}</div>
    <div class="entry-layout">
      <div class="card">
        <div class="panel-head"><h3>${esc(sub.name)}的評量</h3><button class="btn small primary" data-act="addas">＋ 新增評量</button></div>
        ${list.length ? `<ul class="as-list">${list.map((a) => {
          const filled = st.filter((s) => a.scores?.[s.id] !== undefined && a.scores[s.id] !== "").length;
          return `<li class="${a.id === ui.assessmentId ? "on" : ""}" data-as="${esc(a.id)}">
            <div><b>${esc(a.title)}</b><div class="muted small">${fmtDate(a.date)}・${esc(comp(a.componentId)?.name || "（項目已刪除）")}・滿分 ${esc(a.max)}</div></div>
            <span class="tag ${filled === st.length ? "" : "warn"}">${filled}/${st.length}</span></li>`;
        }).join("")}</ul>` : '<p class="muted">這學期還沒有評量。按「新增評量」開始登記，例如一次小考或一份作業。</p>'}
      </div>
      <div class="card score-entry">
        ${cur ? `
          <div class="panel-head"><div><h3>${esc(cur.title)}</h3><p class="muted small" style="margin:0">${fmtDate(cur.date)}・${esc(comp(cur.componentId)?.name || "")}・滿分 ${esc(cur.max)}</p></div>
            <button class="btn small ghost" data-editas="${esc(cur.id)}">編輯</button></div>
          <p class="hint">輸入分數後按 Enter 會跳到下一位，離開欄位就會自動儲存。空白代表還沒有成績（不列入計算）。</p>
          ${st.length ? `<div class="score-grid">${st.map((s) => `<label class="score-row"><span>${esc(s.seat)} ${esc(s.name)}</span>
            <input type="number" inputmode="decimal" min="0" max="${esc(cur.max)}" step="any" data-live-input data-score="${esc(s.id)}" value="${esc(cur.scores?.[s.id] ?? "")}"></label>`).join("")}</div>` : emptyState("請先新增學生名單")}
          ${st.length ? `<div class="score-stats">${scoreStats(cur, st)}</div>` : ""}`
          : '<p class="muted">從左邊選一個評量來輸入成績。</p>'}
      </div>
    </div>`;
}

function scoreStats(a, st) {
  const vals = st.map((s) => a.scores?.[s.id]).filter((v) => v !== undefined && v !== "" && v !== null).map(Number);
  if (!vals.length) return "";
  const avg = vals.reduce((x, y) => x + y, 0) / vals.length;
  return `平均 <b>${fmt(avg)}</b>　最高 <b>${fmt(Math.max(...vals))}</b>　最低 <b>${fmt(Math.min(...vals))}</b>　已輸入 ${vals.length} 人`;
}

function saveScore(input) {
  const a = data.assessments.find((x) => x.id === ui.assessmentId);
  if (!a) return;
  const id = input.dataset.score;
  const raw = input.value.trim();
  const scores = { ...(a.scores || {}) };
  if (raw === "") delete scores[id];
  else {
    const n = Number(raw);
    if (Number.isNaN(n) || n < 0) { toast("分數格式不正確"); return; }
    if (n > Number(a.max)) toast(`注意：超過滿分 ${a.max}`);
    scores[id] = n;
  }
  if (JSON.stringify(scores) === JSON.stringify(a.scores || {})) return;
  put("assessments", { ...a, scores });
}

// ---------- 成績總表 ----------
function summaryHTML() {
  const subs = subjects();
  const st = students();
  if (!subs.length) return emptyState("還沒有科目", `<button class="btn primary" data-act="defaults">建立預設科目（國語、數學、英語、自然、社會）</button>`);
  if (!st.length) return emptyState("請先新增學生名單");
  const list = termAssessments();
  const rows = st.map((s) => {
    const per = subs.map((sub) => subjectScore(sub, s.id, list));
    const got = per.filter((p) => p.total !== null);
    const avg = got.length ? got.reduce((x, p) => x + p.total, 0) / got.length : null;
    return { s, per, avg };
  });
  const ranked = rows.filter((r) => r.avg !== null).sort((a, b) => b.avg - a.avg);
  const rankOf = (r) => (r.avg === null ? "" : ranked.findIndex((x) => x.avg === r.avg) + 1);
  const colAvg = subs.map((_, i) => {
    const v = rows.map((r) => r.per[i].total).filter((x) => x !== null);
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
  });
  const cls = (v) => (v === null ? "muted" : v < 60 ? "neg" : "");
  return `
    <p class="hint">依各科設定的占比自動計算（每次評量先換算成 100 分）。標示「*」的成績還有項目沒有分數，會用已有的項目換算。點學生可以看明細。</p>
    <div class="card table-card"><table class="table grade-table">
      <thead><tr><th>學生</th>${subs.map((s) => `<th>${esc(s.name)}</th>`).join("")}<th>平均</th><th>名次</th></tr></thead>
      <tbody>${rows.map((r) => `<tr data-detail="${esc(r.s.id)}" class="${ui.detail === r.s.id ? "on" : ""}">
        <td class="nowrap">${esc(r.s.seat)} ${esc(r.s.name)}</td>
        ${r.per.map((p) => `<td class="${cls(p.total)}">${fmt(p.total)}${p.partial ? "<sup>*</sup>" : ""}</td>`).join("")}
        <td><b>${fmt(r.avg)}</b></td><td>${rankOf(r)}</td></tr>`).join("")}
      </tbody>
      <tfoot><tr><td>班級平均</td>${colAvg.map((v) => `<td>${fmt(v)}</td>`).join("")}<td></td><td></td></tr></tfoot>
    </table></div>
    ${ui.detail ? detailHTML(ui.detail, subs, list) : ""}`;
}

function detailHTML(sid, subs, list) {
  return `<div class="card"><div class="panel-head"><h3>${esc(studentLabel(sid))} 的成績明細</h3><button class="btn small ghost" data-act="closedetail">關閉</button></div>
    <div class="detail-grid">${subs.map((sub) => {
      const r = subjectScore(sub, sid, list);
      return `<div class="detail-sub"><div class="ds-head"><b>${esc(sub.name)}</b><span class="ds-total">${fmt(r.total)}</span></div>
        ${r.parts.map((p) => `<div class="ds-row"><span>${esc(p.c.name)} <span class="muted">${fmt(Number(p.c.weight))}%</span></span><span>${p.avg === null ? '<span class="muted">尚無</span>' : fmt(p.avg) + `<span class="muted small">（${p.n} 次）</span>`}</span></div>`).join("")}</div>`;
    }).join("")}</div></div>`;
}

export const view = {
  id: "grades",
  title: "成績",
  icon: "📝",
  render(root) {
    const rerender = () => view.render(root);
    const ts = terms();
    root.innerHTML = `
      <div class="page-head"><h2>成績</h2>
        <div class="actions"><select data-act="term" aria-label="學期">${ts.map((t) => `<option${t === ui.term ? " selected" : ""}>${esc(t)}</option>`).join("")}<option value="__new">＋ 新增學期…</option></select></div>
      </div>
      <div class="tabs">${[["summary", "成績總表"], ["entry", "登記成績"], ["settings", "科目設定"]].map(([k, v]) => `<button data-tab="${k}" class="${ui.tab === k ? "on" : ""}">${v}</button>`).join("")}</div>
      ${ui.tab === "summary" ? summaryHTML() : ui.tab === "entry" ? entryHTML() : settingsHTML()}`;

    root.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { ui.tab = b.dataset.tab; rerender(); }));
    const term = root.querySelector("[data-act=term]");
    term.onchange = () => {
      if (term.value === "__new") {
        const t = prompt("學期名稱（例如：115下）", "");
        if (t && t.trim()) ui.term = t.trim();
      } else ui.term = term.value;
      ui.assessmentId = ""; ui.detail = "";
      rerender();
    };
    root.querySelectorAll("[data-act=defaults]").forEach((b) => (b.onclick = ensureDefaults));
    const addsub = root.querySelector("[data-act=addsub]");
    if (addsub) addsub.onclick = () => editSubject();
    root.querySelectorAll("[data-editsub]").forEach((b) => (b.onclick = () => editSubject(subjectById(b.dataset.editsub))));
    root.querySelectorAll("[data-move]").forEach((b) => (b.onclick = () => moveSubject(b.dataset.move, Number(b.dataset.dir))));
    root.querySelectorAll("[data-sub]").forEach((b) => (b.onclick = () => { ui.subjectId = b.dataset.sub; ui.assessmentId = ""; rerender(); }));
    const addas = root.querySelector("[data-act=addas]");
    if (addas) addas.onclick = () => editAssessment();
    root.querySelectorAll("[data-as]").forEach((li) => (li.onclick = () => {
      ui.assessmentId = li.dataset.as; rerender();
      if (window.matchMedia("(max-width: 899px)").matches) root.querySelector(".score-entry")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    root.querySelectorAll("[data-editas]").forEach((b) => (b.onclick = () => editAssessment(data.assessments.find((a) => a.id === b.dataset.editas))));
    const inputs = [...root.querySelectorAll("[data-score]")];
    inputs.forEach((inp, i) => {
      inp.onchange = () => saveScore(inp);
      inp.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); saveScore(inp); const n = inputs[i + 1]; if (n) { n.focus(); n.select(); } else inp.blur(); }
      };
    });
    root.querySelectorAll("[data-detail]").forEach((tr) => (tr.onclick = () => { ui.detail = ui.detail === tr.dataset.detail ? "" : tr.dataset.detail; rerender(); }));
    const cd = root.querySelector("[data-act=closedetail]");
    if (cd) cd.onclick = () => { ui.detail = ""; rerender(); };
  },
};
