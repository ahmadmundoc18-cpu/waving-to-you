'use strict';
// Shared pixel-art tools: surfaces, outlines, dithering and the bitmap font.
window.Pixels = (() => {
  // Colours are 32-bit ABGR so they can go straight into the pixel buffer.
  const rgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  };

  const surface = (w, h) => ({ w, h, px: new Uint32Array(w * h) });

  function dot(s, x, y, c) {
    if (x >= 0 && y >= 0 && x < s.w && y < s.h) s.px[y * s.w + x] = c;
  }

  function blit(dst, src, x0, y0) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.px[y * src.w + x];
        if (c) dot(dst, x + x0, y + y0, c);
      }
    }
  }

  // Adds a one-pixel outline around whatever is on the surface.
  function outlined(s, color, openBase) {
    const out = surface(s.w, s.h);
    const filled = (x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h && s.px[y * s.w + x];
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const c = filled(x, y);
        if (c) out.px[y * s.w + x] = c;
        else if (filled(x - 1, y) || filled(x + 1, y) || (filled(x, y - 1) && !openBase) || filled(x, y + 1)) {
          out.px[y * s.w + x] = color;
        }
      }
    }
    return out;
  }

  function stamp(s, rows, palette, x0, y0) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = palette[row[x]];
        if (c) dot(s, x + x0, y + y0, c);
      }
    });
  }

  function capsule(s, ax, ay, bx, by, r, color) {
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.max(ay, by) + r; y++) {
      for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.max(ax, bx) + r; x++) {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len));
        if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= r) dot(s, x, y, color);
      }
    }
  }

  // Ordered dithering gives the soft cloud edges their 8-bit grain.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
  const dither = (a, b, t, x, y) => (t > BAYER[(y & 3) * 4 + (x & 3)] ? b : a);
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

  // A new character in the text needs a glyph here.
  const FONT = {
    A: '01110 10001 10001 11111 10001 10001 10001', E: '11111 10000 10000 11110 10000 10000 11111',
    G: '01110 10001 10000 10111 10001 10001 01110', I: '11111 00100 00100 00100 00100 00100 11111',
    N: '10001 11001 11101 10111 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
    P: '11110 10001 10001 11110 10000 10000 10000', R: '11110 10001 10001 11110 10100 10010 10001',
    S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
    U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
    W: '10001 10001 10001 10101 10101 11011 10001', Y: '10001 10001 01010 00100 00100 00100 00100',
    H: '10001 10001 10001 11111 10001 10001 10001', L: '10000 10000 10000 10000 10000 10000 11111',
    a: '00000 00000 01110 00001 01111 10001 01111', b: '10000 10000 11110 10001 10001 10001 11110',
    c: '0000 0000 0111 1000 1000 1000 0111', e: '00000 00000 01110 10001 11111 10000 01110',
    g: '00000 00000 01111 10001 10001 10001 01111 00001 01110', h: '10000 10000 11110 10001 10001 10001 10001',
    i: '1 0 1 1 1 1 1', k: '1000 1000 1001 1010 1100 1010 1001', l: '1 1 1 1 1 1 1',
    m: '00000 00000 11010 10101 10101 10101 10101', n: '00000 00000 11110 10001 10001 10001 10001',
    o: '00000 00000 01110 10001 10001 10001 01110', r: '0000 0000 1011 1100 1000 1000 1000',
    s: '0000 0000 0111 1000 0110 0001 1110', t: '010 010 111 010 010 010 011',
    u: '00000 00000 10001 10001 10001 10001 01111', v: '00000 00000 10001 10001 10001 01010 00100',
    y: '00000 00000 10001 10001 10001 10001 01111 00001 01110', z: '0000 0000 1111 0001 0110 1000 1111',
    d: '00001 00001 01111 10001 10001 10001 01111', f: '001 010 111 010 010 010 010',
    p: '00000 00000 11110 10001 10001 10001 11110 10000 10000', q: '00000 00000 01111 10001 10001 10001 01111 00001 00001',
    w: '00000 00000 10001 10001 10101 10101 01010', '"': '101 101 000 000 000 000 000',
    ',': '00 00 00 00 00 01 01 10', '.': '0 0 0 0 0 0 1', "'": '1 1 0 0 0 0 0', ' ': '000',
  };
  const GLYPHS = Object.fromEntries(Object.entries(FONT).map(([ch, rows]) => [ch, rows.split(' ')]));
  GLYPHS[' '] = ['000'];
  const textWidth = (text) => [...text].reduce((sum, ch) => sum + GLYPHS[ch][0].length + 1, -1);

  function makeText(text, size, color, edge) {
    const s = surface(textWidth(text) * size + 2, 9 * size + 2);
    let left = 0;
    for (const ch of text) {
      GLYPHS[ch].forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] !== '1') continue;
          for (let a = 0; a < size; a++) {
            for (let b = 0; b < size; b++) dot(s, 1 + (left + x) * size + a, 1 + y * size + b, color);
          }
        }
      });
      left += GLYPHS[ch][0].length + 1;
    }
    return outlined(s, edge);
  }

  function wrap(text, maxWidth) {
    const lines = [''];
    for (const word of text.split(' ')) {
      const longer = lines.at(-1) ? lines.at(-1) + ' ' + word : word;
      if (lines.at(-1) && textWidth(longer) > maxWidth) lines.push(word);
      else lines[lines.length - 1] = longer;
    }
    return lines;
  }

  // Wraps to the fewest lines, then evens them out so no word is left alone.
  function balance(text, maxWidth) {
    let best = wrap(text, maxWidth);
    for (let w = maxWidth - 1; w > 20; w--) {
      const lines = wrap(text, w);
      if (lines.length > best.length) break;
      best = lines;
    }
    return best;
  }

  return { rgb, surface, dot, blit, outlined, stamp, capsule, BAYER, dither, smooth, hash, textWidth, makeText, balance };
})();
