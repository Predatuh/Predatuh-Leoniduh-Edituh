// PHONE LAYOUT (Predatuh, Dec 14: the Android app). The ☰ bar and the slide-out menu for ple/mobile.css. On a wide
// window the bar is hidden by the stylesheet and none of this shows. In the Android app (window.SaveGarageAndroid)
// the page is also marked sg-android (ui/android-shell.js does the same for downloads).
(function () {
  'use strict';
  if (window.__pleMobile) return;
  window.__pleMobile = true;
  const root = document.documentElement;
  if (window.SaveGarageAndroid) root.classList.add('sg-android', 'ple-android');

  function setup() {
    const main = document.querySelector('.main'), side = document.getElementById('side');
    if (!main || !side || document.querySelector('.mbar')) return;
    const bar = document.createElement('div');
    bar.className = 'mbar';
    bar.innerHTML = '<button class="burger" type="button" aria-label="Menu" aria-controls="side" aria-expanded="false">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>'
      + '<a class="mtitle" href="#/home" aria-label="Home"><span class="s neon pink">Predatuh’s</span><span class="b neon cyan">LEONIDUH EDITUH</span></a>'
      + '<span class="beta-sign" title="Beta: still in testing">BETA</span>';
    main.insertBefore(bar, main.firstChild);
    const scrim = document.createElement('div');
    scrim.className = 'nav-scrim';
    document.body.appendChild(scrim);
    const burger = bar.querySelector('.burger');
    const set = open => {
      root.classList.toggle('nav-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    burger.addEventListener('click', () => set(!root.classList.contains('nav-open')));
    scrim.addEventListener('click', () => set(false));
    side.addEventListener('click', e => { if (e.target.closest && e.target.closest('a[href^="#/"]')) set(false); });
    window.addEventListener('hashchange', () => set(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    // a swipe from the left edge opens the menu, a swipe left closes it
    let sx = null, sy = 0;
    document.addEventListener('touchstart', e => {
      const t = e.touches[0];
      sx = (t.clientX < 24 || root.classList.contains('nav-open')) ? t.clientX : null; sy = t.clientY;
    }, {passive: true});
    document.addEventListener('touchend', e => {
      if (sx == null) return;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
      if (dy < 60 && dx > 70) set(true);
      else if (dy < 60 && dx < -70) set(false);
      sx = null;
    }, {passive: true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
