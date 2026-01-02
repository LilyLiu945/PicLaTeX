// ================== Cloudflare Worker ==================
const WORKER_URL = "https://latex-ocr-proxy.zhijiel9.workers.dev";

// ================== Utilities ==================
const $ = (s) => document.querySelector(s);
const show = (el) => el && el.classList.remove("hidden");
const hide = (el) => el && el.classList.add("hidden");

function setDisabled(id, disabled) {
  const el = document.getElementById(id);
  if (!el) return;
  el.disabled = disabled;
  el.style.opacity = disabled ? "0.5" : "1";
  el.style.pointerEvents = disabled ? "none" : "auto";
}
function isRestricted(url) {
  if (!url) return true;
  const u = url.toLowerCase();
  return (
    u.startsWith("chrome://") ||
    u.startsWith("edge://") ||
    u.startsWith("about:") ||
    u.startsWith("chrome-extension://") ||
    u.includes("chrome.google.com/webstore")
  );
}
function setLoading(on, msg = "Recognizing, please wait...") {
  const el = document.getElementById("loading");
  if (!el) return;
  el.textContent = on ? msg : "";
  on ? el.classList.remove("hidden") : el.classList.add("hidden");
}
function showErrorInResult(errMsg) {
  show(document.getElementById("latex-wrap"));
  show(document.getElementById("render-wrap"));
  const ta = document.getElementById("latex");
  if (ta) ta.value = `\\text{OCR failed: ${(errMsg || "").replace(/\n/g, " ")}}`;
  const el = document.getElementById("render");
  if (el) el.innerHTML = `<div style="color:#b00020;">${errMsg || "Recognition failed"}</div>`;
}

// ================== Target TAB ==================
const params = new URLSearchParams(location.search);
let TAB_ID = Number(params.get("tabId")) || null;
let WIN_ID = Number(params.get("winId")) || null;

async function ensureTargetIds() {
  if (TAB_ID && WIN_ID) return;
  try {
    const tabs = await chrome.tabs.query({ lastFocusedWindow: true });
    for (const t of tabs) {
      if (t.id && t.windowId && t.url && !t.url.startsWith("chrome-extension://") && !isRestricted(t.url)) {
        TAB_ID = t.id; WIN_ID = t.windowId; break;
      }
    }
  } catch (e) { console.warn("[ensureTargetIds]", e); }
}
function updateTargetHint() {
  const el = document.getElementById("target");
  if (el) el.textContent = TAB_ID ? `tab #${TAB_ID}` : "";
}

// ================== Restricted-page guard ==================
async function checkPageAndToggleUI() {
  await ensureTargetIds();
  let tab = null;
  if (TAB_ID) { try { tab = await chrome.tabs.get(TAB_ID); } catch {} }

  const restricted = !tab || isRestricted(tab.url);
  const notice = document.getElementById("notice");

  if (restricted) {
    if (notice) {
      notice.style.display = "block";
      notice.innerHTML =
        `This page does not support capture/injection (${tab?.url ?? "unknown"}).<br/>` +
        `Switch to a regular http/https page. "Upload image" is still available.`;
    }
    setDisabled("select", true); setDisabled("uploadBtn", false);
  } else {
    if (notice) notice.style.display = "none";
    setDisabled("select", false); setDisabled("uploadBtn", false);
  }
  return !restricted;
}

// ================== View switching ==================
function showEmpty() {
  show($("#empty"));
  hide($("#preview-wrap")); hide($("#latex-wrap")); hide($("#render-wrap"));
  const img = $("#preview"); if (img) img.src = "";
  const ta = $("#latex"); if (ta) ta.value = "";
  const r  = $("#render"); if (r) r.innerHTML = "";
  setLoading(false, "");
}
function showPreview(dataUrl) {
  hide($("#empty")); show($("#preview-wrap"));
  const img = $("#preview"); if (img) img.src = dataUrl || "";
}
function showResult(latex) {
  show($("#latex-wrap")); show($("#render-wrap"));
  const ta = $("#latex"); if (ta) ta.value = latex || "";
  updateRenderPreview();
}

// ================== Selection + Crop ==================
async function startSelectionAndCrop() {
  await ensureTargetIds();
  if (!TAB_ID || !WIN_ID) throw new Error("no target tab/window id");

  await chrome.scripting.insertCSS({ target: { tabId: TAB_ID }, files: ["src/selection.css"] });
  await chrome.scripting.executeScript({ target: { tabId: TAB_ID }, files: ["src/content.js"] });

  const { rect, pageDpr = 1, scroll = { x: 0, y: 0 } } = await new Promise((resolve) => {
    const handler = (msg) => {
      if (msg?.type === "SELECTION_DONE") {
        chrome.runtime.onMessage.removeListener(handler);
        resolve({ rect: msg.rect, pageDpr: msg.pageDpr, scroll: msg.scroll });
      }
    };
    chrome.runtime.onMessage.addListener(handler);
  });

  const cap = await chrome.runtime.sendMessage({ type: "CAPTURE", windowId: WIN_ID });
  if (!cap?.ok) throw new Error(cap?.error || "capture failed");

  if (!window.f2l?.cropByRect) throw new Error("crop.js not loaded");
  const cropped = await window.f2l.cropByRect(cap.dataUrl, rect, pageDpr, scroll);

  window._lastRect = rect; window._lastDpr = pageDpr;
  return cropped;
}

// ================== Cloud OCR ==================
async function recognizeByCloud(dataUrl) {
  const res = await fetch(`${WORKER_URL}/ocr`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: dataUrl })
  });

  let json;
  try { json = await res.json(); }
  catch (_) { const txt = await res.text(); throw new Error(`bad json(${res.status}): ${txt.slice(0,200)}`); }
  if (!res.ok) throw new Error(json?.error || `http ${res.status}`);
  return json;
}

// ================== KaTeX rendering ==================
let debounceT = null;
function renderLatexInto(el, latexSrc) {
  try {
    katex.render(latexSrc, el, { throwOnError:false, displayMode:true, strict:"ignore" });

    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.justifyContent = "center";
    el.style.lineHeight = "0";
    el.style.textAlign = "center";

    const display = el.querySelector(".katex-display");
    if (display) display.style.margin = "0";

    const root = el.querySelector(".katex");
    if (root) {
      root.style.display = "inline-block";
      root.style.whiteSpace = "nowrap";
      root.style.wordBreak = "normal";
      root.style.overflowWrap = "normal";
      root.style.verticalAlign = "top";
      root.style.margin = "0";
    }
  } catch (e) {
    el.innerHTML = `<div style="color:#b00020;">Render failed: ${e?.message || e}</div>`;
  }
}
function updateRenderPreview() {
  clearTimeout(debounceT);
  debounceT = setTimeout(() => {
    const latex = $("#latex")?.value || "";
    const el = $("#render");
    if (!el) return;
    if (latex.trim()) renderLatexInto(el, latex);
    else el.innerHTML = "";
  }, 120);
}

// ================== PNG export ==================
async function renderAreaToPNG() {
  const renderBox = $("#render");
  if (!renderBox) return null;

  const box = renderBox.getBoundingClientRect();
  const SAFE = 2; // symmetric overscan
  const outW = Math.ceil(box.width)  + SAFE * 2;
  const outH = Math.ceil(box.height) + SAFE * 2;

  let styleText = "";
  for (const ss of Array.from(document.styleSheets)) {
    try { styleText += Array.from(ss.cssRules).map(r => r.cssText).join("\n"); }
    catch { /* ignore */ }
  }

  const clone = renderBox.cloneNode(true);
  const cs = getComputedStyle(renderBox);
  clone.style.display = "flex";                 
  clone.style.alignItems = "center";
  clone.style.justifyContent = "center";
  clone.style.borderStyle = "solid";
  clone.style.borderColor = "transparent";     
  clone.style.borderWidth = cs.borderWidth;
  clone.style.borderRadius = cs.borderRadius;
  clone.style.background = "#ffffff";
  clone.style.margin = "0";
  clone.style.lineHeight = "0";
  clone.style.textAlign = "center";

  const inner = clone.querySelector(".katex");
  if (inner) {
    inner.style.display = "inline-block";
    inner.style.whiteSpace = "nowrap";
    inner.style.wordBreak = "normal";
    inner.style.overflowWrap = "normal";
    inner.style.verticalAlign = "top";
    inner.style.margin = "0";
  }

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", String(outW));
  svg.setAttribute("height", String(outH));
  svg.setAttribute("viewBox", `0 0 ${outW} ${outH}`);

  const fo = document.createElementNS("http://www.w3.org/2000/svg", "foreignObject");
  fo.setAttribute("width", "100%");
  fo.setAttribute("height", "100%");

  const outer = document.createElement("div");
  outer.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  outer.style.width = `${outW}px`;
  outer.style.height = `${outH}px`;
  outer.style.background = "#ffffff";
  outer.style.boxSizing = "border-box";
  outer.style.padding = `${SAFE}px`; // symmetric overscan
  outer.style.lineHeight = "0";
  outer.style.display = "block";

  const style = document.createElement("style");
  style.textContent =
    styleText +
    `
      html,body{margin:0;padding:0;background:#fff;}
      *{box-sizing:border-box;}
      #render{border-style:solid !important;border-color:transparent !important;}
      .katex-display{margin:0 !important;}
      .katex{display:inline-block !important;white-space:nowrap !important;word-break:normal !important;overflow-wrap:normal !important;vertical-align:top !important;}
    `;

  outer.appendChild(style);
  outer.appendChild(clone);
  fo.appendChild(outer);
  svg.appendChild(fo);

  const data = new XMLSerializer().serializeToString(svg);
  const svgURL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`;
  const img = await loadImage(svgURL);

  const dpr = Math.max(window.devicePixelRatio || 1, 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(outW * dpr);
  canvas.height = Math.round(outH * dpr);

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, outW, outH, 0, 0, canvas.width, canvas.height);

  return new Promise((res) => canvas.toBlob((b) => res(b), "image/png"));
}
function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Image decode failed"));
    img.src = url;
  });
}

// ================== Events ==================
document.addEventListener("DOMContentLoaded", async () => {
  showEmpty();

  await ensureTargetIds();
  updateTargetHint();
  checkPageAndToggleUI();

  const logo = document.getElementById("brandLogo");
  if (logo) logo.src = chrome.runtime.getURL("assets/48.png");

  $("#select")?.addEventListener("click", async () => {
    const ok = await checkPageAndToggleUI();
    if (!ok) return;
    try {
      const dataUrl = await startSelectionAndCrop();
      showPreview(dataUrl);
      setLoading(true);
      const { latex } = await recognizeByCloud(dataUrl);
      setLoading(false);
      showResult(latex);
      await chrome.storage.local.set({ lastLatex: latex, lastImage: dataUrl, ts: Date.now() });
    } catch (e) {
      setLoading(false);
      console.error("[Select/OCR] fail:", e);
      showErrorInResult(e?.message || String(e));
    }
  });

  $("#uploadBtn")?.addEventListener("click", () => $("#fileInput")?.click());
  $("#fileInput")?.addEventListener("change", async (ev) => {
    const f = ev.target.files?.[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      showPreview(dataUrl);
      setLoading(true);
      try {
        const { latex } = await recognizeByCloud(dataUrl);
        setLoading(false);
        showResult(latex);
        await chrome.storage.local.set({ lastLatex: latex, lastImage: dataUrl, ts: Date.now() });
      } catch (e) {
        setLoading(false);
        console.error("[Upload/OCR] fail:", e);
        showErrorInResult(e?.message || String(e));
      }
    };
    reader.readAsDataURL(f);
  });

  $("#latex")?.addEventListener("input", updateRenderPreview);
  $("#copy-tex")?.addEventListener("click", async () => {
    const s = $("#latex")?.value || "";
    if (!s.trim()) return alert("No LaTeX to copy");
    try { await navigator.clipboard.writeText(s); } catch {}
  });

  $("#dl-png")?.addEventListener("click", async () => {
    const blob = await renderAreaToPNG();
    if (!blob) return alert("Failed to export PNG");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "formula.png"; a.click();
    URL.revokeObjectURL(url);
  });

  $("#reset")?.addEventListener("click", () => showEmpty());
});
