const PANEL_URL = chrome.runtime.getURL("panel.html");

async function openPanel() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const win = await chrome.windows.getCurrent();

    const tabId = tab?.id ?? "";
    const winId = win?.id ?? "";

    await chrome.windows.create({
      url: `${PANEL_URL}?tabId=${tabId}&winId=${winId}`,
      type: "popup",
      width: 420,
      height: 720,
      focused: true
    });
  } catch (e) {
    console.error("[popup] openPanel failed:", e);
    alert("Failed to open panel. Please check extension permissions.");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("select")?.addEventListener("click", openPanel);
  document.getElementById("uploadBtn")?.addEventListener("click", openPanel);
});
