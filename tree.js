'use strict';
// The second scene: a couple under a hidden wishing tree, acting out the poem.
//   line 0  leaves part and the couple is standing below the boughs
//   line 1  he leans in to whisper, then both bow their heads and it goes quiet
//   line 2  his wish rises and the fireflies draw a heart with the two of them in it
//   line 3  her wish rises to the big bud; it opens and the whole tree blossoms
window.WishingTree = (() => {
  const { rgb, surface, dot, blit, outlined, stamp, capsule, dither, smooth, hash, BAYER } = window.Pixels;

  // ---------------------------------------------------------------------------
  // The couple. Change these colours to change how they look.
  // ---------------------------------------------------------------------------
  const HIM = {
    h: '#241f33', H: '#4a4770', s: '#dba36f', S: '#b67b4c', e: '#1a1626', m: '#7d2f35',
    top: '#f3efe2', topShade: '#c3cbe0', legs: '#4a78a8', legsShade: '#365c87', shoes: '#e9e2d0',
  };
  const HER = {
    h: '#3a2230', H: '#6d4356', s: '#e6b385', S: '#c08a5e', e: '#1a1626', m: '#a8394f',
    top: '#f58fc4', topShade: '#c763a4', legs: '#e6b385', legsShade: '#c08a5e', shoes: '#fefaef',
  };
  const paint = (look) => Object.fromEntries(Object.entries(look).map(([k, v]) => [k, rgb(v)]));
  const him = paint(HIM), her = paint(HER);

  const C = paint({
    ink: '#12143a', night1: '#171a45', night2: '#26306e', night3: '#355a97', night4: '#4c9bb6', night5: '#8fd6cf',
    moon: '#fefaef', moonShade: '#e2dcd3', star: '#e8f6ff', sea: '#1f6f98', seaDark: '#185a84', seaGlint: '#8fe6ee',
    hill: '#1c3563', grass: '#1a3f5c', grassLit: '#28677a', grassDark: '#131b40', blade: '#358a8c',
    bark: '#6a4b6c', barkLit: '#96709a', barkDark: '#3f2c52',
    leaf1: '#16405c', leaf2: '#1f6675', leaf3: '#31958e', leaf4: '#74cfae',
    curtain1: '#0f2a45', curtain2: '#174a62', curtain3: '#237583', curtain4: '#3fa596',
    fly: '#fff3a6', flyDim: '#c9a94f', white: '#ffffff', cream: '#fefaef',
    pink: '#f7b9ee', pinkPale: '#fbdcf8', pinkDeep: '#e578c8', bud: '#c884c4', cyan: '#8ff3f5', gold: '#ffd76a', heart: '#f58fc4',
    string: '#a9b7d8',
  });

  const HIS_HEAD = [
    '...hhhhhh....',
    '..hhhHHhhhh..',
    '.hhhHHhhhhhh.',
    '.hhhhhhhhhhs.',
    '.hhhhhhsssss.',
    '.hhhshssssss.',
    '.hhsssssssss.',
    '..hssssssssss',
    '..ssssssmsss.',
    '...ssssssmm..',
    '...Sssssss...',
    '.....SSSS....',
  ];
  const HER_HEAD = [
    '....hhhhhh...',
    '..hhhhHHhhhh.',
    '.hhhhhhHHhhhh',
    '.shhhhhhhhhhh',
    '.sssshhhhhhhh',
    '.sssssshhhhhh',
    '.ssssssshhhhh',
    'sssssssshhhhh',
    '.sssmsssshhhh',
    '..mmsssshhhhh',
    '...sssssShhhh',
    '....SSSS.hhhh',
  ];
  const LEAF = ['...aa....', '.aabbaa..', 'aabbbbba.', '.aabbbbaa', '...aaabb.'];
  const TINY_COUPLE = ['.n...n.', 'nnn.nnn', '.n...n.', 'nnnnnnn', '.n..nnn', 'n.n.n.n'];

  // blobs of foliage, back to front: x and y from the middle of the tree, radius
  const CANOPY = [
    [-20, -108, 24], [12, -112, 25], [40, -104, 24], [-50, -100, 23], [66, -92, 21], [-72, -86, 19],
    [84, -80, 14], [-88, -76, 12], [28, -90, 20], [-32, -88, 19], [-2, -92, 20], [54, -80, 15], [-58, -78, 14],
  ];
  const TAG_SPOTS = [-82, -66, -52, -3, 10, 48, 62, 78];

  let w, h, cx, groundY, spread, him0, her0, pair, focusY;
  let back, tree, leaves, curtain, halfCurtain, buds, tags, stars, heartEdge, heartFill;

  // ---------------------------------------------------------------------------
  // Still parts, drawn once per screen size
  // ---------------------------------------------------------------------------
  function buildBack() {
    const s = surface(w, h);
    const horizon = groundY - 24;
    const ramp = [C.night1, C.night2, C.night3, C.night4, C.night5];
    const wide = w > 260;
    const moonX = wide ? cx - 126 : cx - 46, moonY = wide ? 36 : Math.max(18, groundY - 152);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const glow = Math.max(0, 1 - Math.hypot(x - cx, (y - focusY) * 1.1) / 115);
        const moonDistance = Math.hypot(x - moonX, y - moonY);
        const halo = Math.max(0, 1 - moonDistance / 46);
        const level = Math.min(3.99, 2.6 * (Math.max(0, y) / horizon) ** 1.4 + glow * 1.5 + halo * 0.9);
        let c = dither(ramp[Math.floor(level)], ramp[Math.floor(level) + 1], level % 1, x, y);
        if (moonDistance < 13) {
          const crater = Math.hypot(x - moonX + 4, y - moonY - 3) < 3.2 || Math.hypot(x - moonX - 5, y - moonY + 4) < 2.2;
          c = crater || Math.hypot(x - moonX + 3, y - moonY + 3) > 13.5 ? C.moonShade : C.moon;
        }
        if (y >= horizon) c = hash(x >> 2, y) > 0.7 ? C.sea : C.seaDark;
        if (y >= horizon && Math.abs(x - moonX) < 9 && hash(x >> 1, y * 3) > 0.45) c = C.seaGlint;

        // the hollow: ground climbs away on both sides, which is what hides the tree
        const away = Math.abs(x - cx);
        const rise = 40 * smooth((away - 84) / 90);
        const hillTop = groundY + 2 - 16 * smooth((away - 48) / 44) - rise + Math.sin(x / 13) * 2 + Math.sin(x / 5);
        if (y > hillTop) c = C.hill;
        const top = groundY - 5 - 15 * smooth((away - 74) / 80) + Math.sin(x / 9) * 0.8;
        if (y > top) {
          const light = 1 - Math.hypot((x - cx) / 100, (y - groundY - 1) / 11);
          c = y < top + 1.2 ? C.blade : dither(C.grass, C.grassLit, light * 1.5, x, y);
          c = dither(c, C.grassDark, (y - groundY - 4) / 10, x, y);
        }
        s.px[y * w + x] = c;
      }
    }
    // blades of grass along the edge
    for (let x = 0; x < w; x += 3) {
      const top = groundY - 5 - 15 * smooth((Math.abs(x - cx) - 74) / 80);
      const tall = 1 + Math.floor(hash(x, 3) * 4);
      for (let i = 0; i < tall; i++) dot(s, x + (i > 2 ? 1 : 0), Math.round(top) - i, C.blade);
    }
    for (let i = 0; i < (w * (h - groundY)) / 260; i++) {
      const x = Math.floor(hash(i, 61) * w), y = Math.floor(groundY + 14 + hash(i, 62) * (h - groundY - 14));
      for (const [dx, tall] of [[-1, 1], [0, 3], [1, 2]]) for (let k = 0; k < tall; k++) dot(s, x + dx, y - k, C.grass);
      if (i % 5 === 0) dot(s, x, y - 3, i % 10 ? C.bud : C.string);
    }
    stars = [];
    for (let i = 0; i < Math.round((w * horizon) / 420); i++) {
      const x = Math.floor(hash(i, 1) * w), y = Math.floor(hash(i, 2) * horizon * 0.8);
      if (Math.hypot(x - moonX, y - moonY) > 18) stars.push([x, y]);
    }
    return s;
  }

  function buildTree() {
    const s = surface(w, h);
    const tx = cx + 30, fork = groundY - 58;
    const lean = (u) => 3 * Math.sin(u * 2.4);
    // trunk
    for (let y = fork; y <= groundY + 2; y++) {
      const u = (y - fork) / (groundY + 2 - fork);
      const half = 6 + 9 * u ** 4;
      const mid = tx + lean(u);
      for (let x = Math.round(mid - half); x <= mid + half; x++) {
        const side = (x - mid) / half;
        const groove = hash(Math.round(x - lean(u)), y >> 3) > 0.78;
        dot(s, x, y, side < -0.45 ? C.barkLit : side > 0.4 || groove ? C.barkDark : C.bark);
      }
    }
    // boughs, reaching out over the couple
    const bough = (points, r) => points.slice(1).forEach(([x, y], i) => {
      const [px, py] = points[i];
      const thick = r * (1 - i / points.length);
      capsule(s, cx + px * spread, groundY + py, cx + x * spread, groundY + y, thick, C.bark);
      capsule(s, cx + px * spread, groundY + py - thick * 0.6, cx + x * spread, groundY + y - thick * 0.6, 0.6, C.barkLit);
    });
    const start = 30 / spread;
    bough([[start, -54], [6, -68], [-28, -73], [-60, -72], [-84, -66]], 4);
    bough([[start, -56], [14, -84], [-14, -100]], 4);
    bough([[start, -56], [48, -72], [74, -72], [88, -68]], 4);

    leaves = surface(w, h);
    for (const [bx, by, r] of CANOPY) {
      const x0 = cx + bx * spread, y0 = groundY + by, rr = r * (0.55 + 0.45 * spread);
      for (let y = Math.floor(y0 - rr - 3); y <= y0 + rr + 3; y++) {
        for (let x = Math.floor(x0 - rr - 3); x <= x0 + rr + 3; x++) {
          const dx = x - x0, dy = y - y0;
          const ragged = (hash(Math.floor(x / 3) + bx, Math.floor(y / 2)) - 0.5) * 5;
          if (Math.hypot(dx, dy) > rr + ragged) continue;
          const light = 1.55 - (dx * 0.45 + dy * 0.95) / rr * 1.35 + (hash(x >> 1, y) - 0.5) * 0.7;
          const tones = [C.leaf1, C.leaf2, C.leaf3, C.leaf4];
          const level = Math.max(0, Math.min(2.99, light));
          dot(leaves, x, y, dither(tones[Math.floor(level)], tones[Math.floor(level) + 1], level % 1, x, y));
        }
      }
    }
    const edged = outlined(leaves, C.ink);
    blit(s, edged, 0, 0);
    return s;
  }

  const leafAt = (x, y) => x >= 0 && y >= 0 && x < w && y < h && leaves.px[y * w + x];

  function buildDetails() {
    // small buds all over the canopy; they open outward from the big one
    buds = [];
    for (let i = 0; i < 1500 && buds.length < 150 * spread + 20; i++) {
      const x = Math.round(cx + (hash(i, 11) * 2 - 1) * 104 * spread);
      const y = Math.round(groundY - 134 + hash(i, 12) * 78);
      if (!leafAt(x, y) || !leafAt(x, y - 2) || !leafAt(x, y + 2)) continue;
      const far = Math.hypot(x - pair, y - focusY);
      if (far < 13 || buds.some((b) => Math.hypot(b.x - x, b.y - y) < 6)) continue;
      buds.push({ x, y, far, color: [C.pink, C.pinkPale, C.white, C.pinkDeep][Math.floor(hash(i, 13) * 4)] });
    }
    tags = TAG_SPOTS.map((spot, i) => {
      const x = Math.round(cx + spot * spread);
      let y = groundY - 44;
      while (y > groundY - 110 && !leafAt(x, y)) y--;
      return { x, y, length: 4 + Math.floor(hash(i, 21) * 5), color: [C.pink, C.cyan, C.cream, C.gold][i % 4] };
    });
    // a heart, as an outline for the fireflies and a filled shape inside
    heartEdge = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      heartEdge.push([
        Math.round(pair + 1.12 * 16 * Math.sin(a) ** 3),
        Math.round(focusY - 1.12 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))),
      ]);
    }
    heartFill = [];
    for (let y = -18; y <= 18; y++) {
      for (let x = -18; x <= 18; x++) {
        const u = x / 13.2, v = -y / 13.2 + 0.12;
        if ((u * u + v * v - 1) ** 3 - u * u * v ** 3 < 0) heartFill.push([x, y]);
      }
    }
  }

  function buildCurtain() {
    halfCurtain = Math.ceil(w / 2) + 40;
    const s = surface(halfCurtain, h);
    const edge = (y) => halfCurtain - 12 + 7 * Math.sin(y / 11) + 4 * Math.sin(y / 4.3);
    for (let y = 0; y < h; y++) for (let x = 0; x < edge(y) - 5; x++) s.px[y * s.w + x] = C.curtain1;
    const tones = [[C.curtain1, C.curtain2], [C.curtain2, C.curtain2], [C.curtain2, C.curtain3], [C.curtain3, C.curtain4]];
    for (let i = 0, y = -4; y < h; y += 4) {
      for (let x = -4; x < halfCurtain; x += 6, i++) {
        const lx = Math.round(x + hash(i, 31) * 5), ly = Math.round(y + hash(i, 32) * 4);
        if (lx + 5 > edge(ly)) continue;
        const [a, b] = tones[Math.min(3, Math.floor(hash(i, 33) * 4.4))];
        stamp(s, hash(i, 34) > 0.5 ? LEAF : [...LEAF].reverse(), { a, b }, lx, ly);
      }
    }
    return outlined(s, C.ink);
  }

  function build(width, height) {
    w = width;
    h = height;
    cx = Math.round(w / 2);
    groundY = h > w ? Math.round(h * 0.7) : h - 44;
    spread = Math.min(1, (w / 2 - 3) / 100);
    pair = cx - Math.round(22 * spread) - 3;
    him0 = pair - 12;
    her0 = pair + 12;
    focusY = groundY - 92;
    back = buildBack();
    tree = buildTree();
    buildDetails();
    curtain = buildCurtain();
  }

  // ---------------------------------------------------------------------------
  // Moving parts
  // ---------------------------------------------------------------------------
  function drawCurtain(screen, shut) {
    const rest = w > 260 ? 20 : 0; // on wide screens a few leaves stay at the edges
    const reach = Math.round(rest + (halfCurtain - rest) * shut);
    for (let y = 0; y < h; y++) {
      for (let i = 0; i < reach; i++) {
        const c = curtain.px[y * curtain.w + curtain.w - reach + i];
        if (!c) continue;
        dot(screen, i, y, c);
        dot(screen, w - 1 - i, y, c);
      }
    }
  }

  function spark(screen, x, y, r, color) {
    x = Math.round(x);
    y = Math.round(y);
    for (let j = -r; j <= r; j++) {
      for (let i = Math.abs(j) - r; i <= r - Math.abs(j); i++) dot(screen, x + i, y + j, color);
    }
  }

  // A wish: a bright drop of light with a fading tail.
  function drawWish(screen, fromX, toXPos, p, t, color) {
    if (p <= 0 || p >= 1) return;
    const at = (q) => [
      fromX + (toXPos - fromX) * smooth(q) + Math.sin(q * 9) * 5 * (1 - q),
      groundY - 22 + (focusY - groundY + 22) * q,
    ];
    for (let i = 9; i > 0; i--) {
      const q = p - i * 0.025;
      if (q > 0 && (i + t) % 2) spark(screen, ...at(q), i < 4 ? 1 : 0, i < 5 ? color : C.flyDim);
    }
    spark(screen, ...at(p), 3, color);
    spark(screen, ...at(p), 2, C.white);
  }

  function drawPerson(screen, look, head, x, side, pose) {
    // side: 1 faces right (him), -1 faces left (her)
    const s = surface(40, 48);
    const mid = 20, feet = 44;
    const isHer = side < 0;
    // legs
    for (let y = feet - 14; y < feet; y++) {
      for (const lx of isHer ? [-3, 1] : [-4, 1]) {
        for (let i = 0; i < (isHer ? 2 : 4); i++) dot(s, mid + lx + i, y, i === (isHer ? 1 : 3) ? look.legsShade : look.legs);
      }
    }
    for (const lx of isHer ? [-4, 0] : [-4, 1]) {
      for (let i = 0; i < (isHer ? 3 : 5); i++) dot(s, mid + lx + i, feet, look.shoes);
    }
    // shirt, or a dress that catches the wind
    for (let y = feet - 28; y < feet - (isHer ? 6 : 13); y++) {
      const down = y - (feet - 28);
      const half = isHer ? (down < 9 ? 3.6 : 3.6 + (down - 9) * 0.32) : 4;
      const flutter = isHer && down > 15 ? pose.sway : 0;
      for (let i = Math.ceil(-half); i < half; i++) {
        const shade = side > 0 ? i < -half + 2 : i > half - 3;
        const pleat = isHer && down > 11 && (i + 20) % 4 === 0;
        dot(s, mid + i + flutter, y, shade || pleat ? look.topShade : look.top);
      }
    }
    // her hair falls down her back
    if (isHer) {
      for (let y = 0; y < 13; y++) {
        for (let i = 0; i < 4 - (y > 9 ? 1 : 0); i++) dot(s, mid + 2 + i + (y > 6 ? pose.sway : 0), feet - 29 + y, i === 1 && y < 9 ? look.H : look.h);
      }
    }
    // head
    const hx = mid - 6 + pose.lean, hy = feet - 40 + pose.bow;
    stamp(s, head, look, hx, hy);
    const eye = isHer ? 3 : 9;
    if (pose.eyesClosed) {
      for (let i = -1; i <= 1; i++) dot(s, hx + eye + i, hy + 6, look.S);
      dot(s, hx + eye, hy + 7, look.S);
    } else {
      dot(s, hx + eye, hy + 5 + pose.look, look.e);
      dot(s, hx + eye, hy + 6 + pose.look, look.e);
    }
    const body = outlined(s, C.ink);
    // near arm goes over the body
    const arm = surface(40, 48);
    const shoulder = [mid, feet - 25];
    const elbow = [mid + side * pose.elbow[0], feet + pose.elbow[1]];
    const hand = [mid + side * pose.hand[0], feet + pose.hand[1]];
    capsule(arm, ...shoulder, ...elbow, 1.5, look.topShade);
    capsule(arm, ...elbow, ...hand, 1.2, look.s);
    blit(body, arm, 0, 0);
    blit(screen, body, x - mid, groundY - feet);
  }

  const POSES = {
    holding: { hand: [11, -17], elbow: [4, -18] },
    whisper: { hand: [8, -29], elbow: [6, -20] },
    resting: { hand: [3, -13], elbow: [2, -19] },
    wishing: { hand: [6, -23], elbow: [3, -18] },
  };

  function drawBloom(screen, x, y, p, t) {
    if (p <= 0) {
      // closed bud
      for (let j = -4; j <= 4; j++) {
        const half = Math.round(3 * Math.sqrt(1 - (j / 5) ** 2) * (j < 0 ? 0.7 : 1));
        for (let i = -half; i <= half; i++) dot(screen, x + i, y + j, i < 0 ? C.pink : C.pinkDeep);
      }
      for (let i = -2; i <= 2; i++) dot(screen, x + i, y + 4, C.leaf4);
      return;
    }
    const s = surface(40, 40);
    for (const [count, reach, r, color, turn] of [[6, 9, 5.2, C.pinkDeep, 0.5], [6, 6.5, 4.6, C.pink, 0], [5, 3.4, 3.2, C.pinkPale, 0.3]]) {
      for (let k = 0; k < count; k++) {
        const a = ((k + turn) / count) * Math.PI * 2 - Math.PI / 2;
        const px = 20 + Math.cos(a) * reach * p, py = 20 + Math.sin(a) * reach * p;
        capsule(s, px, py, px, py, Math.max(1, r * (0.4 + 0.6 * p)), color);
      }
    }
    capsule(s, 20, 20, 20, 20, 2.3 * p + 0.5, C.gold);
    // rays of light
    if (p > 0.5) {
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + 0.3;
        const far = 19 + ((t >> 1) + k * 3) % 8;
        dot(screen, Math.round(x + Math.cos(a) * far), Math.round(y + Math.sin(a) * far), C.gold);
        dot(screen, Math.round(x + Math.cos(a) * (far + 1)), Math.round(y + Math.sin(a) * (far + 1)), C.white);
      }
    }
    blit(screen, outlined(s, C.ink), x - 20, y - 20);
  }

  // cue(line, word) gives the frame at which that word is typed, or Infinity.
  function draw(screen, t, cue, calm) {
    const since = (at, length) => (t < at ? 0 : calm ? 1 : Math.min(1, (t - at) / length));
    const air = calm ? 0 : t; // everything that only drifts

    const quiet = since(cue(1, 'and a quiet'), 30);
    const hisWish = since(cue(2, 'wished'), 34);
    const heartDraws = since(cue(2, 'wished') + 30, 24);
    const heartFills = since(cue(2, 'happiness'), 20);
    const heartPair = since(cue(2, 'together'), 6);
    const heartGoes = since(cue(3, 'While') + 4, 22);
    const herWish = since(cue(3, 'selflessly'), 40);
    const opens = since(cue(3, 'blossom'), 26);
    const bloomAt = cue(3, 'blossom') + 10;
    const after = since(cue(3, 'first') + 30, 10);

    screen.px.set(back.px);
    stars.forEach(([x, y], i) => {
      const phase = (air + i * 13) % 50;
      if (phase > 6) dot(screen, x, y, C.star);
      if (i % 6 === 0 && phase > 34) spark(screen, x, y, 1, C.star);
    });
    blit(screen, tree, 0, 0);

    // paper wishes turning in the breeze
    tags.forEach((tag, i) => {
      const sway = Math.sin(air / 13 + i * 1.7) * 1.6;
      for (let k = 1; k <= tag.length; k++) dot(screen, tag.x + Math.round((sway * k) / 12), tag.y + k, C.string);
      const x = tag.x + Math.round(sway), y = tag.y + tag.length;
      for (let j = 0; j < 8; j++) {
        for (let k = -2; k <= 2; k++) {
          const rim = j === 0 || j === 7 || Math.abs(k) === 2;
          dot(screen, x + k, y + j, rim ? C.ink : (j === 3 || j === 5) && k > -1 ? C.bark : tag.color);
        }
      }
    });

    // blossoms spread out from the big one
    buds.forEach((bud, i) => {
      const age = t < bloomAt ? -1 : calm ? 99 : t - bloomAt - bud.far * 0.75;
      if (age < 0) {
        if (i % 2) dot(screen, bud.x, bud.y, C.bud);
        return;
      }
      const r = age < 4 ? 1 : 2;
      for (let j = -r; j <= r; j++) {
        for (let k = -r; k <= r; k++) {
          if (Math.abs(j) + Math.abs(k) <= r && !(r === 2 && j === 0 && k === 0)) dot(screen, bud.x + k, bud.y + j, bud.color);
        }
      }
      dot(screen, bud.x, bud.y, age < 4 ? C.white : C.gold);
    });

    drawBloom(screen, pair, focusY, opens, air);

    // the heart sits over the bud until her wish begins
    if (heartFills > 0 && heartGoes < 1) {
      const beat = !calm && t % 14 < 3 ? 1 : 0; // a little hop
      for (const [x, y] of heartFill) {
        const px = pair + x, py = focusY + y - beat;
        const grain = BAYER[(y & 3) * 4 + (x & 3)];
        if (grain < heartFills && grain >= heartGoes) dot(screen, px, py, x + y < -12 ? C.pinkPale : C.heart);
      }
      if (heartPair > 0 && heartGoes < 0.4) stamp(screen, TINY_COUPLE, { n: C.cream }, pair - 3, focusY - 4 - beat);
    }

    // the couple
    const bowed = quiet > 0.3;
    const whispering = t >= cue(1, "Let's") + 4 && !bowed;
    const sway = calm ? 0 : Math.round(Math.sin(t / 11) * 0.8);
    const breath = calm ? 0 : Math.floor(t / 12) % 2 && !bowed ? 1 : 0;
    const heSees = opens > 0.4;
    drawPerson(screen, her, HER_HEAD, her0, -1, {
      ...(after ? POSES.holding : bowed ? POSES.wishing : whispering ? POSES.resting : POSES.holding),
      lean: whispering ? -1 : after ? -1 : 0, bow: bowed && !after ? 2 : 0, eyesClosed: bowed && !after, look: whispering ? 0 : after ? 0 : -breath, sway,
    });
    drawPerson(screen, him, HIS_HEAD, him0, 1, {
      ...(after ? POSES.holding : bowed ? POSES.wishing : whispering ? POSES.whisper : POSES.holding),
      lean: whispering ? 3 : after ? 1 : 0, bow: bowed && !heSees ? 2 : 0, eyesClosed: bowed && !heSees, look: heSees && !after ? -1 : 0, sway,
    });
    if (whispering && !calm) {
      for (let i = 0; i < 3; i++) {
        const age = (t + i * 6) % 18;
        dot(screen, pair + 1 + (i % 2), groundY - 36 - Math.floor(age / 2) - i, C.cream);
      }
    }

    drawWish(screen, him0 + 6, pair, hisWish, t, C.gold);
    drawWish(screen, her0 - 6, pair, herWish, t, C.pink);

    // fireflies: drifting, then gathered in a slow ring, then a heart, then free again
    for (let i = 0; i < 26; i++) {
      const roamX = cx + (hash(i, 41) * 2 - 1) * Math.min(w * 0.46, 150) + Math.sin(air / 21 + i) * 9;
      const roamY = groundY - 8 - hash(i, 42) * 92 + Math.sin(air / 15 + i * 2.1) * 6;
      const a = (i / 26) * Math.PI * 2 + air / 40;
      const ringX = pair + Math.cos(a) * 31, ringY = groundY - 24 + Math.sin(a) * 24;
      const gather = smooth(quiet), shape = smooth(heartDraws), free = smooth(heartGoes);
      let x = roamX + (ringX - roamX) * gather, y = roamY + (ringY - roamY) * gather;
      x += (heartEdge[i][0] - x) * shape;
      y += (heartEdge[i][1] - y) * shape;
      x += (roamX - x) * free;
      y += (roamY - y) * free;
      const lit = shape > 0.9 && free === 0 ? true : (air + i * 11) % 34 < 24;
      if (i > 15 && gather === 0) continue; // a few more arrive when it goes quiet
      if (lit) spark(screen, x, y, shape > 0.9 && free < 0.1 ? 1 : i % 3 ? 0 : 1, C.fly);
      else dot(screen, Math.round(x), Math.round(y), C.flyDim);
    }

    // petals on the wind
    if (!calm && t > bloomAt) {
      for (let i = 0; i < 34; i++) {
        const born = bloomAt + 14 + i * 5;
        if (t < born) continue;
        const life = 110 + Math.floor(hash(i, 51) * 40), age = (t - born) % life;
        const x = Math.round(cx + (hash(i, 52) * 2 - 1) * 96 * spread - age * 0.32 + Math.sin(age / 8 + i) * 5);
        const y = Math.round(groundY - 104 + hash(i, 53) * 34 + age * 0.75);
        if (y > groundY + 4) continue;
        const color = i % 3 ? C.pink : C.pinkPale;
        dot(screen, x, y, color);
        dot(screen, x + ((age >> 2) % 2 ? 1 : 0), y + ((age >> 2) % 2 ? 0 : 1), color);
      }
    }
  }

  return { build, draw, drawCurtain, captionTop: () => groundY + (h > w ? 20 : 11) };
})();
