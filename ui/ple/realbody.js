// Predatuh’s Leoniduh Edituh, 1.4.2 (Dec 16 2026; 1.4.21: hair with no colour shown dark brown, tintHair), Tanner: "Can we do the 3d model with the actual character that's
// selected instead of a doll?"): Character swap's body sliders on the REAL character in 3D, not body3d.js's doll.
//
// THE MODELS: Save Garage's 3D assets (the address GET /api/models3d names, as the Mod shop reads them), exported from the
// game files: <assets>/wardrobe/<who>.json (format save-garage-wardrobe/1: 'character' = Lucia's or Jason's skinned
// base body, hair and 70 body poses) and <assets>/npc/index.json (format save-garage-npc3d/1: the Character looks' own
// bodies, heads and hair, by the same look ids charlooks.py uses: mandy, vicki, tal_sr, cal ...). The character shown is
// the one picked: the staged look, else the look in the save, else Lucia or Jason.
//
// THE BODY SLIDERS: each pose file is one of the game's body controls at full strength (gcbreasts+1, gcweightbelly+1,
// gcweightbelly-1, gcmusclebiceps+1 ...) as absolute local transforms of the body's morph bones; 'neutral' is the same
// bones at rest. A slider at amount a moves each bone by a x (pose - neutral), on the model's own rest pose (so an NPC
// keeps its own build), and every slider set adds up (translations add, scales multiply, rotations compose). Weight
// controls use their -1 pose for negative amounts. It's the game's own data, but how the game blends the controls isn't
// known here, so the view stays labelled approximate.
// API: const rb = await create(host, api); await rb.show(who, lookId) -> {npc: bool}; await rb.shape({sliderName: amount});
//      rb.turn(d), rb.zoom(f), rb.reset(), rb.spin(), rb.resize(), rb.dispose().
import * as THREE from 'three';
import {Viewer} from '../viewer3d.js';

const CTRL = {'Butt: shape': 'gcbutt', 'Chest: height': 'gcbreastheight', 'Chest: lift': 'gcchestheight', 'Chest: volume': 'gcbreasts',
  'Hip: height': 'gchipheight', 'Thigh: upper width': 'gchipwidth'};
export function control(name) {                     // a slider's name -> the pose's control, or null
  if (CTRL[name]) return CTRL[name];
  const [g, p] = String(name).split(': ');
  const part = (p || '').toLowerCase().replace(/\s+/g, '').replace('obliques', 'muffin');
  if (!/^[a-z]+$/.test(part)) return null;
  return g === 'Muscle' ? 'gcmuscle' + part : g === 'Weight' ? 'gcweight' + part : null;
}
const FILE = /^(?!.*\.\.)[A-Za-z0-9_./+-]{1,200}\.(glb|json)$/;
// UNDERWEAR: the bodies are bare under their clothes, so every model wears the game's own basics (wardrobe items, by id;
// they're skinned to the same bones, so they follow the sliders): a full-cup bra and briefs on a woman's body (Lucia,
// and the looks for her), boxers on a man's (Jason, and his looks)
const BASICS = {lucia: [['top', 'efcaa2b1'], ['bottom', 'afead15f']], jason: [['bottom', 'a0c1944f']]};
const SKIN_SHADER = '_210fbc6a';                     // the skin shader of the bodies' materials (head, hands, body skins)

async function getJson(url) {
  const r = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: AbortSignal.timeout?.(60000)});
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), {code: 'fetch'});
  return r.json();
}

class RealBody {
  constructor(host, base) {
    this.base = base; this.host = host;
    this.view = new Viewer(host, {quality: 'web', view: [0.18, 0.08, 1], floor: true});
    this.wd = {}; this.npc = null; this.poses = {}; this.key = ''; this.amounts = {};
  }
  src(x) {                                           // an assets file as the viewer's Src, only under the assets address
    if (!x || typeof x.file !== 'string' || !FILE.test(x.file)) return null;
    const url = new URL(x.file, this.base).href;
    return url.startsWith(this.base) ? {url, size: Number(x.bytes) || 0, meshopt: true} : null;
  }
  async char(who) { return (this.wd[who] ||= getJson(new URL(`wardrobe/${who}.json`, this.base).href).then(j => j.character)); }
  async npcIndex() { return (this.npc ||= getJson(new URL('npc/index.json', this.base).href).catch(() => ({looks: {}}))); }
  // the character (or the look's own model) on the stage
  async show(who, lookId) {
    const C = await this.char(who);
    let body = C.base, hair = C.hair, npc = false;
    if (lookId && lookId !== 'own') {
      const N = (await this.npcIndex())?.looks?.[who]?.[lookId];
      if (N?.base) { body = N.base; hair = N.hair || null; npc = true; }
    }
    const key = `${who}|${npc ? lookId : 'own'}`;
    if (key !== this.key) {
      const s = this.src(body);
      if (!s) throw Object.assign(new Error('no model'), {code: 'none'});
      await this.view.loadBase(s, {meshLayers: body.mesh_layers || {}});
      const h = this.src(hair);
      if (h) { try { await this.view.setSlot('hair', h); } catch { /* the body without its hair */ } }
      this.tintHair();
      if (npc) this.matchSkin();
      await this.dress(who);
      this.key = key; this.who = who;
      this.view.frame?.();
    }
    await this.shape(this.amounts);
    return {npc};
  }
  // the basics on (see BASICS), and what they cover hidden, as the Wardrobe does
  async dress(who) {
    const items = (await this.wdFull(who))?.items || {};
    for (const [slot, id] of BASICS[who] || []) {
      const it = items[id], s = it && this.src({file: it.w?.[0], bytes: it.w?.[1]});
      if (!s) continue;
      try { await this.view.setSlot(slot, s, {layer: it.ly, defer: true}); } catch { /* the body without it */ }
    }
    try { this.view.cull?.(false); } catch { /* no layer masks */ }
    this.view.render?.();
  }
  async wdFull(who) { return (this.wdf ||= {})[who] ||= getJson(new URL(`wardrobe/${who}.json`, this.base).href).catch(() => null); }
  // HAIR WITH NO COLOUR (1.4.21): many looks' hair is exported with every strand white (1,1,1): the game tints it in its
  // own hair shader and the files don't say with what, so it showed white. Such hair (and its brows) gets the dark brown
  // the view gives hair with no colours at all (viewer3d.js prepare(), 0x2a1a10); hair with its own colours keeps them.
  tintHair() {
    const lines = [];
    this.view.root?.traverse(o => { if (o.isLineSegments2 && o.geometry?.attributes?.instanceColorStart) lines.push(o); });
    if (!lines.length) return;
    for (const o of lines) {
      const a = o.geometry.attributes.instanceColorStart;
      for (let i = 0; i < a.count; i += 5) if (a.getX(i) < 0.999 || a.getY(i) < 0.999 || a.getZ(i) < 0.999) return;
    }
    for (const o of lines) for (const m of [].concat(o.material)) { m.vertexColors = false; m.color?.set?.(0x2a1a10); m.needsUpdate = true; }
  }
  // a look's model can carry a body skin with no picture, only a flat colour far paler than the rest of its skin: that
  // piece gets the average colour of the model's own textured skin (the export lost the picture, not the game)
  matchSkin() {
    const mats = [];
    this.view.base?.root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if ((m.name || '').includes(SKIN_SHADER)) mats.push(m); });
    const flat = mats.filter(m => !m.map), pics = mats.filter(m => m.map?.image);
    if (!flat.length || !pics.length) return;
    let r = 0, g = 0, b = 0, n = 0;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const cx = cv.getContext('2d', {willReadFrequently: true});
    for (const m of pics) {
      try {
        cx.clearRect(0, 0, 32, 32); cx.drawImage(m.map.image, 0, 0, 32, 32);
        const d = cx.getImageData(0, 0, 32, 32).data;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] > 60) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      } catch { /* a picture the canvas can't read */ }
    }
    if (!n) return;
    for (const m of flat) { m.color.setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace); m.needsUpdate = true; }
  }
  async pose(name) {
    const C = await this.char(this.who), x = C?.poses?.[name], s = this.src(x);
    if (!s) return null;
    return (this.poses[`${this.who}|${name}`] ||= getJson(s.url).catch(() => null));
  }
  // the slider amounts ({name: amount}) as one pose over the model's own rest
  async shape(amounts) {
    this.amounts = amounts || {};
    const B = this.view.base;
    if (!B) return;
    const items = [];
    for (const [name, a] of Object.entries(this.amounts)) {
      const c = control(name);
      if (!c || !Number.isFinite(a) || !a) continue;
      const neg = a < 0 && c.startsWith('gcweight');
      items.push({pose: this.pose(c + (neg ? '-1' : '+1')), f: neg ? -a : a});
    }
    if (!items.length) { this.view.setPose(null); return; }
    const neutral = (await this.pose('neutral')) || {bones: {}};
    const got = (await Promise.all(items.map(async i => ({p: await i.pose, f: i.f})))).filter(i => i.p?.bones);
    const out = {}, names = new Set(got.flatMap(i => Object.keys(i.p.bones)));
    const I = new THREE.Quaternion();
    for (const n of names) {
      const rest = B.rest.get(n);
      if (!rest) continue;
      const t = rest[0].toArray(), q = rest[1].clone(), s = rest[2].toArray();
      const nb = neutral.bones[n];
      for (const {p, f} of got) {
        const x = p.bones[n];
        if (!x) continue;
        const t0 = nb?.t || rest[0].toArray(), s0 = nb?.s || rest[2].toArray(), q0 = nb?.r ? new THREE.Quaternion().fromArray(nb.r) : rest[1].clone();
        for (let i = 0; i < 3; i++) {
          t[i] += f * ((x.t?.[i] ?? t0[i]) - t0[i]);
          s[i] *= 1 + f * ((x.s?.[i] ?? s0[i]) / (s0[i] || 1) - 1);
        }
        if (x.r) {
          const d = q0.clone().invert().multiply(new THREE.Quaternion().fromArray(x.r).normalize());
          q.multiply(f >= 0 ? I.clone().slerp(d, Math.min(f, 2)) : I.clone().slerp(d.invert(), Math.min(-f, 2)));
        }
      }
      out[n] = {t, r: q.normalize().toArray(), s};
    }
    this.view.setPose({bones: out});
  }
  turn(d) { this.view.rotate?.(d); }
  zoom(f) { this.view.zoom?.(f); }
  reset() { this.view.reset?.(); }
  spin() { this.view.setSpin?.(!this.view.spin); }
  resize() { this.view.resize?.(); }
  dispose() { try { this.view.dispose?.(); } catch { /* gone */ } }
}

export async function create(host, api) {
  const idx = await api('/api/models3d');
  if (idx?.assets?.no3d) throw Object.assign(new Error('no 3D here'), {code: 'off'});
  const base = idx?.assets?.base;
  if (!base) throw Object.assign(new Error('3D is off'), {code: 'off'});
  return new RealBody(host, base);
}
