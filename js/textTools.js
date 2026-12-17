// 文字欄位小工具：語音輸入、圖片轉文字
// 語音：使用瀏覽器內建的語音辨識（Chrome 會把聲音送到 Google 辨識，Safari 由 Apple 處理）
// 圖片轉文字：Tesseract.js 在這台裝置上辨識，圖片不會上傳到任何地方
import { esc, toast } from "./ui.js";

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canDictate = Boolean(SR);

export function toolbarHTML(name) {
  return `<div class="text-tools" data-for="${esc(name)}">
    ${canDictate ? `<button type="button" class="tool-btn" data-tool="mic" aria-pressed="false"><span class="ic">🎤</span><span class="lbl">語音輸入</span></button>` : ""}
    <label class="tool-btn" data-tool="ocr"><span class="ic">📷</span><span class="lbl">圖片轉文字</span><input type="file" accept="image/*" hidden></label>
  </div>`;
}

// 在游標位置插入文字
function insertAtCursor(ta, text) {
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;
  const before = ta.value.slice(0, start);
  const after = ta.value.slice(end);
  ta.value = before + text + after;
  const pos = start + text.length;
  ta.setSelectionRange(pos, pos);
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

let active = null; // 正在進行的語音辨識

export function stopDictation() {
  if (active) { active.stop(); active = null; }
}

export function bindTextTools(root) {
  root.querySelectorAll(".text-tools").forEach((bar) => {
    const ta = root.querySelector(`[name="${bar.dataset.for}"]`);
    const mic = bar.querySelector("[data-tool=mic]");
    if (mic) mic.onclick = () => toggleMic(mic, ta);
    const file = bar.querySelector("[data-tool=ocr] input");
    file.onchange = () => { const f = file.files[0]; file.value = ""; if (f) runOcr(f, ta); };
  });
}

function toggleMic(btn, ta) {
  if (active && active.btn === btn) { stopDictation(); return; }
  stopDictation();
  const rec = new SR();
  rec.lang = "zh-TW";
  rec.continuous = true;
  rec.interimResults = true;
  const preview = document.createElement("div");
  preview.className = "dictation-preview";
  ta.insertAdjacentElement("afterend", preview);
  const setOn = (on) => {
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on);
    btn.querySelector(".lbl").textContent = on ? "停止" : "語音輸入";
  };
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) insertAtCursor(ta, r[0].transcript);
      else interim += r[0].transcript;
    }
    preview.textContent = interim ? "🎙 " + interim : "🎙 請說話…";
  };
  rec.onerror = (e) => {
    const msg = {
      "not-allowed": "請允許瀏覽器使用麥克風",
      "service-not-allowed": "這個瀏覽器不允許語音辨識，可以改用手機鍵盤上的麥克風",
      "no-speech": "沒有聽到聲音",
      network: "語音辨識需要網路連線",
    }[e.error] || "語音辨識發生問題：" + e.error;
    toast(msg);
  };
  rec.onend = () => { setOn(false); preview.remove(); if (active?.rec === rec) active = null; };
  rec.start();
  ta.focus();
  preview.textContent = "🎙 請說話…";
  setOn(true);
  active = { rec, btn, stop: () => rec.stop() };
}

// ---------- 圖片轉文字 ----------
let workerPromise = null;
const base = new URL("./vendor/tesseract/", import.meta.url).href;

function loadScript(src) {
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => fail(new Error("無法載入文字辨識程式，請檢查網路"));
    document.head.appendChild(s);
  });
}

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = (async () => {
      if (!window.Tesseract) await loadScript(base + "tesseract.min.js");
      return window.Tesseract.createWorker("chi_tra", 1, {
        workerPath: base + "worker.min.js",
        corePath: base + "core",
        langPath: base + "lang",
        workerBlobURL: false,
        logger: (m) => onProgress?.(m),
      });
    })().catch((e) => { workerPromise = null; throw e; });
  }
  return workerPromise;
}

// 手機照片很大，先縮小再辨識比較快
async function prepareImage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bmp) return file;
  const max = 2200;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

// 中文字之間的空白是辨識產生的，去掉比較好讀
function cleanText(t) {
  return t
    .replace(/([\u3000-\u9fff\uff00-\uffef])[ \t]+(?=[\u3000-\u9fff\uff00-\uffef])/g, "$1")
    .replace(/([\u3000-\u9fff])[ \t]*,[ \t]*/g, "$1，")
    .replace(/[ \t]+([，。、！？：；）」])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function runOcr(file, ta) {
  stopDictation();
  const url = URL.createObjectURL(file);
  const box = document.createElement("div");
  box.className = "modal-backdrop ocr-backdrop";
  box.innerHTML = `
    <div class="modal ocr">
      <header><h3>圖片轉文字</h3><button type="button" class="icon-btn" data-x aria-label="關閉">✕</button></header>
      <div class="modal-body">
        <img class="ocr-img" src="${url}" alt="要辨識的圖片">
        <div class="ocr-status"><div class="bar"><span></span></div><p class="muted">準備中…（第一次使用要下載辨識資料，約 15 MB）</p></div>
        <div class="field" hidden><label for="ocr_text">辨識結果（可以先修改再使用）</label><textarea id="ocr_text" rows="8"></textarea></div>
        <p class="hint">🔒 圖片只在這台裝置上辨識，不會上傳。印刷字效果最好，手寫字可能需要修改。</p>
      </div>
      <footer>
        <button type="button" class="btn ghost" data-dl disabled>下載文字檔</button>
        <span class="spacer"></span>
        <button type="button" class="btn primary" data-insert disabled>插入到欄位</button>
      </footer>
    </div>`;
  document.body.appendChild(box);
  let closed = false;
  const close = () => { closed = true; box.remove(); URL.revokeObjectURL(url); };
  box.querySelector("[data-x]").onclick = close;
  const bar = box.querySelector(".bar span");
  const msg = box.querySelector(".ocr-status p");
  const out = box.querySelector("#ocr_text");
  const STEPS = { "loading tesseract core": "載入辨識程式", "initializing tesseract": "初始化", "loading language traineddata": "下載中文辨識資料", "initializing api": "初始化", "recognizing text": "辨識文字中" };
  const progress = (m) => {
    if (closed) return;
    msg.textContent = (STEPS[m.status] || m.status) + "…";
    bar.style.width = Math.round((m.progress || 0) * 100) + "%";
  };

  (async () => {
    try {
      const worker = await getWorker(progress);
      const img = await prepareImage(file);
      const { data } = await worker.recognize(img);
      if (closed) return;
      const text = cleanText(data.text || "");
      box.querySelector(".ocr-status").hidden = true;
      out.closest(".field").hidden = false;
      out.value = text;
      if (!text) out.placeholder = "沒有辨識到文字，請換一張比較清楚的照片";
      box.querySelector("[data-insert]").disabled = false;
      box.querySelector("[data-dl]").disabled = false;
    } catch (e) {
      console.error(e);
      if (!closed) msg.textContent = "辨識失敗：" + (e.message || e);
    }
  })();

  box.querySelector("[data-insert]").onclick = () => {
    const t = out.value.trim();
    if (t) insertAtCursor(ta, (ta.value && !ta.value.endsWith("\n") ? "\n" : "") + t);
    close();
    toast("已插入文字");
  };
  box.querySelector("[data-dl]").onclick = () => {
    const blob = new Blob([out.value], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `圖片文字-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
