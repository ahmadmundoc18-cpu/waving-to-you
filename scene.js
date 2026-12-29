'use strict';
(() => {
  // ---------------------------------------------------------------------------
  // The guy. Change these colours to change how he looks.
  // ---------------------------------------------------------------------------
  const SKIN_TONES = {
    light: { base: '#f3c9a0', shade: '#d79f74', blush: '#f0a58c' },
    tan: { base: '#dba36f', shade: '#b67b4c', blush: '#de8668' },
    brown: { base: '#a9713f', shade: '#83532b', blush: '#b8623f' },
    deep: { base: '#744a2c', shade: '#54331d', blush: '#8c4a33' },
  };
  const LOOK = {
    skin: SKIN_TONES.tan,
    hair: '#201f30',
    hairShine: '#45476b',
    glasses: '#12122a',
    shirt: '#262a40',
    shirtShine: '#3a3f5c',
    shirtShade: '#1a1d30',
    shorts: '#4a78a8',
    shortsShade: '#365c87',
  };

  // ---------------------------------------------------------------------------
  // Colours, as 32-bit ABGR so they can go straight into the pixel buffer.
  // ---------------------------------------------------------------------------
  const rgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  };
  const C = Object.fromEntries(Object.entries({
    navy: '#1b1a45', white: '#ffffff', cream: '#fefaef', mint: '#cdf9ea',
    skyHigh: '#a6daee', sky: '#b7e6f0', skyLow: '#c2f3ee',
    seaLine: '#8fe6ee', sea1: '#009ecb', sea2: '#01a0c0', sea3: '#02b7d1', sea4: '#04d0e0', seaGlint: '#35c3df',
    shallow: '#a4ecea', shallow2: '#60e0e7', foam: '#f9fdfa', wet: '#dde9e6', wetLine: '#c5c3dc',
    sand: '#f3f5ea', sandShade: '#e7e4ea', sandLine: '#c9c5d8', speck: '#a5a2c6',
    pool: '#c3d5e9', pool2: '#cdd3ec',
    rock: '#155c88', rockShine: '#1f6f9d', teal: '#11819b',
    blue: '#58b0f2', pink: '#f7b9ee', pinkPale: '#f9d5fb', purple: '#c8a8ee', cyan: '#2fe3ee', ice: '#c9fbff',
    glow: '#08f9fa', shadow: '#cbc6de',
  }).map(([k, v]) => [k, rgb(v)]));

  // ---------------------------------------------------------------------------
  // Pixel surfaces
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // World. The scene is traced from a 447 x 447 picture whose horizon is at 232,
  // so shapes below use the picture's own coordinates.
  // ---------------------------------------------------------------------------
  const K = 180 / 447;
  const HORIZON = 232;
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let screen, image, sky, ground;
  let X0, HY, manX, manY, cssPx;
  const toX = (sx) => X0 + sx * K;
  const toY = (sy) => HY + (sy - HORIZON) * K;
  const shoreline = (sx) => 294 + 9 * smooth((sx - 150) / 300) + 3 * Math.sin(sx / 90);

  // [centre x, centre y, radius, colour, soft edge width, flat bottom]
  const CLOUDS = [
    ['rim', -330, 170, 190], ['rim', 700, 150, 170], ['rim', 100, 140, 200],
    ['flat', 0, 72, 110, 110, 60], ['flat', 0, 60, 178, 13, 60], ['flat', 165, 61, 78, 20, 61],
    ['flat', -420, 90, 120, 60, 90], ['flat', 640, 70, 110, 40, 70], ['flat', 620, 70, 175, 12, 70],
    ['mint', 325, 278, 200, 4],
    ['flat', 295, 127, 78, 33, 127], ['flat', 330, 127, 92, 8, 127],
    ['rim', -420, 330, 190], ['rim', 640, 350, 200],
    ['cream', 10, 320, 240], ['mint', -60, 290, 205, 26],
    ['cream', 285, 308, 150], ['cream', -240, 330, 150], ['mint', 90, 330, 137, 8],
    ['cream', 800, 330, 160], ['mint', -330, 340, 130, 8], ['mint', 720, 350, 130, 8],
  ];

  function skyPixel(sx, sy, x, y) {
    let c = sy < 20
      ? dither(C.sky, C.skyHigh, (20 - sy) / 260, x, y)
      : dither(C.sky, C.skyLow, (sy - 20) / 110, x, y);
    for (const [kind, cx, cy, r, a, b] of CLOUDS) {
      if (kind === 'flat') {
        if (sy < b && ((sx - cx) / r) ** 2 + ((sy - cy) / a) ** 2 < 1) c = C.cream;
        continue;
      }
      const depth = r - Math.hypot(sx - cx, sy - cy);
      if (depth < 0) continue;
      if (kind === 'cream') c = C.cream;
      else if (kind === 'mint') c = dither(c, C.mint, depth / a, x, y);
      else c = dither(C.cream, C.mint, (depth - 30) / 24, x, y);
    }
    return c;
  }

  function polygon(s, points, color, outline) {
    const pts = points.map(([x, y]) => [toX(x), toY(y)]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const left = Math.floor(Math.min(...xs)) - 1, top = Math.floor(Math.min(...ys)) - 1;
    const part = surface(Math.ceil(Math.max(...xs)) - left + 2, Math.ceil(Math.max(...ys)) - top + 2);
    for (let y = 0; y < part.h; y++) {
      for (let x = 0; x < part.w; x++) {
        const px = x + left + 0.5, py = y + top + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) part.px[y * part.w + x] = color;
      }
    }
    blit(s, outline ? outlined(part, outline, true) : part, left, top);
  }

  function sandLine(s, sx, sy, length, color = C.sandLine) {
    for (let i = 0; i < length; i++) dot(s, Math.round(toX(sx)) + i, Math.round(toY(sy) + i / 14), color);
  }

  // Half-buried rock, split open to show the crystals inside.
  function openRock(s, ox, oy) {
    const at = (list) => list.map(([x, y]) => [x + ox, y + oy]);
    polygon(s, at([[105, 339], [110, 327], [118, 315], [130, 304], [143, 298], [160, 297], [172, 306], [178, 322], [180, 339], [165, 348], [148, 355], [140, 355], [130, 351], [118, 344]]), C.rock, C.navy);
    polygon(s, at([[119, 318], [130, 307], [140, 302], [136, 312], [124, 324]]), C.rockShine);
    polygon(s, at([[107, 338], [124, 333], [146, 329], [141, 354], [130, 350], [118, 344]]), C.teal);
    polygon(s, at([[153, 299], [162, 299], [171, 308], [177, 324], [178, 338], [165, 347], [148, 354], [142, 354], [146, 333], [149, 315]]), C.blue);
    polygon(s, at([[154, 303], [162, 302], [161, 316], [153, 322]]), C.pink);
    polygon(s, at([[164, 306], [171, 313], [174, 328], [167, 324]]), C.pinkPale);
    polygon(s, at([[158, 318], [166, 322], [166, 342], [156, 347]]), C.cyan);
    polygon(s, at([[167, 327], [174, 331], [174, 339], [167, 343]]), C.pink);
    polygon(s, at([[150, 326], [156, 324], [155, 338], [149, 346]]), C.ice);
    // the dark edge between shell and crystal
    for (let y = Math.ceil(toY(299 + oy)); y < toY(354 + oy); y++) {
      const t = (y - toY(299 + oy)) / (55 * K);
      dot(s, Math.round(toX(151 - 10 * t + ox)), y, C.navy);
    }
  }

  function closedRock(s, ox, oy) {
    const at = (list) => list.map(([x, y]) => [x + ox, y + oy]);
    polygon(s, at([[55, 396], [57, 382], [65, 368], [78, 357], [96, 352], [116, 355], [128, 366], [134, 383], [118, 389], [95, 393]]), C.rock, C.navy);
    polygon(s, at([[64, 378], [72, 366], [84, 359], [96, 356], [86, 366], [74, 378]]), C.rockShine);
    polygon(s, at([[56, 395], [58, 385], [85, 381], [110, 380], [130, 378], [132, 383], [118, 388], [95, 392]]), C.teal);
    polygon(s, at([[112, 355], [117, 356], [127, 368], [131, 382], [127, 383], [122, 369]]), C.foam);
  }

  function crystals(s, ox, oy) {
    const at = (list) => list.map(([x, y]) => [x + ox, y + oy]);
    polygon(s, at([[-34, 346], [-12, 329], [10, 323], [46, 340], [25, 350], [12, 353], [-22, 353]]), C.blue, C.rock);
    polygon(s, at([[10, 325], [44, 340], [22, 340]]), C.pinkPale);
    polygon(s, at([[20, 340], [42, 341], [25, 349], [12, 352]]), C.purple);
    polygon(s, at([[-30, 345], [-12, 331], [-6, 341], [-16, 351]]), C.cyan);
  }

  function buildGround() {
    const s = surface(screen.w, screen.h);
    for (let x = 0; x < s.w; x++) {
      const sx = (x - X0) / K;
      const top = Math.round(toY(shoreline(sx))) + 3;
      for (let y = Math.max(0, top); y < s.h; y++) s.px[y * s.w + x] = C.sand;
      if (hash(x >> 3, 5) > 0.25) dot(s, x, top, C.wetLine);
    }
    // soft lavender hollows
    const hollows = [
      [[-90, 318], [-20, 309], [50, 306], [120, 314], [100, 326], [40, 331], [-20, 327]],
      [[134, 361], [200, 360], [264, 372], [228, 382], [134, 385]],
      [[124, 387], [170, 386], [196, 396], [170, 403], [-60, 404], [-150, 400], [-60, 397]],
      [[190, 447], [230, 438], [330, 437], [380, 447], [330, 458], [220, 458]],
      [[-260, 330], [-180, 324], [-110, 332], [-170, 342]],
      [[-240, 420], [-150, 412], [-70, 424], [-160, 434]],
      [[480, 340], [560, 333], [640, 342], [560, 352]],
      [[-60, 520], [60, 508], [180, 522], [60, 536]],
      [[220, 560], [330, 550], [460, 562], [330, 574]],
    ];
    for (const h of hollows) polygon(s, h, C.sandShade);
    polygon(s, [[-110, 358], [-60, 352], [12, 352], [25, 350], [50, 337], [86, 334], [74, 346], [55, 362], [0, 369], [-60, 367]], C.pool);
    polygon(s, [[-130, 388], [-70, 382], [40, 380], [58, 380], [56, 396], [0, 397], [-70, 394]], C.pool2);

    const lines = [[210, 309, 22], [180, 325, 9], [185, 338, 7], [265, 318, 14], [345, 322, 26], [355, 341, 20],
      [225, 379, 18], [340, 399, 16], [335, 420, 34], [0, 372, 12], [32, 371, 8], [-150, 318, 20], [-210, 360, 24],
      [-130, 385, 14], [470, 320, 22], [520, 372, 28], [600, 400, 18], [-180, 470, 20], [40, 470, 24], [300, 490, 26],
      [120, 540, 18], [380, 580, 22], [20, 610, 26]];
    for (const [x, y, n] of lines) sandLine(s, x, y, n);

    // clusters of loose specks
    const clusters = [[190, 348], [205, 362], [160, 388], [118, 402], [15, 418], [230, 420], [255, 432], [415, 396],
      [385, 428], [290, 432], [-60, 430], [-140, 400], [520, 420], [600, 440], [90, 500], [350, 520], [200, 590], [20, 570], [320, 640]];
    clusters.forEach(([x, y], i) => {
      for (let n = 0; n < 5; n++) {
        const px = Math.round(toX(x + hash(i, n) * 34 - 17)), py = Math.round(toY(y + hash(n, i + 9) * 16 - 8));
        dot(s, px, py, C.speck);
        if (hash(n, i) > 0.6) dot(s, px + 1, py, C.speck);
      }
    });

    crystals(s, 0, 0);
    openRock(s, 0, 0);
    closedRock(s, 0, 0);
    polygon(s, [[199, 329], [217, 319], [232, 328], [215, 332]], C.blue);
    polygon(s, [[217, 319], [232, 328], [222, 330]], C.pinkPale);
    // more of the beach for wide screens
    closedRock(s, -290, -28);
    crystals(s, -330, 60);
    return s;
  }

  // ---------------------------------------------------------------------------
  // Moving scenery
  // ---------------------------------------------------------------------------
  const DRIFTERS = [
    { x: 40, sy: 111, w: 34, h: 5, v: 0.10 }, { x: 230, sy: 202, w: 44, h: 6, v: 0.16 },
    { x: 150, sy: 24, w: 26, h: 4, v: 0.07 }, { x: 330, sy: -40, w: 40, h: 7, v: 0.09 },
    { x: 60, sy: -120, w: 50, h: 9, v: 0.12 }, { x: 210, sy: -190, w: 34, h: 6, v: 0.08 },
  ];

  function drawDrifters(t) {
    for (const d of DRIFTERS) {
      const span = screen.w + d.w * 2;
      const cx = Math.floor((d.x + t * d.v) % span) - d.w, base = Math.round(toY(d.sy));
      for (let row = 0; row < d.h; row++) {
        const half = Math.round(d.w / 2 * Math.sqrt(1 - (row / d.h) ** 2) * (row ? 0.72 : 1));
        for (let x = -half; x <= half; x++) dot(screen, cx + x, base - row, C.cream);
      }
    }
  }

  function drawSea(t) {
    const wash = Math.sin(t / 22) * 1.4;
    for (let x = 0; x < screen.w; x++) {
      const sx = (x - X0) / K;
      const shore = toY(shoreline(sx));
      const edge = Math.round(shore + wash + Math.sin(sx / 26 + t / 30) * 0.7);
      const shallow = toY(261 + 24 * smooth((sx - 110) / 260) - 18 * smooth((sx - 470) / 200))
        + Math.sin(sx / 34 + t / 16) * 0.9;
      for (let y = HY; y < shore + 4; y++) {
        const sy = HORIZON + (y - HY) / K;
        let c;
        if (y === HY) c = C.seaLine;
        else if (y > edge) c = C.wet;
        else if (y >= edge - 1) c = C.foam;
        else if (y > shallow) {
          const ripple = Math.sin(sx / 19 + y * 1.7 + t / 14) + Math.sin(sx / 41 - y - t / 23);
          c = ripple > 1.15 ? C.foam : ripple < -0.75 ? C.shallow2 : C.shallow;
        } else {
          c = sy < 248 ? dither(C.sea1, C.sea2, (sy - 236) / 12, x, y)
            : sy < 262 ? dither(C.sea2, C.sea3, (sy - 248) / 14, x, y)
              : dither(C.sea3, C.sea4, (sy - 262) / 14, x, y);
          const drift = Math.floor(t / 9) * (y & 1 ? 1 : -1);
          if (hash((x + drift) >> 2, y) > 0.955) c = C.seaGlint;
        }
        dot(screen, x, y, c);
      }
    }
  }

  // The bright upside-down triangles on the water.
  const GLINTS = [[19, 250], [38, 250], [95, 265], [215, 249], [235, 283], [253, 277], [331, 266], [388, 249],
    [-60, 247], [-130, 262], [-210, 250], [470, 256], [560, 248], [640, 266], [-280, 258], [710, 250]];

  function drawGlints(t) {
    GLINTS.forEach(([sx, sy], i) => {
      const phase = (t + i * 17) % 60;
      const size = phase < 40 ? 2 : phase < 46 ? 1 : phase < 54 ? -1 : 1;
      const cx = Math.round(toX(sx)), y = Math.round(toY(sy));
      for (let row = 0; row <= size; row++) {
        for (let x = row - size; x <= size - row; x++) dot(screen, cx + x, y + row, i % 3 ? C.glow : C.ice);
      }
    });
  }

  const SPARKLES = [[290, 41], [30, 276], [131, 336], [8, 340], [25, 346], [20, 386], [48, 288], [176, 344], [162, 318],
    [214, 325], [420, 60], [500, 20], [-90, 30], [545, 305], [-200, 90], [600, 130], [360, -60], [120, -110], [260, -170], [-150, 276], [440, 280]];

  function drawSparkles(t) {
    SPARKLES.forEach(([sx, sy], i) => {
      const phase = (t + i * 23) % 72;
      const r = phase < 8 ? 1 : phase < 30 ? 2 : phase < 38 ? 1 : phase < 50 ? 0 : -1;
      const cx = Math.round(toX(sx)), cy = Math.round(toY(sy));
      for (let y = -r; y <= r; y++) {
        const half = r - Math.abs(y);
        for (let x = -half; x <= half; x++) dot(screen, cx + x, cy + y, C.white);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // The guy
  // ---------------------------------------------------------------------------
  const MAN = { w: 66, h: 94, x: 24, feet: 90 };
  const skin = rgb(LOOK.skin.base), skinShade = rgb(LOOK.skin.shade);
  const PAINT = {
    h: rgb(LOOK.hair), H: rgb(LOOK.hairShine), s: skin, S: skinShade, r: rgb(LOOK.skin.blush),
    g: rgb(LOOK.glasses), w: rgb('#f4fdff'), l: rgb('#c4eef6'), e: rgb('#1a1626'), b: rgb(LOOK.hair),
    m: rgb('#7d2f35'), t: C.white,
  };
  const HEAD = [
    '......hhhh.hhh......',
    '....hhhhhhhhhhhh....',
    '...hhhHHHhhhhhhhh...',
    '..hhhHHhhhhhHHhhhh..',
    '..hhHHhhhhhhhHHhhh..',
    '.hhhhhhhhhhhhhHhhhh.',
    '.hhhhhhhhhhhhhhhhhh.',
    '.hhhhshhhhhshhhshhh.',
    '.hhsssshhssssshsshh.',
    '.hssbbbbssssbbbbsSh.',
    '.hssssssssssssssssh.',
    '.sgggggggssgggggggS.',
    '.sglwwwwgggglwwwwgS.',
    '.SgwweewgssgwweewgS.',
    '..gwweewgSSgwweewg..',
    '..gwwwwwgSSgwwwwwg..',
    '..sgggggsSSsgggggS..',
    '..srrssssssssssrrS..',
    '..sssmssssssssmssS..',
    '...ssmttttttttmsS...',
    '...sssmttttttmssS...',
    '....sssmmmmmmssS....',
    '......SSSSSSSS......',
  ];
  const BLINK = { 13: '.SglllllgssglllllgS.', 14: '..geeeeegSSgeeeeeg..' };
  const HAND = [
    '....s.s..',
    '..s.s.s.s',
    '..s.s.s.s',
    '..s.s.s.s',
    '..s.s.s.s',
    's.sssssss',
    'sssssssss',
    '.sssssssS',
    '..sssssS.',
    '...sssS..',
  ];
  const WAVE = [0, 5, 14, 24, 32, 35, 32, 24, 14, 5]; // degrees, one swing out and back

  function buildMan(t) {
    const out = surface(MAN.w, MAN.h);
    const cx = MAN.x, feet = MAN.feet;
    const layer = (paint) => {
      const part = surface(MAN.w, MAN.h);
      paint(part);
      blit(out, outlined(part, C.navy), 0, 0);
    };
    const step = Math.floor(t / 2);
    const bob = calm.matches ? 0 : Math.floor(t / 10) % 2; // breathing
    const swing = WAVE[(calm.matches ? Math.floor(t / 8) : step) % WAVE.length];
    const shirt = rgb(LOOK.shirt), shirtShine = rgb(LOOK.shirtShine), shirtShade = rgb(LOOK.shirtShade);
    const shorts = rgb(LOOK.shorts), shortsShade = rgb(LOOK.shortsShade);

    // legs and bare feet
    layer((p) => {
      for (const side of [-1, 1]) {
        const lx = side < 0 ? cx - 7 : cx + 2;
        for (let y = feet - 18; y < feet; y++) {
          for (let x = 0; x < 5; x++) dot(p, lx + x, y, x === 4 ? skinShade : skin);
        }
        for (let x = -1; x < 6; x++) {
          dot(p, lx + x + (side < 0 ? -1 : 0), feet - 1, skin);
          dot(p, lx + x + (side < 0 ? -1 : 0), feet, skinShade);
        }
      }
    });
    // shorts
    layer((p) => {
      for (let y = feet - 30; y < feet - 15; y++) {
        for (let x = cx - 8; x < cx + 8; x++) {
          if (y > feet - 23 && (x === cx - 1 || x === cx)) continue;
          dot(p, x, y, x > cx + 5 || (x < cx - 1 && x > cx - 4) || y === feet - 16 ? shortsShade : shorts);
        }
      }
    });

    const top = feet - 49 + bob; // shoulder line
    // relaxed arm
    layer((p) => {
      capsule(p, cx - 9, top + 4, cx - 11, top + 13, 2.3, skin);
      capsule(p, cx - 11, top + 13, cx - 10, top + 23, 2.3, skin);
      capsule(p, cx - 8, top + 3, cx - 11, top + 8, 2.8, shirt);
    });
    // waving arm
    const angle = swing * Math.PI / 180;
    const ex = cx + 15, ey = top + 6;
    const hx = ex + Math.sin(angle) * 13, hy = ey - Math.cos(angle) * 13;
    layer((p) => {
      capsule(p, cx + 8, top + 3, ex, ey, 2.3, skin);
      capsule(p, ex, ey, hx, hy, 2.3, skin);
      HAND.forEach((row, i) => {
        const fromWrist = HAND.length - i;
        const lean = Math.round(Math.tan(angle) * fromWrist);
        stamp(p, [row], PAINT, Math.round(hx) - 5 + lean, Math.round(hy) - fromWrist + 1);
      });
    });
    // t-shirt
    layer((p) => {
      for (let y = 0; y < 21; y++) {
        const half = y === 0 ? 6 : y === 1 ? 8 : y < 6 ? 9 : 8;
        for (let x = -half; x < half; x++) {
          const fold = (x === 3 && y > 13) || (x === -4 && y > 15);
          const c = x > half - 3 || fold || y === 20 ? shirtShade : x < -half + 3 && y > 2 && y < 16 ? shirtShine : shirt;
          dot(p, cx + x, top + y, c);
        }
      }
      capsule(p, cx + 7, top + 3, cx + 11, top + 4, 2.8, shirt);
      // neck
      for (let y = -4; y < 2; y++) {
        const half = y === 1 ? 2 : 3;
        for (let x = -half; x < half; x++) dot(p, cx + x, top + y, y < 0 ? skinShade : skin);
      }
    });
    // head
    layer((p) => {
      const blink = !calm.matches && t % 52 < 3;
      const rows = HEAD.map((row, i) => (blink && BLINK[i]) || row);
      stamp(p, rows, PAINT, cx - 10, top - 25);
      // a tuft of hair that catches the wind
      if (!calm.matches && Math.floor(t / 7) % 3 === 0) {
        dot(p, cx - 1, top - 26, PAINT.h);
        dot(p, cx, top - 26, PAINT.h);
      } else {
        dot(p, cx + 1, top - 26, PAINT.h);
        dot(p, cx + 2, top - 26, PAINT.h);
      }
    });
    return out;
  }

  function drawMan(t) {
    for (let y = -3; y <= 3; y++) {
      for (let x = -19; x <= 19; x++) {
        const d = (x / 19) ** 2 + (y / 3.4) ** 2;
        if (d < 1) {
          const px = manX + x - 2, py = manY + y + 1;
          if (d < 0.6 || (px + py) & 1) dot(screen, px, py, C.shadow);
        }
      }
    }
    blit(screen, buildMan(t), manX - MAN.x, manY - MAN.feet);
  }

  // ---------------------------------------------------------------------------
  // Lettering and music notes
  // ---------------------------------------------------------------------------
  const FONT = {
    A: '01110 10001 10001 11111 10001 10001 10001', E: '11111 10000 10000 11110 10000 10000 11111',
    G: '01110 10001 10000 10111 10001 10001 01110', I: '11111 00100 00100 00100 00100 00100 11111',
    N: '10001 11001 11101 10111 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
    P: '11110 10001 10001 11110 10000 10000 10000', R: '11110 10001 10001 11110 10100 10010 10001',
    S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
    U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
    W: '10001 10001 10001 10101 10101 11011 10001', Y: '10001 10001 01010 00100 00100 00100 00100',
  };

  function makeText(text, size, color, edge) {
    const s = surface(text.length * 6 * size + 1, 7 * size + 2);
    [...text].forEach((ch, i) => {
      if (!FONT[ch]) return;
      FONT[ch].split(' ').forEach((row, y) => {
        for (let x = 0; x < 5; x++) {
          if (row[x] !== '1') continue;
          for (let a = 0; a < size; a++) {
            for (let b = 0; b < size; b++) dot(s, 1 + (i * 6 + x) * size + a, 1 + y * size + b, color);
          }
        }
      });
    });
    return outlined(s, edge);
  }

  const TITLE = makeText('WAVING TO YOU', 2, C.rock, C.white);
  const PRESS = makeText('PRESS START', 1, C.navy, C.white);
  const NOTE_SHAPES = [
    ['..aa.', '..a.a', '..a..', '..a..', 'aaa..', 'aaa..'],
    ['.aaaaaa', '.a....a', '.a....a', '.a....a', 'aa...aa', 'aa...aa'],
  ];
  const NOTE_COLORS = [C.rock, rgb('#d668c4'), rgb('#0098b8')];
  const NOTES = NOTE_SHAPES.map((shape) => NOTE_COLORS.map((color) => {
    const s = surface(9, 8);
    stamp(s, shape, { a: color }, 1, 1);
    return outlined(s, C.white);
  }));
  let notes = [];

  function drawNotes(t) {
    if (playing && !calm.matches && t % 9 === 0) {
      const box = document.getElementById('tv').getBoundingClientRect();
      notes.push({
        x: (box.left + box.width * (0.15 + 0.7 * hash(t, 1))) / cssPx,
        y: box.top / cssPx - 8, born: t, art: NOTES[t % 2][Math.floor(hash(t, 2) * 3)],
      });
    }
    notes = notes.filter((n) => t - n.born < 90);
    for (const n of notes) {
      const age = t - n.born;
      if (age > 74 && age & 1) continue; // flicker out
      blit(screen, n.art, Math.round(n.x + Math.sin(age / 7) * 4), Math.round(n.y - age * 0.9));
    }
  }

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------
  let started = false;
  let playing = false;
  let tick = 0;
  let startedAt = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(window.innerWidth * ratio), h = Math.round(window.innerHeight * ratio);
    const scale = Math.max(1, Math.floor(Math.min(w / 160, h / 180)));
    const vw = Math.ceil(w / scale), vh = Math.ceil(h / scale);
    cssPx = scale / ratio;
    canvas.width = vw;
    canvas.height = vh;
    canvas.style.width = vw * cssPx + 'px';
    canvas.style.height = vh * cssPx + 'px';
    document.documentElement.style.setProperty('--px', cssPx + 'px');

    image = ctx.createImageData(vw, vh);
    screen = { w: vw, h: vh, px: new Uint32Array(image.data.buffer) };
    X0 = Math.floor(vw / 2) - 90;
    HY = Math.round(vh * (vh > vw ? 0.42 : 0.52));
    manX = Math.round(toX(302));
    manY = Math.min(HY + 73, vh - 8);

    sky = surface(vw, vh);
    for (let y = 0; y < HY; y++) {
      for (let x = 0; x < vw; x++) {
        sky.px[y * vw + x] = skyPixel((x - X0) / K, HORIZON + (y - HY) / K, x, y);
      }
    }
    ground = buildGround();
    notes = [];
    draw();
  }

  function draw() {
    const scenery = calm.matches ? 10 : tick; // hold the scenery still when asked to
    screen.px.set(sky.px);
    drawDrifters(scenery);
    drawSea(scenery);
    drawGlints(scenery);
    blit(screen, ground, 0, 0);
    drawSparkles(scenery);
    drawMan(tick);
    drawNotes(tick);

    const rise = started ? (tick - startedAt) * 4 : 0;
    const titleY = Math.round(HY * 0.3) - rise;
    if (titleY > -20) {
      blit(screen, TITLE, Math.round((screen.w - TITLE.w) / 2) + 1, titleY);
      if (!started && (calm.matches || tick % 14 < 9)) {
        blit(screen, PRESS, Math.round((screen.w - PRESS.w) / 2), titleY + 24);
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  window.beach = {
    start() {
      if (started) return;
      started = true;
      startedAt = tick;
    },
    setPlaying(value) { playing = value; },
  };

  const FRAME = 1000 / 12;
  let last = 0;
  function loop(now) {
    if (now - last >= FRAME) {
      last = now - last > FRAME * 4 ? now : last + FRAME;
      tick++;
      draw();
    }
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);
})();
