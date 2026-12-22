// Predatuh’s Leoniduh Edituh: the classic editor's 100% completion, stats, trophies and save data tools, ported into
// the neon interface (Predatuh). The completion picks follow the classic editor's (ui/app.js LINE_PICK and friends), so
// the engine gets exactly what it got from there.
'use strict';
(() => {
  const M = window.PLE_MORE?._;
  if (!M) return;
  const {P, esc, nf, nf2, api, toast, errText, WHO, TONE, badge, risk, head, rerender, data, q, loading, problem, X, save, prune, errCode, fold, DATA, VIEWS, EXTRA_LINES, CLICKS, CHANGES, INPUTS} = M;

  // =================================================================== 100% COMPLETION
  const C_ = file => (X(file).completion ||= {});
  const LINE_PICK = {
    bankjobs: ['rob', 'robberies', 'bankjobs'], paydayloans: ['rob', 'robberies', 'paydayloans'], smashngrabs: ['rob', 'robberies', 'smashngrabs'],
    stickups: ['rob', 'robberies', 'stickups'], vaults: ['rob', 'robberies', 'vaults'], narcotics: ['rob', 'fencing', 'narcotics'],
    jewelry: ['rob', 'fencing', 'jewelry'], markedbills: ['rob', 'fencing', 'markedbills'], vehiclesfenced: ['rob', 'fencing', 'vehicles'],
    cardsets: ['coll', 'cards'], magazines: ['coll', 'magazines'], styles: ['coll', 'watches'],
    meditation: ['feat', 'activities'], hoops: ['feat', 'hoops'], vehicles: ['feat', 'vehicles'], challenges: ['feat', 'challenges'],
    animals: ['comp', 'animals'], weapons: ['comp', 'weapons'], stunts: ['stunts'],
    races: ['act', 'races'], racechallenges: ['act', 'racechallenges'], shootingranges: ['act', 'shootingranges'], videogames: ['act', 'videogames'],
    pool: ['act', 'pool'], minigolf: ['act', 'minigolf'], drones: ['act', 'drones'], bret: ['act', 'bret'],
    waink: ['coll', 'scantargets'], underwater: ['coll', 'scantargets'], kenton: ['coll', 'kenton'],
    flamingos_or_playlists_1: ['coll', 'flamingoplaylists'], flamingos_or_playlists_2: ['coll', 'flamingoplaylists'],
    optionaltasks: ['cnt', 'tasks'], gangs: ['cnt', 'gangs']};
  const LINE_WHY = {story: 'Play the missions.', optionaltasks: 'Play them: the game records a task only once it’s played.',
    gangs: 'Play them: a clear is written in three places and hands out its own rewards.'};
  const EXP_LINES = new Set(['bret', 'waink', 'underwater', 'kenton', 'flamingos_or_playlists_1', 'flamingos_or_playlists_2', 'optionaltasks', 'gangs']);
  const TESTED_LINES = new Set(['bankjobs', 'paydayloans', 'smashngrabs', 'stickups', 'vaults', 'narcotics', 'jewelry', 'markedbills', 'vehiclesfenced',
    'cardsets', 'magazines', 'meditation', 'styles', 'races', 'racechallenges', 'shootingranges', 'videogames', 'pool', 'minigolf', 'hoops', 'drones',
    'stunts', 'challenges', 'bret', 'vehicles', 'weapons', 'animals']);
  const EXP_COLL = ['bookswaps', 'magazinestyles', 'flamingos', 'scantargets', 'unidentified', 'kenton', 'extras'];
  const EXP_PICK = EXP_COLL.concat(['flamingoplaylists']);
  const FEAT_ALL = {discovery: {categories: 'all'}, gyms: {gyms: 'all'}, activities: {spots: 'all', character: 'lucia'},
    hoops: {hoops: 'all', scored: true, county_counters: 'update'}, vehicles: {count: 'min'}, challenges: {categories: 'all'}};
  const sentence = t => { const x = String(t || ''), letters = x.replace(/[^A-Za-z]/g, ''), caps = letters.replace(/[^A-Z]/g, '').length;
    if (!letters || caps / letters.length < .7) return x;
    return (x.charAt(0) + x.slice(1).toLowerCase()).replace(/\bwaink\b/i, 'WAiNK').replace(/\bbret's\b/i, 'Bret’s').replace(/\bkenton\b/i, 'Kenton'); };
  const CX = {exp: {}, preview: {}};
  const comp = file => data('completion', file, '/api/completion?file=' + q(file));

  function pickRob(file, feat, key, on) {
    const d = C_(file), cur = new Set(d[feat]?.lines || []);
    if (on) cur.add(key); else cur.delete(key);
    if (cur.size) d[feat] = feat === 'robberies' ? {lines: [...cur], vaults: 'large'} : {lines: [...cur], character: 'lucia'}; else delete d[feat];
  }
  function pickColl(file, key, on) {
    const d = C_(file), cur = new Set(d.collectibles?.categories || []);
    if (on) cur.add(key); else cur.delete(key);
    const exp = [...cur].filter(k => EXP_PICK.includes(k));
    if (cur.size) d.collectibles = {categories: [...cur], card_items: 'skip', watch_items: 'skip', ...(exp.length ? {experimental: exp} : {})}; else delete d.collectibles;
  }
  const oldSilver = l => (l?.medals?.silver || 0) > 0 && l.counter > l.done;
  const canRaise = l => (l?.belowGold || 0) > 0 && l.counter >= l.of && (l.confidence === 'verified' || oldSilver(l));
  function actPick(lines, cur) {
    const level = {};
    for (const k of cur) { const l = lines.find(x => x.key === k) || {}; level[k] = k === 'vc' || ['verified', 'tested', 'experimental'].includes(l.confidence) || canRaise(l) ? 'full' : 'counter'; }
    return {lines: [...cur], level, unverified_ok: cur.has('bret') || [...cur].some(k => level[k] === 'full' && !['verified', 'tested'].includes((lines.find(x => x.key === k) || {}).confidence))};
  }
  function pickAct(file, key, on) {
    const d = C_(file), lines = DATA['completion|' + file]?.activities2?.lines || [], cur = new Set(d.activities2?.lines || []);
    if (on) cur.add(key); else cur.delete(key);
    if (cur.size) d.activities2 = actPick(lines, cur); else delete d.activities2;
  }
  function pickComp(file, group, on) {
    const d = C_(file), g = new Set(d.compendium?.groups || []);
    if (on) g.add(group); else g.delete(group);
    if (g.size) d.compendium = {groups: [...g]}; else delete d.compendium;
  }
  function pickCnt(file, part, on) {
    const d = C_(file), keep = part === 'gangs' && d.gangs?.clear_found ? {clear_found: d.gangs.clear_found, experimental: true} : null;
    if (on) d[part] = {...(keep || {}), counter_only: true}; else if (keep) d[part] = keep; else delete d[part];
  }
  function pickFeat(file, feat, on) { const d = C_(file); if (on) d[feat] = JSON.parse(JSON.stringify(FEAT_ALL[feat])); else delete d[feat]; }
  const openStunts = file => (DATA['completion|' + file]?.stunts?.groups || []).filter(g => g.done < g.count).map(g => g.id);
  const stuntSel = file => new Set(X(file).stuntGroups || []);
  function linePicked(file, key) {
    const d = C_(file), p = LINE_PICK[key];
    if (!p) return false;
    if (p[0] === 'rob') return !!d[p[1]]?.lines?.includes(p[2]);
    if (p[0] === 'coll') return !!d.collectibles?.categories?.includes(p[1]);
    if (p[0] === 'act') return !!d.activities2?.lines?.includes(p[1]);
    if (p[0] === 'comp') return !!d.compendium?.groups?.includes(p[1]);
    if (p[0] === 'cnt') return p[1] === 'gangs' ? !!d.gangs?.counter_only : !!d[p[1]];
    if (p[0] === 'feat') return p[1] === 'challenges' ? d.challenges?.categories === 'all' : !!d[p[1]];
    return stuntSel(file).size > 0;
  }
  const collHeld = (file, cat) => (DATA['completion|' + file]?.collectibles?.categories || []).find(c => c.key === cat)?.blocked || '';
  const lineHeld = (file, key) => { const p = LINE_PICK[key]; return p?.[0] === 'coll' ? collHeld(file, p[1]) : ''; };
  const lineReady = (file, key) => { const p = LINE_PICK[key], C = DATA['completion|' + file]; if (!p || !C) return false;
    const need = {rob: p[1], coll: 'collectibles', act: 'activities2', comp: 'compendium', stunts: 'stunts', cnt: p[1]}[p[0]] || p[1]; return !!C[need]; };
  function setLine(file, key, on) {
    const p = LINE_PICK[key];
    if (!p || !lineReady(file, key) || (on && lineHeld(file, key))) return;
    if (p[0] === 'rob') pickRob(file, p[1], p[2], on); else if (p[0] === 'coll') pickColl(file, p[1], on); else if (p[0] === 'act') pickAct(file, p[1], on);
    else if (p[0] === 'comp') pickComp(file, p[1], on); else if (p[0] === 'feat') pickFeat(file, p[1], on); else if (p[0] === 'cnt') pickCnt(file, p[1], on);
  }
  // the stunts: their stat edits come from the engine (POST /api/stunt-edits) and go with the other stats, marked
  async function setStunts(file, ids) {
    const x = X(file);
    x.stats ||= {};
    for (const [k, v] of Object.entries(x.stats)) if (v._stunt) delete x.stats[k];
    if (ids.length) { x.stuntGroups = [...ids]; C_(file).stuntDiscovery = [...ids]; } else { delete x.stuntGroups; delete C_(file).stuntDiscovery; }
    if (ids.length) {
      try { const r = await api('/api/stunt-edits', {body: {file, groups: ids}}); for (const e of r.edits || []) x.stats[`${e.group}:${e.row}`] = {...e, _stunt: true}; }
      catch (e) { delete x.stuntGroups; delete C_(file).stuntDiscovery; toast(errText(e), 'red'); }
    }
    prune(x); save();
  }
  async function pickEverything(file, withExp) {
    const C = DATA['completion|' + file], lines = C.checklist?.lines || [];
    for (const l of lines) { const p = LINE_PICK[l.key]; if (!p || p[0] === 'stunts' || l.done || (l.percent ?? 0) >= 100 || (EXP_LINES.has(l.key) && !withExp)) continue; setLine(file, l.key, true); }
    if (C.discovery) pickFeat(file, 'discovery', true);
    if (C.gyms) pickFeat(file, 'gyms', true);
    if (C.robberies?.lines?.some(l => l.key === 'convenience' && !l.done)) pickRob(file, 'robberies', 'convenience', true);
    if (C.collectibles) for (const k of EXP_COLL) pickColl(file, k, !!withExp && (C.collectibles.categories || []).some(c => c.key === k && c.found < c.entries && !c.blocked));
    if (withExp && C.activities2) pickAct(file, 'bret', true);
    const st = C.stunts ? openStunts(file) : [];
    if (st.length) await setStunts(file, st); else { prune(X(file)); save(); }
  }
  // the 100% figure after the picks (POST /api/preview), worked out half a second after the last pick
  function preview(file) {
    const x = X(file), comp = Object.fromEntries(Object.entries(x.completion || {}).filter(([k]) => !['cheats', 'missedEvents', 'storyFixes', 'hideoutWatches', 'awards'].includes(k)));
    const stats = Object.values(x.stats || {}).map(({_stunt, ...e}) => e);
    const body = {file, stats, completion: comp, guns: x.guns || {}, items: {}, garage: {}};
    const sig = JSON.stringify(body), Pv = CX.preview[file] ||= {};
    if (sig === Pv.want) return Pv;
    Pv.want = sig; clearTimeout(Pv.t);
    if (!Object.keys(comp).length && !stats.length) { Pv.data = null; Pv.busy = false; return Pv; }
    Pv.busy = true;
    Pv.t = setTimeout(async () => {
      let d; try { d = await api('/api/preview', {body}); } catch (e) { d = {ok: false, failed: [], detail: e.code}; }
      if (Pv.want !== sig) return; Pv.data = d; Pv.busy = false; rerender();
    }, 500);
    return Pv;
  }

  function viewCompletion() {
    const s = P.slot(), f = s.file, C = comp(f);
    if (C === undefined) return `<div class="page">${head('100% completion', 'yellow')}${loading('the 100% checklist')}</div>`;
    if (!C) return `<div class="page">${head('100% completion', 'yellow')}${problem('completion', f)}</div>`;
    const ck = C.checklist, d = C_(f), Pv = preview(f), exp = !!CX.exp[f];
    const now = ck?.overall ? (ck.overall.stored ?? ck.overall.computed) : null;
    const picks = Object.keys(d).filter(k => !['cheats', 'missedEvents', 'storyFixes', 'hideoutWatches', 'awards'].includes(k)).length;
    const after = picks && Pv.data?.ok && !Pv.busy ? Pv.data.overall.computed : null;
    const afterL = Pv.data?.ok && !Pv.busy ? Object.fromEntries(Pv.data.lines.map(l => [l.key, l])) : {};
    const pct = v => v == null ? '–' : nf2.format(v) + '%';
    const summary = `<div class="card tube yellow"><div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        <div><div class="stat-label">100% completion now</div><div class="big neon cyan">${pct(now)}</div><div class="mo-bar"><i style="width:${Math.min(100, now || 0)}%"></i></div></div>
        <div><div class="stat-label">After your picks</div><div class="big neon yellow">${!picks ? '–' : Pv.busy ? '…' : pct(after)}</div><div class="mo-bar after"><i style="width:${Math.min(100, after ?? 0)}%"></i></div></div></div>
      <div class="row" style="margin-top:14px"><button class="btn primary lit" data-act="c-all">Pick everything that can be done</button>${picks ? '<button class="btn" data-act="c-none">Clear picks</button>' : ''}
        <label class="check small"><input type="checkbox" data-act="c-exp" ${exp ? 'checked' : ''}> Include experiments (Bret’s decks, book swaps, magazine styles, cocaine flamingos…)</label></div>
      ${Pv.data && !Pv.data.ok && !Pv.busy ? `<div class="note red">Saving would fail because of: ${esc((Pv.data.failed || []).join(', ') || Pv.data.detail || 'these picks together')}. Undo some picks.</div>` : ''}
      <p class="muted small">Each pick marks things found and completed the way the game records them, sets the counters to match, and works the 100% figure out again. Prize money, rewards and trophies aren’t given. Tested on a PS5 with every pick at once.</p></div>`;
    const row = l => {
      const p = LINE_PICK[l.key], picked = linePicked(f, l.key), ex = EXP_LINES.has(l.key), full = l.done || (l.percent ?? 0) >= 100;
      const al = p?.[0] === 'act' ? (C.activities2?.lines || []).find(x => x.key === p[1]) : null, raise = full && canRaise(al);
      const money = l.of != null && l.of >= 1000, fmt = (v, of) => of == null ? (typeof v === 'number' ? nf2.format(v) + '%' : '') : money ? `$${nf.format(v)} of $${nf.format(of)}` : `${nf.format(v)} of ${nf.format(of)}`;
      let act;
      if (full && raise) act = `<button class="btn small ${picked ? 'go' : ''}" data-act="c-line" data-line="${esc(l.key)}">${picked ? 'Picked' : 'Raise to gold'}</button>`;
      else if (full) act = '<span class="badge green">done</span>';
      else if (!p) act = `<span class="muted small">${esc(LINE_WHY[l.key] || 'Not possible from the save yet.')}</span>`;
      else if (!lineReady(f, l.key)) act = '<span class="muted small">Can’t be read yet.</span>';
      else if (lineHeld(f, l.key)) act = `<span class="muted small">${esc(errCode(lineHeld(f, l.key)))}</span>`;
      else if (ex && !exp && !picked) act = '<span class="muted small">Experiment: turn on Include experiments</span>';
      else act = `<button class="btn small ${picked ? 'go' : ''}" data-act="c-line" data-line="${esc(l.key)}">${picked ? 'Picked ✓' : ex ? 'Try it' : 'Complete'}</button>${ex ? ' ' + badge('experiment', 'orange') : TESTED_LINES.has(l.key) ? ' ' + badge('tested', 'green') : ''}`;
      const a = afterL[l.key], moved = a && a.value !== l.value;
      return `<tr class="${picked ? 'edited' : ''}"><td>${esc(sentence(l.label))}${l.itemsAgree === false ? ' <span class="badge red">set without its items</span>' : ''}</td><td>${fmt(l.value, l.of)}${moved ? `<div class="neon yellow soft small">${fmt(a.value, a.of)} after</div>` : ''}</td><td>${l.weight}%</td><td>${act}</td></tr>`;
    };
    const secs = ck?.lines ? [...new Set(ck.lines.map(l => l.section))].map(sec => { const ls = ck.lines.filter(l => l.section === sec);
      return `<div class="card"><div class="row"><h3 style="margin:0">${esc(sentence(sec))}</h3><span class="muted small">${ls.filter(l => l.done || (l.percent ?? 0) >= 100).length} of ${ls.length} done</span></div>
        <table class="mo-table" style="margin-top:10px"><thead><tr><th>Line</th><th>In this save</th><th>Worth</th><th></th></tr></thead><tbody>${ls.map(row).join('')}</tbody></table></div>`; }).join('')
      : '<div class="note red">This save’s 100% checklist can’t be read. The parts below still work.</div>';
    const missing = Object.keys(C.errors || {});
    return `<div class="page">${head('100% completion', 'yellow', 'The game’s own 100% checklist. Pick lines to complete, or everything at once; the figure it would reach shows before you save.')}
      ${summary}${missing.length ? `<div class="note yellow">Some parts can’t be read in this save yet (usually early in the story): ${missing.map(esc).join(', ')}.</div>` : ''}
      ${secs}
      ${fold('c-parts', 'Every option, part by part', partsBlock(f, C))}
      ${fold('c-cheats', 'Cheats', cheatsBlock(f, C))}
      ${fold('c-missed', 'Missed events', missedBlock(f, C))}
      ${C.sidemissions ? fold('c-tasks', 'Record optional tasks as done', tasksBlock(f, C, exp)) : ''}
      ${C.gangs ? fold('c-gangs', 'Clear gang operations already found', gangBlock(f, C, exp)) : ''}
      ${fold('c-fixes', 'Story fixes', fixesBlock(f, C), C.storyFixes?.fixes?.some(x => x.canFix))}
      ${fold('c-watch', 'Gang hideout watches', watchBlock(f, C), C.hideoutWatches?.offered)}</div>`;
  }
  function partsBlock(f, C) {
    const d = C_(f), sel = stuntSel(f), out = [];
    const tog = (on, act, attrs, labelOn, labelOff, dis) => on ? `<span class="badge yellow">${labelOn}</span> <button class="btn small" data-act="${act}" ${attrs} data-on="0">Undo</button>` : `<button class="btn small go" data-act="${act}" ${attrs} data-on="1" ${dis ? 'disabled' : ''}>${labelOff}</button>`;
    if (C.stunts) out.push(`<h4>Stunts</h4><p class="muted small">The 100% checklist needs ${nf.format(C.stunts.for100)} of the game’s stunts; this save has ${nf.format(C.stunts.uniqueTotal ?? 0)}.</p><div class="stack">${C.stunts.groups.map(g => `<div class="mo-row"><div class="grow">${esc(g.label)} <span class="muted small">${nf.format(g.done)} of ${nf.format(g.count)}</span></div>${tog(sel.has(g.id), 'c-stunt', `data-g="${g.id}"`, 'marked done', g.done >= g.count ? 'All done' : 'Mark all done', g.done >= g.count)}</div>`).join('')}</div>`);
    const types = (C.compendium?.types || []).filter(t => t.group === 'animals' || t.group === 'weapons');
    if (types.length) out.push(`<h4>Compendium</h4><div class="stack">${types.map(t => `<div class="mo-row"><div class="grow">${t.group === 'animals' ? 'Animals' : 'Weapons'} <span class="muted small">${nf.format(t.discovered)} of ${nf.format(t.candidates)} discovered</span></div>${tog(d.compendium?.groups?.includes(t.group), 'c-comp', `data-g="${t.group}"`, 'will be discovered', 'Mark all discovered', t.discovered >= t.candidates)}</div>`).join('')}</div>`);
    const feats = [['discovery', 'Map discoveries (shops and places)', C.discovery && `${(C.discovery.categories || []).filter(x => x.kind === 'place' && x.state === 'complete').length} of ${(C.discovery.categories || []).filter(x => x.kind === 'place').length} kinds complete`],
      ['gyms', 'Gym memberships', C.gyms && `${(C.gyms.gyms || []).filter(g => g.owned).length} of ${(C.gyms.gyms || []).length} owned`],
      ['activities', 'Meditation spots', C.activities && `${(C.activities.meditation?.spots || []).filter(x => x.done).length} of ${(C.activities.meditation?.spots || []).length} done`],
      ['hoops', 'Basketball hoops', C.hoops && `${(C.hoops.hoops || []).filter(h => h.scored).length} of ${(C.hoops.hoops || []).length} scored`],
      ['vehicles', 'Vehicle compendium (base models)', C.vehicles?.checklist && `${C.vehicles.checklist.value} of ${C.vehicles.checklist.of}`],
      ['challenges', 'Every challenge category', C.challenges && `${(C.challenges.categories || []).reduce((n, c) => n + c.done, 0)} of ${(C.challenges.categories || []).reduce((n, c) => n + c.of, 0)} challenges`]].filter(x => C[x[0]]);
    out.push(`<h4>More parts</h4><div class="stack">${feats.map(([k, label, now]) => `<div class="mo-row"><div class="grow">${esc(label)} <span class="muted small">${esc(now || '')}</span></div>${tog(k === 'challenges' ? d.challenges?.categories === 'all' : !!d[k], 'c-feat', `data-k="${k}"`, 'picked', 'Complete')}</div>`).join('')}
      ${C.robberies?.lines?.some(l => l.key === 'convenience') ? `<div class="mo-row"><div class="grow">Convenience-store robberies <span class="muted small">not on the 100% list</span></div>${tog(d.robberies?.lines?.includes('convenience'), 'c-rob', 'data-k="convenience"', 'picked', 'Complete')}</div>` : ''}</div>`);
    if (C.activities2) out.push(`<h4>Activities</h4><div class="stack">${(C.activities2.lines || []).filter(l => l.key).map(l => `<div class="mo-row"><div class="grow">${esc(sentence(l.label || l.key))} <span class="muted small">${l.done ?? ''}${l.of != null ? ' of ' + l.of : ''} · ${esc(l.confidence || '')}</span></div>${tog(d.activities2?.lines?.includes(l.key), 'c-act', `data-k="${esc(l.key)}"`, 'picked', 'Complete')}</div>`).join('')}</div>`);
    if (C.collectibles) out.push(`<h4>Collectibles</h4><div class="stack">${(C.collectibles.categories || []).filter(c => c.key !== 'kenton').map(c => `<div class="mo-row"><div class="grow">${esc(sentence(c.label || c.key))} <span class="muted small">${nf.format(c.found ?? 0)} of ${nf.format(c.entries ?? 0)}${EXP_COLL.includes(c.key) ? ' · experiment' : ''}</span></div>${c.blocked ? `<span class="muted small">${esc(errCode(c.blocked))}</span>` : tog(d.collectibles?.categories?.includes(c.key), 'c-coll', `data-k="${esc(c.key)}"`, 'picked', 'Mark found', (c.found ?? 0) >= (c.entries ?? 0) && c.entries)}</div>`).join('')}</div>`);
    for (const feat of ['robberies', 'fencing']) if (C[feat]) out.push(`<h4>${feat === 'robberies' ? 'Robberies' : 'Fencing'}</h4><div class="stack">${(C[feat].lines || []).map(l => `<div class="mo-row"><div class="grow">${esc(sentence(l.label))} <span class="muted small">${l.of >= 1000 ? '$' + nf.format(l.value) + ' of $' + nf.format(l.of) : nf.format(l.value) + ' of ' + nf.format(l.of)}</span></div>${tog(d[feat]?.lines?.includes(l.key), 'c-rob2', `data-feat="${feat}" data-k="${esc(l.key)}"`, 'picked', 'Complete', l.done)}</div>`).join('')}</div>`);
    return out.join('');
  }
  const DPAD = {UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→'};
  function cheatsBlock(f, C) {
    const Ch = C.cheats, p = C_(f).cheats;
    if (!Ch) return '<p class="muted">This part of the save can’t be read yet.</p>';
    if (Ch.problem) return `<div class="note red">${esc(errCode(Ch.problem))}</div>`;
    const list = Ch.cheats || [], all = p?.cheats === 'all', has = list.length && list.every(c => c.unlocked && c.trackerDone);
    return `<div class="row">${all && !has ? `<span class="badge yellow">all ${list.length} will be unlocked</span><button class="btn small" data-act="ch-undo">Undo</button>` : `<button class="btn go" data-act="ch-all" ${has ? 'disabled' : ''}>${has ? 'All unlocked' : `Unlock all ${list.length} cheats`}</button>`}
        ${Ch.storyFlag?.set ? '' : `<label class="check small"><input type="checkbox" data-act="ch-flag" ${p?.story_flag ? 'checked' : ''}> Let me use them before the story ends</label>`} ${risk('tested')}</div>
      <p class="muted small">${nf.format(Ch.unlocked ?? list.filter(c => c.unlocked).length)} of ${list.length} unlocked in this save. Using a cheat turns off trophies and saving for that session. To use one: up on the D-pad for the phone, hold L1 + R1, press the buttons.</p>
      <div class="cheat-grid">${list.map(c => `<div class="cheat-card"><div class="row"><b>${esc(c.name || 'Cheat')}</b>${c.unlocked ? badge('unlocked', 'green') : all ? badge('will unlock') : ''}</div><div class="muted small">${esc(c.effect || '')}</div><div class="pads">${(c.buttons || []).map(b => DPAD[b] || '').join('')}</div>${c.condition ? `<div class="muted small">To unlock: ${esc(c.condition)}</div>` : ''}</div>`).join('')}</div>`;
  }
  function missedBlock(f, C) {
    const M2 = C.missedEvents;
    if (!M2) return '<p class="muted">This part of the save can’t be read yet.</p>';
    if (M2.problem) return `<div class="note red">${esc(errCode(M2.problem))}</div>`;
    const d = C_(f).missedEvents || {};
    const STATE = {not_reached: 'Not reached yet.', opened: 'Already read.', done: 'Done in this save.', done_likely: 'Probably done.', missed: 'Missed.', open: 'Not missed: it can still turn up.', unknown: 'Can’t tell yet.', unopened: 'The post is there but hasn’t been opened.'};
    return `<p class="muted small">Re-offer a time-limited side activity you can no longer start, by marking its announcement post read (found by eversi1ver, written up by Kumima). Only an event with a switch can be brought back.</p><div class="stack">${(M2.events || []).map(ev => {
      const can = ev.canReoffer ?? (ev.kind === 'post' && ev.present), picked = !!d[ev.key];
      return `<div class="mo-row"><div class="grow"><b>${esc(ev.name)}</b> <span class="muted small">${esc(STATE[ev.state] || ev.state || '')}</span></div>${can ? `<label class="check small"><input type="checkbox" data-act="me-pick" data-k="${esc(ev.key)}" data-post="${ev.kind === 'post' ? 1 : 0}" ${picked ? 'checked' : ''}> Re-offer</label> ${risk(ev.status === 'tested' ? 'tested' : 'experimental')}` : ''}</div>`; }).join('')}</div>`;
  }
  function tasksBlock(f, C, exp) {
    const T = C.sidemissions, pick = C_(f).sidemissions, picked = new Set(pick?.tasks || []), offered = (T.tasks || []).filter(x => x.state === 'offered');
    const headp = `<p class="muted small">${risk('nexus')} Marks optional tasks this save has on offer as done, the way the game records one, so they count towards OPTIONAL TASKS COMPLETED. Choice tasks are never written.</p>`;
    if (!exp) return headp + '<p class="muted">Turn on “Include experiments” at the top to use it.</p>';
    if (!offered.length) return headp + '<p class="muted">No optional task on offer that can be recorded.</p>';
    return `${headp}<div class="row"><button class="btn small" data-act="ot-all">Pick all ${offered.length}</button>${picked.size ? '<button class="btn small" data-act="ot-none">Clear</button>' : ''}</div>
      <div class="mo-list">${offered.map(x => `<label class="check small"><input type="checkbox" data-act="ot-one" data-id="${esc(x.id)}" ${picked.has(x.id) ? 'checked' : ''}> ${esc(x.title || x.id)} <span class="muted">${esc(x.kind === 'mission' ? 'Side mission' : 'Objective')}</span></label>`).join('')}</div>`;
  }
  function gangBlock(f, C, exp) {
    const g = C.gangs, picked = new Set(C_(f).gangs?.clear_found || []), names = Object.fromEntries((g.gangs || []).map(x => [x.key, x.name]));
    const offered = (g.locations || []).filter(x => !x.cleared && x.canClear);
    const headp = `<p class="muted small">${risk('nexus')} Clears gang operations you’ve found but not cleared, in all three places the game records a clear. Only ones where every item you’ve seen is taken.</p>`;
    if (!exp) return headp + '<p class="muted">Turn on “Include experiments” at the top to use it.</p>';
    if (!offered.length) return headp + '<p class="muted">No gang operation in this save can be cleared this way.</p>';
    return `${headp}<div class="row"><button class="btn small" data-act="gc-all">Pick all ${offered.length}</button>${picked.size ? '<button class="btn small" data-act="gc-none">Clear</button>' : ''}</div>
      <div class="mo-list">${offered.map(x => `<label class="check small"><input type="checkbox" data-act="gc-one" data-id="${esc(x.id)}" ${picked.has(x.id) ? 'checked' : ''}> ${esc(x.label || x.owner || x.id)} <span class="muted">${esc(names[x.gang] || x.gang || '')}</span></label>`).join('')}</div>`;
  }
  function fixesBlock(f, C) {
    const F = C.storyFixes; if (!F) return '<p class="muted">Can’t be read yet.</p>';
    const d = C_(f).storyFixes || {};
    const ST = {stuck: 'This save is stuck here.', armed: 'Not stuck: the step is waiting to fire. Play as Lucia for a few minutes.', done: 'Not stuck: already done.', not_reached: 'Not reached yet.', no_sign: 'No sign of this bug here.', unknown: 'Can’t tell yet.'};
    return `<p class="muted small">Repairs a known story softlock, only when this save shows its sign.</p><div class="stack">${(F.fixes || []).map(x => `<div class="mo-row"><div class="grow"><b>${esc(x.name)}</b> <span class="muted small">${esc(ST[x.state] || x.state)}</span></div>${x.canFix ? `<label class="check small"><input type="checkbox" data-act="sf-one" data-k="${esc(x.key)}" ${d[x.key] ? 'checked' : ''}> Fix this</label> ${risk('reported')}` : ''}</div>`).join('')}</div>`;
  }
  function watchBlock(f, C) {
    const H = C.hideoutWatches; if (!H) return '<p class="muted">Can’t be read yet.</p>';
    const D = C_(f).hideoutWatches, picked = new Set(D?.locations || []), list = (H.locations || []).filter(x => x.canRepair && x.basis !== 'bulk');
    return `<p class="muted small">${risk('experimental')} For a gang hideout stuck on a luxury watch you already own: takes that watch out of the wardrobe so the pickup can give it again.</p>${list.length ? `<div class="stack">${list.map(x => `<label class="check small"><input type="checkbox" data-act="hw-one" data-id="${esc(x.owner)}" ${picked.has(x.owner) ? 'checked' : ''}> ${esc(x.label)} <span class="muted">${esc(x.item || '')}</span></label>`).join('')}</div>` : '<p class="muted">No hideout in this save needs it.</p>'}`;
  }

  // =================================================================== STATS
  const ST = {cat: '', q: '', allQ: '', n: 80};
  const CAT = {progress: 'Progress', skills: 'Skills', time: 'Time and distance', earnings: 'Earnings', wanted: 'Wanted', records: 'Records', trophies: 'Trophy counters'};
  const toShow = (raw, unit) => unit === 'ms' ? (raw / 3600000).toFixed(2) : unit === 'distance' ? (raw / 1000).toFixed(2) : unit === 'percent' ? Number(raw).toFixed(2) : String(raw);
  const fromShow = (str, unit, type) => { const v = Number(str); if (str === '' || !Number.isFinite(v)) return null; if (unit === 'ms') return Math.round(v * 3600000); if (unit === 'distance') return v * 1000; if (type === 'float') return v; return Number.isInteger(v) ? v : Math.round(v); };
  const UNIT = {ms: 'hours', distance: 'km', percent: '%', money: '$'};
  function viewStats() {
    const s = P.slot(), f = s.file, D = data('slot', f, '/api/slot?file=' + q(f));
    if (D === undefined) return `<div class="page">${head('Stats', 'cyan')}${loading('the stats')}</div>`;
    if (!D) return `<div class="page">${head('Stats', 'cyan')}${problem('slot', f)}</div>`;
    const x = X(f), st = x.stats || {};
    const cats = [...new Set((D.featured || []).map(f2 => f2.category))];
    const qq = ST.q.trim().toLowerCase();
    const feats = (D.featured || []).filter(f2 => (!ST.cat || f2.category === ST.cat) && (!qq || f2.label.toLowerCase().includes(qq)));
    const card = f2 => {
      const e = f2.entries.map(en => ({en, dr: st[`${en.group}:${en.row}`]}));
      const edited = e.some(z => z.dr && !z.dr._stunt);
      const who = en => f2.entries.length > 1 ? (en.owner === 0 ? 'Lucia' : en.owner === 1 ? 'Jason' : 'Owner ' + en.owner) : '';
      return `<div class="field${edited ? ' edited' : ''}"><div><div class="name">${esc(f2.label)} ${f2.risk && f2.risk !== 'safe' ? risk(f2.risk) : ''}</div><div class="now">${esc(f2.help || '')}</div></div>
        <div class="ctl" style="flex-wrap:wrap;justify-content:flex-end">${e.map(({en, dr}) => `<label class="stack" style="gap:2px">${who(en) ? `<span class="stat-label">${who(en)}</span>` : ''}<span style="display:flex;gap:6px;align-items:center"><input type="number" data-keep id="st-${en.group}-${en.row}" data-act="st-set" data-g="${esc(en.group)}" data-row="${en.row}" data-base="${en.base}" data-qual="${en.qual}" data-owner="${en.owner}" data-type="${en.type}" data-unit="${f2.unit || ''}" data-orig="${en.value}" data-label="${esc(f2.label)}" step="any" ${f2.max != null ? `max="${toShow(f2.max, f2.unit)}"` : ''} value="${toShow(dr ? dr.newValue : en.value, f2.unit)}" class="${dr ? 'changed' : ''}">${UNIT[f2.unit] ? `<span class="muted small">${UNIT[f2.unit]}</span>` : ''}</span></label>`).join('')}
          ${f2.max != null ? `<button class="btn small" data-act="st-max" data-id="${esc(f2.id)}">Max</button>` : ''}${edited ? `<button class="btn small danger" data-act="st-undo" data-id="${esc(f2.id)}">Undo</button>` : ''}</div></div>`;
    };
    // All stats: every stat in the save (GET /api/stats), searched by its readable name
    const A = ST.allQ.trim().length >= 2 ? data('stats', f, '/api/stats?file=' + q(f)) : null;
    let all = '';
    if (ST.allQ.trim().length >= 2) {
      if (A === undefined) all = loading('every stat');
      else if (!A) all = problem('stats', f);
      else {
        const rows = allRows(A, ST.allQ.trim().toLowerCase()).slice(0, ST.n);
        all = `<table class="mo-table"><thead><tr><th>Stat</th><th>Owner</th><th>Value</th></tr></thead><tbody>${rows.map(r => { const dr = st[`${r.group}:${r.row}`];
          return `<tr class="${dr ? 'edited' : ''}"><td>${esc(r.name)}${r.prot ? ' <span class="badge red">kept by Money</span>' : ''}</td><td class="muted small">${esc(r.ownerName)}</td><td><input type="number" data-keep id="sa-${r.group}-${r.row}" data-act="st-set" data-g="${esc(r.group)}" data-row="${r.row}" data-base="${r.base}" data-qual="${r.qual}" data-owner="${r.owner}" data-type="${r.type.startsWith('float') ? 'float' : 'int'}" data-unit="" data-orig="${r.value}" data-label="${esc(r.name)}" step="any" value="${dr ? dr.newValue : r.value}" ${r.prot ? 'disabled' : ''} class="${dr ? 'changed' : ''}"></td></tr>`; }).join('')}</tbody></table>${rows.length >= ST.n ? `<button class="btn small" data-act="st-more">Show more</button>` : ''}`;
      }
    }
    return `<div class="page">${head('Stats', 'cyan', 'Progress, time played, earnings, wanted records and the trophy counters. Edit the value and save on <a href="#/save">Save & download</a>.')}
      <div class="row"><input type="search" id="st-q" data-keep placeholder="Find a stat" value="${esc(ST.q)}" style="flex:1"><select data-act="st-cat"><option value="">Every kind</option>${cats.map(c => `<option value="${c}" ${c === ST.cat ? 'selected' : ''}>${esc(CAT[c] || c)}</option>`).join('')}</select></div>
      <div class="stack">${feats.map(card).join('') || '<p class="empty">No stat matches.</p>'}</div>
      ${fold('st-all', `All stats (every value in the save) ${risk('danger')}`, `<p class="muted small">Most of these have unknown meanings and a wrong value can break the save. Keep a backup. Type at least two letters of a stat’s name.</p>
        <input type="search" id="st-all" data-keep placeholder="Search all stats, e.g. kills, distance, wanted" value="${esc(ST.allQ)}" style="width:100%;margin-bottom:10px">${all}`, !!ST.allQ)}</div>`;
  }
  function allRows(A, qq) {
    if (!A._rows) {
      const rows = [], N = A.names || {}, P2 = A.protected || {};
      const qualName = i => N.qual?.[i] ?? N.qual_labels?.[i] ?? null, ownerName = i => N.owner?.[i] ?? N.owner_labels?.[i] ?? String(i ?? '');
      for (const g of A.groups || []) {
        const prot = new Set(P2[g.key] || []), n = g.base.length;
        for (let i = 0; i < n; i++) {
          const base = g.base[i], qual = g.qual?.[i], owner = g.owner?.[i];
          const lab = A.labels?.[`${g.key}:${i}`], nm = lab || [N.base?.[base] ?? N.base_meanings?.[base], qualName(qual)].filter(Boolean).join(' · ') || `${g.key} #${i}`;
          rows.push({group: g.key, row: i, base, qual, owner, type: g.type || 'int32', value: g.value[i], name: nm, ownerName: ownerName(owner), prot: prot.has(base)});
        }
      }
      A._rows = rows;
    }
    return A._rows.filter(r => r.name.toLowerCase().includes(qq));
  }
  function setStat(f, el) {
    const x = X(f); x.stats ||= {};
    const k = `${el.dataset.g}:${el.dataset.row}`, orig = Number(el.dataset.orig), unit = el.dataset.unit;
    const v = fromShow(el.value, unit, el.dataset.type);
    if (v == null) { toast('That isn’t a number.', 'red'); return; }
    if (v === orig || Math.abs(v - orig) < 1e-9) delete x.stats[k];
    else x.stats[k] = {group: el.dataset.g, row: +el.dataset.row, base: +el.dataset.base, qual: +el.dataset.qual, owner: +el.dataset.owner, value: orig, newValue: v, label: el.dataset.label || ''};
    prune(x); save();
  }

  // =================================================================== TROPHIES
  const GRADE = {platinum: ['Platinum', 'cyan'], gold: ['Gold', 'yellow'], silver: ['Silver', 'purple'], bronze: ['Bronze', 'orange']};
  const REASON = {story: 'Story trophies: play the missions.', oneoff: 'One-off moments with no progress kept in the save.', money: 'Add money under Money, then spend it in the game.',
    hundred: 'Needs the whole game done, story included.', platinum: 'Awarded once every other trophy is earned.', waink: 'The save doesn’t record which spots are scanned.',
    gangs: 'Gang clears hand out their own rewards: not safe to set.', mirror: 'Tracks the criminal profile, which isn’t edited for it.', gym: 'Jason’s last strength level has to come from the gym.', cards: 'Collect the cards in the game: marking them found doesn’t give them.'};
  function trophyPicked(f, t) {
    const p = t.plan; if (!p) return false;
    if (p.fog) return !!X(f).world?.fog;
    if (p.levels) return Object.entries(p.levels).every(([who, a]) => Object.entries(a).every(([k, v]) => X(f).world?.levels?.[who]?.[k] === v));
    if (p.stunts) { const open = openStunts(f), sel = stuntSel(f); return open.length > 0 && open.every(g => sel.has(g)); }
    return p.lines.length > 0 && p.lines.every(k => linePicked(f, k));
  }
  async function setTrophy(f, t, on) {
    const p = t.plan; if (!p) return;
    if (p.stunts) { await setStunts(f, on ? openStunts(f) : []); return; }
    for (const k of p.lines || []) setLine(f, k, on);
    const x = X(f);
    if (p.fog) { x.world ||= {}; if (on) x.world.fog = 'known'; else delete x.world.fog; }
    if (p.levels) for (const [who, a] of Object.entries(p.levels)) for (const [k, v] of Object.entries(a)) { x.world ||= {}; x.world.levels ||= {}; x.world.levels[who] ||= {}; if (on) x.world.levels[who][k] = v; else delete x.world.levels[who][k]; }
    prune(x); save();
  }
  function viewTrophies() {
    const s = P.slot(), f = s.file, T = data('trophies', f, '/api/trophies?file=' + q(f)), C = comp(f);
    if (T === undefined || C === undefined) return `<div class="page">${head('Trophies', 'yellow')}${loading('the trophies')}</div>`;
    if (!T) return `<div class="page">${head('Trophies', 'yellow')}${problem('trophies', f)}</div>`;
    const list = T.trophies || [], set = list.filter(t => t.settable), not = list.filter(t => !t.settable);
    const prog = d => d && d.value != null ? (d.unit === 'dollars' ? `$${nf.format(d.value)} of $${nf.format(d.of)}` : `${nf.format(d.value)} of ${nf.format(d.of)}`) : '';
    const row = t => { const g = GRADE[t.grade] || GRADE.bronze, picked = t.settable && trophyPicked(f, t);
      const act = !t.settable ? '' : t.state === 'done' ? badge('done in this save', 'green') : picked ? `<span class="badge yellow">marked done</span> <button class="btn small" data-act="tr-set" data-id="${esc(t.id)}" data-on="0">Undo</button>` : `<button class="btn small go" data-act="tr-set" data-id="${esc(t.id)}" data-on="1">Set done</button> ${t.tested ? badge('tested', 'green') : badge('not tested', 'orange')}`;
      return `<div class="mo-row${picked ? ' on' : ''}"><span class="badge ${g[1]}">${g[0]}</span><div class="grow"><b>${esc(t.name)}</b> <div class="muted small">${esc(t.req || '')}${t.detail ? ' · ' + prog(t.detail) : ''}</div></div>${act}</div>`; };
    const A = T.awards, apick = !!C_(f).awards;
    const groups = Object.keys(REASON).map(k => { const rows = not.filter(t => t.reason === k); return rows.length ? `<h4 style="margin:14px 0 6px">${esc(REASON[k])}</h4><div class="stack">${rows.map(row).join('')}</div>` : ''; }).join('');
    return `<div class="page">${head('Trophies', 'yellow', `Every GTA VI story trophy and the save progress behind it: ${nf.format(T.summary?.total || list.length)} trophies, ${nf.format(set.length)} whose progress can be set. Setting it doesn’t award the trophy; the game does when it next counts.`)}
      <div class="card tube yellow"><div class="row"><h3 style="margin:0">Can be set from the save</h3>${set.some(t => t.state !== 'done' && !trophyPicked(f, t)) ? '<button class="btn small go" data-act="tr-all" style="margin-left:auto">Set all that can be done</button>' : ''}</div><div class="stack" style="margin-top:10px">${set.map(row).join('')}</div></div>
      ${A && !A.problem && A.done != null ? `<div class="card tube purple"><div class="row"><h3 style="margin:0">Profile awards</h3><span class="muted small">${nf.format(A.done)} of ${nf.format(A.of)} done</span>${A.done >= A.of ? '' : apick ? '<span class="badge yellow">all set when you save</span><button class="btn small" data-act="aw-set" data-on="0">Undo</button>' : `<button class="btn small go" data-act="aw-set" data-on="1">Set all ${A.of}</button>`}</div>
        <p class="muted small">The save’s profile-wide awards, very likely its copy of the trophy list. Their names are unknown, so they can only be set together. Not tested whether the game then awards trophies.</p></div>` : ''}
      <div class="card"><h3 style="margin-top:0">Can’t be set here</h3>${groups}</div></div>`;
  }

  // =================================================================== SAVE DATA (raw values)
  const SD = {sec: null, path: [], offset: 0, list: null, wait: false, err: null};
  async function sdLoad(f) {
    SD.wait = true; SD.err = null; rerender();
    try { SD.list = await api(`/api/savedata?file=${q(f)}&section=${SD.sec}&path=${encodeURIComponent(JSON.stringify(SD.path))}&offset=${SD.offset}`); }
    catch (e) { SD.err = errText(e); SD.list = null; }
    SD.wait = false; rerender();
  }
  function viewSaveData() {
    const s = P.slot(), f = s.file, D = data('savedata', f, '/api/savedata?file=' + q(f));
    if (D === undefined) return `<div class="page">${head('Save data', 'red')}${loading('the save’s sections')}</div>`;
    if (!D) return `<div class="page">${head('Save data', 'red')}${problem('savedata', f)}</div>`;
    const raw = X(f).raw || {};
    const secs = (D.sections || []).map(x => `<div class="mo-row${SD.sec === x.hash ? ' on' : ''}"><div class="grow"><b>${esc(x.name || x.hash)}</b> <span class="muted small">${x.name ? x.hash + ' · ' : ''}${nf.format(x.bytes)} bytes${x.readOnly ? ' · read only: ' + esc(x.readOnly) : ''}${x.risky ? ' · risky' : ''}</span></div><button class="btn small" data-act="sd-open" data-sec="${x.hash}">Open</button></div>`).join('');
    let browse = '';
    if (SD.sec) {
      const L = SD.list, crumbs = [`<a href="#" data-act="sd-up" data-n="0">${esc((D.sections || []).find(x => x.hash === SD.sec)?.name || SD.sec)}</a>`, ...SD.path.map((p, i) => `<a href="#" data-act="sd-up" data-n="${i + 1}">${esc(String(p))}</a>`)].join(' / ');
      const items = (L?.items || []).map((it, i) => {
        const key = SD.sec + '|' + JSON.stringify([...SD.path, it.key]), dr = raw[key];
        const val = it.kind === 'object' || it.kind === 'list' ? `<button class="btn small" data-act="sd-in" data-k="${esc(JSON.stringify(it.key))}">Open (${nf.format(it.count ?? 0)})</button>`
          : it.readOnly || L.readOnly ? `<span class="muted small">${esc(String(it.raw))}${it.readOnly ? ' · ' + esc(it.readOnly) : ''}</span>`
          : it.kind === 'bool' ? `<label class="check small"><input type="checkbox" data-act="sd-bool" data-k="${esc(JSON.stringify(it.key))}" data-orig="${it.raw}" data-label="${esc(it.label || it.key)}" ${(dr ? dr.newValue : it.raw) === true || (dr ? dr.newValue : it.raw) === 'true' ? 'checked' : ''}> ${esc(String(dr ? dr.newValue : it.raw))}</label>`
          : `<input type="${it.kind === 'string' || it.kind === 'hash' ? 'text' : 'number'}" data-keep id="sd-${i}" data-act="sd-val" data-k="${esc(JSON.stringify(it.key))}" data-kind="${it.kind}" data-orig="${esc(String(it.raw))}" data-label="${esc(it.label || it.key)}" ${it.min != null ? `min="${it.min}"` : ''} ${it.max != null ? `max="${it.max}"` : ''} step="any" value="${esc(String(dr ? dr.newValue : it.raw))}" class="${dr ? 'changed' : ''}">`;
        return `<tr class="${dr ? 'edited' : ''}"><td>${esc(it.label || it.key)}${it.means ? ` <span class="muted small">${esc(it.means.kind)}: ${esc(it.means.text)}</span>` : ''}</td><td class="muted small">${esc(it.kind)}</td><td>${val}</td></tr>`;
      }).join('');
      browse = `<div class="card tube red"><div class="row"><div class="grow small">${crumbs}</div>${SD.wait ? '<span class="spin"></span>' : ''}</div>
        ${SD.err ? `<div class="note red">${esc(SD.err)}</div>` : ''}${L?.readOnly ? `<div class="note yellow">Read only: ${esc(L.readOnly)}</div>` : ''}
        <table class="mo-table" style="margin-top:10px"><thead><tr><th>Key</th><th>Kind</th><th>Value</th></tr></thead><tbody>${items}</tbody></table>
        ${L && L.total > L.offset + (L.items || []).length ? `<button class="btn small" data-act="sd-next">Next 200 (${nf.format(L.offset + L.items.length)} of ${nf.format(L.total)})</button>` : ''}${L && L.offset ? '<button class="btn small" data-act="sd-prev">Previous 200</button>' : ''}</div>`;
    }
    const n = Object.keys(raw).length;
    return `<div class="page">${head('Save data', 'red', 'Every section of the save, value by value. For when nothing else has the value you want: a wrong value can break the save. Keep a backup.')}
      ${n ? `<div class="note yellow">${n} save data value${n === 1 ? '' : 's'} changed. <button class="btn small" data-act="sd-clear">Undo them all</button></div>` : ''}
      ${browse}<div class="card"><h3 style="margin-top:0">Sections</h3><div class="mo-list">${secs}</div></div></div>`;
  }
  function sdSet(f, el, v) {
    const x = X(f); x.raw ||= {};
    const key = JSON.parse(el.dataset.k), path = [...SD.path, key], k = SD.sec + '|' + JSON.stringify(path);
    const orig = el.dataset.orig;
    const origV = el.dataset.kind === 'bool' ? orig === 'true' : el.dataset.kind === 'string' || el.dataset.kind === 'hash' ? orig : Number(orig);
    if (String(v) === String(origV)) delete x.raw[k]; else x.raw[k] = {section: SD.sec, path, value: origV, newValue: v, label: el.dataset.label};
    prune(x); save();
  }

  // =================================================================== hooks
  Object.assign(VIEWS, {completion: viewCompletion, stats: viewStats, trophies: viewTrophies, savedata: viewSaveData});
  const file = () => P.slot()?.file;
  CLICKS.push(async (a, b) => {
    const f = file(), on = b.dataset.on === '1';
    switch (a) {
      case 'c-all': await pickEverything(f, !!CX.exp[f]); toast('Everything that can be done is picked.', 'green'); return true;
      case 'c-none': { const x = X(f), keep = {}; for (const k of ['cheats', 'missedEvents', 'storyFixes', 'hideoutWatches', 'awards']) if (x.completion?.[k]) keep[k] = x.completion[k]; x.completion = keep; await setStunts(f, []); return true; }
      case 'c-line': { const k = b.dataset.line; if (LINE_PICK[k]?.[0] === 'stunts') await setStunts(f, linePicked(f, k) ? [] : openStunts(f)); else { setLine(f, k, !linePicked(f, k)); prune(X(f)); save(); } return true; }
      case 'c-stunt': { const sel = stuntSel(f); if (on) sel.add(b.dataset.g); else sel.delete(b.dataset.g); await setStunts(f, [...sel]); return true; }
      case 'c-comp': pickComp(f, b.dataset.g, on); prune(X(f)); save(); return true;
      case 'c-feat': pickFeat(f, b.dataset.k, on); prune(X(f)); save(); return true;
      case 'c-rob': pickRob(f, 'robberies', b.dataset.k, on); prune(X(f)); save(); return true;
      case 'c-rob2': pickRob(f, b.dataset.feat, b.dataset.k, on); prune(X(f)); save(); return true;
      case 'c-act': pickAct(f, b.dataset.k, on); prune(X(f)); save(); return true;
      case 'c-coll': pickColl(f, b.dataset.k, on); prune(X(f)); save(); return true;
      case 'ch-all': { const d = C_(f); d.cheats = {cheats: 'all', ...(d.cheats?.story_flag ? {story_flag: true} : {})}; save(); return true; }
      case 'ch-undo': { const d = C_(f); if (d.cheats?.story_flag) d.cheats = {cheats: [], story_flag: true}; else delete d.cheats; prune(X(f)); save(); return true; }
      case 'ot-all': { const T = DATA['completion|' + f]?.sidemissions; C_(f).sidemissions = {experimental: true, tasks: (T?.tasks || []).filter(x => x.state === 'offered').map(x => x.id)}; save(); return true; }
      case 'ot-none': delete C_(f).sidemissions; prune(X(f)); save(); return true;
      case 'gc-all': { const g = DATA['completion|' + f]?.gangs, d = C_(f); d.gangs = {...(d.gangs?.counter_only ? {counter_only: true} : {}), clear_found: (g?.locations || []).filter(x => !x.cleared && x.canClear).map(x => x.id), experimental: true}; save(); return true; }
      case 'gc-none': { const d = C_(f); if (d.gangs?.counter_only) d.gangs = {counter_only: true}; else delete d.gangs; prune(X(f)); save(); return true; }
      case 'st-max': { const D = DATA['slot|' + f], f2 = D?.featured?.find(z => z.id === b.dataset.id); if (!f2) return true; const x = X(f); x.stats ||= {};
        for (const en of f2.entries) { const k = `${en.group}:${en.row}`; if (en.value === f2.max) delete x.stats[k]; else x.stats[k] = {group: en.group, row: en.row, base: en.base, qual: en.qual, owner: en.owner, value: en.value, newValue: f2.max, label: f2.label}; }
        prune(x); save(); return true; }
      case 'st-undo': { const D = DATA['slot|' + f], f2 = D?.featured?.find(z => z.id === b.dataset.id); const x = X(f); for (const en of f2?.entries || []) delete x.stats?.[`${en.group}:${en.row}`]; prune(x); save(); return true; }
      case 'st-more': ST.n += 120; rerender(); return true;
      case 'tr-set': { const t = DATA['trophies|' + f]?.trophies?.find(z => z.id === b.dataset.id); if (t) await setTrophy(f, t, on); return true; }
      case 'tr-all': { for (const t of (DATA['trophies|' + f]?.trophies || []).filter(z => z.settable && z.state !== 'done' && !trophyPicked(f, z))) await setTrophy(f, t, true); toast('Every trophy that can be set is picked.', 'green'); return true; }
      case 'aw-set': if (on) C_(f).awards = {awards: 'all'}; else delete C_(f).awards; prune(X(f)); save(); return true;
      case 'sd-open': SD.sec = b.dataset.sec; SD.path = []; SD.offset = 0; SD.list = null; await sdLoad(f); return true;
      case 'sd-in': SD.path = [...SD.path, JSON.parse(b.dataset.k)]; SD.offset = 0; await sdLoad(f); return true;
      case 'sd-up': SD.path = SD.path.slice(0, +b.dataset.n); SD.offset = 0; await sdLoad(f); return true;
      case 'sd-next': SD.offset += 200; await sdLoad(f); return true;
      case 'sd-prev': SD.offset = Math.max(0, SD.offset - 200); await sdLoad(f); return true;
      case 'sd-clear': delete X(f).raw; save(); return true;
    }
    return false;
  });
  CHANGES.push(t => {
    const a = t.dataset.act, f = file(); if (!a || !f) return false;
    switch (a) {
      case 'c-exp': CX.exp[f] = t.checked; rerender(); return true;
      case 'ch-flag': { const d = C_(f), all = d.cheats?.cheats === 'all'; if (t.checked) d.cheats = {cheats: all ? 'all' : [], story_flag: true}; else if (all) d.cheats = {cheats: 'all'}; else delete d.cheats; prune(X(f)); save(); return true; }
      case 'me-pick': { const d = C_(f), M2 = DATA['completion|' + f]?.missedEvents; d.missedEvents ||= {}; if (t.checked) d.missedEvents[t.dataset.k] = t.dataset.post === '1' ? (M2?.default || 'read') : true; else delete d.missedEvents[t.dataset.k]; prune(X(f)); save(); return true; }
      case 'ot-one': { const d = C_(f), cur = new Set(d.sidemissions?.tasks || []); if (t.checked) cur.add(t.dataset.id); else cur.delete(t.dataset.id); if (cur.size) d.sidemissions = {experimental: true, tasks: [...cur]}; else delete d.sidemissions; prune(X(f)); save(); return true; }
      case 'gc-one': { const d = C_(f), cur = new Set(d.gangs?.clear_found || []), counter = !!d.gangs?.counter_only; if (t.checked) cur.add(t.dataset.id); else cur.delete(t.dataset.id);
        if (cur.size) d.gangs = {...(counter ? {counter_only: true} : {}), clear_found: [...cur], experimental: true}; else if (counter) d.gangs = {counter_only: true}; else delete d.gangs; prune(X(f)); save(); return true; }
      case 'sf-one': { const d = C_(f); d.storyFixes ||= {}; if (t.checked) d.storyFixes[t.dataset.k] = true; else delete d.storyFixes[t.dataset.k]; prune(X(f)); save(); return true; }
      case 'hw-one': { const d = C_(f), cur = new Set(d.hideoutWatches?.locations || []); if (t.checked) cur.add(t.dataset.id); else cur.delete(t.dataset.id); if (cur.size) d.hideoutWatches = {locations: [...cur]}; else delete d.hideoutWatches; prune(X(f)); save(); return true; }
      case 'st-set': setStat(f, t); return true;
      case 'st-cat': ST.cat = t.value; rerender(); return true;
      case 'sd-bool': sdSet(f, t, t.checked); return true;
      case 'sd-val': { const k = t.dataset.kind; if (k === 'string' || k === 'hash') { sdSet(f, t, t.value); return true; }
        let v = Number(t.value); if (t.value === '' || !Number.isFinite(v)) { toast('That isn’t a number.', 'red'); return true; }
        if (k === 'int' && !Number.isInteger(v)) v = Math.round(v); if (t.min !== '' && v < +t.min) { toast(`At least ${t.min}.`, 'red'); return true; } if (t.max !== '' && v > +t.max) { toast(`At most ${t.max}.`, 'red'); return true; }
        sdSet(f, t, v); return true; }
    }
    return false;
  });
  INPUTS.push(t => {
    if (t.id === 'st-q') { ST.q = t.value; clearTimeout(ST.t); ST.t = setTimeout(rerender, 200); return true; }
    if (t.id === 'st-all') { ST.allQ = t.value; ST.n = 80; clearTimeout(ST.t2); ST.t2 = setTimeout(rerender, 300); return true; }
    return false;
  });
  // the Save & download lines for these parts
  const PART = {compendium: 'Compendium', discovery: 'Map discoveries', challenges: 'Challenges', gyms: 'Gym memberships', activities: 'Meditation spots', robberies: 'Robberies',
    fencing: 'Fencing', activities2: 'Activities', hoops: 'Basketball hoops', vehicles: 'Vehicle compendium', collectibles: 'Collectibles', tasks: 'Optional tasks counter',
    gangs: 'Gang operations', sidemissions: 'Optional tasks recorded', stuntDiscovery: 'Stunts', cheats: 'Cheats', missedEvents: 'Missed events re-offered', storyFixes: 'Story fix', hideoutWatches: 'Hideout watches removed', awards: 'Profile awards'};
  EXTRA_LINES.push(x => {
    const out = [];
    for (const [k, v] of Object.entries(x.completion || {})) {
      const what = Array.isArray(v?.lines) ? ': ' + v.lines.join(', ') : Array.isArray(v?.groups) ? ': ' + v.groups.join(', ') : Array.isArray(v?.categories) ? ': ' + v.categories.join(', ') : Array.isArray(v) ? ': ' + v.join(', ') : '';
      out.push(`100% completion · ${PART[k] || k}${what}${k === 'cheats' && v.cheats === 'all' ? ': all unlocked' : ''}`);
    }
    const st = Object.values(x.stats || {}), stunt = st.filter(e => e._stunt).length;
    for (const e of st.filter(e2 => !e2._stunt).slice(0, 30)) out.push(`Stat ${e.label || e.group + ':' + e.row}: ${nf2.format(e.value)} → ${nf2.format(e.newValue)}`);
    if (st.filter(e => !e._stunt).length > 30) out.push(`…and ${st.filter(e => !e._stunt).length - 30} more stats`);
    if (stunt) out.push(`${stunt} stunt stat${stunt === 1 ? '' : 's'} (stunts marked done)`);
    for (const e of Object.values(x.raw || {})) out.push(`Save data ${e.label}: ${e.value} → ${e.newValue}`);
    return out;
  });
})();
