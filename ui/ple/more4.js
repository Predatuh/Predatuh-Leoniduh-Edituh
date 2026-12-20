// Predatuh’s Leoniduh Edituh, 1.4.2 (Dec 16 2026, Tanner: "add save garages character swap feature into mine a lot of
// people asking for it also a delete saves button and or previous downloads button"):
//  CHARACTER SWAP: Save Garage's NPC swap in the neon interface. Another character's face, hair and body (and for the
//    looks confirmed by working saves, her clothes) on Lucia or Jason, their own look put back, and under Advanced the
//    player model swap. The engine does it all (Save Garage 1.64.0's charlooks.py and mmchar.py, GPL v3, credit NotHGM):
//    GET /api/items (charLooks: the looks on offer, each character's own look), /api/charlooks/now (the look as last
//    written), /api/charlooks/presets (the game's other people), POST /api/charlooks/check (can the kept copy go back),
//    /api/mymods/char (the player model); the edit is {charLooks: {experimental, lucia|jason: {preset, parts} |
//    {restore}}} and {mmChar: {experimental, model}}. Before the first look is staged, the character's own look is kept
//    in the data folder (/api/community/kept-looks, community.py), not in browser storage: the desktop window's storage
//    is new on every start.
//  MY SAVES: every download and every edited file on this PC, with Open, Show the folder and Delete
//    (/api/local-library, /api/local-history, /api/offline-backups, /api/local-open-folder, /api/local-delete).
'use strict';
(() => {
  const M = window.PLE_MORE?._;
  if (!M) return;
  const {P, esc, nf, api, toast, errText, WHO, TONE, badge, head, rerender, data, q, loading, problem, X, save, prune, DATA, VIEWS, EXTRA_LINES, CLICKS, CHANGES, INPUTS, EXTRA_BODY, EXTRA_COUNT, fold} = M;

  // =================================================================== CHARACTER SWAP
  const CS = {who: 'lucia', q: '', n: 40, gen: false, mcOk: false, mcTxt: '', kb: {}, kept: {}};
  const PART_NAME = {face: 'Face and make-up', hair: 'Hair', body: 'Body and skin', outfit: 'Her clothes (the outfit she wears)'};
  // LOADING A LOOK (1.4.14, Tanner: "add the steps about the saves and reloading so people dont say its not working").
  // Save Garage's own guidance (its classic editor, CL_STEP_*, 1.59.0 jasonlook and 1.61.0 npcapply: about 11 players
  // loaded in as plain Jason or Lucia, or with the old hair, after a swap): a look is written into the edited save only,
  // Continue loads the Autosave, and the game sometimes builds the old look on the first load (some players needed 2
  // to 4 loads of the same save; nothing in the save changes between loads). The one Jason look confirmed on a PS5
  // (Niko) showed only after loading the edited slot by hand from Load Game: a normal start showed Jason.
  const isAutosave = s => !!s && (s.file === 'sdimg_sce_sdmemory' || !!(s.xboxContainer && s.inner === 'SARC0015'));
  const LOAD_STEPS = auto => [
    auto ? 'Start GTA VI and load it with <b>Continue</b>, before you load anything else (this is your Autosave).'
      : 'Start GTA VI and go to Story Mode → <b>Load Game</b>, then pick the save you edited. <b>Not Continue</b>, and not the Autosave: Continue loads the Autosave, and only the save you edited has the new look.',
    '<b>Still look like Jason or Lucia, or have the old hair? Load that same save again.</b> The game sometimes builds the old look on the first load. Some players needed 2 to 4 loads. Nothing in the save changes between loads, so it’s safe.',
    'Once the new look shows, <b>make a manual save in the game</b> (pause menu → Game → Save) and load that save from now on.',
    'Still wrong after a few loads? Put the own look back in <a href="#/charswap">Character swap</a>, or try another look.'];
  const loadSteps = (s, title = 'To see the new look in the game') => `<p style="margin:0 0 6px"><b>${esc(title)}:</b></p><ol class="tut-list">${LOAD_STEPS(isAutosave(s)).map(t => `<li>${t}</li>`).join('')}</ol>`;
  P.lookSteps = loadSteps;                          // the Send back card (app.js) shows them after a save with a look
  // FEATURED LOOKS (1.4.14, Tanner: "add kodak on the main list of npc available for jason"): generated looks players
  // use, on the main list (engine charlooks.PLE_FEATURED, read()'s 'featured'), with what players reported.
  const FEATURED_NOTE = {tal_kb: 'Players use Kodak on Jason on PS5. Most see his face and hair (the wicks). Some load in as plain Jason at first: load the save again (steps below). Jason keeps his own clothes; Kodak’s chain can go on with it.'};
  const LOOKS = f => data('items', f, '/api/items?file=' + q(f));
  const clx = f => (X(f).charLooks ||= {});
  const keptKey = (f, who) => `${P.ST?.console?.hostId || 'pc'}|${f}|${who}`;
  function keptAll() { return data('kept', '*', '/api/community/kept-looks'); }
  // the look as last written (it changes after a save; the read of the download doesn't)
  function nowOf(s, who) {
    const N = data('clnow', s.file + '|' + (s.changes || []).length, '/api/charlooks/now?file=' + q(s.file));
    return N?.characters?.[who] || null;
  }
  // the own look, kept once before the first look is staged (and refreshed while the save still has it)
  async function keep(s, who, own) {
    if (!own?.records || !Object.keys(own.records).length) return;
    const key = keptKey(s.file, who), value = {records: own.records, ...['size', 'worn', 'barber', 'whole'].reduce((o, k) => own[k] != null ? {...o, [k]: own[k]} : o, {}), at: Date.now()};
    const all = keptAll();
    if (!all) return;
    if (all[key] && JSON.stringify(all[key].records) === JSON.stringify(value.records)) return;
    if (CS.kept[key]) return;
    CS.kept[key] = true;
    try { await api('/api/community/kept-looks', {body: {key, value}}); all[key] = value; } catch { CS.kept[key] = false; }
  }
  const restoreOf = k => ({records: k.records, ...(Number.isInteger(k.size) ? {size: k.size} : {}), ...(k.worn ? {worn: k.worn} : {}), ...(k.barber ? {barber: k.barber} : {}), ...(k.whole ? {whole: k.whole} : {})});
  function checkKept(s, who, kept) {        // can the kept copy go back exactly? (asked once per save and copy)
    const k = `${s.file}|${who}|${kept.at || ''}|${(s.changes || []).length}`;
    if (k in CS.kb) return CS.kb[k];
    CS.kb[k] = undefined;
    api('/api/charlooks/check', {body: {file: s.file, who, restore: restoreOf(kept), selectionId: P.ST?.selectionId}})
      .then(r => { CS.kb[k] = r && typeof r.match === 'boolean' ? r : null; }).catch(() => { CS.kb[k] = null; }).finally(rerender);
    return undefined;
  }
  const lookName = (R, who, id) => id === 'own' ? WHO[who] : (R.presets?.[who] || []).find(p => p.id === id)?.name || (CS.genList?.[who] || []).find(p => p.id === id)?.name || id;
  const PRIMARY = p => p.confirmed;
  // whether the pick is what the save holds now (saved): the look written matches it
  const savedPick = (s, who, pick) => { const n = nowOf(s, who)?.now; return pick.restore || pick.preset === 'own' ? n === 'own' : n === pick.preset; };
  // LOOK PIECES (1.4.7, Tanner: show the chain box): a look that isn't confirmed keeps its outfit box only when the engine
  // names a piece of its own outfit it can wear (p.pieces, LOOK_PIECES: Kodak's chain). Then the box is that piece, not
  // the clothes, and it starts unticked (not tested on a PS5).
  function partsOf(p) { return (p.parts || ['face', 'hair', 'body']).filter(g => g !== 'outfit' || p.confirmed || p.pieces); }
  const pieceOnly = p => !!(p && !p.confirmed && p.pieces);
  const partName = (p, g) => g === 'outfit' && pieceOnly(p) ? p.pieces.label : PART_NAME[g];
  const firstParts = p => partsOf(p).filter(g => g !== 'outfit' || !pieceOnly(p));
  // PEOPLE PICTURES (1.4.21, Tanner: "can we just list it like the cars? different squares?"): every look with a 3D model
  // gets a head-and-neck picture, made once from that model in the app's own viewer on the car pictures' backdrop
  // (tools/people_pics/render.py -> ui/art/people/<who>/<look id>.webp, index.json lists them). A look with no model in
  // Save Garage's 3D assets (some story characters, a model's extra faces #2, #3 ...) shows "No picture yet".
  const PICS = {wait: false, set: null};
  function loadPics() {
    if (PICS.set || PICS.wait) return;
    PICS.wait = true;
    fetch('art/people/index.json').then(r => r.ok ? r.json() : null).then(j => {
      PICS.set = {};
      for (const w of ['lucia', 'jason']) PICS.set[w] = new Set(Array.isArray(j?.looks?.[w]) ? j.looks[w] : []);
      rerender();
    }).catch(() => { PICS.set = {lucia: new Set(), jason: new Set()}; });
  }
  const SAFE_ID = /^[A-Za-z0-9_.-]{1,80}$/;
  function lookPic(who, id) {
    loadPics();
    if (PICS.set?.[who]?.has(id) && SAFE_ID.test(id)) return `<div class="acpic cs-pic" style="background-image:url('art/people/${who}/${esc(id)}.webp')" role="img" aria-label="Picture of this look"></div>`;
    return `<div class="acpic none cs-pic">${PICS.set ? 'No picture yet' : ''}</div>`;
  }
  // COVERAGE (1.6.11, from Save Garage 1.65.0 cachecover/parttoggle): a part whose drawing data the save can't be given
  // whole may load the game's default on the character instead (p.coverage {full, parts: {face|hair|body: full|partial|
  // none}}). Nothing is unticked for the player: the card and the part boxes only say so.
  const COV_WORD = {none: 'loads the game’s default', partial: 'may load the game’s default'};
  const covParts = p => Object.entries(p?.coverage?.parts || {}).filter(([, v]) => v === 'none' || v === 'partial');
  const covLine = p => { const c = covParts(p); return !c.length ? '' : `<p class="small" style="margin:2px 0 6px;color:var(--yellow-core)">⚠ ${esc(c.map(([g, v]) => `${g === 'face' ? 'Face' : g === 'hair' ? 'Hair' : 'Body'} ${COV_WORD[v]}`).join(' · '))}</p>`; };
  P.covLine = covLine;
  function lookCard(R, who, p, pick) {
    const on = pick?.preset === p.id, tone = TONE[who];
    const tag = p.custom ? badge('added by you, this session', 'cyan') : p.confirmed ? badge('reported working on PS5 and Xbox', 'green') : p.featured ? badge('players use it · mixed reports', 'yellow') : p.src === 'community' ? badge('from a community save, not tested', 'orange') : badge('not tested yet', 'orange');
    return `<div class="card cs-look${on ? ' on' : ''}">${lookPic(who, p.id)}<div class="row" style="justify-content:space-between;align-items:baseline"><b class="neon ${tone} soft" style="font-size:18px">${esc(p.name)}</b>${tag}</div>
      ${p.about || p.note || FEATURED_NOTE[p.id] ? `<p class="muted small" style="margin:4px 0 0">${esc(p.about || p.note || FEATURED_NOTE[p.id])}</p>` : ''}
      <p class="muted small" style="margin:4px 0 8px">Changes: ${esc(partsOf(p).map(g => partName(p, g).replace(' (the outfit she wears)', '')).join(', '))}${p.faceOnly ? ' · face only of its own' : ''}</p>
      ${covLine(p)}${on ? `<button class="btn small danger" data-act="cs-undo" data-who="${who}">Undo</button>` : `<button class="btn small ${p.confirmed ? 'go' : ''}" data-act="cs-pick" data-who="${who}" data-id="${esc(p.id)}">Use this look</button>`}</div>`;
  }
  function viewCharSwap() {
    const s = P.slot(), f = s.file, I = LOOKS(f), who = CS.who, tone = TONE[who];
    const lead = 'Put another character’s face, hair and body on Lucia or Jason. You still play their story with their voice and missions: only the look changes.';
    if (I === undefined) return `<div class="page">${head('Character swap', 'pink', lead)}${loading('the characters’ looks')}</div>`;
    if (!I) return `<div class="page">${head('Character swap', 'pink', lead)}${problem('items', f)}</div>`;
    const R = I.charLooks;
    P.csMerge?.(R);                                   // 1.6.11: characters added from a Kerosene line (more5.js) first
    if (!R?.characters) return `<div class="page">${head('Character swap', 'pink', lead)}<div class="note red">The characters’ looks in this save can’t be read, so the swap isn’t offered for it.</div></div>`;
    const c0 = R.characters[who] || {}, now = nowOf(s, who), nowId = now?.now || c0.now, pick = clx(f)[who];
    const all = keptAll(), kept = all?.[keptKey(f, who)] || null;
    if (c0.now === 'own' && (!now || now.now === 'own')) keep(s, who, c0.own);
    // ---- what's on now and what's staged
    let staged = '';
    if (pick && (pick.preset || pick.restore)) {
      const p = pick.preset && (R.presets?.[who] || []).concat(CS.genList?.[who] || []).find(x => x.id === pick.preset);
      const parts = p ? partsOf(p) : [];
      staged = `<div class="card tube ${tone}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Ready to save for ${WHO[who]}</h3><button class="btn small danger" data-act="cs-undo" data-who="${who}">Undo</button></div>
        <p style="margin:8px 0">${pick.restore ? `${WHO[who]}’s own look goes back${pick.restore.anyway ? ' (anyway: face, hair and body from the kept copy)' : ''}.` : pick.preset === 'own' ? `The look the game gives ${WHO[who]} at the start goes back.` : `<b>${esc(lookName(R, who, pick.preset))}</b>’s look goes on ${WHO[who]}${pick.mix && mixWords(pick.mix).length ? `, with ${esc(mixWords(pick.mix).join(', '))}` : ''}.`}</p>
        ${p && pick.preset !== 'own' && parts.length > 1 ? `<div class="row">${parts.map(g => `<label class="check small"><input type="checkbox" data-act="cs-part" data-who="${who}" data-part="${g}" ${(pick.parts || parts).includes(g) ? 'checked' : ''}> ${esc(partName(p, g))}${COV_WORD[p.coverage?.parts?.[g]] ? ` <span title="${esc(COV_WORD[p.coverage.parts[g]])}" style="color:var(--yellow-core)">⚠ ${esc(COV_WORD[p.coverage.parts[g]])}</span>` : ''}</label>`).join('')}</div>` : ''}
        ${p && pieceOnly(p) && parts.includes('outfit') ? `<p class="muted small" style="margin:6px 0 0">${esc(p.pieces.note || '')}</p>` : ''}
        ${p && pick.preset !== 'own' && !pick.restore ? mixCard(R, who, pick, p) : ''}
        <p class="muted small" style="margin:8px 0 0">${P.isDirty?.(f) === false && savedPick(s, who, pick) ? `Saved in this save. To take it off again, press Undo and save again: the save is rebuilt from your download without it.` : `Saved with your other edits on <a href="#/save">Save &amp; download</a>.`}</p>
        ${pick.preset && pick.preset !== 'own' ? `<div class="note yellow" style="margin-top:10px">${loadSteps(s, 'After you send it back, to see the look')}</div>` : ''}</div>`;
    }
    // ---- the way back
    let back = '';
    if (c0.now && c0.now !== 'own' && !(pick?.preset || pick?.restore)) {
      const kb = kept ? checkKept(s, who, kept) : null;
      const game = `<button class="btn small" data-act="cs-own" data-who="${who}">Put back the look the game gives ${WHO[who]}</button>`;
      back = `<div class="card"><h3 style="margin-top:0">Put ${WHO[who]}’s own look back</h3>
        ${!kept ? `<p class="muted small">No copy of ${WHO[who]}’s own look was kept on this PC for this save, so the look the game gives ${who === 'lucia' ? 'her' : 'him'} at the start can go back instead. Or open a download from before the swap in <a href="#/mysaves">My saves</a>.</p><div class="row">${game}</div>`
          : kb === undefined ? '<p class="muted small"><span class="spin"></span> Checking the kept copy…</p>'
          : !kb || kb.match ? `<div class="row"><button class="btn go" data-act="cs-restore" data-who="${who}">Put ${WHO[who]}’s own look back</button>${game}</div><p class="muted small">Writes back the copy kept on this PC before the first swap, kit for kit.</p>`
          : `<div class="note yellow"><b>The kept copy doesn’t match this save any more.</b> The game rewrote the look when it saved after the swap. Ways back:</div>
            <div class="row" style="margin-top:8px">${kb.anyway ? `<button class="btn small go" data-act="cs-anyway" data-who="${who}">Put it back anyway</button>` : ''}${game}</div>
            <p class="muted small">${kb.anyway ? 'Anyway: the face, hair and body from the kept copy replace the look on now; clothes and what was bought since stay. ' : ''}Or open a download from before the swap in <a href="#/mysaves">My saves</a>.</p>`}</div>`;
    }
    // ---- the looks
    const list = (R.presets?.[who] || []).filter(p => p.id !== 'own');
    const conf = list.filter(PRIMARY), feat = list.filter(p => !PRIMARY(p) && p.featured), other = list.filter(p => !PRIMARY(p) && !p.featured);
    const G = CS.gen ? data('clgen', '*', '/api/charlooks/presets') : null;
    if (G) CS.genList = G;
    let gen = '';
    if (!CS.gen) gen = R.more?.[who] ? `<button class="btn small" data-act="cs-gen">Show ${nf.format(R.more[who])} more of the game’s people</button>` : '';
    else if (G === undefined) gen = loading('the game’s people');
    else if (G) {
      const qq = CS.q.trim().toLowerCase(), all2 = (G[who] || []).filter(p => !qq || `${p.name} ${p.model || ''}`.toLowerCase().includes(qq));
      gen = `<div class="row" style="margin:8px 0"><input type="search" id="cs-q" data-keep placeholder="Search ${nf.format((G[who] || []).length)} people" value="${esc(CS.q)}" style="flex:1"></div>
        <div class="acgrid cs-grid">${all2.slice(0, CS.n).map(p => { const on = pick?.preset === p.id;
          return `<div class="accard ${tone}${on ? ' on' : ''}">${lookPic(who, p.id)}<div class="acbody"><div class="nm">${esc(p.name)}</div>
            <div class="meta">Changes: ${esc(partsOf(p).map(g => g === 'outfit' && pieceOnly(p) ? p.pieces.label.split(',')[0] : g).join(', '))}${p.faceOnly ? ' · face only of its own' : ''}${covParts(p).length ? ` · <span style="color:var(--yellow-core)">⚠ ${esc(covParts(p).map(([g]) => g).join(', '))} may not show</span>` : ''}</div>
            <div class="acacts">${on ? `<button class="btn small danger" data-act="cs-undo" data-who="${who}">Undo</button>` : `<button class="btn small" data-act="cs-pick" data-who="${who}" data-id="${esc(p.id)}">Use this look</button>`}</div></div></div>`; }).join('') || '<p class="empty">Nobody matches.</p>'}</div>
        ${all2.length > CS.n ? `<div class="row" style="margin-top:12px"><button class="btn" data-act="cs-moregen">Show more (${nf.format(all2.length - CS.n)} left)</button></div>` : ''}`;
    }
    // ---- Advanced: the player model swap
    const MC = CS.mcOpen ? data('mmchar', f, '/api/mymods/char?file=' + q(f)) : null, mpick = X(f).mmChar?.model;
    let adv = '<button class="btn small" data-act="cs-mcopen">Show it</button>';
    if (CS.mcOpen) adv = MC === undefined ? loading('the player model') : !MC ? problem('mmchar', f) : `
      <p class="muted small">The save now loads in as <b>${esc(MC.modelName || MC.model)}</b>${mpick ? ` → <b style="color:var(--yellow-core)">${esc(modelName(MC, mpick))}</b>` : ''}.</p>
      <label class="check small"><input type="checkbox" data-act="cs-mcok" ${CS.mcOk ? 'checked' : ''}> I understand this can stop the save from loading, and I keep a backup</label>
      <div class="row" style="margin-top:8px"><select data-act="cs-model" ${CS.mcOk ? '' : 'disabled'}><option value="">Pick a model…</option>${(MC.models || []).map(m => `<option value="${m.id}" ${m.id === mpick ? 'selected' : ''}>${esc(m.name)}${m.id === MC.model ? ' (now)' : ''}</option>`).join('')}</select>
        <input type="text" id="cs-mctxt" data-keep placeholder="or any model name or hash" value="${esc(CS.mcTxt)}" ${CS.mcOk ? '' : 'disabled'}><button class="btn small" data-act="cs-mcuse" ${CS.mcOk ? '' : 'disabled'}>Use it</button>
        ${mpick ? '<button class="btn small danger" data-act="cs-mcundo">Undo</button>' : ''}</div>`;
    const charTab = w => `<button class="tn-seg${w === who ? ' on' : ''}" data-act="cs-who" data-who="${w}">${WHO[w]}${clx(f)[w] ? ' •' : ''}</button>`;
    return `<div class="page">${head('Character swap', 'pink', lead)}
      <div class="note yellow"><b>Experimental.</b> Looks other than the four confirmed ones haven’t been shown working in the game yet: it may not show the look, or show it broken (no face, the wrong skin). Keep a backup of your save; the way back is on this page. Loaded in as plain Jason or Lucia? See the loading steps at the bottom: the game often needs the save loaded more than once.</div>
      <div class="row" style="margin:14px 0"><div class="tn-segs">${charTab('lucia')}${charTab('jason')}</div>
        <span class="muted small">${WHO[who]} now: <b>${esc(lookName(R, who, nowId || 'own'))}</b>${nowId && nowId !== 'own' ? ' (another character’s look)' : ''}</span></div>
      ${c0.problem ? `<div class="note red">${esc(errText({code: c0.problem}))}</div>` : ''}
      ${staged}${back}
      ${conf.length ? `<h2 class="neon ${tone} soft" style="margin:18px 0 8px">Confirmed looks</h2><p class="muted small" style="margin:0 0 10px">These copy community saves that players report working on PS5 and Xbox.</p><div class="grid three">${conf.map(p => lookCard(R, who, p, pick)).join('')}</div>` : ''}
      ${feat.length ? `<h2 class="neon ${tone} soft" style="margin:18px 0 8px">Popular with players</h2><p class="muted small" style="margin:0 0 10px">Looks players use on ${WHO[who]}. Not confirmed for everyone: follow the loading steps at the bottom of this page.</p><div class="grid three">${feat.map(p => lookCard(R, who, p, pick)).join('')}</div>` : ''}
      <h2 class="neon ${tone} soft" style="margin:18px 0 8px">More looks for ${WHO[who]}</h2><p class="muted small" style="margin:0 0 10px">${who === 'lucia' ? 'Women’s looks go on Lucia' : 'Men’s looks go on Jason'}: a look goes on the character’s own body frame. Nobody has shown these working yet.</p>
      <div class="grid three">${other.map(p => lookCard(R, who, p, pick)).join('')}</div>
      <div style="margin-top:12px">${gen}</div>
      ${(P.csExtras || []).map(fn => fn(s, I, who, tone)).join('')}
      ${bodySliders(s, R, who, c0, pick)}
      <div class="card tube ${tone}" style="margin-top:18px"><h3 style="margin-top:0">Loading in as plain ${WHO[who]}? Read this</h3>${loadSteps(s, 'After you send the save back')}</div>
      ${fold('cs-adv', `<b>Advanced: Player model swap</b> ${badge('risky', 'red')}`, `<div style="padding:10px 0">
        <p class="muted small">Changes the model the save loads in as. Nobody has shown this working: the game may ignore it, or refuse the save or crash. The confirmed looks above don’t need it.</p>${adv}</div>`)}
    </div>`;
  }
  // =================================================================== BODY SLIDERS (1.4.2, Tanner: "the option sliders to
  // resize body parts. Like muscle, butt, boobs, fat. With a 3d model view"). The game's own body controls (engine
  // charlooks.py BODY SLIDERS, bodysliders.json: 35 controls, one kit per amount; tested on PS5 by community testers,
  // not on an Xbox): the edit is charLooks[who].shape {layer: kit, or '' to take it out of the save}, alone or with a
  // look (not with a put-back). The 3D figure is Save Garage's ui/body3d.js: a stylized three.js figure scaled from the
  // amounts, a rough guide and not the game's body. It loads only when opened, and stays on the page between redraws
  // (a MutationObserver puts its canvas back in the new placeholder).
  const BS = {open: {}, view: null, host: null, who: '', failed: '', loading: false, show: false};
  const amt = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10).toFixed(1);
  const GROUP_OF = n => n.split(': ')[0];
  function sliderNow(c0, pick, x) {                 // [index into opts or -1, 'staged' | 'save' | '']
    const sh = pick?.shape || {}, has = c0.shape || {};
    if (x.id in sh) return [x.opts.findIndex(o => o[1] === sh[x.id]), 'staged'];
    const i = x.opts.findIndex(o => o[1] === has[x.id]);
    return [i, i >= 0 ? 'save' : ''];
  }
  function bodySliders(s, R, who, c0, pick) {
    const SL = (R.sliders || []).filter(x => x?.id && Array.isArray(x.opts) && x.opts.length);
    if (!SL.length || c0.problem) return '';
    const sh = pick?.shape || {}, n = Object.keys(sh).length, inSave = Object.keys(c0.shape || {}).length, off = !!pick?.restore;
    let grp = '';
    const rows = SL.map(x => {
      const [i, st] = sliderNow(c0, pick, x), zero = Math.max(0, x.opts.findIndex(o => o[0] === 0));
      const [g, part] = x.name.split(': '), headRow = g !== grp ? `<div class="bs-g">${esc(g === 'Other' ? 'Other (the game doesn’t name these)' : g)}</div>` : '';
      grp = g;
      const val = i >= 0 ? amt(x.opts[i][0]) : st === 'staged' ? 'out' : '·';
      return `${headRow}<div class="bs-row${st === 'staged' ? ' on' : ''}"><label for="bs-${who}-${x.id}">${esc(/^control /.test(part || '') ? 'Control ' + part.slice(8) : part || g)}</label>
        <input type="range" id="bs-${who}-${x.id}" min="0" max="${x.opts.length - 1}" step="1" value="${i >= 0 ? i : zero}" data-act="bs-sl" data-who="${who}" data-layer="${x.id}" ${off ? 'disabled' : ''}>
        <output class="bs-v">${esc(val)}</output><span class="muted small bs-n">${st === 'save' ? 'in the save' : st === 'staged' ? 'changed' : ''}</span>
        <button class="btn small bs-x" data-act="bs-x" data-who="${who}" data-layer="${x.id}" title="${st === 'staged' ? 'Undo this slider' : 'Take this out of the save'}" ${off || !(st || i >= 0) ? 'disabled' : ''}>×</button></div>`;
    }).join('');
    return `<h2 class="neon ${TONE[who]} soft" style="margin:26px 0 8px">Body sliders for ${WHO[who]} ${badge('experimental', 'yellow')}</h2>
      <p class="muted small" style="margin:0 0 10px">The game’s own body controls: ${who === 'lucia' ? 'chest, butt, hips, ' : ''}weight from −1.0 to +1.0 and muscle from 0 to 1.0 for each part of the body. They add to the body ${WHO[who]} has, ${who === 'lucia' ? 'her' : 'his'} own or a look’s. A slider you don’t touch leaves that part as it is. Tested on a PS5 by community testers, not on an Xbox yet.</p>
      ${off ? `<div class="note yellow">${WHO[who]}’s own look is going back, which takes the sliders out. Save that first, then set sliders again.</div>` : ''}
      <div class="row" style="margin-bottom:10px">${n ? `<span class="badge yellow">${n} slider${n === 1 ? '' : 's'} changed</span><button class="btn small" data-act="bs-clear" data-who="${who}">Undo all sliders</button>` : ''}
        ${inSave ? `<button class="btn small danger" data-act="bs-wipe" data-who="${who}" ${off ? 'disabled' : ''}>Take every slider out of the save</button>` : ''}</div>
      <div class="bs-wrap"><div class="card bs-list">${rows}</div>
        <div class="card bs-3d"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>${WHO[who]} in 3D</b><span class="badge orange">close, not exact</span></div>
          ${BS.show ? `<div class="bs-host" data-bs-host data-who="${who}"></div><p class="muted small bs-msg">${BS.failed ? esc(BS.failed) : ''}</p>
            <div class="row"><button class="btn small" data-act="bs-3d" data-do="left">⟲</button><button class="btn small" data-act="bs-3d" data-do="right">⟳</button><button class="btn small" data-act="bs-3d" data-do="in">+</button><button class="btn small" data-act="bs-3d" data-do="out">−</button><button class="btn small" data-act="bs-3d" data-do="reset">Reset</button><button class="btn small" data-act="bs-3d" data-do="spin">Turntable</button></div>`
            : `<button class="btn go" data-act="bs-show">Show ${WHO[who]} in 3D</button>`}
          <p class="muted small" style="margin-top:8px">The character from the game’s files (or the look’s own model when one is picked), shaped by the game’s own body controls as you slide. How the game mixes the controls isn’t known exactly, so it’s close, not exact. Drag to turn it. The real body shows in the game once you save and load.</p></div></div>
      <p class="muted small">Extreme values look extreme in the game, and clothes stretch with the body. To go back, take the sliders out or put the own look back.</p>`;
  }
  // the figure: the amounts the sliders show now (read from the page, so it follows a drag), named regions only
  function bsRegions(who) {
    const f = P.slot()?.file, R = f ? DATA['items|' + f]?.charLooks : null, out = {};
    for (const el of document.querySelectorAll(`input[data-act="bs-sl"][data-who="${who}"]`)) {
      const x = (R?.sliders || []).find(y => y.id === el.dataset.layer), o = x?.opts[+el.value];
      const st = x && sliderNow(R.characters?.[who] || {}, clx(f)[who], x);
      if (x && o && typeof o[0] === 'number' && (st[1] || el.dataset.moved)) out[x.name] = o[0];
    }
    return out;
  }
  // the look the figure shows: the staged look, else the one written, else the download's (own: the character)
  function bsLook(who) {
    const s = P.slot(), f = s?.file, R = f ? DATA['items|' + f]?.charLooks : null, pk = f ? clx(f)[who] : null;
    if (pk?.restore || pk?.preset === 'own') return 'own';
    if (pk?.preset) return pk.preset;
    return (s && nowOf(s, who)?.now) || R?.characters?.[who]?.now || 'own';
  }
  const bsMsg = t => { const m = document.querySelector('.bs-msg'); if (m && m.textContent !== t) m.textContent = t; };
  // 1.4.2 (Tanner: "the actual character that's selected instead of a doll"): the real model first (ple/realbody.js,
  // the game's body controls on the character's own bones); the doll (ui/body3d.js) only when the models can't load
  async function bsMount() {
    const ph = document.querySelector('[data-bs-host]');
    if (!ph) { if (BS.host && !document.contains(BS.host)) { BS.view?.dispose?.(); Object.assign(BS, {view: null, host: null, who: '', look: '', kind: ''}); } return; }
    const who = ph.dataset.who === 'jason' ? 'jason' : 'lucia', look = bsLook(who);
    if (!BS.host) { BS.host = document.createElement('div'); BS.host.className = 'bs-canvas'; }
    if (BS.host.parentNode !== ph) { ph.append(BS.host); BS.view?.resize?.(); }
    if (BS.view && BS.kind === 'real') {
      if (BS.who !== who || BS.look !== look) {
        BS.who = who; BS.look = look; bsMsg('Loading the model…');
        try { const r = await BS.view.show(who, look); bsMsg(look !== 'own' && !r.npc ? `No 3D model of this look yet: showing ${WHO[who]}.` : ''); }
        catch { bsMsg('The model couldn’t load. Check your internet connection.'); }
      }
      BS.view.shape(bsRegions(who)); return;
    }
    if (BS.view) { if (BS.who !== who) { BS.view.setFigure(who); BS.who = who; } BS.view.setRegions(bsRegions(who)); return; }
    if (BS.loading || BS.failed) return;
    BS.loading = true; bsMsg('Loading the model…');
    try {
      const mod = await import(new URL('ple/realbody.js', document.baseURI).href);
      const rb = await mod.create(BS.host, api);
      Object.assign(BS, {view: rb, kind: 'real', who, look});
      const r = await rb.show(who, look);
      await rb.shape(bsRegions(who));
      bsMsg(look !== 'own' && !r.npc ? `No 3D model of this look yet: showing ${WHO[who]}.` : '');
    } catch (e) {                                    // no models (offline, 3D off): the doll
      BS.view?.dispose?.(); BS.view = null; BS.host.innerHTML = '';
      try {
        const mod = await import(new URL('body3d.js', document.baseURI).href);   // ui/body3d.js (this file is in ui/ple/)
        BS.view = new mod.BodyPreview(BS.host, {quality: 'web'}); BS.kind = 'doll';
        BS.view.setFigure(who); BS.who = who; BS.view.setRegions(bsRegions(who));
        bsMsg('The character’s model couldn’t load (no internet?), so this is a stand-in figure.');
      } catch { BS.failed = 'The 3D view couldn’t start on this PC (WebGL isn’t available). The sliders work without it.'; rerender(); }
    }
    BS.loading = false;
  }
  new MutationObserver(() => { if (BS.show) bsMount(); }).observe(document.getElementById('view') || document.body, {childList: true, subtree: true});
  function bsSet(f, who, layer, kit) {              // kit: a kit, '' (take it out of the save) or null (undo the slider)
    const c = clx(f), pk = c[who] || {};
    if (pk.restore) return;
    const R = DATA['items|' + f]?.charLooks, c0 = R?.characters?.[who];
    if (c0?.now === 'own' && !Object.keys(c0.shape || {}).length) keep(P.slot(), who, c0.own);   // the own look kept first
    const shape = {...(pk.shape || {})};
    if (kit === null) delete shape[layer]; else shape[layer] = kit;
    const {shape: _old, ...rest} = pk;
    const next = Object.keys(shape).length ? {...rest, shape} : rest;
    stage(f, who, Object.keys(next).length ? next : null);
  }

  // GTA's joaat, for a typed model name (the engine takes the hash)
  function joaat(str) {
    let h = 0;
    for (const ch of str.toLowerCase()) { h = (h + ch.charCodeAt(0)) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
    h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0; h = (h + (h << 15)) >>> 0;
    return h.toString(16).padStart(8, '0');
  }
  const modelName = (MC, id) => (MC?.models || []).find(m => m.id === id)?.name || CS.mcNames?.[id] || id;
  const shapeOf = (f, who) => { const sh = clx(f)[who]?.shape; return sh && Object.keys(sh).length ? {shape: {...sh}} : {}; };
  // MIX LOOKS (1.4.19, Tanner: "use multiple characters features and mix it. so like if i want to use cal for body and
  // face but with kodaks hair and chain"). The picked look is the base (its ticked parts); other looks lend single kits
  // on top as Save Garage's custom kits (engine charlooks.ple_mix → each look's 'mix'; charlookshash writes them after
  // the look, in the same edit): head, hairstyle, hair color, brows, beard (Jason), skin tone, and pieces (Kodak's
  // chain). A body is a whole set of kits, so it only comes from the base. Kept on the pick as pick.mix = {part: {from,
  // name, kit}}, pieces: [{from, name, kit, slot, label}]}; EXTRA_BODY turns it into 'custom'.
  const MIX_PARTS = [['head', 'Head (face shape)'], ['hair', 'Hairstyle'], ['haircolour', 'Hair color'], ['brows', 'Brows'], ['beard', 'Beard'], ['skin', 'Skin tone']];
  const lookList = (R, who) => (R?.presets?.[who] || []).concat(CS.genList?.[who] || []);
  const mixCustom = m => [...MIX_PARTS.filter(([k]) => m?.[k]?.kit).map(([k]) => ({part: k, hash: m[k].kit})),
    ...(m?.pieces || []).map(x => ({part: 'piece', hash: x.kit, ...(x.slot ? {slot: x.slot} : {})}))];
  const mixWords = m => [...MIX_PARTS.filter(([k]) => m?.[k]).map(([k, l]) => `${l.toLowerCase()} from ${m[k].name}`), ...(m?.pieces || []).map(x => `${x.label.split(',')[0]}`)];
  function mixCard(R, who, pick, p) {
    const looks = lookList(R, who), parts = MIX_PARTS.filter(([k]) => k !== 'beard' || who === 'jason'), m = pick.mix || {};
    const seenKit = new Set(), pieces = looks.filter(x => x.mix?.pieces && x.id !== pick.preset)
      .map(x => ({...x, mix: {...x.mix, pieces: x.mix.pieces.filter(pc => !seenKit.has(pc[0]) && seenKit.add(pc[0]))}})).filter(x => x.mix.pieces.length);   // one box per piece
    if (!CS.mixOpen && !Object.keys(m).length) return `<div class="row" style="margin-top:10px"><button class="btn small" data-act="cs-mixopen" data-who="${who}">Mix in parts from other looks</button><span class="muted small">e.g. this look’s face and body with Kodak’s hair and chain</span></div>`;
    const opt = (k) => { const have = looks.filter(x => x.mix?.[k] && x.id !== pick.preset).sort((a, b) => a.name.localeCompare(b.name));
      return `<select data-act="cs-mix" data-who="${who}" data-part="${k}"><option value="">${esc(p?.name || 'This look')}’s own</option>${have.map(x => `<option value="${esc(x.id)}" ${m[k]?.from === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`; };
    const hairNote = m.hair && !(pick.parts || []).includes('hair') && partsOf(p || {}).includes('hair') ? `<p class="note yellow small" style="margin:8px 0 0">Tick <b>Hair</b> above too: it takes the barber’s hairstyle out of the save, so the game doesn’t draw your own style over ${esc(m.hair.name)}’s.</p>` : '';
    return `<div class="card" style="margin-top:10px"><h4 style="margin:0 0 4px">Mix in parts from other looks</h4>
      <p class="muted small" style="margin:0 0 8px">${esc(p?.name || 'This look')} is the base. Each part picked here comes from another look and goes on top. The body (build, hands, feet) always comes from the base look. A part left on “own” is the base look’s (or ${WHO[who]}’s own when that part isn’t ticked above). ${CS.genList ? '' : 'Loading the game’s other people too…'}</p>
      <div class="cs-mix">${parts.map(([k, l]) => `<label class="small">${esc(l)}${opt(k)}</label>`).join('')}</div>
      ${pieces.length ? `<div class="row" style="margin-top:8px">${pieces.map(x => x.mix.pieces.map(pc => `<label class="check small"><input type="checkbox" data-act="cs-mixpiece" data-who="${who}" data-from="${esc(x.id)}" data-kit="${pc[0]}" ${(m.pieces || []).some(y => y.kit === pc[0]) ? 'checked' : ''}> ${esc(pc[2] ? pc[2].split(',')[0] : x.name + '’s piece')}</label>`).join('')).join('')}</div>` : ''}
      ${hairNote}
      <p class="muted small" style="margin:8px 0 0">Mixed parts are experimental, like every look here: they’re the game’s own kits from those looks, but a mix of two people hasn’t been tested on a PS5 yet.</p></div>`;
  }
  function stage(f, who, v) { const c = clx(f); if (v) c[who] = v; else delete c[who]; prune(X(f)); save(); }

  // =================================================================== MY SAVES
  const MS = {sub: {}, busy: null};
  async function msLoad() {
    MS.lib = await api('/api/local-library').catch(() => ({files: []}));
    MS.hist = P.ST?.console ? await api('/api/local-history').catch(() => null) : null;
    MS.off = P.ST?.console ? null : await api('/api/offline-backups').catch(() => null);
    MS.at = Date.now(); rerender();
  }
  const dt = d => { const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(d || ''); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'}) : d; };
  const when = t => t ? new Date(t * 1000).toLocaleString('en-US', {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'}) : '';
  function viewMySaves() {
    if (!MS.at || Date.now() - MS.at > 30000) { if (!MS.loading) { MS.loading = true; msLoad().finally(() => { MS.loading = false; }); } }
    const busy = P.jobRunning() || !!MS.busy;
    const lead = 'Every download and every save edited on this PC. Open one again, show where it’s kept, or delete it from this PC.';
    if (!MS.at) return `<div class="page">${head('My saves', 'purple', lead)}${loading('your saves')}</div>`;
    const del = (kind, id, label) => `<button class="btn small danger" data-act="ms-del" data-kind="${kind}" data-id="${esc(id)}" data-label="${esc(label)}" ${busy ? 'disabled' : ''}>${MS.busy === kind + ':' + id ? '<span class="spin"></span>' : 'Delete'}</button>`;
    const lib = MS.lib?.files || [];
    const edited = lib.length ? `<ul class="list">${lib.map(f => `<li><div class="grow"><div class="t">${esc(f.note || f.name)}${f.note ? ` <span class="muted small">${esc(f.name)}</span>` : ''}</div>
        <div class="s">Edited ${esc(when(f.modified))}${f.platform ? ' · from ' + esc(f.platform.toUpperCase() === 'PS5' ? 'a PS5' : f.platform) : ''}${f.encrypted ? ' · encrypted copy kept' : ''}</div></div>
        <button class="btn small" data-act="reopen" data-id="${esc(f.id)}" ${busy ? 'disabled' : ''}>Open</button>${del('edited', f.id, f.note || f.name)}</li>`).join('')}</ul>` : '<p class="empty">No saves edited on their own on this PC.</p>';
    const H = MS.hist, c = P.ST?.console;
    const dlRow = (id, sent, notDec, other) => {
      const date = id.includes('/') ? id.split('/')[1] : id, sub = MS.sub[id];
      return `<li style="flex-wrap:wrap"><div class="grow"><div class="t">Download from ${esc(dt(date))}</div><div class="s">${sent ? 'Sent back to the PS5 before' : 'Not sent back yet'}${notDec ? ' · not decrypted' : ''}${other ? ' · another PS5, or before pairing' : ''}</div></div>
        ${other ? `<button class="btn small" data-act="ms-slots" data-id="${esc(id)}" ${busy ? 'disabled' : ''}>Show saves</button>` : `<button class="btn small" data-act="history" data-id="${esc(id)}" ${busy || notDec ? 'disabled' : ''}>Open</button>`}
        <button class="btn small" data-act="ms-folder" data-id="${esc(id)}">Show the folder</button>${del('download', id, 'the download from ' + dt(date))}
        ${sub ? `<div style="flex-basis:100%" class="row">${Object.entries(sub.slots || {}).map(([n, t]) => `<button class="btn small cyan" data-act="backup-open" data-id="${esc(id)}" data-name="${esc(n)}" ${busy ? 'disabled' : ''}>${esc(t || n)}</button>`).join('') || '<span class="empty">No readable saves.</span>'}</div>` : ''}</li>`;
    };
    const mine = c && H ? (H.sessions || []).map(id => dlRow(id, (H.sent || []).includes(id), (H.notDecrypted || []).includes(id), false)) : [];
    const others = c && H ? (H.elsewhere || []).map(id => dlRow(id, (H.elsewhereSent || []).includes(id), (H.elsewhereNotDecrypted || []).includes(id), true))
      : (MS.off?.backups || []).map(id => dlRow(id, (MS.off.sentIds || MS.off.sent || []).includes(id), (MS.off.notDecrypted || []).includes(id), true));
    return `<div class="page">${head('My saves', 'purple', lead)}
      <div class="row" style="margin-bottom:12px"><button class="btn small" data-act="ms-reload" ${busy ? 'disabled' : ''}>Look again</button><button class="btn small" data-act="ms-folder" data-id="">Show the folder they’re kept in</button></div>
      <div class="card tube purple"><h2 class="neon purple soft" style="margin-top:0">${c ? 'Downloads from your PS5' : 'Downloads'}</h2>
        ${c ? (mine.length ? `<ul class="list">${mine.join('')}</ul>` : '<p class="empty">No downloads from this PS5 yet.</p>') : ''}
        ${others.length ? `${c ? '<h3>From another PS5, or before pairing</h3>' : ''}<ul class="list">${others.join('')}</ul>` : c ? '' : '<p class="empty">No downloads on this PC yet.</p>'}</div>
      <div class="card tube pink" style="margin-top:16px"><h2 class="neon pink soft" style="margin-top:0">Edited on this PC</h2>${edited}</div>
      <p class="muted small" style="margin-top:12px">Deleting removes it from this PC only. A save on your PS5 is never touched here: to take a save off your PS5, open its download and use <b>Delete a save from your PS5</b> on <a href="#/save">Save &amp; download</a>.</p></div>`;
  }

  VIEWS.charswap = () => P.hasSave() ? viewCharSwap() : `<div class="page">${head('Character swap', 'pink')}<p class="lead">Open a save first, on <a href="#/home">Home</a>.</p></div>`;
  VIEWS.mysaves = viewMySaves;

  // ---- the edit, what it counts, the lines on Save & download
  EXTRA_BODY.push(x => {
    const out = {}, c = x.charLooks;
    if (c && (c.lucia || c.jason)) {
      out.charLooks = {experimental: true, ...JSON.parse(JSON.stringify(c))};
      for (const w of ['lucia', 'jason']) { const v = out.charLooks[w]; if (!v || !('mix' in v)) continue;
        const cu = v.preset && v.preset !== 'own' && !v.restore ? mixCustom(v.mix) : []; delete v.mix;
        if (cu.length) v.custom = cu; }
    }
    if (x.mmChar?.model) out.mmChar = {experimental: true, model: x.mmChar.model};
    return out;
  });
  EXTRA_COUNT.push(x => Object.keys(x.charLooks || {}).length + (x.mmChar?.model ? 1 : 0));
  EXTRA_LINES.push(x => {
    const out = [], f = P.slot()?.file, R = f ? DATA['items|' + f]?.charLooks : null;
    for (const [w, v] of Object.entries(x.charLooks || {})) {
      if (v.restore) out.push(`${WHO[w]}: own look put back${v.restore.anyway ? ' (anyway)' : ''} (experimental)`);
      else if (v.preset === 'own') out.push(`${WHO[w]}: the look the game gives put back (experimental)`);
      else if (v.preset) { const lp = R && (R.presets?.[w] || []).concat(CS.genList?.[w] || []).find(x => x.id === v.preset);
        out.push(`${WHO[w]}: ${R ? lookName(R, w, v.preset) : v.preset}’s look (${(v.parts || []).map(g => g === 'outfit' && pieceOnly(lp) ? lp.pieces.label.split(',')[0] : g).join(', ')})${v.mix && mixWords(v.mix).length ? ` + ${mixWords(v.mix).join(', ')}` : ''} (experimental)`); }
      const n = Object.keys(v.shape || {}).length;
      if (n) out.push(`${WHO[w]}: ${n} body slider${n === 1 ? '' : 's'} ${Object.values(v.shape).every(k => k === '') ? 'taken out' : 'changed'} (experimental)`);
    }
    if (x.mmChar?.model) out.push(`Player model swap → ${modelName(f ? DATA['mmchar|' + f] : null, x.mmChar.model)} (risky)`);
    return out;
  });

  CLICKS.push(async (a, b) => {
    const s = P.slot(), f = s?.file;
    switch (a) {
      case 'cs-who': CS.who = b.dataset.who === 'jason' ? 'jason' : 'lucia'; CS.q = ''; CS.n = 40; rerender(); return true;
      case 'cs-pick': {
        const R = DATA['items|' + f]?.charLooks, who = b.dataset.who, id = b.dataset.id;
        const p = (R?.presets?.[who] || []).concat(CS.genList?.[who] || []).find(x => x.id === id);
        if (!p) return true;
        const c0 = R.characters?.[who];
        if (c0?.now === 'own') await keep(s, who, c0.own);           // the own look kept before the first swap
        stage(f, who, {preset: id, parts: firstParts(p), ...shapeOf(f, who)}); toast(`${p.name}’s look is ready for ${WHO[who]}. Save it on Save & download.`, 'green'); return true;
      }
      case 'cs-undo': { const sh = shapeOf(f, b.dataset.who); stage(f, b.dataset.who, sh.shape ? sh : null); return true; }
      case 'cs-own': stage(f, b.dataset.who, {preset: 'own', parts: ['face', 'hair', 'body'], ...shapeOf(f, b.dataset.who)}); return true;
      case 'cs-restore': case 'cs-anyway': {
        const who = b.dataset.who, kept = keptAll()?.[keptKey(f, who)];
        if (!kept) return true;
        if (a === 'cs-anyway' && await P.ask(`Put ${WHO[who]}’s own look back anyway?`, `<p class="muted">The face, hair and body from the kept copy replace the look on now. Clothes and what was bought since stay. Keep a backup of your save.</p>`, [['yes', 'Put it back anyway']]) !== 'yes') return true;
        if (shapeOf(f, who).shape) toast('Putting the own look back takes the body sliders out too: set them again after you save.', 'yellow', 7000);
        stage(f, who, {restore: {...restoreOf(kept), ...(a === 'cs-anyway' ? {anyway: true} : {})}}); return true;
      }
      case 'cs-gen': CS.gen = true; rerender(); return true;
      case 'cs-mixopen': CS.mixOpen = true; CS.gen = true; rerender(); return true;   // the game's other people load for the lists
      case 'cs-moregen': CS.n += 60; rerender(); return true;
      case 'cs-mcopen': CS.mcOpen = true; rerender(); return true;
      case 'cs-mcundo': delete X(f).mmChar; prune(X(f)); save(); return true;
      case 'cs-mcuse': {
        const t = CS.mcTxt.trim().replace(/^0x/i, '');
        if (!t) return true;
        const id = /^[0-9a-f]{8}$/i.test(t) ? t.toLowerCase() : joaat(t);
        (CS.mcNames ||= {})[id] = /^[0-9a-f]{8}$/i.test(t) ? t : `${t} (${id})`;
        X(f).mmChar = {model: id}; save(); return true;
      }
      // ---- Body sliders
      case 'bs-x': {
        const who = b.dataset.who, R = DATA['items|' + f]?.charLooks, staged = (clx(f)[who]?.shape || {})[b.dataset.layer] !== undefined;
        bsSet(f, who, b.dataset.layer, staged ? null : ''); return true;
      }
      case 'bs-clear': { const who = b.dataset.who, pk = clx(f)[who]; if (pk) { const {shape: _s, ...rest} = pk; stage(f, who, Object.keys(rest).length ? rest : null); } return true; }
      case 'bs-wipe': {
        const who = b.dataset.who, has = DATA['items|' + f]?.charLooks?.characters?.[who]?.shape || {};
        if (await P.ask(`Take every slider out of ${WHO[who]}’s body?`, '<p class="muted">Every body slider kit in the save comes out when you save, so the body is the look’s own again.</p>', [['yes', 'Take them out']]) !== 'yes') return true;
        const pk = clx(f)[who] || {}; stage(f, who, {...pk, shape: Object.fromEntries(Object.keys(has).map(l => [l, '']))}); return true;
      }
      case 'bs-show': BS.show = true; BS.failed = ''; rerender(); return true;
      case 'bs-3d': {
        const v = BS.view; if (!v) return true;
        const d = b.dataset.do;
        if (BS.kind === 'real') { if (d === 'left' || d === 'right') v.turn(d === 'left' ? -0.4 : 0.4); else if (d === 'in' || d === 'out') v.zoom(d === 'in' ? 0.85 : 1 / 0.85); else if (d === 'reset') v.reset(); else v.spin(); return true; }
        if (d === 'left' || d === 'right') v.rotate(d === 'left' ? -0.4 : 0.4); else if (d === 'in' || d === 'out') v.zoom(d === 'in' ? 0.85 : 1 / 0.85); else if (d === 'reset') v.reset(); else if (d === 'spin') v.setSpin(!v.spin);
        return true;
      }
      // ---- My saves
      case 'ms-reload': MS.at = 0; rerender(); return true;
      case 'ms-folder': api('/api/local-open-folder', {body: b.dataset.id ? {id: b.dataset.id} : {}}).catch(e => toast(errText(e), 'red')); return true;
      case 'ms-slots': {
        const id = b.dataset.id;
        if (MS.sub[id]) { delete MS.sub[id]; rerender(); return true; }
        try { MS.sub[id] = await api('/api/offline-backups?backup=' + encodeURIComponent(id)); } catch (e) { toast(errText(e), 'red'); }
        rerender(); return true;
      }
      case 'ms-del': {
        const {kind, id, label} = b.dataset;
        const open = kind === 'edited' ? P.ST?.localEdit : !P.ST?.localEdit && P.hasSave();
        if (await P.ask(`Delete ${label} from this PC?`, `<p class="muted">${kind === 'download' ? 'Its saves, the backups made from it and the copies recovered from it are deleted from this PC.' : 'The edited file and its backup are deleted from this PC.'} Your PS5 isn’t touched. This can’t be undone.</p>${open ? '<p class="muted">If it’s the save open now, it closes first.</p>' : ''}`, [['yes', 'Delete it']]) !== 'yes') return true;
        MS.busy = kind + ':' + id; rerender();
        try { await api('/api/local-delete', {body: {kind, id}}); toast('Deleted from this PC.', 'green'); await P.poll(); }
        catch (e) { toast(errText(e), 'red', 8000); }
        MS.busy = null; MS.at = 0; rerender(); return true;
      }
    }
    return false;
  });
  CHANGES.push(t => {
    const f = P.slot()?.file;
    switch (t.dataset?.act) {
      case 'cs-mix': case 'cs-mixpiece': {
        const who = t.dataset.who, c = clx(f)[who]; if (!c || !c.preset) return true;
        const R = DATA['items|' + f]?.charLooks, looks = lookList(R, who), m = c.mix ||= {};
        if (t.dataset.act === 'cs-mix') {
          const k = t.dataset.part, x = looks.find(y => y.id === t.value);
          if (!x?.mix?.[k]) delete m[k];
          else { m[k] = {from: x.id, name: x.name, kit: x.mix[k]};
            if (k === 'hair' && x.mix.haircolour && !m.haircolour) m.haircolour = {from: x.id, name: x.name, kit: x.mix.haircolour};   // their hair color with it
            if (k === 'hair' && partsOf(looks.find(y => y.id === c.preset) || {}).includes('hair') && c.parts && !c.parts.includes('hair')) {
              const all = partsOf(looks.find(y => y.id === c.preset)); c.parts = all.filter(g => g === 'hair' || c.parts.includes(g));
              toast('Hair is ticked on the base look too: it takes the barber’s hairstyle out, so the game draws the mixed one.', 'yellow', 7000); } }
        } else {
          const x = looks.find(y => y.id === t.dataset.from), pc = x?.mix?.pieces?.find(y => y[0] === t.dataset.kit);
          m.pieces = (m.pieces || []).filter(y => y.kit !== t.dataset.kit);
          if (t.checked && pc) m.pieces.push({from: x.id, name: x.name, kit: pc[0], slot: pc[1], label: pc[2] || x.name + '’s piece'});
          if (!m.pieces.length) delete m.pieces;
        }
        if (!Object.keys(m).length) delete c.mix;
        save(); rerender(); return true;
      }
      case 'cs-part': {
        const c = clx(f)[t.dataset.who]; if (!c) return true;
        const R = DATA['items|' + f]?.charLooks, p = (R?.presets?.[t.dataset.who] || []).concat(CS.genList?.[t.dataset.who] || []).find(x => x.id === c.preset);
        const all = p ? partsOf(p) : [], set = new Set(c.parts || all);
        if (t.checked) set.add(t.dataset.part); else set.delete(t.dataset.part);
        if (!set.size) { t.checked = true; toast('Keep at least one part.', 'yellow'); return true; }
        c.parts = all.filter(g => set.has(g)); save(); return true;
      }
      case 'cs-mcok': CS.mcOk = t.checked; rerender(); return true;
      case 'bs-sl': {                                 // a slider let go: its kit into the pick
        const R = DATA['items|' + f]?.charLooks, x = (R?.sliders || []).find(y => y.id === t.dataset.layer), o = x?.opts[+t.value];
        if (o) bsSet(f, t.dataset.who, x.id, o[1]);
        return true;
      }
      case 'cs-model': { if (!f) return true; if (t.value) X(f).mmChar = {model: t.value}; else delete X(f).mmChar; prune(X(f)); save(); return true; }
    }
    return false;
  });
  INPUTS.push(t => {
    if (t.id === 'cs-q') { CS.q = t.value; CS.n = 40; clearTimeout(CS.t); CS.t = setTimeout(rerender, 220); return true; }
    if (t.id === 'cs-mctxt') { CS.mcTxt = t.value; return true; }
    if (t.dataset?.act === 'bs-sl') {                // dragging: the number and the figure follow, nothing staged yet
      const f = P.slot()?.file, R = f ? DATA['items|' + f]?.charLooks : null, x = (R?.sliders || []).find(y => y.id === t.dataset.layer), o = x?.opts[+t.value];
      t.dataset.moved = '1';
      const out = t.parentElement?.querySelector('.bs-v'); if (out && o) out.textContent = amt(o[0]);
      if (BS.view && o) { if (BS.kind === 'real') BS.view.shape(bsRegions(t.dataset.who)); else BS.view.setRegions(bsRegions(t.dataset.who)); }
      return true;
    }
    return false;
  });
})();
