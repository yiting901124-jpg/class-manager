import { data, put, putMany } from "./store.js";
import { esc, openForm, toast, emptyState } from "./ui.js";

export const students = () =>
  [...data.students].filter((s) => !s.archived).sort((a, b) => (Number(a.seat) || 999) - (Number(b.seat) || 999));
export const studentById = (id) => data.students.find((s) => s.id === id);
export const studentLabel = (id) => {
  const s = studentById(id);
  return s ? `${s.seat} ${s.name}` : "（已刪除的學生）";
};

function editStudent(s = {}) {
  openForm({
    title: s.id ? "編輯學生" : "新增學生",
    fields: [
      { name: "seat", label: "座號", type: "number", required: true, value: s.seat ?? nextSeat() },
      { name: "name", label: "姓名", required: true, value: s.name },
      { name: "gender", label: "性別", type: "select", options: ["", "男", "女"], value: s.gender },
      { name: "note", label: "備註（例如：特殊需求、健康注意事項）", type: "textarea", rows: 3, value: s.note },
    ],
    onSubmit: (v) => { put("students", { ...s, ...v }); toast("已儲存"); },
    onDelete: s.id ? () => { put("students", { ...s, archived: true }); toast("已移除，相關紀錄仍會保留"); } : null,
  });
}

function nextSeat() {
  const max = Math.max(0, ...students().map((s) => Number(s.seat) || 0));
  return max + 1;
}

function bulkAdd() {
  openForm({
    title: "一次貼上全班名單",
    fields: [{
      name: "text", label: "每行一位學生：座號 姓名（也可以只貼姓名，會自動編座號）", type: "textarea", rows: 12, required: true,
      placeholder: "1 王小明\n2 李小華\n3 陳大文",
    }],
    submitText: "加入",
    onSubmit: (v) => {
      let seat = nextSeat();
      const list = v.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
        const m = line.match(/^(\d+)[\s,，、.\t]+(.+)$/);
        if (m) return { seat: Number(m[1]), name: m[2].trim() };
        return { seat: seat++, name: line };
      });
      putMany("students", list);
      toast(`已加入 ${list.length} 位學生`);
    },
  });
}

export const view = {
  id: "students",
  title: "學生",
  icon: "👧",
  render(root) {
    const list = students();
    root.innerHTML = `
      <div class="page-head">
        <h2>學生名單 <span class="muted">共 ${list.length} 人</span></h2>
        <div class="actions">
          <button class="btn ghost" data-act="bulk">貼上全班名單</button>
          <button class="btn primary" data-act="add">＋ 新增學生</button>
        </div>
      </div>
      ${list.length ? `<div class="card"><table class="table">
        <thead><tr><th>座號</th><th>姓名</th><th>性別</th><th>備註</th><th></th></tr></thead>
        <tbody>${list.map((s) => `<tr data-id="${esc(s.id)}">
          <td>${esc(s.seat)}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.gender)}</td>
          <td class="muted clip">${esc(s.note)}</td><td><button class="btn small ghost" data-edit>編輯</button></td></tr>`).join("")}
        </tbody></table></div>`
        : emptyState("還沒有學生名單。可以一次貼上全班名單，或逐一新增。", `<button class="btn primary" data-act="bulk">貼上全班名單</button>`)}
    `;
    root.querySelectorAll("[data-act=add]").forEach((b) => (b.onclick = () => editStudent()));
    root.querySelectorAll("[data-act=bulk]").forEach((b) => (b.onclick = bulkAdd));
    root.querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => editStudent(studentById(tr.dataset.id))));
  },
};

