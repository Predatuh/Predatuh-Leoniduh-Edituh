// Predatuh's Leoniduh Edituh: THE FITMENT RIG (Dec 14). Puts a car's wheels where the game puts them in the Mod shop's 3D
// view, with the Tuning page's ride height, camber and offset on them.
//
// Why: the game's wheel files are skinned to their own car's wheel bones (wheel_lf, wheel_rf, wheel_lr, wheel_rr). A rim
// from another car is modelled around THAT car's hubs, and moving its mesh node does nothing (a skinned mesh follows its
// bones), so it stayed where it sits on its own car: floating inside the body or off to the side.
//
// What the rig does, per corner:
//   1. reads this car's hub (its own wheel_<corner> bone) and each wheel file's own hub (its file's wheel_<corner> bone)
//   2. bakes every wheel mesh (tire, rim, brake) to a plain mesh around its own hub, as it is drawn now
//   3. puts it on a pivot at this car's hub. A rim from another car is sized the way the game sizes it: it keeps its
//      share of the tire's height (ple/rimsizes.json r) on this car's tire, its width stretched to fit the tire, and
//      centred in the tire. The tire's inner edge follows a bigger or smaller rim (the tread stays where it was)
//   4. moves each axle's pivots for ride height (lift = wheels down from the body), turns them for camber (−n tucks the
//      top in) and pushes them out for offset
//   5. sets the car back on the ground with both axles touching (a squat or a rake tilts the body)
//
// The step sizes are rough, labeled guesses until they're matched to in-game photos: CAMBER_DEG comes from a PS5 photo
// (Dec 13, the same as the Tuning page's side picture), RIDE_M from the off-road shop's max lift (+20), SPACING_M from
// the Tuning page's offset note (10 ≈ the off-road lift's ~8" push), RIM_STEP from app.js RIM_EST.
import * as THREE from 'three';

export const CAMBER_DEG = 1.7;          // degrees a camber step
export const RIDE_M = 0.01;             // metres a ride height step (rough)
export const SPACING_M = 0.008;         // metres an offset step. 1.6.3 (Dec 19, Tanner: in the photo they "stick out about 3 more
                                        // inches" than 1.6.2 drew: +15 now pushes 12 cm instead of 4.5 cm; outer side ≈ 1.08 m). 1.6.2 (Dec 19): measured from Tanner's PS5 photo of his Yosemite 1500
                                        // (Road Pickup: wheel size 27 = rim 17 + wheel +10, width +7 rear, offset +15, ride +20 / −20) by
                                        // fitting the photo's camera to the tailgate, bumper and cab corners: the rear tire's outer side
                                        // sits ≈ 0.985 m from the middle (±6 cm), about where a stock tire's does, so offset +15 moved it
                                        // only a few cm. Was 0.02, then 0.017 in 1.6.1 (a misread of the same photo)
export const RIM_STEP = 0.0125;         // a rim's share of the tire a Sizing step (app.js RIM_EST.perRim, rough)
export const WIDTH_STEP = 0.05;         // 1.5.3: how much wider the tire and rim get a Tire / wheel width step (rough: 10 ≈ +50%)

const HUB = /^wheel_(lf|rf|lr|rr|lm\d?|rm\d?)$/;
const CORNER = /wheel_(lf|rf|lr|rr|lm\d?|rm\d?)/;
const axleOf = c => (c[1] === 'f' ? 'f' : 'r');
const V = () => new THREE.Vector3();

// the corner a mesh belongs to: its own name or a parent's (the export names them <piece>@wheel_lf…)
function cornerOf(o, top) {
  for (let p = o; p && p !== top?.parent; p = p.parent) { const m = CORNER.exec(p.name || ''); if (m) return m[1]; }
  return null;
}
// the hubs a file carries: {corner: Vector3 in the car's space}
function hubsIn(obj, inv) {
  const h = {};
  obj.traverse(n => { const m = HUB.exec(n.name || ''); if (m && !h[m[1]]) h[m[1]] = n.getWorldPosition(V()).applyMatrix4(inv); });
  return h;
}
// a mesh as it is drawn now, as a plain geometry in the car's space (skinning applied), less `at`
function bake(mesh, inv, at) {
  const src = mesh.geometry, g = new THREE.BufferGeometry(), pos = src.attributes.position, n = pos.count;
  const out = new Float32Array(n * 3), v = V(), toCar = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
    v.applyMatrix4(toCar).sub(at);
    out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  if (src.attributes.normal) {
    const nm = new THREE.Matrix3().getNormalMatrix(toCar), na = src.attributes.normal, no = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); no[i * 3] = v.x; no[i * 3 + 1] = v.y; no[i * 3 + 2] = v.z; }
    g.setAttribute('normal', new THREE.BufferAttribute(no, 3));
  }
  for (const k of Object.keys(src.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(k)) g.setAttribute(k, src.attributes[k]);
  if (src.index) g.setIndex(src.index);
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  const m = new THREE.Mesh(g, mesh.material);
  m.name = mesh.name; m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder;
  m.userData = {...mesh.userData};
  return m;
}
// box of some meshes in their pivot's space (x: the axle)
function boxOf(meshes) {
  const b = new THREE.Box3();
  for (const m of meshes) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)); }
  return b;
}
const radiusOf = b => Math.max(b.max.y - b.min.y, b.max.z - b.min.z) / 2;

// parts: [{obj, kind: 'tire' | 'rim' | 'brake' | 'wheel', share?}] — the car's wheel files as loaded (kind 'wheel': tire
// or rim not known, the bigger one per corner is the tire). share: for a rim of another car, its share of the tire's
// height (rimsizes.json r). fit: {f: {ride, camber, spacing, rimSteps, grow, width}, r: {…}} in the Tuning page's steps
// (grow: how much bigger the whole wheel is; width: the Tire / wheel width steps). tireR: this car's own tire radius (m,
// rimsizes.json tyre / 2), so a tire of another car (mud, drag slick...) is drawn this car's size. rimShare: {f, r}
// overrides a rim's share (the Wheel / Rim Size slider). Answers {corners, tilt} or null when the car has no hubs.
export function rigWheels(car, parts, {fit = {}, rimShare = {}, tireR = 0} = {}) {
  car.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(car.matrixWorld).invert();
  // this car's hubs: from its own (not swapped) wheel files, else from the body
  const own = {};
  for (const p of parts) if (!p.foreign) Object.assign(own, Object.fromEntries(Object.entries(hubsIn(p.obj, inv)).filter(([c]) => !own[c])));
  if (!Object.keys(own).length) car.traverse(n => { const m = HUB.exec(n.name || ''); if (m && !own[m[1]]) own[m[1]] = n.getWorldPosition(V()).applyMatrix4(inv); });
  if (!Object.keys(own).length) return null;
  // where the tires stand now (the stage's floor): the car goes back onto it
  const stage = car.parent ? new THREE.Matrix4().copy(car.parent.matrixWorld).invert() : new THREE.Matrix4();
  let ground0 = Infinity;
  for (const p of parts) if (p.kind !== 'brake' && !p.foreign) ground0 = Math.min(ground0, new THREE.Box3().setFromObject(p.obj, true).applyMatrix4(stage).min.y);
  const rig = new THREE.Group();
  rig.name = 'fitrig';
  const corners = {};
  for (const p of parts) {
    const hubs = hubsIn(p.obj, inv);
    const meshes = [];
    p.obj.traverse(o => { if (o.isMesh && o.visible) meshes.push(o); });
    for (const mesh of meshes) {
      let c = cornerOf(mesh, p.obj);
      if (!c) continue;
      if (!own[c]) { const alt = c[0] + (c[1] === 'm' ? 'r' : c[1]); if (!own[alt]) continue; c = alt; }
      const at = hubs[c] || own[c];
      const K = corners[c] ||= {c, hub: own[c], pivot: new THREE.Group(), tire: [], rim: [], brake: [], wheel: []};
      const b = bake(mesh, inv, at);
      b.userData.fitKind = p.kind;
      b.userData.fitShare = p.share;
      b.userData.fitForeign = !!p.foreign;
      K[p.kind in K ? p.kind : 'wheel'].push(b);
    }
    p.obj.visible = false;
  }
  for (const K of Object.values(corners)) {
    // tire or rim, where the file didn't say: per file group, the bigger one is the tire
    if (K.wheel.length) {
      const r = m => radiusOf(boxOf([m]));
      const big = Math.max(...K.wheel.map(r), ...K.tire.map(r));
      for (const m of K.wheel) (r(m) > big * 0.9 && !K.tire.length ? K.tire : K.rim).push(m);
      K.wheel = [];
    }
    const side = Math.abs(K.hub.x) < 0.02 ? 0 : Math.sign(K.hub.x), ax = axleOf(K.c), f = fit[ax] || {};
    for (const m of [...K.tire, ...K.rim, ...K.brake]) K.pivot.add(m);
    // 1.5.3 (Tanner: the tires "all show up as street tread when some are mud"): a tire of another car (mud, a drag slick,
    // the Big Bison's) is drawn with its own tread, sized the way the game sizes it: this car's tire height, its own
    // proportions, centred where this car's tire sits
    const forTire = K.tire.filter(m => m.userData.fitForeign);
    if (forTire.length && forTire.length === K.tire.length && tireR > 0.1) {
      const fb = boxOf(forTire), k = tireR / Math.max(0.05, radiusOf(fb)), fcx = (fb.min.x + fb.max.x) / 2;
      for (const m of forTire) { m.geometry = m.geometry.clone(); m.geometry.translate(-fcx, 0, 0); m.geometry.scale(k, k, k); m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); }
    }
    const tb = boxOf(K.tire);
    let R = K.tire.length ? radiusOf(tb) : 0;
    // the tire's inner edge (where the rim it was made for meets it): its nearest point to the axle
    let inner = 0;
    if (K.tire.length) {
      inner = R;
      for (const m of K.tire) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) inner = Math.min(inner, Math.hypot(a.getY(i), a.getZ(i))); }
    }
    // a rim of another car: the share of the tire the game gives it, its width the tire's, centred in the tire. The
    // Wheel / Rim Size slider (rimSteps: Sizing N − 7) moves every rim's share by RIM_STEP a step (app.js RIM_EST)
    const steps = +f.rimSteps || 0, swapped = K.rim.filter(m => m.userData.fitForeign);
    const sized = steps ? K.rim : swapped;
    if (sized.length && R) {
      const rb = boxOf(sized), r0 = radiusOf(rb), w0 = rb.max.x - rb.min.x;
      const base = rimShare[ax] ?? sized.find(m => m.userData.fitShare != null)?.userData.fitShare ?? (r0 / R);
      const share = Math.max(0.2, Math.min(0.95, base + steps * RIM_STEP));
      const r1 = Math.min(0.96 * R, share * R), k = r1 / r0;
      const own = !swapped.length, wantW = own ? w0 : (tb.max.x - tb.min.x) * 0.93, kx = w0 > 0.01 ? wantW / w0 : 1;
      const cx = (tb.min.x + tb.max.x) / 2, rcx = (rb.min.x + rb.max.x) / 2;
      for (const m of sized) { m.scale.set(kx, k, k); m.position.set(own ? 0 : cx - rcx * kx, 0, 0); m.updateMatrix(); }
      // the tire follows the new rim: its sidewall squeezed or stretched between the new rim and the tread
      if (inner > 0.02 && Math.abs(r1 - inner) > 0.003) for (const m of K.tire) {
        m.geometry = m.geometry.clone();
        const a = m.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const y = a.getY(i), z = a.getZ(i), r = Math.hypot(y, z);
          if (r < 1e-6 || r >= R) continue;
          const t = Math.max(0, (r - inner) / (R - inner)), r2 = r1 + t * (R - r1);
          a.setY(i, y * r2 / r); a.setZ(i, z * r2 / r);
        }
        a.needsUpdate = true; m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
      }
      K.rimInches = 2 * r1 / 0.0254;
    } else if (K.rim.length) K.rimInches = 2 * radiusOf(boxOf(K.rim)) / 0.0254;
    // a bigger wheel (Wheel / Rim Size past 27): the whole wheel grows about its hub, rim keeping its share
    const grow = Math.max(0.5, Math.min(2, +f.grow || 1));
    if (grow !== 1) K.rimInches = (K.rimInches || 0) * grow;
    // 1.5.3 (Tanner: "make the wheel width in the 3d view actually get wider"): the Tire / wheel width slider makes the
    // tire and rim wider along the axle (WIDTH_STEP a step, rough), about the tire's middle (1.6.2; it grew outward before)
    // 1.5.7 (same photo): a bigger Wheel size makes the wheel TALLER only, as in the game, not wider too (the 3D drew a
    // size-42 tire about 0.49 m wide where the game's is about 0.3 m); width comes from the width slider alone
    const kw = Math.max(0.5, Math.min(2.2, 1 + (+f.width || 0) * WIDTH_STEP));
    // 1.6.2: a wider tire grows on both sides of its middle (the photo shows no extra poke from width +7), so no push
    K.pivot.scale.set(kw, grow, grow);
    const tw = K.tire.length ? (tb.max.x - tb.min.x) : 0, push = 0;
    K.widthInches = tw * kw / 0.0254;
    R *= grow;
    K.tireInches = R * 2 / 0.0254;
    // ride height, offset, camber
    K.pivot.position.copy(K.hub).add(new THREE.Vector3(side * (+f.spacing || 0) * SPACING_M + push, -(+f.ride || 0) * RIDE_M, 0));
    K.pivot.rotation.z = side * (-(+f.camber || 0)) * THREE.MathUtils.degToRad(CAMBER_DEG);
    K.pivot.name = `fitrig_${K.c}`;
    rig.add(K.pivot);
  }
  car.add(rig);
  car.updateMatrixWorld(true);
  // back on the ground, both axles touching it (in the car's parent's space, like viewer3d.js mmFitWheels)
  const bottoms = () => Object.values(corners).filter(K => K.tire.length).map(K => {
    const b = new THREE.Box3();
    for (const m of K.tire) b.union(new THREE.Box3().setFromObject(m, true).applyMatrix4(stage));
    return {c: K.c, y: b.min.y, z: (b.min.z + b.max.z) / 2};
  });
  const before = bottoms();
  if (!before.length) return {corners, tilt: 0};
  const fr = before.filter(x => x.c[1] === 'f'), rr = before.filter(x => x.c[1] !== 'f');
  let tilt = 0;
  if (fr.length && rr.length) {
    const yf = Math.min(...fr.map(x => x.y)), yr = Math.min(...rr.map(x => x.y));
    const zf = fr.reduce((a, x) => a + x.z, 0) / fr.length, zr = rr.reduce((a, x) => a + x.z, 0) / rr.length;
    if (Math.abs(zf - zr) > 0.1) { tilt = Math.atan((yf - yr) / (zf - zr)); car.rotation.x += tilt; car.updateMatrixWorld(true); }
  }
  const low = Math.min(...bottoms().map(x => x.y));
  if (Number.isFinite(ground0) && Number.isFinite(low)) { car.position.y += ground0 - low; car.updateMatrixWorld(true); }
  return {corners, tilt};
}
