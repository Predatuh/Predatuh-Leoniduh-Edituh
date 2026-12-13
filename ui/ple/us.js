// Predatuh’s Leoniduh Edituh: American spelling on every page (tire, color, customize…), for the text people read.
// It changes only what is shown (text and the placeholder, title and aria-label of elements), never code, data or
// what is sent to the engine, so names the code or the save use (a "tyres" slot, a "catalogue") are untouched. It
// watches the page, so text drawn later (a new view, a dialog, a toast) is changed too.
'use strict';
(() => {
  const WORDS = {tyre: 'tire', tyres: 'tires', colour: 'color', colours: 'colors', coloured: 'colored', colourful: 'colorful',
    recolour: 'recolor', customise: 'customize', customised: 'customized', customises: 'customizes', customising: 'customizing',
    organise: 'organize', organised: 'organized', organising: 'organizing', recognise: 'recognize', recognised: 'recognized',
    recognises: 'recognizes', realise: 'realize', realised: 'realized', minimise: 'minimize', maximise: 'maximize',
    prioritise: 'prioritize', summarise: 'summarize', finalise: 'finalize', emphasise: 'emphasize', analyse: 'analyze',
    analysed: 'analyzed', centre: 'center', centred: 'centered', centres: 'centers', metre: 'meter', metres: 'meters',
    kilometre: 'kilometer', kilometres: 'kilometers', grey: 'gray', greyed: 'grayed', favourite: 'favorite',
    favourites: 'favorites', behaviour: 'behavior', behaviours: 'behaviors', catalogue: 'catalog', catalogues: 'catalogs',
    armour: 'armor', armoured: 'armored', licence: 'license', licences: 'licenses', cancelled: 'canceled', cancelling: 'canceling',
    travelling: 'traveling', labelled: 'labeled', labelling: 'labeling', modelled: 'modeled', defence: 'defense',
    offence: 'offense', neighbour: 'neighbor', neighbours: 'neighbors', honour: 'honor', flavour: 'flavor', programme: 'program',
    jewellery: 'jewelry', aluminium: 'aluminum', practise: 'practice', fulfil: 'fulfill', enrol: 'enroll', storey: 'story'};
  const RE = new RegExp(`\\b(${Object.keys(WORDS).join('|')})\\b`, 'gi');
  const fix = t => t.replace(RE, w => { const u = WORDS[w.toLowerCase()]; return w === w.toUpperCase() && w.length > 1 ? u.toUpperCase() : w[0] === w[0].toUpperCase() ? u[0].toUpperCase() + u.slice(1) : u; });
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function text(n) {
    const p = n.parentElement;
    if (!p || SKIP.has(p.nodeName) || p.isContentEditable) return;
    const v = n.nodeValue; if (!v || !RE.test(v)) { RE.lastIndex = 0; return; }
    RE.lastIndex = 0; const w = fix(v); if (w !== v) n.nodeValue = w;
  }
  function el(e) {
    for (const a of ATTRS) { const v = e.getAttribute?.(a); if (v) { const w = fix(v); if (w !== v) e.setAttribute(a, w); } }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
    el(root);
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? text(n) : el(n);
  }
  function start() {
    walk(document.body);
    document.title = fix(document.title);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') el(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    }).observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS});
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
