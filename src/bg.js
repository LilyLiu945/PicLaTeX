let panelWinId = null;

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const curWin = await chrome.windows.getCurrent();
    const url = chrome.runtime.getURL(
      `src/panel.html?tabId=${tab.id}&winId=${curWin.id}`
    );


    if (panelWinId) {
      try {
        await chrome.windows.update(panelWinId, { focused: true });
        chrome.tabs.query({ windowId: panelWinId }, (tabs) => {
          const panelTab = tabs?.[0];
          if (panelTab?.id) chrome.tabs.update(panelTab.id, { url });
        });
        return;
      } catch (_) {
        panelWinId = null; 
      }
    }

    const win = await chrome.windows.create({
      url,
      type: "popup",
      width: 420,
      height: 640,
      left: Math.max(40, (curWin.left || 0) + 60),
      top: Math.max(40, (curWin.top || 0) + 60),
      focused: true
    });
    panelWinId = win.id || null;

    chrome.windows.onRemoved.addListener(function onRemoved(id) {
      if (id === panelWinId) {
        panelWinId = null;
        chrome.windows.onRemoved.removeListener(onRemoved);
      }
    });
  } catch (e) {
    console.error("[BG] open panel error", e);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "CAPTURE") {
    chrome.tabs.captureVisibleTab(
      msg.windowId,                     
      { format: "png" },
      (dataUrl) => {
        if (chrome.runtime.lastError || !dataUrl) {
          sendResponse({ ok: false, error: chrome.runtime.lastError?.message || "capture failed" });
        } else {
          sendResponse({ ok: true, dataUrl });
        }
      }
    );
    return true; 
  }
});
