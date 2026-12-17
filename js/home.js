import { data } from "./store.js";
import { esc, today, fmtDate, addDays } from "./ui.js";
import { students, studentLabel } from "./students.js";
import { todoRow, bindTodoRows, editTodo } from "./todos.js";
import { editCounseling } from "./counseling.js";
import { totals } from "./behavior.js";
import { dayDoc, dayRecords } from "./attendance.js";

export const view = {
  id: "home",
  title: "首頁",
  icon: "🏠",
  render(root, go) {
    const t = today();
    const week = addDays(t, 7);
    const open = data.todos.filter((x) => !x.done);
    const overdue = open.filter((x) => x.date && x.date < t);
    const todayList = open.filter((x) => x.date === t);
    const upcoming = open.filter((x) => x.date && x.date > t && x.date <= week).sort((a, b) => a.date.localeCompare(b.date));
    const follow = data.counseling
      .filter((r) => r.status !== "已結案" && r.followUp && r.followUp <= week)
      .sort((a, b) => a.followUp.localeCompare(b.followUp));
    const tot = totals(t);
    const todayBeh = data.behaviors.filter((r) => r.date === t);
    const st = students();
    const d = new Date();
    const att = dayDoc(t);
    const attRec = Object.entries(dayRecords(t)).filter(([id]) => st.some((s) => s.id === id));
    root.innerHTML = `
      <div class="page-head">
        <h2>${d.getMonth() + 1} 月 ${d.getDate()} 日 星期${"日一二三四五六"[d.getDay()]}</h2>
        <div class="actions"><button class="btn primary" data-act="todo">＋ 代辦</button><button class="btn ghost" data-act="coun">＋ 輔導紀錄</button></div>
      </div>
      ${!st.length ? `<div class="card welcome"><h3>👋 歡迎使用</h3><p>第一步：到「學生」頁面貼上全班名單，之後輔導紀錄和行為管理就能選學生了。</p><button class="btn primary" data-go="students">前往學生名單</button></div>` : ""}
      <div class="stats">
        <button class="stat ${st.length && !att?.taken ? "alert" : ""}" data-go="attendance"><b>${att?.taken ? attRec.length : "—"}</b><span>${att?.taken ? "今日請假／缺席" : "今天還沒點名"}</span></button>
        <button class="stat" data-go="todos"><b>${todayList.length}</b><span>今日代辦</span></button>
        <button class="stat ${overdue.length ? "alert" : ""}" data-go="todos"><b>${overdue.length}</b><span>過期未完成</span></button>
        <button class="stat" data-go="counseling"><b>${data.counseling.filter((r) => r.status !== "已結案").length}</b><span>輔導追蹤中</span></button>
        <button class="stat" data-go="behavior"><b>${todayBeh.length}</b><span>今日行為紀錄</span></button>
      </div>
      <div class="grid2">
        <div class="card">
          <h3>今天要做</h3>
          ${overdue.length || todayList.length ? `<ul class="todo-list">${[...overdue, ...todayList].map(todoRow).join("")}</ul>` : '<p class="muted">今天沒有代辦事項 🎉</p>'}
          ${upcoming.length ? `<h4>未來 7 天</h4><ul class="todo-list">${upcoming.map(todoRow).join("")}</ul>` : ""}
        </div>
        <div class="card">
          <h3>今日出缺席</h3>
          ${attRec.length ? `<ul class="beh-today">${attRec.map(([id, r]) => `<li>${esc(studentLabel(id))} <b>${esc(r.status)}</b></li>`).join("")}</ul>` : `<p class="muted">${att?.taken ? "全班到齊 👍" : "還沒點名"}</p>`}
          <h3>輔導追蹤提醒</h3>
          ${follow.length ? `<ul class="follow-list">${follow.map((r) => `<li data-cid="${esc(r.id)}">
            <span class="${r.followUp < t ? "danger-text" : r.followUp === t ? "warn-text" : "muted"}">${fmtDate(r.followUp)}</span>
            ${esc((r.studentIds || []).map(studentLabel).join("、"))} <span class="tag">${esc(r.category || "輔導")}</span></li>`).join("")}</ul>`
            : '<p class="muted">一週內沒有需要追蹤的個案</p>'}
          <h3>今日行為</h3>
          ${todayBeh.length ? `<ul class="beh-today">${st.filter((s) => tot[s.id]).map((s) => {
            const x = tot[s.id]; return `<li>${esc(s.seat)} ${esc(s.name)} <span class="pos">+${x.pos}</span> <span class="neg">${x.neg}</span></li>`;
          }).join("")}</ul>` : '<p class="muted">今天還沒有紀錄</p>'}
        </div>
      </div>`;
    root.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
    root.querySelector("[data-act=todo]").onclick = () => editTodo({ date: t });
    root.querySelector("[data-act=coun]").onclick = () => editCounseling();
    root.querySelectorAll("[data-cid]").forEach((li) => (li.onclick = () => editCounseling(data.counseling.find((r) => r.id === li.dataset.cid))));
    bindTodoRows(root);
  },
};
