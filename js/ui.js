import { toolbarHTML, bindTextTools, stopDictation } from "./textTools.js";
// 共用的介面小工具
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd();
export const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
export function fmtDate(s) {
  if (!s) return "";
  const [y, m, d] = s.split("-").map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return `${m}/${d}（${WEEK[w]}）`;
}
export function addDays(s, n) {
  const [y, m, d] = s.split("-").map(Number);
  return ymd(new Date(y, m - 1, d + n));
}

export function toast(msg) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("show"), 10);
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 300); }, 1800);
}

export function confirmBox(msg) {
  return Promise.resolve(window.confirm(msg));
}

// 通用表單對話框
// fields: [{ name, label, type: text|textarea|date|time|select|number|students|checkbox, options, required, value, placeholder }]
export function openForm({ title, fields, submitText = "儲存", onSubmit, onDelete, extraHTML = "" }) {
  const dlg = document.createElement("div");
  dlg.className = "modal-backdrop";
  dlg.innerHTML = `
    <form class="modal" novalidate>
      <header><h3>${esc(title)}</h3><button type="button" class="icon-btn close" aria-label="關閉">✕</button></header>
      <div class="modal-body">
        ${fields.map(fieldHTML).join("")}
        ${extraHTML}
      </div>
      <footer>
        ${onDelete ? `<button type="button" class="btn danger del">刪除</button>` : ""}
        <span class="spacer"></span>
        <button type="button" class="btn ghost close">取消</button>
        <button type="submit" class="btn primary">${esc(submitText)}</button>
      </footer>
    </form>`;
  document.body.appendChild(dlg);
  document.body.classList.add("no-scroll");
  const form = dlg.querySelector("form");
  const close = () => { stopDictation(); dlg.remove(); document.body.classList.remove("no-scroll"); window.dispatchEvent(new Event("modal-closed")); };
  dlg.querySelectorAll(".close").forEach((b) => b.addEventListener("click", close));
  dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) close(); });
  bindTextTools(form);
  const first = form.querySelector("input:not([type=checkbox]),textarea,select");
  if (first && window.matchMedia("(min-width: 800px)").matches) first.focus();

  if (onDelete) {
    dlg.querySelector(".del").addEventListener("click", async () => {
      if (await confirmBox("確定要刪除嗎？刪除後無法復原。")) { await onDelete(); close(); }
    });
  }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const values = {};
    for (const f of fields) {
      if (f.type === "students") {
        values[f.name] = [...form.querySelectorAll(`[name="${f.name}"]:checked`)].map((x) => x.value);
      } else if (f.type === "checkbox") {
        values[f.name] = form.elements[f.name].checked;
      } else if (f.type === "number") {
        values[f.name] = Number(form.elements[f.name].value || 0);
      } else {
        values[f.name] = form.elements[f.name].value.trim();
      }
      const empty = Array.isArray(values[f.name]) ? !values[f.name].length : values[f.name] === "";
      if (f.required && empty) {
        alert(`請填寫「${f.label}」`);
        return;
      }
    }
    const ok = await onSubmit(values, form);
    if (ok !== false) close();
  });
  return { dlg, form, close };
}

function fieldHTML(f) {
  const id = "f_" + f.name;
  const req = f.required ? " required" : "";
  const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ""}</label>`;
  const v = f.value ?? "";
  const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : "";
  switch (f.type) {
    case "textarea":
      return `<div class="field">${label}<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}"${ph}${req}>${esc(v)}</textarea>${f.tools ? toolbarHTML(f.name) : ""}</div>`;
    case "select":
      return `<div class="field">${label}<select id="${id}" name="${f.name}"${req}>
        ${(f.options || []).map((o) => {
          const [val, text] = Array.isArray(o) ? o : [o, o];
          return `<option value="${esc(val)}"${String(val) === String(v) ? " selected" : ""}>${esc(text)}</option>`;
        }).join("")}</select></div>`;
    case "checkbox":
      return `<div class="field check"><label><input type="checkbox" id="${id}" name="${f.name}"${v ? " checked" : ""}> ${esc(f.label)}</label></div>`;
    case "students": {
      const sel = new Set(v || []);
      return `<div class="field">${label}
        <div class="chip-picker">${(f.options || []).map((s) =>
          `<label class="chip"><input type="checkbox" name="${f.name}" value="${esc(s.id)}"${sel.has(s.id) ? " checked" : ""}><span>${esc(s.seat)} ${esc(s.name)}</span></label>`
        ).join("") || '<p class="muted">請先到「學生」頁面新增學生名單</p>'}</div></div>`;
    }
    default:
      return `<div class="field">${label}<input id="${id}" name="${f.name}" type="${f.type || "text"}" value="${esc(v)}"${ph}${req}${f.list ? ` list="${id}_list"` : ""}>
        ${f.list ? `<datalist id="${id}_list">${f.list.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>` : ""}</div>`;
  }
}

export function emptyState(text, btn = "") {
  return `<div class="empty"><p>${esc(text)}</p>${btn}</div>`;
}
