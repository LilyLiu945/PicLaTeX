async function cropByRect(dataUrl, rect, pageDpr = 1) {
  const { x, y, w, h } = rect;

  const img = new Image();
  img.src = dataUrl;
  await img.decode();

  const dpr = pageDpr > 0 ? pageDpr : 1;

  let sx = Math.round(x * dpr);
  let sy = Math.round(y * dpr);
  let sw = Math.max(1, Math.round(w * dpr));
  let sh = Math.max(1, Math.round(h * dpr));

  sx = Math.max(0, Math.min(sx, img.width  - 1));
  sy = Math.max(0, Math.min(sy, img.height - 1));
  if (sx + sw > img.width)  sw = img.width  - sx;
  if (sy + sh > img.height) sh = img.height - sy;
  sw = Math.max(1, sw);
  sh = Math.max(1, sh);

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas.toDataURL('image/png');
}

window.f2l = { cropByRect };
