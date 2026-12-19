// Predatuh's Leoniduh Edituh - GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
//
// GARAGE THEMES (1.4.0, Predatuh, Dec 16 2026): rooms drawn behind a car in the 3D views, each built here in code like
// the Studio hall (viewer3d.js garageRoom): nothing is downloaded, every picture is drawn on a canvas. Each room is a
// group with the same chunk names as the game's room file (bd_floor always drawn, bd_ceil hidden from above, bd_wall
// and props cut away towards the camera), so viewer3d.js treats them all alike. The car stands at the origin, facing
// the camera's home side (-z).
//
//   shop     Custom shop          a clean, bright mod shop: epoxy floor, turntable, tire racks, tool wall, LED panels
//   chop     Chop shop            a run-down shop: oil-stained concrete, rusty tin walls, bare bulbs, parts everywhere
//   neon     Neon night garage    black glossy floor, pink and cyan tubes, a neon sign, a lit vending machine
//   studio   White photo studio   a white infinity cove under softboxes
//   parking  Underground parking  low concrete deck, pillars, painted bays, fluorescent tubes, exit signs
//   sunset   Sunset lot           an open parking lot under a Vice-sunset sky, palms and a skyline
//
// THEME_ROOMS[key] = {make(aniso, texSize), look}: look is viewer3d.js's room look (clear colour, image-based light,
// the studio lights' colour and strength, lamps, tone) plus amb (the light the room is seen in while its reflection
// is made) and fit ([length, height]: a vehicle longer or taller than that makes the room grow with it).

import * as THREE from 'three';

// every background a car view can show, in the order the menus list them (viewer3d.js backdropStyle keys; 'plain' is
// the "Simple background" choice, no room)
export const GARAGE_THEMES = [
  ['room', 'Game mod shop'], ['shop', 'Custom shop'], ['chop', 'Chop shop'], ['neon', 'Neon night garage'],
  ['studio', 'White photo studio'], ['parking', 'Underground parking'], ['sunset', 'Sunset lot'], ['hall', 'Studio hall'],
  ['plain', 'Plain'],
];
export const THEME_KEYS = GARAGE_THEMES.map(t => t[0]);

// ------------------------------------------------------------------ the kit every room is drawn with
function kit(aniso, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const between = (a, b) => a + rnd() * (b - a);
  // a canvas picture: repeated (a floor, a wall) unless clamp; srgb colours
  const tex = (w, h, draw, rx = 1, ry = 1, clamp = false) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    return t;
  };
  // a soft round mark, wrapped around the edges so a repeated picture shows no seam
  const blot = (g, w, h, x, y, r, col, wrap = true) => {
    for (const ox of wrap ? [-w, 0, w] : [0]) for (const oy of wrap ? [-h, 0, h] : [0]) {
      const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  };
  // fine grain over the whole picture
  const grain = (g, w, h, amt) => {
    const im = g.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(im, 0, 0);
  };
  const std = o => new THREE.MeshStandardMaterial(o);
  const basic = o => new THREE.MeshBasicMaterial(o);
  // a light source's own surface (a tube, a panel, a bulb): bright, and what the paint reflects
  const glow = (c, i) => std({color: 0x000000, emissive: c, emissiveIntensity: i, roughness: 1, metalness: 0});
  const grp = (n, to) => { const g = new THREE.Group(); g.name = n; to.add(g); return g; };
  const put = (to, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  const box = (to, mat, w, h, d, x, y, z) => put(to, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const cyl = (to, mat, r, h, x, y, z, seg = 24, r2 = r) => put(to, new THREE.CylinderGeometry(r, r2, h, seg), mat, x, y, z);
  // a flat picture facing +z (rx, ry turn it)
  const plane = (to, mat, w, h, x, y, z, rx = 0, ry = 0) => { const m = put(to, new THREE.PlaneGeometry(w, h), mat, x, y, z); m.rotation.set(rx, ry, 0); return m; };
  // the floor: a big square, running on past the walls (a cut-away wall still leaves floor, not nothing)
  const floor = (root, mat, size) => { const g = grp('bd_floor', root); plane(g, mat, size, size, 0, 0, 0, -Math.PI / 2); return g; };
  const ceiling = (root, mat, w, d, h) => { const g = grp('bd_ceil', root); plane(g, mat, w, d, 0, h, 0, Math.PI / 2); return g; };
  // a wall, looked at from inside: x along it, the room on its +z side
  const wall = (root, x, z, ry) => { const g = grp('bd_wall', root); g.position.set(x, 0, z); g.rotation.y = ry; return g; };
  // the four walls of a room 2X wide and 2Z deep: fn(group, length, which) draws each ('back' +z, 'front' -z, 'left' -x, 'right' +x)
  const walls = (root, X, Z, fn) => {
    fn(wall(root, 0, Z, Math.PI), X * 2, 'back'); fn(wall(root, 0, -Z, 0), X * 2, 'front');
    fn(wall(root, -X, 0, Math.PI / 2), Z * 2, 'left'); fn(wall(root, X, 0, -Math.PI / 2), Z * 2, 'right');
  };
  // a picture's copy with its own repeat (one texture, drawn once, shared)
  const rep = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  // painted words, a sign: text on a transparent picture, with a glow when shine is given
  const words = (w, h, lines, clamp = true) => tex(w, h, (g, W, H) => {
    for (const L of lines) {
      g.font = L.font; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (L.bg) { g.fillStyle = L.bg; g.fillRect(0, 0, W, H); }
      if (L.shine) { g.shadowColor = L.shine; g.shadowBlur = L.blur || 28; }
      if (L.stroke) { g.lineWidth = L.width || 8; g.strokeStyle = L.stroke; g.lineJoin = 'round'; g.strokeText(L.text, W / 2, L.y * H); }
      if (L.fill) { g.fillStyle = L.fill; g.fillText(L.text, W / 2, L.y * H); }
      g.shadowBlur = 0;
    }
  }, 1, 1, clamp);
  // a tire on its side or standing (axis: 'y' lying flat, 'x' facing ±x, 'z' facing ±z), with or without a rim
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.23, 28), rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.24, 24);
  const tire = (to, rubber, rim, x, y, z, axis = 'y') => {
    const g = new THREE.Group(); g.position.set(x, y, z); to.add(g);
    g.add(new THREE.Mesh(tireGeo, rubber));
    if (rim) g.add(new THREE.Mesh(rimGeo, rim));
    if (axis === 'x') g.rotation.z = Math.PI / 2; else if (axis === 'z') g.rotation.x = Math.PI / 2;
    return g;
  };
  return {rnd, between, tex, blot, grain, std, basic, glow, grp, put, box, cyl, plane, floor, ceiling, walls, rep, words, tire};
}

// ------------------------------------------------------------------ CUSTOM SHOP
function customShop(aniso = 1, T = 1024) {
  const K = kit(aniso, 1604), {rnd, tex, blot, grain, std, glow, grp, box, cyl, plane, rep, words, tire} = K;
  const X = 11, Z = 13, H = 6.2, FLOOR = 70;
  const root = new THREE.Group(); root.name = 'garage_custom_shop';
  // polished epoxy, big square tiles, a faint checker and dark grout
  const epoxy = tex(T, T, (g, w, h) => {
    g.fillStyle = '#8f9398'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#878b90'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
    for (let i = 0; i < 60; i++) blot(g, w, h, rnd() * w, rnd() * h, w * (0.04 + rnd() * 0.14), 'rgba(255,255,255,0.03)');
    grain(g, w, h, 7);
    const j = Math.max(2, Math.round(w / 300));
    g.fillStyle = 'rgba(28,30,33,0.6)'; for (const p of [0, w / 2]) { g.fillRect(p, 0, j, h); g.fillRect(0, p, w, j); }
  }, FLOOR / 4, FLOOR / 4);
  const fl = K.floor(root, std({map: epoxy, roughness: 0.2, metalness: 0.05}), FLOOR);
  // the turntable painted under the car: graphite with a red ring and fine spokes
  const disc = tex(1024, 1024, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#26282c'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 2;
    for (let a = 0; a < 72; a++) { const t = a * Math.PI / 36; g.beginPath(); g.moveTo(c + Math.cos(t) * c * 0.15, c + Math.sin(t) * c * 0.15); g.lineTo(c + Math.cos(t) * c * 0.92, c + Math.sin(t) * c * 0.92); g.stroke(); }
    g.strokeStyle = '#b3141c'; g.lineWidth = w * 0.025; g.beginPath(); g.arc(c, c, c * 0.955, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#c9ccd1'; g.lineWidth = w * 0.006; g.beginPath(); g.arc(c, c, c * 0.92, 0, Math.PI * 2); g.stroke();
  }, 1, 1, true);
  const tt = new THREE.Mesh(new THREE.CircleGeometry(3.4, 96), std({map: disc, roughness: 0.3, metalness: 0.2}));
  tt.rotation.x = -Math.PI / 2; tt.position.y = 0.004; fl.add(tt);
  // walls: red gloss below, white panels above, a brushed steel trim between
  const panels = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#e4e5e8'; g.fillRect(0, 0, w, h); grain(g, w, h, 4);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, 3, h); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(3, 0, 1, h);
  });
  const slats = tex(64, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#5a5e64'); q.addColorStop(0.15, '#b9bdc2'); q.addColorStop(0.7, '#9da1a6'); q.addColorStop(1, '#3d4045');
    g.fillStyle = q; g.fillRect(0, 0, w, h); });
  const sign = words(2048, 300, [{text: 'LEONIDUH CUSTOMS', font: 'bold 170px "Arial Black", Arial, sans-serif', y: 0.52, fill: '#ffffff', bg: '#b3141c', shine: 'rgba(255,255,255,0.6)', blur: 18}]);
  const M = {
    red: std({color: 0xa8161e, roughness: 0.28, metalness: 0.25}), trim: std({color: 0xb9bcc0, roughness: 0.3, metalness: 0.9}),
    kick: std({color: 0x202226, roughness: 0.6}), steel: std({color: 0x2a2d32, roughness: 0.45, metalness: 0.7}),
    chrome: std({color: 0xdfe3e8, roughness: 0.12, metalness: 1}), gold: std({color: 0xc9a14a, roughness: 0.2, metalness: 1}),
    black: std({color: 0x18191b, roughness: 0.35, metalness: 0.6}), rubber: std({color: 0x111112, roughness: 0.9}),
    shelf: std({color: 0x34383e, roughness: 0.5, metalness: 0.6}), chest: std({color: 0xb0121a, roughness: 0.32, metalness: 0.35}),
    blue: std({color: 0x1f4f9a, roughness: 0.35, metalness: 0.45}), sign: K.basic({map: sign}), lamp: glow(0xffffff, 3.2),
    frame: std({color: 0xd4d6da, roughness: 0.5, metalness: 0.3}),
  };
  K.walls(root, X, Z, (g, len, which) => {
    plane(g, M.kick, len, 0.14, 0, 0.07, 0.006);
    plane(g, M.red, len, 1.3, 0, 0.65, 0);
    box(g, M.trim, len, 0.07, 0.05, 0, 1.33, 0.02);
    plane(g, std({map: rep(panels, len / 1.25, 1), roughness: 0.55}), len, H - 1.36, 0, 1.36 + (H - 1.36) / 2, 0);
    if (which === 'back' || which === 'front') {
      plane(g, std({map: rep(slats, 1, 40), roughness: 0.4, metalness: 0.7}), 5.6, 4.4, 0, 2.2, 0.02);
      box(g, M.steel, 0.18, 4.6, 0.22, -2.9, 2.3, 0.1); box(g, M.steel, 0.18, 4.6, 0.22, 2.9, 2.3, 0.1); box(g, M.steel, 6, 0.35, 0.3, 0, 4.6, 0.15);
      plane(g, M.sign, 6.8, 1, 0, 5.4, 0.04);
    }
    if (which === 'left') {                         // the rim and tire display: three shelves of wheels
      for (const y of [0.55, 1.45, 2.35]) {
        box(g, M.shelf, 9, 0.05, 0.55, 0, y, 0.3);
        for (let k = 0; k < 11; k++) tire(g, M.rubber, [M.chrome, M.gold, M.black][(k + Math.round(y)) % 3], -4 + k * 0.8, y + 0.37, 0.3, 'z');
      }
      for (const x of [-4.55, 0, 4.55]) box(g, M.shelf, 0.06, 2.9, 0.06, x, 1.45, 0.56);
    }
    if (which === 'right') {                        // the tool wall over red chests, and a two-post lift
      const peg = tex(1024, 384, (c, w, h) => {
        c.fillStyle = '#c9ccd0'; c.fillRect(0, 0, w, h); c.fillStyle = '#8b8f95';
        for (let x = 12; x < w; x += 24) for (let y = 12; y < h; y += 24) { c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = '#26292e';
        for (let i = 0; i < 26; i++) { const x = 40 + i * 37, l = 90 + (i * 53) % 120; c.fillRect(x, 60, 10, l); c.beginPath(); c.arc(x + 5, 60, 14, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = '#b3141c'; for (let i = 0; i < 6; i++) c.fillRect(70 + i * 150, 270, 90, 70);
      }, 1, 1, true);
      plane(g, std({map: peg, roughness: 0.7}), 7, 2.6, -2.5, 2.6, 0.03);
      for (let k = 0; k < 4; k++) { box(g, M.chest, 1.5, 1.05, 0.65, -5.25 + k * 1.75, 0.53, 0.35); box(g, M.trim, 1.52, 0.04, 0.67, -5.25 + k * 1.75, 1.07, 0.35); }
      for (const x of [5.6, 9.2]) { box(g, M.blue, 0.4, 3.6, 0.45, x, 1.8, 1.1); box(g, M.steel, 0.7, 0.08, 0.7, x, 0.04, 1.1); box(g, M.steel, 0.12, 0.12, 1.4, x, 0.55, 1.8); }
      box(g, M.blue, 4, 0.25, 0.3, 7.4, 3.65, 1.1);
    }
  });
  // white ceiling with LED panels and steel beams
  const cg = K.ceiling(root, std({color: 0xd8d9dc, roughness: 0.9}), X * 2, Z * 2, H);
  for (const z of [-9, -4.5, 0, 4.5, 9]) box(cg, M.steel, X * 2, 0.3, 0.2, 0, H - 0.15, z + 2.25);
  for (const z of [-9, -4.5, 0, 4.5, 9]) for (const x of [-7, -2.4, 2.4, 7]) { box(cg, M.frame, 1.32, 0.05, 0.72, x, H - 0.03, z); plane(cg, M.lamp, 1.2, 0.6, x, H - 0.06, z, Math.PI / 2); }
  return root;
}

// ------------------------------------------------------------------ CHOP SHOP
function chopShop(aniso = 1, T = 1024) {
  const K = kit(aniso, 6661), {rnd, between, tex, blot, grain, std, glow, grp, box, cyl, plane, rep, words, tire} = K;
  const X = 9, Z = 11, H = 5, FLOOR = 60;
  const root = new THREE.Group(); root.name = 'garage_chop_shop';
  // stained, cracked concrete
  const concrete = tex(T, T, (g, w, h) => {
    g.fillStyle = '#4e4d4a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) blot(g, w, h, rnd() * w, rnd() * h, w * between(0.03, 0.22), rnd() < 0.4 ? 'rgba(255,245,230,0.035)' : 'rgba(25,20,14,0.1)');
    for (let i = 0; i < 9; i++) { const x = rnd() * w, y = rnd() * h, r = w * between(0.03, 0.08); for (let k = 0; k < 7; k++) blot(g, w, h, x + between(-r, r), y + between(-r * 0.7, r * 0.7), r * between(0.4, 1), 'rgba(6,6,8,0.22)'); }
    for (let i = 0; i < 40; i++) blot(g, w, h, rnd() * w, rnd() * h, w * between(0.004, 0.012), 'rgba(6,6,8,0.35)');
    g.strokeStyle = 'rgba(18,15,12,0.75)';
    for (let i = 0; i < 14; i++) {
      let x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI * 2; g.lineWidth = between(1, 2.4); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 24; k++) { a += between(-0.6, 0.6); x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
      g.stroke();
    }
    grain(g, w, h, 30);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
  }, FLOOR / 5, FLOOR / 5);
  K.floor(root, std({map: concrete, roughness: 0.86}), FLOOR);
  // rusty corrugated tin
  const tin = tex(512, 512, (g, w, h) => {
    for (let x = 0; x < w; x++) { const v = 0.5 + 0.5 * Math.sin(x / w * Math.PI * 2 * 12), c = Math.round(70 + v * 55);
      g.fillStyle = `rgb(${c + 6},${c - 2},${c - 12})`; g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 70; i++) { const x = rnd() * w, wd = between(3, 22), y0 = rnd() * h * 0.6, q = g.createLinearGradient(0, y0, 0, y0 + between(80, 400));
      q.addColorStop(0, 'rgba(130,58,20,0.7)'); q.addColorStop(1, 'rgba(130,58,20,0)'); g.fillStyle = q; g.fillRect(x, y0, wd, h); }
    for (let i = 0; i < 30; i++) blot(g, w, h, rnd() * w, rnd() * h, between(20, 70), 'rgba(120,52,18,0.4)');
    const q = g.createLinearGradient(0, h * 0.7, 0, h); q.addColorStop(0, 'rgba(20,14,8,0)'); q.addColorStop(1, 'rgba(20,14,8,0.55)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    grain(g, w, h, 22);
  });
  const blocks = tex(512, 128, (g, w, h) => {
    g.fillStyle = '#5b5c5a'; g.fillRect(0, 0, w, h); grain(g, w, h, 24);
    g.fillStyle = 'rgba(25,25,24,0.6)';
    for (let r = 0; r < 2; r++) { g.fillRect(0, r * h / 2, w, 3); for (let k = 0; k < 4; k++) g.fillRect(k * w / 4 + (r ? w / 8 : 0), r * h / 2, 3, h / 2); }
  });
  const tag = tex(1024, 512, (g, w, h) => {
    g.font = 'italic bold 230px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(30,220,200,0.6)'; g.shadowBlur = 24; g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = '#14141a'; g.strokeText('CHOP', w / 2, h * 0.45);
    g.shadowBlur = 10; g.fillStyle = '#21d2bd'; g.fillText('CHOP', w / 2, h * 0.45);
    g.shadowBlur = 0; g.fillStyle = '#ff3d8f'; g.font = 'bold 70px Impact, sans-serif'; g.fillText('NO QUESTIONS', w / 2, h * 0.82);
    g.strokeStyle = 'rgba(33,210,189,0.8)'; g.lineWidth = 4; for (let i = 0; i < 14; i++) { const x = w * 0.22 + rnd() * w * 0.56; g.beginPath(); g.moveTo(x, h * 0.6); g.lineTo(x, h * 0.6 + between(20, 90)); g.stroke(); }
  }, 1, 1, true);
  const warn = words(512, 256, [{text: 'NO', font: 'bold 92px Arial, sans-serif', y: 0.32, fill: '#c01818', bg: '#e9e4d6'}, {text: 'TRESPASSING', font: 'bold 64px Arial, sans-serif', y: 0.7, fill: '#c01818'}]);
  const M = {
    tin: std({map: tin, roughness: 0.7, metalness: 0.45}), block: std({map: blocks, roughness: 0.9}),
    rust: std({color: 0x5e3a22, roughness: 0.75, metalness: 0.5}), steel: std({color: 0x2b2a28, roughness: 0.6, metalness: 0.55}),
    wood: std({color: 0x6b4c31, roughness: 0.85}), dark: std({color: 0x0b0a09, roughness: 1}), rubber: std({color: 0x121212, roughness: 0.95}),
    rim: std({color: 0x7c7f82, roughness: 0.45, metalness: 0.8}), engine: std({color: 0x4a4d50, roughness: 0.55, metalness: 0.6}),
    drumR: std({color: 0x7b3a17, roughness: 0.6, metalness: 0.45}), drumB: std({color: 0x2f4a63, roughness: 0.55, metalness: 0.4}),
    door: std({color: 0x6f2a24, roughness: 0.55, metalness: 0.3}), hood: std({color: 0x34506a, roughness: 0.5, metalness: 0.35}),
    tag: std({map: tag, transparent: true, roughness: 0.85, depthWrite: false}), warn: std({map: warn, roughness: 0.6, metalness: 0.2}),
    bulb: glow(0xffc77a, 14), cord: std({color: 0x111111, roughness: 0.8}), tube: glow(0xdff0ff, 2.5),
  };
  K.walls(root, X, Z, (g, len, which) => {
    plane(g, std({map: rep(blocks, len / 2.4, 1), roughness: 0.9}), len, 0.9, 0, 0.45, 0);
    plane(g, std({map: rep(tin, len / 3, 1), roughness: 0.7, metalness: 0.45}), len, H - 0.9, 0, 0.9 + (H - 0.9) / 2, 0);
    if (which === 'back') plane(g, M.tag, 5.2, 2.6, -2.4, 2.5, 0.03);
    if (which === 'front') {                        // the roller door, half open on the dark
      plane(g, M.dark, 4.4, 1.6, 2.5, 0.8, 0.01);
      const d = std({map: rep(tin, 1.3, 0.8), roughness: 0.65, metalness: 0.5}); plane(g, d, 4.4, 2.3, 2.5, 2.75, 0.02);
      box(g, M.rust, 4.7, 0.3, 0.3, 2.5, 4.05, 0.15); box(g, M.rust, 0.15, 3.9, 0.2, 0.25, 1.95, 0.1); box(g, M.rust, 0.15, 3.9, 0.2, 4.75, 1.95, 0.1);
      plane(g, M.warn, 1, 0.5, -3.5, 2.1, 0.03);
    }
    if (which === 'left') {                         // a boarded-up window and a door off a car, leaning
      plane(g, M.dark, 2.2, 1.3, -3, 2.6, 0.01);
      for (const [y, r] of [[2.1, 0.06], [2.5, -0.04], [2.9, 0.08], [3.25, -0.02]]) { const b = box(g, M.wood, 2.6, 0.22, 0.05, -3, y, 0.05); b.rotation.z = r; }
      const dr = box(g, M.door, 1.15, 1.05, 0.08, 3.5, 0.58, 0.35); dr.rotation.x = -0.22;
      const fr = box(g, M.steel, 1.0, 0.05, 0.06, 3.5, 1.15, 0.46); fr.rotation.x = -0.22;
    }
    if (which === 'right') {                        // a workbench under the sign
      box(g, M.wood, 3.2, 0.08, 0.8, -4, 0.92, 0.42);
      for (const x of [-5.5, -2.5]) box(g, M.steel, 0.06, 0.9, 0.7, x, 0.45, 0.42);
      for (let k = 0; k < 7; k++) box(g, [M.engine, M.rust, M.drumB][k % 3], between(0.15, 0.45), between(0.08, 0.3), between(0.15, 0.35), -5.2 + k * 0.4, 1.05, between(0.25, 0.6));
      plane(g, M.warn, 1.1, 0.55, -4, 2.3, 0.03);
    }
  });
  // dark roof with rusty trusses
  const cg = K.ceiling(root, std({color: 0x17140f, roughness: 1}), X * 2, Z * 2, H);
  for (let z = -Z + 1.4; z < Z; z += 2.8) { box(cg, M.rust, X * 2, 0.22, 0.12, 0, H - 0.12, z); for (let x = -X + 1; x < X; x += 2) { const d = box(cg, M.rust, 0.06, 0.06, 1.2, x, H - 0.25, z); d.rotation.x = 0.4; } }
  const pg = K.grp('props', root);
  // bare bulbs on their cords, and one tube hanging at a slant
  for (const [x, y, z] of [[-2.6, 3.55, -2.2], [2.7, 3.45, 2.6], [0.4, 3.7, -6.4], [-4.6, 3.6, 6]]) {
    K.cyl(pg, M.cord, 0.008, H - y, x, y + (H - y) / 2, z, 6); K.cyl(pg, M.steel, 0.03, 0.08, x, y - 0.02, z, 10);
    K.put(pg, new THREE.SphereGeometry(0.065, 16, 12), M.bulb, x, y - 0.11, z);
  }
  const tb = box(pg, M.tube, 1.3, 0.05, 0.05, 4.8, 4.1, -5.5); tb.rotation.z = 0.32;
  // a pile of tires: lying, stacked out of line, leaning on the wall
  for (let k = 0; k < 6; k++) { const t = tire(pg, M.rubber, k % 3 ? null : M.rim, -7.3 + between(-0.12, 0.12), 0.12 + k * 0.235, -7.6 + between(-0.12, 0.12)); t.rotation.z += between(-0.06, 0.06); }
  for (let k = 0; k < 4; k++) { const t = tire(pg, M.rubber, null, -6.6 + between(-0.1, 0.1), 0.12 + k * 0.235, -8.5); t.rotation.x += between(-0.08, 0.08); }
  for (let k = 0; k < 3; k++) { const t = tire(pg, M.rubber, M.rim, -8.55, 0.34, -5.6 + k * 0.55, 'x'); t.rotation.z = Math.PI / 2 - 0.25; }
  tire(pg, M.rubber, null, -5.4, 0.12, -6.1).rotation.z = 0.12;
  // drums, one tipped over
  for (const [x, z, m] of [[7.8, -8.3, M.drumR], [8.3, -7.6, M.drumB], [7.5, -7.4, M.drumR]]) K.cyl(pg, m, 0.29, 0.88, x, 0.44, z, 22);
  const tip = K.cyl(pg, M.drumR, 0.29, 0.88, 6.6, 0.29, -8.2, 22); tip.rotation.z = Math.PI / 2; tip.rotation.y = 0.5;
  // an engine on a stand, a hood on the floor, a pallet of crates, a chain hoist
  box(pg, M.steel, 0.08, 0.7, 0.08, 6.9, 0.35, 4.3); box(pg, M.steel, 0.9, 0.06, 0.08, 6.9, 0.03, 4.3); box(pg, M.steel, 0.06, 0.06, 0.9, 6.9, 0.03, 4.3);
  box(pg, M.engine, 0.62, 0.5, 0.7, 6.9, 0.98, 4.3); box(pg, M.engine, 0.24, 0.18, 0.72, 6.62, 1.32, 4.3); box(pg, M.engine, 0.24, 0.18, 0.72, 7.18, 1.32, 4.3);
  const pul = K.cyl(pg, M.rust, 0.13, 0.06, 6.9, 0.9, 3.92, 20); pul.rotation.x = Math.PI / 2;
  const hd = box(pg, M.hood, 1.55, 0.04, 1.25, 5.6, 0.03, -3.6); hd.rotation.y = 0.5;
  box(pg, M.wood, 1.2, 0.14, 1.0, -7.4, 0.07, 6.6);
  for (const [x, y, z, s] of [[-7.6, 0.44, 6.4, 0.6], [-7.1, 0.39, 6.9, 0.5], [-7.4, 0.98, 6.6, 0.48]]) box(pg, M.wood, s, s, s, x, y, z).rotation.y = rnd();
  K.cyl(pg, M.steel, 0.02, H - 2.2, 3.6, 2.2 + (H - 2.2) / 2, -1.6, 8); box(pg, M.rust, 0.12, 0.2, 0.06, 3.6, 2.1, -1.6);
  return root;
}

// ------------------------------------------------------------------ NEON NIGHT GARAGE
function neonGarage(aniso = 1, T = 1024) {
  const K = kit(aniso, 3131), {rnd, tex, blot, grain, std, glow, box, plane, rep, words, tire} = K;
  const X = 10, Z = 12, H = 5, FLOOR = 70;
  const root = new THREE.Group(); root.name = 'garage_neon';
  const PINK = 0xff2f9a, CYAN = 0x22e5ff;
  const epoxy = tex(T, T, (g, w, h) => {
    g.fillStyle = '#0c0b11'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blot(g, w, h, rnd() * w, rnd() * h, w * (0.05 + rnd() * 0.2), 'rgba(90,70,140,0.04)');
    grain(g, w, h, 5);
    g.fillStyle = 'rgba(140,100,220,0.22)'; for (const p of [0, w / 2]) { g.fillRect(p, 0, 2, h); g.fillRect(0, p, w, 2); }
  }, FLOOR / 4, FLOOR / 4);
  const fl = K.floor(root, std({map: epoxy, roughness: 0.14, metalness: 0.3}), FLOOR);
  // two glowing rings round the car's spot
  for (const [r, c] of [[3.3, CYAN], [3.6, PINK]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.05, 128), glow(c, 5)); m.rotation.x = -Math.PI / 2; m.position.y = 0.004; fl.add(m); }
  const panel = tex(512, 256, (g, w, h) => {
    g.fillStyle = '#15131d'; g.fillRect(0, 0, w, h); grain(g, w, h, 6);
    for (let x = 0; x < w; x += 128) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 3, 0, 1, h); }
  });
  const sign = words(1536, 576, [
    {text: 'LEONIDUH', font: 'italic bold 210px "Arial Black", Arial, sans-serif', y: 0.38, stroke: '#ff2f9a', width: 16, shine: '#ff2f9a', blur: 40},
    {text: 'LEONIDUH', font: 'italic bold 210px "Arial Black", Arial, sans-serif', y: 0.38, stroke: '#ffd2ea', width: 5},
    {text: 'NIGHT GARAGE', font: 'bold 110px Arial, sans-serif', y: 0.8, stroke: '#22e5ff', width: 10, shine: '#22e5ff', blur: 30},
    {text: 'NIGHT GARAGE', font: 'bold 110px Arial, sans-serif', y: 0.8, stroke: '#d8fbff', width: 3},
  ]);
  // a neon palm: a cyan trunk and pink fronds
  const palm = tex(512, 768, (g, w, h) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (col, wd, f) => { g.strokeStyle = col; g.lineWidth = wd; g.shadowColor = col; g.shadowBlur = 26; g.beginPath(); f(); g.stroke(); g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = wd * 0.3; g.beginPath(); f(); g.stroke(); };
    line('#22e5ff', 14, () => { g.moveTo(w * 0.52, h * 0.97); g.quadraticCurveTo(w * 0.42, h * 0.6, w * 0.55, h * 0.3); });
    for (const [a, l] of [[-2.7, 0.42], [-2.2, 0.4], [-1.6, 0.36], [-0.9, 0.36], [-0.4, 0.4], [0.15, 0.42]]) line('#ff2f9a', 12, () => {
      const x0 = w * 0.55, y0 = h * 0.3, x1 = x0 + Math.cos(a) * w * l, y1 = y0 + Math.sin(a) * w * l + w * 0.18;
      g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 - w * 0.12, x1, y1);
    });
  }, 1, 1, true);
  const vend = tex(256, 512, (g, w, h) => {
    g.fillStyle = '#0d0f1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8f6ff'; g.fillRect(14, 20, w * 0.66, h * 0.7);
    const cols = ['#ff2f9a', '#22e5ff', '#ffd23f', '#7dff6a', '#ff7a2f'];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) { g.fillStyle = cols[(r + c * 2) % 5]; g.fillRect(24 + c * 38, 34 + r * 58, 26, 44); }
    g.fillStyle = '#22e5ff'; g.fillRect(w * 0.74, 40, w * 0.18, 60); g.fillStyle = '#333a48'; g.fillRect(w * 0.76, 130, w * 0.14, 90);
    g.fillStyle = '#1a1d2b'; g.fillRect(14, h * 0.78, w * 0.66, h * 0.12);
  }, 1, 1, true);
  const M = {
    wall: std({map: panel, roughness: 0.5, metalness: 0.2}), pink: glow(PINK, 3.2), cyan: glow(CYAN, 3.2),
    sign: K.basic({map: sign, transparent: true, depthWrite: false}), palm: K.basic({map: palm, transparent: true, depthWrite: false}),
    chest: std({color: 0x121216, roughness: 0.3, metalness: 0.6}), rubber: std({color: 0x0e0e10, roughness: 0.9}),
    rim: std({color: 0x1a1a1e, roughness: 0.25, metalness: 0.9}), vend: std({color: 0xffffff, map: vend, emissive: 0xffffff, emissiveMap: vend, roughness: 0.3}),
    vbody: std({color: 0x22232c, roughness: 0.4, metalness: 0.5}),
  };
  K.walls(root, X, Z, (g, len, which) => {
    plane(g, std({map: rep(panel, len / 3, 1), roughness: 0.5, metalness: 0.2}), len, H, 0, H / 2, 0);
    box(g, M.pink, len - 0.4, 0.05, 0.05, 0, 0.7, 0.06);
    box(g, M.cyan, len - 0.4, 0.05, 0.05, 0, 4.5, 0.06);
    const front = which === 'back' || which === 'front';
    for (let x = -len / 2 + 2; x < len / 2 - 1; x += 4) if (!front || Math.abs(x) > 3.6) box(g, M.cyan, 0.05, 3.6, 0.05, x, 2.6, 0.06);
    if (front) plane(g, M.sign, 6.4, 2.4, 0, 2.85, 0.04);
    else for (const x of [-5, 5]) plane(g, M.palm, 2.4, 3.6, x, 2.6, 0.04);
  });
  const cg = K.ceiling(root, std({color: 0x07060b, roughness: 0.9}), X * 2, Z * 2, H);
  for (const z of [-8, -4, 0, 4, 8]) box(cg, M.cyan, X * 2 - 1.5, 0.04, 0.04, 0, H - 0.05, z);
  for (const x of [-X + 0.8, X - 0.8]) box(cg, M.pink, 0.04, 0.04, Z * 2 - 1.5, x, H - 0.05, 0);
  const pg = K.grp('props', root);
  for (const z of [-7.5, -5.9]) { box(pg, M.chest, 0.65, 1.0, 1.4, -X + 0.5, 0.5, z); box(pg, M.pink, 0.02, 0.02, 1.36, -X + 0.84, 0.98, z); }
  for (let k = 0; k < 4; k++) tire(pg, M.rubber, M.rim, -X + 0.6, 0.12 + k * 0.235, 7.4);
  box(pg, M.vbody, 0.95, 1.95, 0.85, X - 0.55, 0.98, -6.5);
  const vf = plane(pg, M.vend, 0.82, 1.75, X - 0.98, 1.0, -6.5, 0, -Math.PI / 2);
  vf.name = 'vending';
  return root;
}

// ------------------------------------------------------------------ WHITE PHOTO STUDIO
function photoStudio(aniso = 1, T = 1024) {
  const K = kit(aniso, 909), {rnd, tex, blot, grain, std, glow, box, cyl, plane} = K;
  const D = 9, H = 7.5, R = 2.6, FLOOR = 70;
  const root = new THREE.Group(); root.name = 'garage_photo_studio';
  const white = tex(T, T, (g, w, h) => { g.fillStyle = '#eeeef0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) blot(g, w, h, rnd() * w, rnd() * h, w * 0.2, 'rgba(0,0,0,0.012)'); grain(g, w, h, 3); }, FLOOR / 8, FLOOR / 8);
  K.floor(root, std({map: white, roughness: 0.55}), FLOOR);
  const cove = std({color: 0xf2f2f4, roughness: 0.92});
  // each side: the floor curving up into the wall (no corner line, the "infinity" cove), then the wall
  K.walls(root, D, D, g => {
    const len = D * 2 + 0.4, arc = R * Math.PI / 2, geo = new THREE.PlaneGeometry(len, arc, 1, 20), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = (p.getY(i) / arc + 0.5) * Math.PI / 2; p.setXYZ(i, p.getX(i), R - R * Math.cos(a), R - R * Math.sin(a)); }
    geo.computeVertexNormals();
    K.put(g, geo, cove, 0, 0, 0);
    plane(g, cove, len, H - R, 0, R + (H - R) / 2, 0);
  });
  const cg = K.ceiling(root, std({color: 0x2b2c2f, roughness: 0.9}), D * 2, D * 2, H);
  const M = {truss: std({color: 0x1b1c1f, roughness: 0.5, metalness: 0.6}), soft: glow(0xffffff, 7), frame: std({color: 0x101113, roughness: 0.6}), stand: std({color: 0x18191b, roughness: 0.4, metalness: 0.7})};
  for (const x of [-4.6, 4.6]) box(cg, M.truss, 0.3, 0.3, 10, x, H - 0.9, 0);
  for (const z of [-4.6, 4.6]) box(cg, M.truss, 9.5, 0.3, 0.3, 0, H - 0.9, z);
  // overhead: one big softbox over the car, a strip each side
  const soft = (to, w, d, x, y, z, tilt = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = tilt; to.add(g);
    box(g, M.frame, w + 0.16, 0.22, d + 0.16, 0, 0.11, 0); plane(g, M.soft, w, d, 0, -0.005, 0, Math.PI / 2);
    return g;
  };
  soft(cg, 3.6, 2.0, 0, 5.6, 0);
  soft(cg, 0.8, 4.2, -3.4, 5.2, 0, -0.45); soft(cg, 0.8, 4.2, 3.4, 5.2, 0, 0.45);
  for (const x of [-3.4, 0, 3.4]) cyl(cg, M.truss, 0.015, H - 5.6, x, 5.6 + (H - 5.6) / 2, 0, 6);
  // two light stands with square softboxes turned to the car
  const pg = K.grp('props', root);
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 4.8, 0, -3.6); g.rotation.y = sx * 2.214; pg.add(g);
    cyl(g, M.stand, 0.022, 2.2, 0, 1.25, 0, 8);
    const hub = new THREE.Vector3(0, 0.75, 0);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3, foot = new THREE.Vector3(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5), d = hub.clone().sub(foot);
      const l = cyl(g, M.stand, 0.015, d.length(), 0, 0, 0, 6); l.position.copy(foot).addScaledVector(d, 0.5);
      l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
    const head = new THREE.Group(); head.position.set(0, 2.45, 0); head.rotation.x = -0.15; g.add(head);
    box(head, M.frame, 1.1, 1.1, 0.35, 0, 0, 0); plane(head, M.soft, 1.0, 1.0, 0, 0, -0.18, 0, Math.PI);
  }
  return root;
}

// ------------------------------------------------------------------ UNDERGROUND PARKING
function parkingDeck(aniso = 1, T = 1024) {
  const K = kit(aniso, 2202), {rnd, between, tex, blot, grain, std, glow, box, cyl, plane, rep, words} = K;
  const X = 12, Z = 14.5, H = 3.4, FLOOR = 80;
  const root = new THREE.Group(); root.name = 'garage_parking';
  const concrete = tex(T, T, (g, w, h) => {
    g.fillStyle = '#55585a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) blot(g, w, h, rnd() * w, rnd() * h, w * between(0.04, 0.2), rnd() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)');
    g.strokeStyle = 'rgba(15,15,15,0.12)';
    for (let i = 0; i < 10; i++) { g.lineWidth = between(14, 26); const y = rnd() * h; g.beginPath(); g.moveTo(-20, y); g.bezierCurveTo(w * 0.3, y + between(-120, 120), w * 0.7, y + between(-120, 120), w + 20, y + between(-60, 60)); g.stroke(); }
    for (let i = 0; i < 12; i++) blot(g, w, h, rnd() * w, rnd() * h, w * between(0.01, 0.03), 'rgba(10,10,10,0.35)');
    grain(g, w, h, 18);
  }, FLOOR / 6, FLOOR / 6);
  const fl = K.floor(root, std({map: concrete, roughness: 0.62}), FLOOR);
  // painted bays: the car's row in the middle, a row against each wall, yellow dashed lane lines between
  const paint = std({color: 0xdedbd2, roughness: 0.6}), yellow = std({color: 0xd9a514, roughness: 0.6});
  const line = (m, w, d, x, z) => { const p = plane(fl, m, w, d, x, 0.003, z, -Math.PI / 2); return p; };
  for (const [z0, z1] of [[-2.7, 2.7], [9.1, 14.5], [-14.5, -9.1]]) {
    for (let k = -4; k < 4; k++) line(paint, 0.1, z1 - z0, (k + 0.5) * 2.9, (z0 + z1) / 2);
  }
  for (const z of [-5.9, 5.9]) for (let x = -11; x < 11; x += 2) line(yellow, 1.1, 0.1, x + 0.55, z);
  for (const z of [-2.7, 2.7]) line(paint, X * 2 - 1, 0.1, 0, z);
  const arrow = tex(256, 512, (g, w, h) => { g.fillStyle = '#dedbd2'; g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w - 20, h * 0.35); g.lineTo(w * 0.65, h * 0.35); g.lineTo(w * 0.65, h - 10); g.lineTo(w * 0.35, h - 10); g.lineTo(w * 0.35, h * 0.35); g.lineTo(20, h * 0.35); g.closePath(); g.fill(); }, 1, 1, true);
  for (const [x, z, r] of [[-6, -4.3, Math.PI / 2], [6, 4.3, -Math.PI / 2]]) { const a = plane(fl, std({map: arrow, transparent: true, roughness: 0.6, depthWrite: false}), 0.9, 1.8, x, 0.004, z, -Math.PI / 2); a.rotation.z = r; }
  const blockWall = tex(512, 256, (g, w, h) => {
    g.fillStyle = '#6a6c6b'; g.fillRect(0, 0, w, h); grain(g, w, h, 20);
    g.fillStyle = 'rgba(30,30,30,0.5)'; for (let r = 0; r < 4; r++) { g.fillRect(0, r * h / 4, w, 3); for (let k = 0; k < 4; k++) g.fillRect(k * w / 4 + (r % 2 ? w / 8 : 0), r * h / 4, 3, h / 4); }
  });
  const hazard = tex(256, 256, (g, w, h) => { g.fillStyle = '#d9a514'; g.fillRect(0, 0, w, h); g.fillStyle = '#17181a';
    for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(k * w / 2, h); g.lineTo(k * w / 2 + w / 4, h); g.lineTo(k * w / 2 + w / 4 + w, 0); g.lineTo(k * w / 2 + w, 0); g.fill(); } });
  const level = words(256, 256, [{text: 'B2', font: 'bold 150px Arial, sans-serif', y: 0.54, fill: '#ffffff', bg: '#1f5fae'}]);
  const bigB2 = words(1024, 512, [{text: 'B2', font: 'bold 420px Arial, sans-serif', y: 0.55, fill: 'rgba(240,240,235,0.85)'}]);
  const exit = words(512, 160, [{text: 'EXIT  →', font: 'bold 104px Arial, sans-serif', y: 0.55, fill: '#ffffff', bg: '#0c8a3e'}]);
  const M = {
    wall: std({map: blockWall, roughness: 0.9}), band: std({color: 0x5f7368, roughness: 0.85}), stripe: std({color: 0xd9a514, roughness: 0.6}),
    pillar: std({color: 0x7a7c7d, roughness: 0.85}), hazard: std({map: hazard, roughness: 0.7}), level: std({map: level, roughness: 0.6}),
    big: std({map: bigB2, transparent: true, roughness: 0.8, depthWrite: false}),
    exit: std({color: 0x000000, emissive: 0xffffff, emissiveMap: exit, map: exit, roughness: 0.5}), exitBox: std({color: 0xe8e8e8, roughness: 0.6}),
    slab: std({color: 0x4b4d4f, roughness: 0.95}), beam: std({color: 0x5d5f61, roughness: 0.9}), pipeR: std({color: 0xa51c1c, roughness: 0.5, metalness: 0.3}),
    pipe: std({color: 0x8d9093, roughness: 0.45, metalness: 0.6}), tube: glow(0xeafff2, 9), housing: std({color: 0xc9cccf, roughness: 0.5, metalness: 0.4}),
  };
  K.walls(root, X, Z, (g, len, which) => {
    plane(g, std({map: rep(blockWall, len / 3, 1), roughness: 0.9}), len, H - 1.1, 0, 1.1 + (H - 1.1) / 2, 0);
    plane(g, M.band, len, 1.1, 0, 0.55, 0); plane(g, M.stripe, len, 0.12, 0, 1.12, 0.004);
    if (which === 'back' || which === 'front') plane(g, M.big, 3.2, 1.6, 0, 2.2, 0.02);
    else for (const x of [-7, 7]) { box(g, M.exitBox, 1.0, 0.34, 0.14, x, 2.75, 0.07); plane(g, M.exit, 0.94, 0.29, x, 2.75, 0.145); }
  });
  // pillars with hazard feet and level signs, by the bays' ends
  const pg = K.grp('props', root);
  for (const x of [-7.25, 7.25]) for (const z of [-9.1, -3.0, 3.0, 9.1]) {
    box(pg, M.pillar, 0.6, H, 0.6, x, H / 2, z); box(pg, M.hazard, 0.62, 1.0, 0.62, x, 0.5, z);
    for (const [dx, dz, ry] of [[0, 0.305, 0], [0, -0.305, Math.PI], [0.305, 0, Math.PI / 2], [-0.305, 0, -Math.PI / 2]]) plane(pg, M.level, 0.45, 0.45, x + dx, 2.0, z + dz, 0, ry);
  }
  const cg = K.ceiling(root, M.slab, X * 2, Z * 2, H);
  for (const z of [-11.8, -5.9, 0.0, 5.9, 11.8]) box(cg, M.beam, X * 2, 0.4, 0.5, 0, H - 0.2, z + 2.95);
  for (const [x, r, m] of [[-3.2, 0.06, M.pipeR], [4.4, 0.14, M.pipe], [4.8, 0.08, M.pipe]]) { const p = cyl(cg, m, r, Z * 2, x, H - 0.55, 0, 12); p.rotation.x = Math.PI / 2; }
  for (const x of [-7.25, 0, 7.25]) for (const z of [-11.8, -5.9, 0, 5.9, 11.8]) { box(cg, M.housing, 1.6, 0.08, 0.2, x, H - 0.47, z); box(cg, M.tube, 1.5, 0.05, 0.08, x, H - 0.53, z); }
  return root;
}

// ------------------------------------------------------------------ SUNSET LOT
function sunsetLot(aniso = 1, T = 1024) {
  const K = kit(aniso, 1986), {rnd, between, tex, blot, grain, std, glow, box, cyl, plane, rep} = K;
  const FLOOR = 200, SKY = 95;
  const root = new THREE.Group(); root.name = 'garage_sunset_lot';
  const asphalt = tex(T, T, (g, w, h) => {
    g.fillStyle = '#3a3a3f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) blot(g, w, h, rnd() * w, rnd() * h, w * between(0.05, 0.25), rnd() < 0.5 ? 'rgba(255,230,220,0.03)' : 'rgba(0,0,0,0.08)');
    for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(200,190,185,0.18)' : 'rgba(10,8,10,0.3)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.strokeStyle = 'rgba(12,10,12,0.6)';
    for (let i = 0; i < 6; i++) { let x = rnd() * w, y = rnd() * h, a = rnd() * 6; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 30; k++) { a += between(-0.5, 0.5); x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); } g.stroke(); }
    grain(g, w, h, 12);
  }, FLOOR / 6, FLOOR / 6);
  const fl = K.floor(root, std({map: asphalt, roughness: 0.8}), FLOOR);
  const paint = std({color: 0xd9d1c1, roughness: 0.7});
  for (const [z0, z1] of [[-2.7, 2.7], [8.3, 13.7], [-13.7, -8.3]]) for (let k = -5; k < 5; k++) plane(fl, paint, 0.1, z1 - z0, (k + 0.5) * 2.9, 0.003, (z0 + z1) / 2, -Math.PI / 2);
  // the sky: a dome painted with the sunset, the sun low behind the car (+z)
  const sky = tex(2048, 1024, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#120e2e'); q.addColorStop(0.22, '#2f1a57'); q.addColorStop(0.36, '#7a2a6c'); q.addColorStop(0.44, '#d9506a');
    q.addColorStop(0.48, '#ff8a42'); q.addColorStop(0.5, '#ffc46e'); q.addColorStop(0.505, '#4a2a3e'); q.addColorStop(1, '#1d1422');
    g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const y = h * between(0.3, 0.47), x = rnd() * w, l = w * between(0.05, 0.16); g.fillStyle = `rgba(${between(220, 255) | 0},${between(90, 150) | 0},${between(120, 170) | 0},${between(0.1, 0.28)})`; g.beginPath(); g.ellipse(x, y, l, h * between(0.004, 0.012), 0, 0, Math.PI * 2); g.fill(); }
    const sx = w * 0.25, sy = h * 0.475, glowR = g.createRadialGradient(sx, sy, 0, sx, sy, h * 0.26);
    glowR.addColorStop(0, 'rgba(255,220,150,0.95)'); glowR.addColorStop(0.15, 'rgba(255,170,90,0.55)'); glowR.addColorStop(1, 'rgba(255,120,80,0)');
    g.fillStyle = glowR; g.fillRect(0, 0, w, h * 0.502);
    g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(sx, sy, h * 0.028, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 120; i++) g.fillRect(rnd() * w, rnd() * h * 0.22, 1.5, 1.5);
  }, 1, 1, true);
  sky.wrapS = THREE.RepeatWrapping;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY, 64, 32), K.basic({map: sky, side: THREE.BackSide, depthWrite: false, fog: false}));
  dome.renderOrder = -2; fl.add(dome);
  // the skyline: low buildings with lit windows and palms in silhouette, all the way round
  const city = tex(4096, 512, (g, w, h) => {
    g.fillStyle = '#1b1226';
    let x = 0;
    while (x < w) {
      const bw = between(40, 160), bh = h * (rnd() < 0.12 ? between(0.45, 0.8) : between(0.12, 0.36));
      g.fillRect(x, h - bh, bw, bh);
      g.fillStyle = 'rgba(255,200,130,0.75)';
      for (let yy = h - bh + 10; yy < h - 30; yy += 14) for (let xx = x + 6; xx < x + bw - 8; xx += 12) if (rnd() < 0.18) g.fillRect(xx, yy, 5, 6);
      g.fillStyle = '#1b1226';
      if (rnd() < 0.35) {                           // a palm in front of it
        const px = x + rnd() * bw, ph = h * between(0.35, 0.6), top = h - ph;
        g.strokeStyle = '#140d1d'; g.lineWidth = 5; g.beginPath(); g.moveTo(px, h); g.quadraticCurveTo(px - 12, h - ph / 2, px + 6, top); g.stroke();
        g.lineWidth = 4; for (let f = 0; f < 7; f++) { const a = -Math.PI + f * Math.PI / 6 + between(-0.2, 0.2); g.beginPath(); g.moveTo(px + 6, top); g.quadraticCurveTo(px + 6 + Math.cos(a) * 30, top - 14, px + 6 + Math.cos(a) * 52, top + 18 + Math.abs(Math.sin(a)) * 6); g.stroke(); }
      }
      x += bw + between(0, 30);
    }
    const q = g.createLinearGradient(0, h * 0.75, 0, h); q.addColorStop(0, 'rgba(60,30,60,0)'); q.addColorStop(1, 'rgba(60,30,60,0.6)');
    g.fillStyle = q; g.fillRect(0, h * 0.75, w, h * 0.25);
    g.fillStyle = '#20162a'; g.fillRect(0, h * 0.93, w, h * 0.07);
  }, 2, 1);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(70, 70, 16, 96, 1, true), K.basic({map: city, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false}));
  ring.position.y = 8 - 0.6; ring.renderOrder = -1; fl.add(ring);
  // light poles, lamps already on; palms in planters each side
  const pg = K.grp('props', root);
  const M = {pole: std({color: 0x3a3b40, roughness: 0.5, metalness: 0.6}), lamp: glow(0xffd29a, 7), curb: std({color: 0xa29d94, roughness: 0.9}),
    bark: std({color: 0x5c4634, roughness: 0.9}), soil: std({color: 0x2b2118, roughness: 1})};
  for (const sx of [-1, 1]) {
    const x = sx * 10.2;
    cyl(pg, M.pole, 0.09, 7.5, x, 3.75, 5.6, 12, 0.12); box(pg, M.pole, 1.6, 0.1, 0.12, x - sx * 0.75, 7.4, 5.6);
    box(pg, M.pole, 0.7, 0.16, 0.35, x - sx * 1.45, 7.32, 5.6); plane(pg, M.lamp, 0.6, 0.28, x - sx * 1.45, 7.235, 5.6, Math.PI / 2);
  }
  const leaf = tex(256, 1024, (g, w, h) => {
    g.fillStyle = '#2f5a2e'; g.strokeStyle = '#244a24';
    for (let y = 30; y < h - 10; y += 16) { const l = w * 0.48 * Math.sin(Math.PI * y / h); g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 - l, y + 40); g.lineTo(w / 2 - l + 6, y + 46); g.lineTo(w / 2, y + 12); g.lineTo(w / 2 + l - 6, y + 46); g.lineTo(w / 2 + l, y + 40); g.closePath(); g.fill(); }
    g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w / 2, h); g.stroke();
  }, 1, 1, true);
  const frond = std({map: leaf, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 0.7});
  for (const sx of [-1, 1]) {
    const x = sx * 13.2, z = 0;
    box(pg, M.curb, 2.4, 0.2, 2.4, x, 0.1, z); box(pg, M.soil, 2.1, 0.21, 2.1, x, 0.11, z);
    let y = 0.2, ox = 0;
    for (let k = 0; k < 9; k++) { const s = cyl(pg, M.bark, 0.17 - k * 0.008, 0.85, x + ox, y + 0.42, z, 10, 0.19 - k * 0.008); s.rotation.z = sx * 0.04; ox += sx * 0.035 * k / 3; y += 0.82; }
    for (let f = 0; f < 9; f++) {
      const g = new THREE.Group(); g.position.set(x + ox, y, z); g.rotation.y = f * Math.PI * 2 / 9 + rnd() * 0.3; pg.add(g);
      const geo = new THREE.PlaneGeometry(0.9, 3.2); geo.translate(0, 1.6, 0);
      const p = K.put(g, geo, frond, 0, 0, 0); p.rotation.x = between(1.45, 1.95);
    }
  }
  for (const x of [-7.25, -4.35, 4.35, 7.25]) for (const z of [13.2, -13.2]) box(pg, M.curb, 1.8, 0.13, 0.22, x, 0.065, z);
  return root;
}

// a vehicle bigger than this ([length, height]) makes the room grow with it (viewer3d.js Showroom.bdPlace)
export const THEME_ROOMS = {
  shop: {make: customShop, look: {bg: 0x111215, env: 1.25, key: [0xffffff, 1.2], fill: [0xf0f4ff, 0.5], rim: [0xffffff, 0.8], lamps: 0, lamp: 0, tone: 1, amb: 2.2}, fit: [13, 4.6]},
  chop: {make: chopShop, look: {bg: 0x0b0907, env: 0.65, key: [0xffe6c8, 1.5], fill: [0x9fb0c8, 0.28], rim: [0xffb366, 1.1], lamps: 0, lamp: 0, tone: 1, amb: 1.3}, fit: [10, 3.4]},
  neon: {make: neonGarage, look: {bg: 0x050309, env: 0.6, key: [0xf3eaff, 1.1], fill: [0x6fe8ff, 0.45], rim: [0xff4fb8, 1.6], lamps: 0, lamp: 0, tone: 1, amb: 0.5}, fit: [11, 3.6]},
  studio: {make: photoStudio, look: {bg: 0xe9eaed, env: 1.15, key: [0xffffff, 1.15], fill: [0xffffff, 0.55], rim: [0xffffff, 0.9], lamps: 0, lamp: 0, tone: 1, amb: 1.8}, fit: [9, 4.8]},
  parking: {make: parkingDeck, look: {bg: 0x0d0f0e, env: 0.75, key: [0xf0fff6, 1.15], fill: [0xdfffee, 0.4], rim: [0xe0ecff, 0.85], lamps: 0, lamp: 0, tone: 1, amb: 1.6}, fit: [12, 2.6]},
  sunset: {make: sunsetLot, look: {bg: 0x2a1c30, env: 1.0, key: [0xffc08a, 1.3], fill: [0x8f9cff, 0.6], rim: [0xff79b0, 1.15], lamps: 0, lamp: 0, tone: 1, amb: 1.2}, fit: [60, 30]},
};
