// Predatuh’s Leoniduh Edituh: the classic editor's tools, ported into the neon interface (Predatuh). Each page reads the
// same engine endpoints the classic editor reads (docs/API.md) and keeps its edits in draft(file).x, in the shape
// /api/patch takes them, so app.js's Save & download writes them together with everything else.
'use strict';
(() => {
  const P = window.PLE;
  if (!P) return;
  const {esc, nf, api, toast, errText} = P;
  const nf2 = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2});
  const WHO = {lucia: 'Lucia', jason: 'Jason'};
  const TONE = {lucia: 'pink', jason: 'cyan'};
  const ERRS = () => P.ERR || {};
  const errCode = c => ERRS()['save_' + c] || ERRS()[c] || String(c || '').replace(/_/g, ' ');
  const badge = (t, tone = 'yellow') => `<span class="badge ${tone}">${esc(t)}</span>`;
  const RISK = {tested: ['tested on a PS5', 'green'], experimental: ['experimental', 'yellow'], caution: ['careful', 'orange'], untested: ['not tested yet', 'orange'],
    reported: ['reported working', 'cyan'], nexus: ['tested by NexusRisen', 'cyan'], danger: ['risky', 'red']};
  const risk = r => { const x = RISK[typeof r === 'string' ? r : 'experimental'] || RISK.experimental; return badge(x[0], x[1]); };
  const head = (title, tone, lead) => P.pageHead(title, tone, lead);
  const rerender = () => P.render(true);
  // a fold-out section that stays open (or shut) when the page draws again after a click inside it
  const OPEN = {};
  document.addEventListener('toggle', e => { const k = e.target?.dataset?.fold; if (k) OPEN[k] = e.target.open; }, true);
  P.isOpen = key => !!OPEN[key];                   // 1.6.11: app.js's own <details data-fold> remember being open too
  const fold = (key, summary, body, open = false) => `<details class="mo-more" data-fold="${key}"${(OPEN[key] ?? open) ? ' open' : ''}><summary>${summary}</summary>${body}</details>`;

  // ---- the data each page reads, once per open save (the engine reads the save as downloaded: edits apply to it)
  const DATA = {}, WAIT = {}, FAIL = {};
  let sel = null;
  function data(kind, file, url) {
    if (P.ST?.selectionId !== sel) { sel = P.ST?.selectionId; for (const k of Object.keys(DATA)) delete DATA[k]; for (const k of Object.keys(FAIL)) delete FAIL[k]; }
    const key = kind + '|' + file;
    if (key in DATA) return DATA[key];
    if (!WAIT[key]) {
      WAIT[key] = true;
      api(url).then(d => { DATA[key] = d; }).catch(e => { DATA[key] = null; FAIL[key] = errText(e); }).finally(() => { WAIT[key] = false; rerender(); });
    }
    return undefined;
  }
  const failed = (kind, file) => FAIL[kind + '|' + file];
  const q = file => encodeURIComponent(file);
  const loading = what => `<div class="card"><span class="spin"></span> Reading ${esc(what)}…</div>`;
  const problem = (kind, file) => `<div class="note red"><b>That part of the save couldn’t be read.</b> ${esc(failed(kind, file) || '')}</div>`;

  // ---- the edits: draft(file).x, in the engine's shape
  const X = file => { const d = P.draft(file); d.x ||= {}; return d.x; };
  const save = () => { P.saveDraft(); rerender(); };
  const W = file => (X(file).world ||= {});
  const prune = (o) => { for (const k of Object.keys(o)) { const v = o[k]; if (v == null || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(prune(v)).length) || (Array.isArray(v) && !v.length)) delete o[k]; } return o; };
  const setPath = (obj, path, val) => { let o = obj; for (const k of path.slice(0, -1)) o = (o[k] ||= {}); if (val === undefined || val === null) delete o[path.at(-1)]; else o[path.at(-1)] = val; };
  const getPath = (obj, path) => path.reduce((o, k) => o?.[k], obj);
  function setX(file, path, val) { const x = X(file); setPath(x, path, val); prune(x); save(); }
  const pick = (file, path) => getPath(X(file), path);

  // =================================================================== LUCIA & JASON (world: characters, levels, growth)
  const LEVEL = {muscle: 'Strength', cardio: 'Cardio', focus: 'Focus', weight: 'Weight'};
  const SKILL_NAMES = ['Shooting', 'Driving', 'Flying', 'Stealth', 'Swimming', 'Lung capacity', 'Riding', 'Melee'];
  function viewPlayer() {
    const s = P.slot(), f = s.file, D = data('world', f, '/api/world?file=' + q(f));
    if (D === undefined) return `<div class="page">${head('Lucia & Jason', 'cyan')}${loading('the characters')}</div>`;
    if (!D) return `<div class="page">${head('Lucia & Jason', 'cyan')}${problem('world', f)}</div>`;
    const w = W(f), pl = D.player, lv = D.levels, gr = D.growth;
    const card = who => {
      const c = pl?.characters?.find(x => x.key === who), L = lv?.characters?.find(x => x.key === who), G = gr?.characters?.find(x => x.key === who);
      const e = w[who] || {}, el = w.levels?.[who] || {}, eg = w.growth?.[who] || {};
      const rows = [];
      if (c && !c.attributesProblem) {
        rows.push(`<div class="field${e.meter ? ' edited' : ''}"><div><div class="name">Special meter</div><div class="now">Now ${nf.format(c.meter)} of ${nf.format(pl.meterFull)}</div></div>
          <div class="ctl">${e.meter ? `<span class="badge yellow">fills to ${pl.meterFull}</span><button class="btn small" data-act="mo-set" data-path="world.${who}.meter">Undo</button>` : `<button class="btn small go" data-act="mo-set" data-path="world.${who}.meter" data-v='"full"' ${c.meter >= pl.meterFull ? 'disabled' : ''}>Fill</button>`}</div>
          <div class="help">${risk(pl.risk?.meter)} Only ever raises it.</div></div>`);
        const sk = c.skills || [], low = Math.min(...sk);
        rows.push(`<div class="field${e.skills ? ' edited' : ''}"><div><div class="name">Skills</div><div class="now">${sk.map((v, i) => `${SKILL_NAMES[i] || 'Skill ' + (i + 1)} ${v}`).join(' · ')}</div></div>
          <div class="ctl"><select data-act="mo-sel" data-path="world.${who}.skills" data-num><option value="">Leave</option>${(pl.skillChoices || [60, 99]).map(v => `<option value="${v}" ${e.skills === v ? 'selected' : ''} ${low >= v ? 'disabled' : ''}>Raise all to ${v}</option>`).join('')}</select></div>
          <div class="help">${risk(pl.risk?.skills)} Raises every skill below the value to it (1 to 99). Never lowers one. The names are a guess at which bar is which.</div></div>`);
        const prof = e.profile, profRisk = pl.risk?.profile?.[who];
        rows.push(`<div class="field${prof != null || e.profileForce ? ' edited' : ''}"><div><div class="name">Criminal profile</div><div class="now">Now ${nf2.format(c.profile)}${c.profileTier ? ` (${esc(c.profileTier)})` : ''} · range ${pl.profileMin} to +${pl.profileMax}${c.profileLevel ? ` · level ${c.profileLevel}` : ''}</div></div>
          <div class="ctl"><select data-act="mo-sel" data-path="world.${who}.profile" data-num><option value="">Leave</option>${(pl.profiles || []).map(p => `<option value="${p.value}" ${prof === p.value ? 'selected' : ''}>${esc(p.name)} (${p.value > 0 ? '+' : ''}${p.value})</option>`).join('')}${prof != null && !(pl.profiles || []).some(p => p.value === prof) ? `<option value="${prof}" selected>${prof}</option>` : ''}</select>
            <input type="number" class="small-in" data-keep id="prof-${who}" data-act="mo-num" data-path="world.${who}.profile" min="${pl.profileMin}" max="${pl.profileMax}" step="0.1" placeholder="or type" value="${prof ?? ''}" style="width:90px"></div>
          <div class="help">${risk(profRisk)} Higher is better: +4 shows as Professional, about −25 as Hardened.${c.profileLevel > 0 ? ` <label class="check small" style="display:inline-flex"><input type="checkbox" data-act="mo-check" data-path="world.${who}.profileForce" ${e.profileForce ? 'checked' : ''}> Override the story’s breaking point (level ${c.profileLevel} → 0) ${risk('experimental')}</label>` : ''}</div></div>`);
      } else if (c?.attributesProblem) rows.push(`<div class="note red">Attributes can’t be edited: ${esc(errCode(c.attributesProblem))}</div>`);
      if (c?.vest) {
        const v = c.vest, st = {worn: 'worn', stored: 'kept in the wardrobe with its armour', can_add: 'owned, no armour on it', no_vest: 'no vest owned', unknown: 'can’t tell'}[v.state] || v.state;
        const opts = [];
        if (v.state === 'can_add') opts.push(['vest', 'Give it 150 armour']);
        if (v.canWear && v.state !== 'worn') opts.push(['wearVest', 'Put the vest on']);
        if (v.canRemove && (v.vests || v.state !== 'no_vest')) opts.push(['removeVest', 'Remove body armour (to buy a new colour)']);
        const on = opts.find(o => e[o[0]]);
        rows.push(`<div class="field${on ? ' edited' : ''}"><div><div class="name">Body armour vest</div><div class="now">${esc(st)}${v.max ? ` · ${nf.format(v.armour)} of ${nf.format(v.max)} armour` : ''}</div></div>
          <div class="ctl"><select data-act="mo-vest" data-who="${who}"><option value="">Leave</option>${opts.map(([k, t]) => `<option value="${k}" ${e[k] ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
          <div class="help">${risk('tested')} Armour only shows while the vest is worn. Removing it takes the vest and its armour out, so you can get a new one in the game.${v.removeProblem ? ' ' + esc(errCode(v.removeProblem)) : ''}</div></div>`);
      }
      if (L && !lv.problem) {
        const cm = lv.charMax?.[who] || lv.max || {};
        rows.push(`<div class="field${Object.keys(el).length ? ' edited' : ''}"><div><div class="name">Levels</div><div class="now">${['muscle', 'cardio', 'focus'].map(k => `${LEVEL[k]} ${(L.levels[k]?.value ?? 0) + 1}${L.levels[k]?.stuck ? ' (stuck)' : ''}`).join(' · ')}${L.weight ? ` · Weight ${L.weight.value}` : ''}</div></div>
          <div class="ctl" style="flex-wrap:wrap">${['muscle', 'cardio', 'focus'].map(k => { const cur = L.levels[k]?.value ?? 0, top = cm[k] ?? 3, v = el[k];
            return `<label class="stack" style="gap:2px"><span class="stat-label">${LEVEL[k]}</span><select data-act="mo-sel" data-path="world.levels.${who}.${k}" data-num><option value="">${cur + 1} (now)</option>${Array.from({length: top + 1}, (_, i) => i).filter(i => i !== cur).map(i => `<option value="${i}" ${v === i ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`; }).join('')}
            ${L.weight ? `<label class="stack" style="gap:2px"><span class="stat-label">Weight</span><select data-act="mo-sel" data-path="world.levels.${who}.weight" data-num><option value="">${L.weight.value} (now)</option>${[0, 1].filter(i => i !== L.weight.value).map(i => `<option value="${i}" ${el.weight === i ? 'selected' : ''}>${i}</option>`).join('')}</select></label>` : ''}</div>
          <div class="help">${risk('tested')} Shown from 1 as the game shows them. Jason’s strength stops at 4 (a 5th level was reported stuck in the game).${lv.repair ? ' <button class="btn small" data-act="mo-repair">Fix stuck levels</button>' : ''}</div></div>`);
      }
      if (G && !gr.problem) {
        rows.push(`<div class="field${Object.keys(eg).length ? ' edited' : ''}"><div><div class="name">Capacity bars</div><div class="now">${Object.entries(G.capacities).map(([k, c2]) => `${esc(c2.label.replace(' capacity', ''))} ${c2.value}${c2.consistent ? '' : '*'}`).join(' · ')}</div></div>
          <div class="ctl" style="flex-wrap:wrap">${Object.entries(G.capacities).map(([k, c2]) => `<label class="stack" style="gap:2px"><span class="stat-label">${esc(c2.label.replace(' capacity', ''))}</span><input type="number" data-keep id="gr-${who}-${k}" data-act="mo-num" data-path="world.growth.${who}.${k}" data-int min="0" max="${gr.max}" value="${eg[k] ?? c2.value}" data-orig="${c2.value}" style="width:80px"></label>`).join('')}
            <button class="btn small go" data-act="mo-growmax" data-who="${who}">All 100</button></div>
          <div class="help">${risk('tested')} The length of each bar, 0 to 100. A * means the save’s copies disagree; setting it makes them all the same.</div></div>`);
      }
      return `<div class="card tube ${TONE[who]}"><h2 class="neon ${TONE[who]} soft" style="margin:0 0 12px">${WHO[who]}</h2><div class="stack">${rows.join('') || '<p class="empty">Nothing readable for this character.</p>'}</div></div>`;
    };
    const rel = pl?.relationship;
    const relRow = !rel ? '' : rel.locked || rel.disabled
      ? `<div class="field${w.relationshipForce ? ' edited' : ''}"><div><div class="name">Relationship</div><div class="now">${nf.format(rel.value)} · ${rel.locked ? 'locked' : 'switched off'} by the story</div></div>
          <div class="ctl"><label class="check small"><input type="checkbox" data-act="mo-check" data-path="world.relationshipForce" ${w.relationshipForce ? 'checked' : ''}> Override: set it to the top (level ${pl.relationshipForceLevel})</label></div>
          <div class="help">${risk('experimental')} Last resort: the game may reset it when the save loads.</div></div>`
      : `<div class="field${w.relationship != null ? ' edited' : ''}"><div><div class="name">Lucia &amp; Jason’s relationship</div><div class="now">Now ${nf.format(rel.value)} · the story allows ${rel.lowerCap} to ${rel.cap}</div></div>
          <div class="ctl"><input type="number" data-keep id="rel" data-act="mo-num" data-path="world.relationship" data-orig="${rel.value}" min="${rel.lowerCap}" max="${rel.cap}" value="${w.relationship ?? rel.value}"><button class="btn small" data-act="mo-set" data-path="world.relationship" data-v="${rel.cap}">Max</button></div>
          <div class="help">${risk(pl.risk?.relationship)}</div></div>`;
    const both = `<div class="card tube purple"><h2 class="neon purple soft" style="margin:0 0 12px">Both</h2><div class="stack">
      <div class="field${w.health != null ? ' edited' : ''}"><div><div class="name">Health</div><div class="now">Now ${nf.format(D.health)} · up to ${nf.format(D.healthMax)} (overpowered)</div></div>
        <div class="ctl"><input type="number" data-keep id="hp" data-act="mo-num" data-path="world.health" data-orig="${D.health}" min="1" max="${D.healthMax}" value="${w.health ?? D.health}"><button class="btn small" data-act="mo-set" data-path="world.health" data-v="${D.healthMax}">Max</button></div></div>
      <div class="field${w.armour ? ' edited' : ''}"><div><div class="name">Armour</div><div class="now">Now ${nf.format(D.armour)} of ${nf.format(D.armourMax)}</div></div>
        <div class="ctl">${w.armour ? `<span class="badge yellow">fills up</span><button class="btn small" data-act="mo-set" data-path="world.armour">Undo</button>` : `<button class="btn small go" data-act="mo-set" data-path="world.armour" data-v='"full"' ${D.armour >= D.armourMax ? 'disabled' : ''}>Fill</button>`}</div>
        <div class="help">Every armour part of both characters up to its maximum.</div></div>
      ${relRow}</div></div>`;
    return `<div class="page">${head('Lucia & Jason', 'cyan', 'Health, armour, skills, the criminal profile, levels and capacity bars. Nothing is written until you save on <a href="#/save">Save & download</a>.')}
      ${both}<div class="grid2">${card('lucia')}${card('jason')}</div></div>`;
  }

  // =================================================================== WORLD & MAP (time, fog of war)
  function viewWorld() {
    const s = P.slot(), f = s.file, D = data('world', f, '/api/world?file=' + q(f));
    if (D === undefined) return `<div class="page">${head('World & map', 'green')}${loading('the world')}</div>`;
    if (!D) return `<div class="page">${head('World & map', 'green')}${problem('world', f)}</div>`;
    const w = W(f), c = D.clock || {}, fog = D.fog;
    const t = w.time || {}, hh = t.hour ?? c.hour, mm = t.minute ?? c.minute;
    const pad = n => String(n).padStart(2, '0');
    const time = `<div class="field${w.time ? ' edited' : ''}"><div><div class="name">Time of day</div><div class="now">Now ${pad(c.hour)}:${pad(c.minute)} · the date stays the same</div></div>
      <div class="ctl"><input type="number" data-keep id="tm-h" data-act="mo-time" data-k="hour" min="0" max="23" value="${hh}" style="width:70px">:<input type="number" data-keep id="tm-m" data-act="mo-time" data-k="minute" min="0" max="59" value="${mm}" style="width:70px">
        ${[['06:00', 6], ['12:00', 12], ['20:00', 20], ['00:00', 0]].map(([l, h]) => `<button class="btn small" data-act="mo-hour" data-h="${h}">${l}</button>`).join('')}${w.time ? '<button class="btn small danger" data-act="mo-set" data-path="world.time">Undo</button>' : ''}</div></div>`;
    let map = '';
    if (fog && !fog.problem) {
      const leave = (fog.namedRegions || []).filter(r => !r.revealed && !r.visited);
      const on = w.fog;
      map = `<div class="field${on ? ' edited' : ''}"><div><div class="name">Map (fog of war)</div><div class="now">${nf.format(fog.regions)} of ${nf.format(fog.mapTotal)} regions uncovered · ${nf.format(fog.visited)} of ${nf.format(fog.namedRegions?.length || 52)} named areas visited</div></div>
        <div class="ctl"><select data-act="mo-fog"><option value="">Leave</option><option value="known" ${on === 'known' ? 'selected' : ''} ${!fog.missing && !fog.visitedMissing ? 'disabled' : ''}>Reveal the whole map</option>
          ${leave.map(r => `<option value="leave:${esc(r.key)}" ${on?.leave === r.key ? 'selected' : ''}>Reveal all but ${esc(r.name)}</option>`).join('')}</select></div>
        <div class="help">${risk(fog.risk)} Uncovers every region and marks every named area visited, as a save that explored everything has it.${fog.missing || fog.visitedMissing ? '' : ' This save’s map is already fully uncovered.'}</div></div>`;
    } else if (fog?.problem) map = `<div class="note red">The map can’t be edited: ${esc(errCode(fog.problem))}</div>`;
    return `<div class="page">${head('World & map', 'green', 'The time of day and the map’s fog of war. Health and armour are under <a href="#/player">Lucia & Jason</a>, where the save loads you in under <a href="#/teleport">Teleport</a>.')}
      <div class="card tube green"><div class="stack">${time}${map}</div></div></div>`;
  }

  // =================================================================== TELEPORT
  const TP = {q: '', area: '', map: null, mod: null, mounting: false, mapFile: null};
  function viewTeleport() {
    const s = P.slot(), f = s.file, D = data('world', f, '/api/world?file=' + q(f));
    if (D === undefined) return `<div class="page">${head('Teleport', 'purple')}${loading('the position')}</div>`;
    const T = D?.teleport;
    if (!T) return `<div class="page">${head('Teleport', 'purple')}<div class="note red">Teleport isn’t available for this save. ${esc(D?.errors?.teleport ? errCode(D.errors.teleport) : '')}</div></div>`;
    if (T.problem) return `<div class="page">${head('Teleport', 'purple')}<div class="note red">${esc(errCode(T.problem))}</div></div>`;
    const ch = W(f).teleport, spots = T.spots || [];
    const areas = [...new Set(spots.map(x => x.area))];
    const qq = TP.q.trim().toLowerCase();
    const list = spots.filter(x => (!TP.area || x.area === TP.area) && (!qq || (x.label + ' ' + x.area).toLowerCase().includes(qq)));
    const chosen = ch?.spot ? spots.find(x => x.id === ch.spot) : null;
    const chText = !ch ? 'Not moving: the save loads where it was saved.' : chosen ? `Loads in at ${chosen.label} (${chosen.area}).`
      : ch.marker ? `Loads in at the map marker (${nf.format(ch.marker.x)}, ${nf.format(ch.marker.y)}), at ${ch.marker.level || 'street'} level.` : ch.custom ? `Loads in at x ${ch.custom.x}, y ${ch.custom.y}, z ${ch.custom.z}.` : '';
    setTimeout(tpMount, 0);
    return `<div class="page">${head('Teleport', 'purple', `Move where the save loads ${WHO[T.character] || 'the player'} in. Only the character the save was made as has a position.`)}
      <div class="card tube purple"><div class="row"><div class="grow"><div class="stat-label">Now</div><div><b>${esc(T.area || '')}</b> · x ${nf.format(Math.round(T.position.x))}, y ${nf.format(Math.round(T.position.y))}, z ${nf.format(Math.round(T.position.z))}${T.nearest ? ` · ${nf2.format(T.nearest.distance)} m from ${esc(T.nearest.label)}` : ''}</div></div>
        <div class="grow"><div class="stat-label">After saving</div><div class="${ch ? 'neon yellow soft' : 'muted'}">${esc(chText)}</div></div>${ch ? '<button class="btn small danger" data-act="mo-set" data-path="world.teleport">Undo</button>' : ''}</div>
        <div class="note yellow" style="margin-top:10px">${risk(T.risk)} Pick a named spot, click the map, or type a position. Water and places without walkable ground are refused. ${esc((D.player?.characters || []).length ? '' : '')}</div></div>
      <div class="card"><h3 style="margin-top:0">Map</h3><p class="muted small">Click to drop the marker where you want to load in (street level; ${T.lift} m is added above the ground). The pins are the named spots.</p>
        <div class="row"><label class="stack" style="gap:2px"><span class="stat-label">Level</span><select data-act="tp-level"><option value="street">Street</option><option value="lowest" ${ch?.marker?.level === 'lowest' ? 'selected' : ''}>Lowest (under a bridge)</option><option value="upper" ${ch?.marker?.level === 'upper' ? 'selected' : ''}>Upper (roof, bridge)</option></select></label></div>
        <div class="tp-map" data-tp-host style="height:520px;border-radius:14px;overflow:hidden;border:1px solid var(--line);margin-top:10px;position:relative"><div class="tpm-wait muted" style="padding:20px"><span class="spin"></span> Loading the map…</div></div></div>
      <div class="card"><h3 style="margin-top:0">Named spots (${nf.format(spots.length)})</h3>
        <div class="row"><input type="search" id="tp-q" data-keep placeholder="Search spots" value="${esc(TP.q)}" style="flex:1"><select data-act="tp-area"><option value="">Every area</option>${areas.map(a => `<option ${a === TP.area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
        <div class="mo-list" style="margin-top:10px">${list.map(x => `<div class="mo-row${ch?.spot === x.id ? ' on' : ''}"><div class="grow"><b>${esc(x.label)}</b> <span class="muted small">${esc(x.area)}${x.kind === 'save' ? ' · save spot' : ''}${x.high ? ' · high up' : ''}</span></div><button class="btn small ${ch?.spot === x.id ? 'go' : ''}" data-act="tp-spot" data-id="${esc(x.id)}">${ch?.spot === x.id ? 'Chosen' : 'Load in here'}</button></div>`).join('') || '<p class="empty">No spot matches.</p>'}</div></div>
      <div class="card"><h3 style="margin-top:0">Exact position</h3><div class="row">${['x', 'y', 'z'].map(a => `<label class="stack" style="gap:2px"><span class="stat-label">${a}</span><input type="number" id="tp-${a}" data-keep step="0.1" min="${T.bounds[a][0]}" max="${T.bounds[a][1]}" value="${ch?.custom?.[a] ?? ''}" style="width:130px"></label>`).join('')}
        <button class="btn" data-act="tp-custom">Use this position</button></div><p class="muted small">x and y must be on walkable ground; z at most ${T.belowM} m under the lowest surface there.</p></div></div>`;
  }
  async function tpMount() {
    const host = document.querySelector('[data-tp-host]');
    if (!host || TP.mounting) return;
    const f = P.slot()?.file, D = DATA['world|' + f], T = D?.teleport;
    if (!T) return;
    if (TP.map && TP.mapFile === f) {
      if (TP.map.el && TP.map.el.parentNode !== host) { host.querySelector('.tpm-wait')?.remove(); host.append(TP.map.el); TP.map.resize?.(); }
      tpMarks(f); return;
    }
    TP.mounting = true;
    try {
      if (!TP.mod) { TP.mod = await import('../teleport-map.js'); TP.data = await TP.mod.loadData('map/'); }
      host.innerHTML = '';
      TP.map = await TP.mod.createMap(host, TP.data, {view: 'game2d', label: {role: 'map', name: 'Teleport map of Leonida'},
        onPick: (x, y) => { const lvl = document.querySelector('[data-act="tp-level"]')?.value || 'street'; tpMarker(f, x, y, lvl); },
        onSpot: id => { setX(f, ['world', 'teleport'], {spot: id}); }});
      TP.mapFile = f;
      if (!TP.map.el) TP.map.el = host.firstElementChild;
      tpMarks(f);
      TP.map.centre?.(T.position.x, T.position.y, 3000);
    } catch (e) { console.error(e); host.innerHTML = `<div class="note red" style="margin:12px">The map couldn’t load: ${esc(e.message || e)}. Named spots and the exact position still work.</div>`; TP.map = null; }
    finally { TP.mounting = false; }
  }
  function tpMarks(f) {
    const T = DATA['world|' + f]?.teleport, M = TP.map; if (!T || !M) return;
    M.setSpots?.((T.spots || []).map(x => ({id: x.id, x: x.x, y: x.y, z: x.z, kind: x.kind})));
    M.setNow?.(T.position);
    const ch = W(f).teleport, sp = ch?.spot && T.spots.find(x => x.id === ch.spot);
    M.setMarker?.(ch?.marker ? {x: ch.marker.x, y: ch.marker.y, z: ch.marker.z ?? 0} : sp ? {x: sp.x, y: sp.y, z: sp.z} : ch?.custom ? ch.custom : null);
  }
  async function tpMarker(f, x, y, level) {
    x = Math.round(x * 10) / 10; y = Math.round(y * 10) / 10;
    try {
      const g = await api(`/api/teleport/ground?x=${x}&y=${y}&level=${level}`);
      if (g.problem) { toast(errCode(g.problem), 'red'); return; }
      setX(f, ['world', 'teleport'], {marker: {x, y, level}});
      toast(`Marker set: loads in ${nf2.format(g.z)} m up${g.deck ? ' (on a road deck: the game may move you off it)' : ''}.`, 'green');
    } catch (e) { toast(errText(e), 'red'); }
  }

  // =================================================================== WEAPONS & GEAR (guns, finishes, consumables, missing ammo)
  function viewGear() {
    const s = P.slot(), f = s.file, D = data('slot', f, '/api/slot?file=' + q(f));
    if (D === undefined) return `<div class="page">${head('Weapons & gear', 'orange')}${loading('the inventory')}</div>`;
    if (!D) return `<div class="page">${head('Weapons & gear', 'orange')}${problem('slot', f)}</div>`;
    const x = X(f), g = x.guns || {}, G = D.guns, C = D.consumables, MA = D.missingAmmo;
    const has = (list, id) => list === 'all' || (Array.isArray(list) && list.includes(id));
    const gunList = (who, key, path, items, tone) => !items?.length ? '' : `<h4 style="margin:12px 0 6px">${esc({offered: 'Guns to add', experimental: 'More guns (experimental recipes)', copyable: `Copy from ${WHO[who === 'lucia' ? 'jason' : 'lucia']}`}[key])} <button class="btn small" data-act="g-all" data-path="${path}">All</button></h4>
      <div class="stack">${items.map(it => `<label class="check small"><input type="checkbox" data-act="g-one" data-path="${path}" data-id="${it.id}" ${has(getPath(g, path.split('.').slice(1)), it.id) ? 'checked' : ''}> ${esc(it.label || it.name)} <span class="muted">${esc(it.kind || '')}${it.rows ? ` · ${it.rows} rows` : ''}</span></label>`).join('')}</div>`;
    const chars = (G?.characters || []).map(c => {
      const fin = c.finishes || {};
      const sw = (k, label, help) => `<label class="check small"><input type="checkbox" data-act="g-armory" data-k="${k}" data-who="${c.key}" ${g[k]?.[c.key] ? 'checked' : ''}> ${esc(label)} <span class="muted">${esc(help)}</span></label>`;
      return `<div class="card tube ${TONE[c.key]}"><h2 class="neon ${TONE[c.key]} soft" style="margin:0">${esc(c.name)}</h2>
        <div class="muted small">${nf.format(c.owned?.length || 0)} guns owned · ${nf.format(c.items)} inventory entries, ${nf.format(c.itemsFree)} free${c.problem ? ` · <span class="neon red soft">${esc(errCode(c.problem))}</span>` : ''}</div>
        ${gunList(c.key, 'offered', `guns.${c.key}`, c.offered)}${gunList(c.key, 'experimental', `guns.experimental.${c.key}`, c.experimental)}${gunList(c.key, 'copyable', `guns.copy.${c.key}`, c.copyable)}
        ${!c.offered?.length && !c.experimental?.length && !c.copyable?.length ? '<p class="muted small" style="margin:10px 0">Has every gun the editor can add.</p>' : ''}
        <h4 style="margin:12px 0 6px">Finishes and parts</h4><div class="stack">
          ${sw('variants', `Finishes (${nf.format(fin.variants || 0)})`, 'the paint finishes seen in saves, under guns owned')}
          ${sw('mods', `Extra parts (${nf.format(fin.mods || 0)})`, 'scopes, grips, mags… under each gun’s default kit')}</div>
        ${(c.legendaryOwned || []).length ? `<p class="muted small">Legendary finishes owned: ${(c.legendaryOwned || []).slice(0, 8).map(l => esc(l.label)).join(', ')}${c.legendaryOwned.length > 8 ? '…' : ''}</p>` : ''}</div>`;
    }).join('');
    const cons = (C?.characters || []).map(c => `<div class="field${x.consumables?.[c.key] ? ' edited' : ''}"><div><div class="name">${esc(c.name)}</div><div class="now">${c.consumables.map(k => `${esc(k.label)} ${k.value}/${k.max}`).join(' · ')}</div></div>
      <div class="ctl">${c.problem ? `<span class="muted small">${esc(errCode(c.problem))}</span>` : x.consumables?.[c.key] ? `<span class="badge yellow">filled to the most</span><button class="btn small" data-act="mo-set" data-path="consumables.${c.key}">Undo</button>`
        : `<button class="btn small go" data-act="mo-set" data-path="consumables.${c.key}" data-v='"all"' ${c.consumables.every(k => k.state === 'full' || k.state === 'over') ? 'disabled' : ''}>Fill all</button>`}</div></div>`).join('');
    const miss = (MA?.characters || []).map(c => `<div class="field${x.missingAmmo?.[c.key] ? ' edited' : ''}"><div><div class="name">${esc(c.name)}</div><div class="now">${c.missing.length ? 'Missing: ' + c.missing.map(m => esc(m.label)).join(', ') : 'Carries every ordinary ammo type'}</div></div>
      <div class="ctl">${c.missing.length ? (x.missingAmmo?.[c.key] ? `<span class="badge yellow">added at a full load</span><button class="btn small" data-act="mo-set" data-path="missingAmmo.${c.key}">Undo</button>` : `<button class="btn small go" data-act="mo-set" data-path="missingAmmo.${c.key}" data-v='"all"'>Add them</button>`) : ''}</div></div>`).join('');
    const disc = G?.discover || {};
    return `<div class="page">${head('Weapons & gear', 'orange', 'Guns, finishes, extra parts, consumables and missing ammo types. Ammo amounts are under <a href="#/ammo">Ammo</a>.')}
      ${G ? `<div class="grid2">${chars}</div>
      <div class="card tube orange"><h3 style="margin-top:0">For both</h3><div class="stack">
        <label class="check"><input type="checkbox" data-act="mo-check" data-path="guns.discover" ${g.discover ? 'checked' : ''}> Mark every weapon and finish discovered in the compendium <span class="muted small">(${nf.format(disc.missing || 0)} missing)</span></label>
        <label class="check"><input type="checkbox" data-act="mo-check" data-path="guns.named" ${g.named ? 'checked' : ''}> Also the finishes the game only names (no save shows them) ${risk('experimental')}</label>
        <label class="check"><input type="checkbox" data-act="mo-check" data-path="guns.complete" ${g.complete ? 'checked' : ''}> Everything: every gun with a recipe, every finish, every part, all discovered ${risk('experimental')}</label>
        <label class="check"><input type="checkbox" data-act="mo-check" data-path="fixVariants" ${x.fixVariants ? 'checked' : ''}> Make owned weapon finishes equippable (fix for saves an older version added them to)</label></div>
        <p class="muted small">${risk(G.risk)} Nothing a character has is changed or removed. Every weapon is checked after the edit; if one would be lost, nothing is written.</p></div>`
        : `<div class="note red">Guns can’t be shown: ${esc(errCode(D.errors?.guns))}</div>`}
      <div class="card tube green"><h3 style="margin-top:0">Consumables</h3><p class="muted small">Adrenaline, Zombix, Cigarettes and Macizo Cigars, each set to the most a character carries.</p><div class="stack">${cons || '<p class="empty">Can’t be read.</p>'}</div></div>
      <div class="card tube yellow"><h3 style="margin-top:0">Missing ammo types ${risk('experimental')}</h3><div class="stack">${miss || '<p class="empty">Can’t be read.</p>'}</div></div></div>`;
  }

  // =================================================================== the hooks app.js calls
  const VIEWS = {player: viewPlayer, world: viewWorld, teleport: viewTeleport, gear: viewGear};
  function parseV(b) { const v = b.dataset.v; return v === undefined ? undefined : JSON.parse(v); }
  const pathOf = el => el.dataset.path.split('.');
  const file = () => P.slot()?.file;

  async function click(a, b) {
    const f = file();
    switch (a) {
      case 'mo-set': setX(f, pathOf(b), parseV(b)); return true;
      case 'mo-hour': { const w = W(f); w.time = {hour: +b.dataset.h, minute: 0}; save(); return true; }
      case 'mo-repair': { const D = DATA['world|' + f]; if (D?.levels?.repair) { W(f).levels = JSON.parse(JSON.stringify(D.levels.repair)); save(); } return true; }
      case 'mo-growmax': { const D = DATA['world|' + f], G = D?.growth?.characters?.find(c => c.key === b.dataset.who); if (!G) return true;
        const w = W(f); w.growth ||= {}; w.growth[b.dataset.who] = {}; for (const [k, c] of Object.entries(G.capacities)) if (c.value !== 100 || !c.consistent) w.growth[b.dataset.who][k] = 100; prune(X(f)); save(); return true; }
      case 'tp-spot': setX(f, ['world', 'teleport'], {spot: b.dataset.id}); { const sp = DATA['world|' + f]?.teleport?.spots?.find(x => x.id === b.dataset.id); if (sp) TP.map?.centre?.(sp.x, sp.y, 2500); } return true;
      case 'tp-custom': { const v = {}; for (const k of ['x', 'y', 'z']) { const n = Number(document.getElementById('tp-' + k)?.value); if (!Number.isFinite(n) || document.getElementById('tp-' + k).value === '') { toast('Fill in x, y and z.', 'red'); return true; } v[k] = n; }
        try { const g = await api(`/api/teleport/ground?x=${v.x}&y=${v.y}&level=lowest`); if (g.problem) { toast(errCode(g.problem), 'red'); return true; } } catch (e) { toast(errText(e), 'red'); return true; }
        setX(f, ['world', 'teleport'], {custom: v}); return true; }
      case 'g-all': { const path = pathOf(b), cur = getPath(X(f), path); setX(f, path, cur === 'all' ? undefined : 'all'); return true; }
    }
    return false;
  }
  function change(t) {
    const a = t.dataset.act, f = file();
    if (!a || !f) return false;
    switch (a) {
      case 'mo-sel': { const v = t.value === '' ? undefined : (t.dataset.num !== undefined ? Number(t.value) : t.value); setX(f, pathOf(t), v); return true; }
      case 'mo-num': { if (t.value === '') { setX(f, pathOf(t), undefined); return true; }
        let v = Number(t.value); if (!Number.isFinite(v)) return true;
        if (t.dataset.int !== undefined) v = Math.round(v);
        if (t.min !== '' && v < +t.min) v = +t.min; if (t.max !== '' && v > +t.max) v = +t.max;
        setX(f, pathOf(t), t.dataset.orig !== undefined && Number(t.dataset.orig) === v ? undefined : v); return true; }
      case 'mo-check': setX(f, pathOf(t), t.checked ? true : undefined); return true;
      case 'mo-vest': { const w = W(f), c = (w[t.dataset.who] ||= {}); delete c.vest; delete c.wearVest; delete c.removeVest; if (t.value) c[t.value] = true; prune(X(f)); save(); return true; }
      case 'mo-time': { const w = W(f), c = DATA['world|' + f]?.clock || {}; const h = Number(document.getElementById('tm-h')?.value), m = Number(document.getElementById('tm-m')?.value);
        if (!(h >= 0 && h <= 23 && m >= 0 && m <= 59)) { toast('Hours 0 to 23, minutes 0 to 59.', 'red'); return true; }
        if (h === c.hour && m === c.minute) delete w.time; else w.time = {hour: Math.floor(h), minute: Math.floor(m)}; prune(X(f)); save(); return true; }
      case 'mo-fog': setX(f, ['world', 'fog'], !t.value ? undefined : t.value === 'known' ? 'known' : {leave: t.value.slice(6)}); return true;
      case 'tp-area': TP.area = t.value; rerender(); return true;
      case 'tp-level': { const ch = W(f).teleport; if (ch?.marker) { ch.marker.level = t.value; save(); } return true; }
      case 'g-one': { const path = pathOf(t), x = X(f); let cur = getPath(x, path); const D = DATA['slot|' + f];
        if (cur === 'all') { const c = D?.guns?.characters?.find(c2 => c2.key === path.at(-1)); const key = path.length === 2 ? 'offered' : path[1] === 'experimental' ? 'experimental' : 'copyable'; cur = (c?.[key] || []).map(g => g.id); }
        const set = new Set(cur || []); if (t.checked) set.add(t.dataset.id); else set.delete(t.dataset.id);
        setX(f, path, set.size ? [...set] : undefined); return true; }
      case 'g-armory': setX(f, ['guns', t.dataset.k, t.dataset.who], t.checked ? 'all' : undefined); return true;
    }
    return false;
  }
  function input(t) {
    if (t.id === 'tp-q') { TP.q = t.value; clearTimeout(TP.t); TP.t = setTimeout(rerender, 200); return true; }
    return false;
  }

  // ---- what goes into /api/patch, how many edits, and the lines Save & download lists
  const BODY_KEYS = ['world', 'stats', 'raw', 'completion', 'guns', 'consumables', 'missingAmmo', 'fixVariants', 'outfits', 'equip', 'tattoos', 'storyHair', 'removeItems', 'fixInventory', 'stuntGroups'];
  function body(x) {
    const out = {};
    for (const k of BODY_KEYS) {
      const v = x[k]; if (v == null) continue;
      if (k === 'stats' || k === 'raw') { const list = Object.values(v).map(e => Object.fromEntries(Object.entries(e).filter(([kk]) => !kk.startsWith('_')))); if (list.length) out[k] = list; continue; }
      if (k === 'stuntGroups') continue;
      if (typeof v === 'object' && !Object.keys(v).length) continue;
      out[k] = JSON.parse(JSON.stringify(v));
    }
    const gx = window.PLE_MORE?._?.garageBody?.(x); if (gx) out._garage = gx;
    for (const fn of EXTRA_BODY) Object.assign(out, fn(x) || {});     // pages that build their own edit (more4.js)
    return out;
  }
  const leaves = v => v == null ? 0 : Array.isArray(v) ? (v.length ? 1 : 0) : typeof v === 'object' ? Object.values(v).reduce((n, y) => n + leaves(y), 0) : 1;
  function count(x) {
    let n = 0;
    for (const k of BODY_KEYS) { if (k === 'stuntGroups') continue; const v = x[k]; if (v == null) continue;
      n += k === 'stats' || k === 'raw' ? Object.keys(v).length : leaves(v); }
    return n + (window.PLE_MORE?._?.extraCount?.(x) || 0) + EXTRA_COUNT.reduce((a, fn) => a + (fn(x) || 0), 0);
  }
  const pad2 = n => String(n).padStart(2, '0');
  function lines(x) {
    const out = [], w = x.world || {};
    if (w.time) out.push(`Time of day → ${pad2(w.time.hour)}:${pad2(w.time.minute)}`);
    if (w.health != null) out.push(`Health → ${nf.format(w.health)}`);
    if (w.armour) out.push('Armour filled up');
    if (w.fog) out.push(w.fog === 'known' ? 'Whole map revealed' : `Map revealed except ${w.fog.leave}`);
    for (const who of ['lucia', 'jason']) { const c = w[who]; if (!c) continue;
      if (c.meter) out.push(`${WHO[who]}: special meter filled`);
      if (c.skills) out.push(`${WHO[who]}: skills raised to ${c.skills}`);
      if (c.profile != null) out.push(`${WHO[who]}: criminal profile → ${c.profile}`);
      if (c.profileForce) out.push(`${WHO[who]}: criminal profile override (experimental)`);
      if (c.vest) out.push(`${WHO[who]}: vest given its armour`);
      if (c.wearVest) out.push(`${WHO[who]}: vest put on (experimental)`);
      if (c.removeVest) out.push(`${WHO[who]}: body armour removed`); }
    if (w.relationship != null) out.push(`Relationship → ${w.relationship}`);
    if (w.relationshipForce) out.push('Relationship override (experimental)');
    for (const [who, l] of Object.entries(w.levels || {})) for (const [k, v] of Object.entries(l)) out.push(`${WHO[who]}: ${LEVEL[k] || k} → ${k === 'weight' ? v : v + 1}`);
    for (const [who, g] of Object.entries(w.growth || {})) for (const [k, v] of Object.entries(g)) out.push(`${WHO[who]}: ${k.replace('max', '')} capacity → ${v}`);
    if (w.teleport) out.push(w.teleport.spot ? `Teleport to a named spot (${w.teleport.spot})` : w.teleport.marker ? `Teleport to the map marker` : 'Teleport to a typed position');
    const g = x.guns || {};
    for (const who of ['lucia', 'jason']) {
      const n = (k, v) => v === 'all' ? 'all' : (v || []).length;
      if (g[who]) out.push(`${WHO[who]}: guns added (${n(who, g[who])})`);
      if (g.experimental?.[who]) out.push(`${WHO[who]}: experimental guns added (${n(who, g.experimental[who])})`);
      if (g.copy?.[who]) out.push(`${WHO[who]}: guns copied from the other (${n(who, g.copy[who])})`);
      if (g.variants?.[who]) out.push(`${WHO[who]}: weapon finishes added`);
      if (g.mods?.[who]) out.push(`${WHO[who]}: extra weapon parts added`);
      if (x.consumables?.[who]) out.push(`${WHO[who]}: consumables filled`);
      if (x.missingAmmo?.[who]) out.push(`${WHO[who]}: missing ammo types added (experimental)`);
    }
    if (g.discover) out.push('Every weapon marked discovered');
    if (g.named) out.push('Named-only finishes too (experimental)');
    if (g.complete) out.push('Every gun, finish and part (experimental)');
    if (x.fixVariants) out.push('Owned weapon finishes made equippable');
    for (const fn of EXTRA_LINES) out.push(...fn(x));
    return out;
  }
  const EXTRA_LINES = [], EXTRA_BODY = [], EXTRA_COUNT = [];

  const CLICKS = [click], CHANGES = [change], INPUTS = [input];
  window.PLE_MORE = {views: VIEWS, body, count, lines,
    async click(a, b, e) { for (const fn of CLICKS) if (await fn(a, b, e)) return true; return false; },
    change(t, e) { for (const fn of CHANGES) if (fn(t, e)) return true; return false; },
    input(t, e) { for (const fn of INPUTS) if (fn(t, e)) return true; return false; },
    // for the second half of this file (more2.js) to add pages
    _: {P, esc, nf, nf2, api, toast, errText, WHO, TONE, badge, risk, head, rerender, data, failed, q, loading, problem, X, save, setX, pick, prune, getPath, setPath, errCode, fold, DATA, VIEWS, EXTRA_LINES, CLICKS, CHANGES, INPUTS, BODY_KEYS, W, EXTRA_BODY, EXTRA_COUNT}};
})();
