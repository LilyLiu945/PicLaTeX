(() => {
  if (window.__f2l_active) return; 
  window.__f2l_active = true;

  const mask = document.createElement('div');
  mask.className = 'f2l-mask';
  const rect = document.createElement('div');
  rect.className = 'f2l-rect';
  document.body.append(mask, rect);

  let startX=0, startY=0, dragging=false;

  function onDown(e) {
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    updateRect(startX, startY, 0, 0);
  }
  function onMove(e) {
    if (!dragging) return;
    const x = Math.min(e.clientX, startX);
    const y = Math.min(e.clientY, startY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    updateRect(x,y,w,h);
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    const x = parseInt(rect.style.left,10);
    const y = parseInt(rect.style.top,10);
    const w = parseInt(rect.style.width,10);
    const h = parseInt(rect.style.height,10);
    cleanup();
    chrome.runtime.sendMessage({
      type: "SELECTION_DONE",
      rect: { x,y,w,h },
      pageDpr: window.devicePixelRatio || 1,
    });
  }
  function updateRect(x,y,w,h){
    rect.style.left = x + 'px';
    rect.style.top = y + 'px';
    rect.style.width = w + 'px';
    rect.style.height = h + 'px';
  }
  function cleanup(){
    mask.remove(); rect.remove();
    window.__f2l_active = false;
    window.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('mouseup', onUp, true);
  }

  window.addEventListener('mousedown', onDown, true);
  window.addEventListener('mousemove', onMove, true);
  window.addEventListener('mouseup', onUp, true);
})();
