// A stand-in for the browser's canvas, so the 3D bag can be built here, outside a browser: it takes every drawing
// call and draws nothing. The bag's shapes do not depend on what its textures look like.
const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
function context(canvas) {
  return new Proxy({}, {
    get(kept, k) {
      if (k in kept) return kept[k];
      if (k === 'canvas') return canvas;
      if (k === 'createImageData') return (w, h) => image(w, h);
      if (k === 'getImageData') return (x, y, w, h) => image(w, h);
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(kept, k, v) { kept[k] = v; return true; },
  });
}
if (!globalThis.document) {
  globalThis.document = {
    createElement() {
      const canvas = { width: 300, height: 150, style: {} }, ctx = context(canvas);
      canvas.getContext = () => ctx;
      return canvas;
    },
  };
}
