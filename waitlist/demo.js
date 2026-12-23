{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

  /* ---------- Food fan, geometry from AnimatedSplash.tsx ---------- */
  {
    const fan = document.getElementById('fan');
    const items = ['fries', 'taco', 'burger', 'hotdog', 'pizza'];
    const ITEM = 50,
      R = 72,
      SPREAD = 116,
      step = SPREAD / (items.length - 1),
      half = ((SPREAD / 2) * Math.PI) / 180;
    const W = 2 * R * Math.sin(half) + ITEM,
      pivotX = W / 2,
      pivotY = ITEM / 2 + R;
    fan.style.width = W + 'px';
    fan.style.height = R * (1 - Math.cos(half)) + ITEM + 'px';
    fan.innerHTML = items
      .map((n, i) => {
        const deg = -SPREAD / 2 + i * step,
          rad = (deg * Math.PI) / 180;
        return `<img src="a/fan-${n}.png" alt="" style="left:${pivotX + R * Math.sin(rad) - ITEM / 2}px;top:${pivotY - R * Math.cos(rad) - ITEM / 2}px;--r:${deg * 0.6}deg;transform:rotate(${deg * 0.6}deg);animation-delay:${0.52 + i * 0.065}s">`;
      })
      .join('');
  }

  /* =================== THE BLOCK, as a floating island =================== */
  // neighborhood() ported from app/src/lib/block.ts
  function neighborhood(count, seed) {
    let state = 17;
    for (const ch of seed) state = (state * 31 + ch.charCodeAt(0)) >>> 0;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const lots = [],
      seen = new Set(['0,0']),
      edge = [{ x: 0, y: 0 }];
    for (let i = 0; i < count; i++) {
      let choice = 0,
        best = Infinity;
      for (let j = 0; j < edge.length; j++) {
        const cost = Math.hypot(edge[j].x, edge[j].y) + random() * 330;
        if (cost < best) {
          best = cost;
          choice = j;
        }
      }
      const [lot] = edge.splice(choice, 1);
      lots.push(lot);
      for (const dx of [-150, 150])
        for (const dy of [-88, 88]) {
          const x = lot.x + dx,
            y = lot.y + dy,
            key = x + ',' + y;
          if (!seen.has(key)) {
            seen.add(key);
            edge.push({ x, y });
          }
        }
    }
    return lots;
  }
  const CHAINS = [
    'Taco Bell',
    'Chick-fil-A',
    "McDonald's",
    "Wendy's",
    'Chipotle',
    'Popeyes',
    "Raising Cane's",
    'Burger King',
    'Five Guys',
    'KFC',
    'Sonic',
    'In-N-Out',
  ];
  const TOTAL = CHAINS.length;
  const SHOPS = ['taco', 'chicken', 'burger', 'fries'];
  const storefront = (c) =>
    /taco|burrito|chipotle/i.test(c)
      ? 0
      : /chick|kfc|popeyes/i.test(c)
        ? 1
        : /mcdonald|burger|wendy|in-n-out/i.test(c)
          ? 2
          : 3;
  const FRIENDS = ['u_jake', 'u_maya', 'u_priya', 'u_ava', 'u_sam', 'u_dev'];
  const hash = (v) => {
    let n = 0;
    for (const ch of v) n = (36 * n + ch.charCodeAt(0)) >>> 0;
    return n;
  };
  const face = (id) => `a/face${id === 'you' ? 1 : hash(id) % 5}.png`;
  const lots = neighborhood(TOTAL, 'fastfoodleague');

  // Isometric axes: a = x/150 + y/88, b = x/150 - y/88. Lots sit on even (a, b).
  const P = (a, b) => [(150 * (a + b)) / 2, (88 * (a - b)) / 2];
  const la = lots.map((l) => l.x / 150 + l.y / 88),
    lb = lots.map((l) => l.x / 150 - l.y / 88);
  const up3 = (v) => {
    while (((v % 4) + 4) % 4 !== 3) v++;
    return v;
  }; // river meets an edge at b ≡ 3 (mod 4)
  const dn3 = (v) => {
    while (((v % 4) + 4) % 4 !== 3) v--;
    return v;
  };
  const A0 = Math.min(...la) - 3,
    A1 = Math.max(...la) + 3,
    B0 = dn3(Math.min(...lb) - 3),
    B1 = up3(Math.max(...lb) + 3);
  const DEPTH = 120;
  const [lx] = P(A0, B0),
    [rx] = P(A1, B1),
    [, ty] = P(A0, B1),
    [, by] = P(A1, B0);
  const L = lx - 20,
    T = ty - 170,
    WW = rx - lx + 40,
    WH = by + DEPTH + 170 - T;
  const world = document.getElementById('world');
  world.style.width = WW + 'px';
  world.style.height = WH + 'px';
  const zOf = (y) => Math.round(y - T) + 10;

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${L} ${T} ${WW} ${WH}`);
  svg.setAttribute('width', WW);
  svg.setAttribute('height', WH);
  svg.style.left = '0';
  svg.style.top = '0';
  world.append(svg);
  const mk = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).append(e);
    return e;
  };
  const pts = (arr) => arr.map((p) => p.join(',')).join(' ');
  const down = (p, d) => [p[0], p[1] + d];

  // defs: ground patterns, island clip, waterfall gradient
  const defs = mk('defs', {});
  for (const [id, src] of [
    ['gday', 'day'],
    ['gnight', 'night'],
  ]) {
    const pt = mk('pattern', { id, patternUnits: 'userSpaceOnUse', width: 600, height: 528 }, defs);
    mk('image', { href: `a/${src}.png`, width: 600, height: 528 }, pt);
  }
  const top4 = [P(A0, B0), P(A0, B1), P(A1, B1), P(A1, B0)]; // left, top, right, bottom
  const clip = mk('clipPath', { id: 'isl' }, defs);
  mk('polygon', { points: pts(top4) }, clip);
  for (const [id, c] of [
    ['fallg', '#6bcddd'],
    ['fallgn', '#52618e'],
  ]) {
    const fg = mk('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    mk('stop', { offset: '0', 'stop-color': c }, fg);
    mk('stop', { offset: '.7', 'stop-color': c, 'stop-opacity': '.9' }, fg);
    mk('stop', { offset: '1', 'stop-color': c, 'stop-opacity': '0' }, fg);
  }

  // Side faces: front-left (edge b = B0) and front-right (edge a = A1)
  const [pL, pT, pR, pB] = top4;
  const faceL = [pL, pB, down(pB, DEPTH), down(pL, DEPTH)],
    faceR = [pB, pR, down(pR, DEPTH), down(pB, DEPTH)];
  mk('polygon', { points: pts(faceL), class: 'soil1' });
  mk('polygon', { points: pts(faceR), class: 'soil2' });
  for (const d of [48, 82]) {
    mk('path', { d: `M${down(pL, d)} L${down(pB, d)}`, class: 'strata' });
    mk('path', { d: `M${down(pB, d)} L${down(pR, d)}`, class: 'strata' });
  }
  mk('polygon', { points: pts([pL, pB, down(pB, 18), down(pL, 18)]), class: 'lip1' });
  mk('polygon', { points: pts([pB, pR, down(pR, 18), down(pB, 18)]), class: 'lip2' });
  // Waterfall where the river (a = 1) leaves the left face
  {
    const w0 = P(0.62, B0),
      w1 = P(1.38, B0),
      drop = DEPTH + 150;
    mk('polygon', { points: pts([w0, w1, down(w1, drop), down(w0, drop)]), class: 'fall' });
    for (let k = 0; k < 4; k++) {
      const t = 0.2 + k * 0.2,
        x = w0[0] + (w1[0] - w0[0]) * t,
        y = w0[1] + (w1[1] - w0[1]) * t;
      mk('path', {
        d: `M${x} ${y + 6} L${x} ${y + drop - 30}`,
        class: 'fallline',
        style: `animation-delay:${-k * 0.23}s`,
      });
    }
    const mid = P(1, B0);
    mk('ellipse', { cx: mid[0], cy: mid[1] + 8, rx: 40, ry: 12, class: 'spray' });
  }
  mk('path', {
    d: `M${pL} L${pB} L${pR} L${down(pR, DEPTH)} L${down(pB, DEPTH)} L${down(pL, DEPTH)} Z`,
    class: 'edgeline',
  });

  // Top surface, clipped to the island
  const topG = mk('g', { 'clip-path': 'url(#isl)' });
  mk('rect', { x: L, y: T, width: WW, height: WH, fill: 'url(#gday)' }, topG);
  mk('rect', { x: L, y: T, width: WW, height: WH, fill: 'url(#gnight)', class: 'n' }, topG);
  let river = '';
  for (let x = Math.floor(L / 300) * 300 - 300; x <= L + WW; x += 300)
    river += `M${x} ${88 - (x * 88) / 150} c105 -10 175 -166 300 -176 `;
  mk('path', { d: river, class: 'l bk', 'stroke-width': 59 }, topG);
  mk('path', { d: river, class: 'l wt', 'stroke-width': 50 }, topG);
  mk(
    'path',
    {
      d: river,
      class: 'l gl',
      'stroke-width': 3,
      'stroke-dasharray': '12 47 6 20',
      'stroke-linecap': 'round',
    },
    topG,
  );
  const layers = [
    ['cb', 45],
    ['bk', 41],
    ['rd', 29],
    ['mk', 2],
  ].map(([c, w]) => [mk('g', {}, topG), c, w]);
  const shadowsG = mk('g', {}, topG);
  mk('polygon', { points: pts(top4), class: 'edgeline' });

  const drawn = new Set();
  const lotPieces = lots.map(() => ({ paths: [], marks: [] }));
  function addEdge(x1, y1, x2, y2, owner) {
    const key = [x1, y1, x2, y2].join(',');
    if (drawn.has(key)) return;
    drawn.add(key);
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (const [g, c, w] of layers) {
      const p = mk(
        'path',
        {
          d: `M${x1} ${y1} L${x2} ${y2}`,
          class: `l ${c} edge`,
          'stroke-width': w,
          'stroke-linecap': 'round',
        },
        g,
      );
      if (c === 'mk') {
        p.setAttribute('stroke-dasharray', '11 12');
        if (owner) {
          p.classList.add('off');
          owner.marks.push(p);
        }
      } else if (owner) {
        p.style.strokeDasharray = len;
        p.style.strokeDashoffset = len;
        owner.paths.push([p, len]);
      }
    }
  }
  // streets() from BlockLandscape.tsx; each road belongs to the first lot that needs it
  function lotEdges({ x, y }, owner) {
    for (const side of [-1, 1]) {
      const a = x + side * 150;
      for (const end of [-1, 1]) {
        const b = y + end * 88;
        if (side === end && 88 * x + 150 * b === 150 * 88) continue;
        addEdge(a, y, x, b, owner);
        if (88 * a + 150 * y === 150 * 88) addEdge(a, y, a + side * 92, y - end * 54, owner);
        if (88 * x + 150 * b === 150 * 88) addEdge(x, b, x - side * 92, b + end * 54, owner);
      }
    }
  }
  {
    const [x0, y0] = P(A0 - 1, -1),
      [x1, y1] = P(A1 + 1, -1);
    addEdge(x0, y0, x1, y1, null);
  }
  lots.forEach((lot, i) => lotEdges(lot, lotPieces[i]));

  // Scenery from sceneryProps(), only on diamonds fully on the island, never on a lot
  const ART = [
    [150, 94, 'woods'],
    [150, 103, 'park'],
    [150, 94, 'pond'],
    [150, 94, 'glen'],
  ];
  const occupied = new Set(lots.map((p) => p.x + ',' + p.y));
  function sprite(src, x, y, w, h, flip, z, cls) {
    const i = new Image();
    i.src = src;
    i.alt = '';
    i.className = cls;
    i.style.cssText = `left:${x - L}px;top:${y - T}px;width:${w}px;height:${h}px;z-index:${z}${flip ? ';transform:scaleX(-1)' : ''}`;
    world.append(i);
    return i;
  }
  for (let a = A0 + 1; a <= A1 - 1; a++)
    for (let b = B0 + 1; b <= B1 - 1; b++) {
      if (((a % 2) + 2) % 2 || ((b % 2) + 2) % 2) continue;
      const [x, y] = P(a, b),
        i = Math.round(x / 150),
        j = Math.round(y / 88);
      if (occupied.has(x + ',' + y)) continue;
      const v = (Math.imul(i + 17, 73856093) ^ Math.imul(j + 83, 19349663)) >>> 0;
      const bank = Math.abs(Math.abs(88 * x + 150 * y - 150 * 88) - 150 * 88) < 1;
      const away = bank ? Math.sign(88 * x + 150 * y - 150 * 88) : 0;
      const kind = bank ? 3 : [0, 3, 0, 1, 3, 0, 2, 3, 1, 3, 0, 0, 2][v % 13];
      const size = bank ? 0.6 : 0.66 + (v % 21) / 100;
      const px = x + (v % 11) - 5 + away * 10,
        py = y + (v % 7) - 3 + away * 12,
        flip = v % 2 === 0;
      const [w, h, n] = ART[kind],
        ax = w / 2,
        ay = h - 34;
      for (const m of ['d', 'n'])
        sprite(
          `a/${n}${m === 'n' ? '-night' : ''}.png`,
          px - (flip ? w - ax : ax) * size,
          py - ay * size,
          w * size,
          h * size,
          flip,
          zOf(py),
          m,
        );
    }
  const staticCount = world.children.length;

  // Cars on the main street, fading in and out at the island's edges
  const cars = [0, 1].map(() => {
    const c = new Image();
    c.src = 'a/car.png';
    c.alt = '';
    c.className = 'car';
    c.style.cssText = 'left:0;top:0;width:44px;height:40px;opacity:0';
    world.append(c);
    return c;
  });
  function runCars() {
    cars.forEach((c, k) => {
      c.getAnimations().forEach((a) => a.cancel());
      if (reduce.matches) {
        c.style.display = 'none';
        return;
      }
      c.style.display = '';
      const [x0, y0] = P(A0 + 0.3, -1),
        [x1, y1] = P(A1 - 0.3, -1);
      const tf = (x, y) => `translate(${x - L - 21}px,${y - T - 27}px)`;
      c.animate(
        [
          { transform: tf(x0, y0), opacity: 0 },
          { opacity: 1, offset: 0.05 },
          { opacity: 1, offset: 0.95 },
          { transform: tf(x1, y1), opacity: 0 },
        ],
        { duration: 9000, iterations: Infinity, delay: -k * 4500 },
      );
    });
  }

  // Clouds drifting over, each with its shadow on the grass
  const clouds = [0, 1, 2].map((k) => {
    const el = document.createElement('div');
    el.className = 'cloud';
    el.innerHTML =
      '<svg viewBox="0 0 200 90" aria-hidden="true"><path d="M30 80c-16 0-26-10-26-22s11-22 26-21c3-17 18-29 36-29 15 0 28 8 34 21 5-3 11-5 18-5 18 0 32 13 32 29 15 1 26 12 26 24 0 2 0 3-1 4Z" fill="#fff"/></svg>';
    const w = [260, 200, 230][k];
    el.style.width = w + 'px';
    el.style.height = w * 0.45 + 'px';
    world.append(el);
    const sh = mk('ellipse', { rx: w * 0.42, ry: w * 0.16, class: 'cshadow' }, shadowsG);
    return { el, sh, w, k };
  });
  function runClouds() {
    clouds.forEach(({ el, sh, w, k }) => {
      el.getAnimations().forEach((a) => a.cancel());
      sh.getAnimations().forEach((a) => a.cancel());
      if (reduce.matches) {
        el.style.display = 'none';
        sh.style.display = 'none';
        return;
      }
      const y = T + 60 + k * 170,
        ys = [P(0, 4)[1], P(2, -2)[1], P(4, 0)[1]][k];
      const from = L - w,
        to = L + WW,
        dur = [38000, 52000, 45000][k],
        delay = -[8000, 30000, 18000][k];
      el.animate(
        [
          { transform: `translate(${from - L}px,${y - T}px)` },
          { transform: `translate(${to - L}px,${y - T + 60}px)` },
        ],
        { duration: dur, iterations: Infinity, delay },
      );
      sh.animate(
        [
          { transform: `translate(${from + w / 2 + 60}px,${ys}px)` },
          { transform: `translate(${to + w / 2 + 60}px,${ys + 60}px)` },
        ],
        { duration: dur, iterations: Infinity, delay },
      );
    });
  }

  // Locked lots
  const lotEls = lots.map((lot) => {
    const d = document.createElement('div');
    d.className = 'lot';
    d.style.cssText = `left:${lot.x - 95 - L}px;top:${lot.y - 56 - T}px;z-index:${zOf(lot.y)}`;
    d.innerHTML =
      '<svg viewBox="0 0 190 112" aria-hidden="true"><polygon points="95,3 187,56 95,109 3,56"/></svg>';
    world.append(d);
    return d;
  });

  /* ----- Shops, lamps and roads: built once, switched on lot by lot as the story scrolls ----- */
  const FACE = {
    jake: 'a/face0.png',
    maya: 'a/face2.png',
    dev: 'a/face3.png',
    priya: 'a/face4.png',
    sam: 'a/face1.png',
  };
  const PINS = [
    [null, 'maya'],
    ['maya'],
    ['dev'],
    ['priya', 'jake'],
    ['sam'],
    ['jake'],
    ['maya', 'dev'],
    ['priya'],
    ['sam'],
    ['dev'],
    ['jake'],
    ['maya'],
  ];
  const shopEls = lots.map((lot, i) => {
    const kind = storefront(CHAINS[i]),
      sign = CHAINS[i].replace(/^Raising Cane['’]s$/i, 'Cane’s').toUpperCase();
    const [a, b] = PINS[i];
    const el = document.createElement('div');
    el.className = 'shop off';
    el.style.cssText = `left:${lot.x - 76 - L}px;top:${lot.y - 142 - T}px;z-index:${zOf(lot.y)}`;
    // Taco Bell's main face is the moving avatar, so only the second visitor sits in its pin
    el.innerHTML = `<img class="d" src="a/${SHOPS[kind]}.png" alt=""><img class="n" src="a/${SHOPS[kind]}-night.png" alt=""><span class="sign" style="font-size:${Math.min(10, 88 / sign.length)}px;color:${kind === 3 ? '#FFF8E1' : '#000'}">${esc(sign)}</span><span class="pin${i % 2 ? ' b' : ''}">${a ? `<img src="${FACE[a]}" alt="">` : '<span style="width:42px;height:42px"></span>'}${b ? `<img src="${FACE[b]}" alt="">` : ''}</span>`;
    world.append(el);
    const side = i % 2 ? 1 : -1,
      x = lot.x + side * 98,
      y = lot.y + 2,
      flip = side > 0;
    const lamps = [
      [20, 48.5, 4.75, 46, 'lamp', 'd'],
      [37.5, 58, 9.75, 56, 'lamp-night', 'n'],
    ].map(([w, h, ax, ay, src, m]) =>
      sprite(
        `a/${src}.png`,
        x - (flip ? w - ax : ax),
        y - ay,
        w,
        h,
        flip,
        zOf(y),
        m + ' lampi off',
      ),
    );
    return { el, lamps };
  });
  let shown = -1;
  function setCount(n) {
    if (n === shown) return;
    shown = n;
    lots.forEach((_, i) => {
      const on = i < n;
      shopEls[i].el.classList.toggle('off', !on);
      shopEls[i].lamps.forEach((l) => l.classList.toggle('off', !on));
      lotPieces[i].paths.forEach(([p, len]) => {
        p.style.strokeDashoffset = on ? 0 : len;
      });
      lotPieces[i].marks.forEach((p) => p.classList.toggle('off', !on));
      lotEls[i].classList.toggle('gone', on);
      lotEls[i].classList.toggle('next', i === n);
    });
  }
  const restart = () => {
    runCars();
    runClouds();
  };
  reduce.addEventListener('change', restart);
  restart();

  /* ----- Rivalry tug of war, from RivalryTug.tsx ----- */
  const friesSVG = (
    right,
  ) => `<g transform="${right ? 'translate(283 0) scale(-1 1)' : 'translate(77 0)'}">
  <path d="M-14 92l-9 19 5 9M12 92l24 20" stroke-width="6"/>
  <path d="M-27 108q7 2 12 0 9 0 10 6l3 7h-27q-5-4 2-13ZM29 110l11-5q10-5 15 4l2 5-23 9Z" fill="#fff"/>
  <path d="M-29 117h25m37 2 22-9" stroke-width="2"/>
  <g transform="rotate(-12 0 82)">
    <path d="M-27 67L-42 27l11-4 8 17-3-29 12-2 4 25L-8 5H4l1 29 9-23 11 4-6 24 10-16 10 6-16 36Z" fill="#FFBD26"/>
    <path d="M-37 39Q-8 54 33 39L25 97Q-4 103-26 95Z" fill="${right ? '#8DBAF3' : '#ED4B36'}"/>
    <path d="M-8 57l9 5m19-7-9 6" stroke-width="4"/>
    <path d="M-1 64v4m16-5v4" stroke-width="4.3"/>
    <path id="mouth${right ? 'R' : 'L'}" d="M3 74h11"/>
    <path d="M-20 76q0 8 14 8L28 77M28 61q8 0 19 10" stroke-width="5"/>
  </g>
  <path d="M22 79q-5-10 3-12-1-5 4-4 5-3 9 2 7 1 4 9 0 9-12 10-5 1-8-5ZM45 77q-4-11 3-12 3-5 7-2 11-1 9 10-1 10-13 9Z" fill="#fff"/>
  <path d="M31 66l1 4m5-3 1 3m15-5v4m5-3v3" stroke-width="2"/></g>`;
  document.getElementById('tug').innerHTML =
    `<svg viewBox="0 0 360 155" stroke-linecap="round" aria-hidden="true"><path d="M12 134H348" stroke="#BAA67B" stroke-width="1.6" stroke-dasharray="4 6"/><path d="M180 44v98" stroke="#977D4F" stroke-width="1.8" stroke-dasharray="3 6"/><path d="M174 143l6-9 6 9Z" fill="#000"/></svg>
   <svg id="tugm" viewBox="0 0 360 155" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" fill="none" aria-hidden="true">
     <path d="M108 72H252" stroke-width="9"/><path d="M108 72H252" stroke="#CD914E" stroke-width="4"/><path d="M108 72H252" stroke="#FFDF90" stroke-width="3.5" stroke-dasharray="4 6"/>
     ${friesSVG(false)}${friesSVG(true)}
     <path d="M175 74l-6 30 11-5 8 7-2-32" fill="#ED4B36"/><rect x="172" y="65" width="16" height="13" rx="4" fill="#FFCE37"/><path d="M178 65l4 13" stroke-width="2"/></svg>`;
  const mouth = (n) => (n === 0 ? 'M3 74h11' : n > 0 ? 'M3 72q6 7 12-1' : 'M3 76q6-6 12-2');

  /* ----- Badge grid, from ProfileParts.tsx ----- */
  {
    const I = {
      crown:
        '<path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14"/>',
      cash: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
      cup: '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8 1-6h2"/>',
      shield:
        '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
      globe:
        '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
      trophy:
        '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    };
    const B = [
      ['Drive-Thru Demon', 'crown', 'Dec 15'],
      ['Big Spender', 'cash', 'Nov 2'],
      ['Baja Blast Addict', 'cup', 'Nov 20'],
      ['Loyal Soldier', 'shield', 'Dec 4'],
      ['The Tourist', 'globe', null, '7/10'],
      ['Heavyweight Champ', 'trophy', null, null],
    ];
    document.getElementById('bgrid').innerHTML = B.map(
      ([n, ic, date, prog]) =>
        `<div class="btile"><span class="bi" style="background:${date ? '#D90000' : '#F3E3B0'}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${date ? '#fff' : '#9C8A5A'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[ic]}</svg></span><b>${n}</b>${date ? `<small>${date}</small>` : prog ? `<span class="pb"><i></i></span><small>${prog}</small>` : '<small>#1 everyone</small>'}</div>`,
    ).join('');
  }

  /* =================== The scroll story =================== */
  // Scroll positions (in screen heights) where each scene starts; the last TR of each is the hand-off to the next.
  const S = [0, 1.9, 3.0, 4.1, 5.2],
    END = 5.9,
    TR = 0.5;
  const story = document.getElementById('story'),
    design = document.getElementById('design'),
    svis = document.getElementById('svis');
  const isl = document.getElementById('islw'),
    frame = document.getElementById('frame'),
    aJake = document.getElementById('aJake'),
    aYou = document.getElementById('aYou');
  const sts = [...document.querySelectorAll('.sx')],
    dots = [...document.querySelectorAll('#dots i')];
  const cards = ['cVisit', 'cProf', 'cRiv', 'cRank'].map((id) => document.getElementById(id));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const DW = 560,
    DH = 640;
  // Camera keyframes: scale, the world point it looks at, and where that point sits in the scene
  const lot0 = lots[0];
  const K = [
    {
      s: (DW * 1.08) / (rx - lx),
      wx: (lx + rx) / 2 - L,
      wy: (ty + by + DEPTH) / 2 - T,
      px: DW / 2,
      py: DH / 2,
    },
    { s: 1.05, wx: lot0.x - L, wy: lot0.y - 70 - T, px: DW / 2, py: 230 },
    { s: 1.7, wx: lot0.x - L, wy: lot0.y - 70 - T, px: DW / 2, py: 230 },
  ];
  const camAt = (a, b, t) => {
    const s = Math.exp(lerp(Math.log(a.s), Math.log(b.s), t));
    const wx = lerp(a.wx, b.wx, t),
      wy = lerp(a.wy, b.wy, t),
      px = lerp(a.px, b.px, t),
      py = lerp(a.py, b.py, t);
    return { s, tx: px - wx * s, ty: py - wy * s };
  };
  // Where avatars land in each card: measured from the cards' placeholder slots
  let slots = {};
  function measure() {
    const at = (el) => {
      let x = 0,
        y = 0,
        e = el;
      while (e && e !== design) {
        x += e.offsetLeft;
        y += e.offsetTop;
        e = e.offsetParent;
      }
      return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2, d: el.offsetWidth };
    };
    const blks = [...document.querySelectorAll('#cRank .blk')],
      keep = blks.map((b) => b.style.height);
    blks.forEach((b) => {
      b.style.height = b.dataset.h + 'px';
    });
    for (const id of ['slotProf', 'slotRivYou', 'slotRivJake', 'slotRankJake', 'slotRankYou'])
      slots[id] = at(document.getElementById(id));
    blks.forEach((b, k) => {
      b.style.height = keep[k];
    });
  }
  const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), d: lerp(a.d, b.d, t) });
  const place = (el, p, op) => {
    el.style.transform = `translate(${p.x - p.d / 2}px,${p.y - p.d / 2}px) scale(${p.d / 104})`;
    el.style.opacity = op;
  };

  function fitStory() {
    story.style.height = (END + 1) * innerHeight + 'px';
    const z = Math.min(svis.clientWidth / DW, svis.clientHeight / DH);
    design.style.transform = `scale(${z})`;
    measure();
    update();
  }
  function update() {
    const pos = clamp((scrollY - story.offsetTop) / innerHeight, 0, END);
    let i = S.length - 1;
    for (let k = 0; k < S.length - 1; k++)
      if (pos < S[k + 1]) {
        i = k;
        break;
      }
    const holdEnd = i < S.length - 1 ? S[i + 1] - TR : END;
    const u = i < S.length - 1 ? smooth(clamp((pos - holdEnd) / TR)) : 0;
    const f = i + u;
    const q = (k) => (k < i ? 1 : k > i ? 0 : clamp((pos - S[i]) / (holdEnd - S[i])));

    // Text: a plain crossfade
    sts.forEach((el, k) => {
      const d = f - k,
        o = clamp(1 - Math.abs(d) * 2.4);
      el.style.opacity = o;
      el.style.transform = `translateY(${-d * 18}px)`;
      el.style.visibility = o ? 'visible' : 'hidden';
    });
    dots.forEach((el, k) => el.classList.toggle('on', Math.round(f) === k));

    // The Block: shops unlock as you scroll, then the camera dives into Taco Bell
    setCount(Math.min(TOTAL, 1 + Math.floor(q(0) * 12)));
    const cam = f <= 1 ? camAt(K[0], K[1], f) : camAt(K[1], K[2], clamp(f - 1));
    world.style.transform = `translate(${cam.tx}px,${cam.ty}px) scale(${cam.s})`;
    const islOp = f <= 1 ? 1 : clamp(1 - (f - 1) * 2.2);
    isl.style.opacity = islOp;
    isl.style.visibility = islOp ? 'visible' : 'hidden';
    // From scene 1 the map closes into a rounded window
    const w = smooth(clamp(f * 1.4)),
      ins = lerp(-60, 16, w),
      rad = lerp(0, 28, w);
    isl.style.clipPath = w > 0 ? `inset(${ins}px round ${rad}px)` : 'none';
    frame.style.opacity = Math.min(w, islOp);

    // Cards: each fades out before the next fades in; only the avatars travel between them
    cards.forEach((el, k) => {
      const d = f - (k + 1),
        o = clamp(1 - Math.abs(d) * 2.2);
      el.style.opacity = o;
      el.style.visibility = o ? 'visible' : 'hidden';
      el.style.transform = `translateY(${-d * 26}px) scale(${1 - Math.abs(d) * 0.05})`;
    });

    // Jake: a face on the map, then his profile photo, his side of the rivalry, then #1 on the podium
    const pin = {
      x: cam.tx + (lot0.x - L) * cam.s,
      y: cam.ty + (lot0.y - 115 - T) * cam.s,
      d: 42 * cam.s,
    };
    let jp;
    if (f <= 1) jp = pin;
    else if (f <= 2) jp = mix(pin, slots.slotProf, f - 1);
    else if (f <= 3) jp = mix(slots.slotProf, slots.slotRivJake, f - 2);
    else jp = mix(slots.slotRivJake, slots.slotRankJake, f - 3);
    place(aJake, jp, 1);
    const ring = clamp((f - 1.4) * 2.5);
    aJake.children[0].style.opacity = ring;
    aJake.children[1].style.opacity = ring;
    // You: join at the rivalry, then take #2
    const yp =
      f <= 3
        ? { ...slots.slotRivYou, d: slots.slotRivYou.d * lerp(0.5, 1, clamp(f - 2)) }
        : mix(slots.slotRivYou, slots.slotRankYou, f - 3);
    place(aYou, yp, clamp((f - 2.45) * 2.5));
    aYou.children[0].style.opacity = 0;

    // Scene details, driven by the same scroll
    cards[0].querySelectorAll('.vrow').forEach((r, k) => {
      const o = clamp((f - 0.55 - k * 0.12) * 5);
      r.style.opacity = o;
      r.style.transform = `translateY(${(1 - o) * 10}px)`;
    });
    document.getElementById('pPts').textContent = Math.round(210 * smooth(clamp((f - 1.5) * 2)));
    document.querySelectorAll('#bgrid .btile').forEach((b, k) => {
      const o = clamp((f - 1.55 - k * 0.05) * 5);
      b.style.opacity = o;
      b.style.transform = `scale(${lerp(0.6, 1, smooth(o))})`;
    });
    const t3 = smooth(q(3)),
      mine = Math.round(lerp(86, 131, t3)),
      theirs = Math.round(lerp(112, 118, t3)),
      gap = Math.abs(mine - theirs);
    document.getElementById('rMine').textContent = mine;
    document.getElementById('rTheirs').textContent = theirs;
    document.getElementById('rLead').textContent =
      gap === 0
        ? 'Dead heat.'
        : `${mine > theirs ? 'You lead' : 'Jake leads'} by ${gap} ${gap === 1 ? 'pt' : 'pts'}`;
    const pull = clamp((72 * (theirs - mine)) / (mine + theirs), -21, 21);
    document.getElementById('tugm').style.transform = `translateX(${(pull / 360) * 100}%)`;
    document.getElementById('mouthL').setAttribute('d', mouth(mine - theirs));
    document.getElementById('mouthR').setAttribute('d', mouth(theirs - mine));
    const rise = smooth(clamp((f - 3.3) * 1.8));
    document.querySelectorAll('#cRank .blk').forEach((b) => {
      b.style.height = b.dataset.h * rise + 'px';
    });
    document.querySelectorAll('#rlist .brow').forEach((r, k) => {
      const o = clamp((f - 3.45 - k * 0.1) * 4.5);
      r.style.opacity = o;
      r.style.transform = `translateY(${(1 - o) * 12}px)`;
    });
  }
  {
    let raf = 0;
    addEventListener(
      'scroll',
      () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(update);
      },
      { passive: true },
    );
    new ResizeObserver(fitStory).observe(svis);
    addEventListener('resize', fitStory);
    document.fonts?.ready.then(fitStory);
    fitStory();
  }

  /* ---------- Segmented control ---------- */
  function segment(el, onPick) {
    const pill = el.querySelector('i'),
      btns = [...el.querySelectorAll('button')];
    const place = (b) => {
      pill.style.width = b.offsetWidth + 'px';
      pill.style.transform = `translateX(${b.offsetLeft - 2}px)`;
    };
    btns.forEach((b) =>
      b.addEventListener('click', () => {
        btns.forEach((x) => x.setAttribute('aria-pressed', x === b));
        place(b);
        onPick(b.dataset.v);
      }),
    );
    new ResizeObserver(() =>
      place(btns.find((b) => b.getAttribute('aria-pressed') === 'true')),
    ).observe(el);
  }

  /* =================== Live Hall of Shame =================== */
  // Title art from HallOfShameHeader.tsx: "Hall of", the SHAME stamp and the fries, in its 624 x 150 viewBox
  {
    const SHAME = [
      [
        0,
        'M1227 1446V1130Q1104 1185 987.0 1213.0Q870 1241 766 1241Q628 1241 562.0 1203.0Q496 1165 496 1085Q496 1025 540.5 991.5Q585 958 702 934L866 901Q1115 851 1220.0 749.0Q1325 647 1325 459Q1325 212 1178.5 91.5Q1032 -29 731 -29Q589 -29 446.0 -2.0Q303 25 160 78V403Q303 327 436.5 288.5Q570 250 694 250Q820 250 887.0 292.0Q954 334 954 412Q954 482 908.5 520.0Q863 558 727 588L578 621Q354 669 250.5 774.0Q147 879 147 1057Q147 1280 291.0 1400.0Q435 1520 705 1520Q828 1520 958.0 1501.5Q1088 1483 1227 1446Z',
      ],
      [1390, 'M188 1493H573V924H1141V1493H1526V0H1141V633H573V0H188Z'],
      [3019, 'M1094 272H492L397 0H10L563 1493H1022L1575 0H1188ZM588 549H997L793 1143Z'],
      [4519, 'M188 1493H678L1018 694L1360 1493H1849V0H1485V1092L1141 287H897L553 1092V0H188Z'],
      [6472, 'M188 1493H1227V1202H573V924H1188V633H573V291H1249V0H188Z'],
    ];
    document.getElementById('hos').innerHTML =
      `<text x="0" y="96" font-family="JetBrains Mono, ui-monospace, monospace" font-weight="700" font-size="60" letter-spacing="-1.9" fill="#000">Hall of</text>
     <g class="stamp" id="stamp"><g transform="translate(9 0) rotate(-5 381 73)" fill="#c7150c">
       <rect x="252" y="29" width="251" height="88" fill="none" stroke="#c7150c" stroke-width="6" rx="9"/>
       <g transform="translate(266 99) scale(0.028641150783457487 -0.034)">${SHAME.map(([x, d]) => `<path transform="translate(${x})" d="${d}"/>`).join('')}</g>
     </g></g>
     <g class="fries" id="fries"><g transform="translate(575 76) rotate(9)" stroke="#100e09" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
       <path fill="#ffbe2a" d="M-30 4L-44 -40L-31 -44L-20 -24L-23 -53L-8 -54L-5 -22L3 -61L18 -58L13 -25L25 -49L39 -44L22 9Z"/>
       <path fill="#eb4736" d="M-41 -12Q0 9 39 -12L29 45H-30Z"/>
       <path fill="none" d="M-10 13v5m19 -5v5M-7 31q7 -6 14 0"/>
     </g></g>`;
  }
  document.getElementById('hos2').innerHTML = document
    .getElementById('hos')
    .innerHTML.replace(/ (id|class)="(stamp|fries)"/g, '');
  const restamp = () => {
    for (const id of ['stamp', 'fries']) {
      const g = document.getElementById(id);
      g.style.animation = 'none';
      g.getBBox();
      g.style.animation = '';
    }
  };

  const FLAME =
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="#F5C46B" stroke="#E65747" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>';
  const FLAME_HOT = FLAME.replace('fill="#F5C46B"', 'fill="#FF8A3D"');
  const CROWN =
    '<svg width="34" height="34" viewBox="0 0 24 24" fill="#F5C46B" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14"/></svg>';
  // Avatar tones from ui.tsx: ink and primary are dark with cream letters
  const TONE = {
    ink: ['#000', '#FFF8E1'],
    win: ['#F3E3B0', '#000'],
    highlight: ['#EAD9A0', '#000'],
    soft: ['#F3E3B0', '#000'],
    red: ['#D90000', '#fff'],
  };
  const PL = (id, label, pts, streak, tone, move) => ({ id, label, pts, streak, tone, move });
  const BOARDS = {
    friends: [
      PL('jake', 'Jake', 142, 14, 'ink', 1),
      PL('maya', 'Maya', 118, 6, 'win', -1),
      PL('dev', 'Dev', 97, 3, 'highlight', 0),
      PL('priya', 'Priya', 84, 9, 'ink', 2),
      PL('ava', 'Ava', 71, 0, 'soft', -1),
      PL('sam', 'Sam', 63, 2, 'highlight', -1),
      PL('me', 'You', 0, 0, 'red', 0),
    ],
    everyone: [
      PL('jakeyb', '@jakeyb', 312, 30, 'ink', 0),
      PL('baja', '@bajablaster', 288, 21, 'win', 1),
      PL('nugget', '@nuggetgoblin', 251, 9, 'highlight', -1),
      PL('sauce', '@sauceboss', 240, 4, 'soft', 2),
      PL('melt', '@mcflurrymel', 226, 0, 'ink', -1),
      PL('fbg', '@friesbeforeguys', 214, 12, 'highlight', 0),
      PL('me', 'You', 0, 0, 'red', 0),
    ],
  };
  const TOP = 6; // podium + list show the top six; you're pinned below
  const OUTSIDE = 4812; // your rank on Everyone before you score anything
  const PLACES = [
    [1, 100, '#F5C46B', '#F5C46B', 48],
    [0, 128, '#E65747', '#FF8A3D', 64],
    [2, 82, '#FFF8E1', '#FFF8E1', 48],
  ];
  let which = 'friends';
  const sorted = () => [...BOARDS[which]].sort((x, y) => y.pts - x.pts);
  function rankOf(list, id) {
    const i = list.findIndex((r) => r.id === id) + 1;
    if (id !== 'me' || which !== 'everyone' || i <= TOP) return i;
    const floor = list[TOP - 1].pts; // last of the shown top six
    return (
      TOP +
      Math.max(
        1,
        Math.round(
          (OUTSIDE - TOP) * (1 - Math.min(1, list.find((r) => r.id === 'me').pts / floor)) ** 2,
        ),
      )
    );
  }
  const avatar = (r, size, spin) => {
    const [bg, fg] = TONE[r.tone],
      a = `<span class="av" style="width:${size}px;height:${size}px;background:${bg};color:${fg};font-size:${Math.round(size * 0.4)}px">${esc(r.label.replace(/^@/, '').charAt(0).toUpperCase())}</span>`;
    return r.streak >= 7 ? `<span class="ring fire${spin ? ' spin' : ''}">${a}</span>` : a;
  };
  const streakBadge = (d) =>
    d >= 2 ? `<span class="badge">${d >= 7 ? FLAME_HOT : FLAME}${d}</span>` : '';
  const moveHTML = (n) =>
    `<span class="mv" style="color:${n === 0 ? '#5C5C5C' : n > 0 ? '#3F7A1E' : '#D90000'}" aria-hidden="true">${n === 0 ? '–' : (n > 0 ? '▲' : '▼') + Math.abs(n)}</span>`;
  let boardZ = 1;
  const podEl = document.getElementById('podium'),
    listEl = document.getElementById('list'),
    mineEl = document.getElementById('mine');
  let bumped = null;

  function render(animate) {
    // FLIP: remember where every player sits before rebuilding
    const before = new Map();
    if (animate)
      for (const el of document.querySelectorAll('#board [data-id]'))
        before.set(el.dataset.id, el.getBoundingClientRect());
    const list = sorted(),
      top = list.slice(0, TOP);
    podEl.innerHTML = PLACES.map(([i, h, fill, ring, size]) => {
      const r = top[i];
      const first = i === 0;
      const av =
        r.streak >= 7
          ? avatar(r, size, first)
          : `<span class="ring" style="border-color:${ring}">${avatar(r, size)}</span>`;
      return `<div class="spot" role="listitem" data-id="${r.id}" aria-label="Rank ${i + 1}, ${esc(r.label)}, ${r.pts} points">
      ${first ? `<span class="crown">${CROWN}</span>` : ''}${av}
      <span class="nm">${esc(r.label)}</span>
      <div class="blk${first ? ' first' : ''}" style="height:${h}px;background:${fill}"><b>${i + 1}</b><small data-pts="${r.id}">${r.pts} pts</small>${r.streak >= 2 && h >= 100 ? `<span class="st">${r.streak >= 7 ? FLAME_HOT : FLAME}${r.streak} day streak</span>` : ''}</div>
    </div>`;
    }).join('');
    listEl.innerHTML = top
      .slice(3)
      .map(
        (
          r,
          k,
        ) => `<div class="brow${r.id === 'me' ? ' me' : ''}" role="listitem" data-id="${r.id}" aria-label="Rank ${k + 4}, ${esc(r.label)}, ${r.pts} points">
      <span class="rk">${k + 4}</span>${avatar(r, 36)}<span class="nm"><span>${esc(r.label)}</span>${streakBadge(r.streak)}</span>${moveHTML(r.move)}<span class="pt" data-pts="${r.id}">${r.pts}</span></div>`,
      )
      .join('');
    // Your pinned card, as in MyCard: rank, what it takes to climb, progress to the next player
    const me = list.find((r) => r.id === 'me'),
      rk = rankOf(list, 'me'),
      i = list.indexOf(me);
    const ahead = i > 0 ? list[i - 1] : null,
      toPass = ahead ? ahead.pts - me.pts + 1 : null;
    const receipts = toPass ? Math.ceil(toPass / 30) : 0;
    const note =
      toPass === null
        ? 'You’re on top. Stay there.'
        : `Log ${receipts} ${receipts === 1 ? 'receipt' : 'receipts'} to climb`;
    mineEl.innerHTML = `<div class="top">${avatar(me, 44)}<div class="who"><b>#${rk.toLocaleString('en-US')} · You</b><small>${note}</small></div><span class="pt" data-pts="me">${me.pts}</span></div>
    <div class="bot"><div class="track"><i style="width:${Math.max(4, Math.min(100, toPass === null ? 100 : (me.pts / (me.pts + toPass)) * 100))}%"></i></div>
    <button type="button" class="logbtn" id="logme"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Log a receipt</button></div>`;
    document.getElementById('logme').onclick = () => score('me');
    if (!animate || reduce.matches) return;
    for (const el of document.querySelectorAll('#board [data-id]')) {
      const was = before.get(el.dataset.id);
      if (!was) continue;
      const now = el.getBoundingClientRect(),
        dx = was.left - now.left,
        dy = was.top - now.top;
      if (Math.abs(dx) + Math.abs(dy) > 1)
        el.animate(
          [{ transform: `translate(${dx / boardZ}px,${dy / boardZ}px)` }, { transform: 'none' }],
          { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
    }
    if (bumped)
      document.querySelectorAll(`[data-pts="${bumped}"]`).forEach((e) => e.classList.add('bump'));
  }

  const liveEl = document.getElementById('live');
  let liveT;
  function toast(r, chain, n) {
    liveEl.innerHTML = `${avatar(r, 28)}<span>${r.id === 'me' ? 'You' : esc(r.label)} logged ${esc(chain)} <b>+${n}</b></span>`;
    liveEl.classList.add('on');
    clearTimeout(liveT);
    liveT = setTimeout(() => liveEl.classList.remove('on'), 2200);
  }
  function score(id) {
    const list = sorted(),
      leader = list[0].id;
    const r = BOARDS[which].find((x) => x.id === id);
    const n = 7 + Math.floor(Math.random() * 24); // one visit, capped at $30
    const old = new Map(list.map((x, i) => [x.id, i]));
    r.pts += n;
    const now = sorted();
    now.forEach((x, i) => {
      x.move += old.get(x.id) - i;
    });
    bumped = id;
    render(true);
    bumped = null;
    toast(r, CHAINS[Math.floor(Math.random() * CHAINS.length)], n);
    if (now[0].id !== leader && !reduce.matches) restamp();
  }
  // Friends keep logging runs while the board is on screen; lower ranks score more often, so places swap
  let scoreTimer;
  function scheduleScore() {
    scoreTimer = setTimeout(
      () => {
        const pool = sorted()
          .filter((player) => player.id !== 'me')
          .slice(0, TOP);
        const totalWeight = (pool.length * (pool.length + 1)) / 2;
        let weight = Math.random() * totalWeight;
        let index = 0;
        while ((weight -= index + 1) > 0) index++;
        score(pool[index].id);
        scheduleScore();
      },
      2300 + Math.random() * 1400,
    );
  }

  let boardVisible = false;
  function syncScoreTimer() {
    clearTimeout(scoreTimer);
    if (boardVisible && !reduce.matches) scheduleScore();
  }
  new IntersectionObserver(([entry]) => {
    boardVisible = entry.isIntersecting;
    syncScoreTimer();
  }).observe(document.getElementById('board'));
  reduce.addEventListener('change', syncScoreTimer);
  render(false);
  {
    const arena = document.getElementById('arena');
    const fit = document.getElementById('fit');

    function fitBoard() {
      if (!arena.clientHeight) return;

      const height = fit.offsetHeight;
      const depth = 16; // Space for the offset back card.
      boardZ = Math.min(1, arena.clientHeight / (height + depth));
      fit.style.transform = `scale(${boardZ})`;
      fit.style.marginBottom = `${-(1 - boardZ) * height}px`;
    }

    new ResizeObserver(fitBoard).observe(arena);
    document.fonts?.ready.then(fitBoard);
  }
  segment(document.getElementById('bseg'), (v) => {
    which = v;
    render(false);
    if (!reduce.matches) restamp();
  });

  // Tilt toward the pointer
  {
    const arena = document.getElementById('arena'),
      tilt = document.getElementById('tilt');
    let raf = 0;
    arena.addEventListener('pointermove', (e) => {
      if (reduce.matches || e.pointerType !== 'mouse') return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const b = arena.getBoundingClientRect(),
          nx = (e.clientX - b.left) / b.width - 0.5,
          ny = (e.clientY - b.top) / b.height - 0.5;
        tilt.style.transform = `rotateY(${-9 + nx * 14}deg) rotateX(${4 - ny * 10}deg)`;
      });
    });
    arena.addEventListener('pointerleave', () => {
      tilt.style.transform = '';
    });
  }
}
