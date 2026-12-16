// Predatuh's Leoniduh Edituh: the community builds server (a Cloudflare Worker with one D1 database bound as DB).
// GNU GPL v3 with the additional terms in Save Garage's NOTICE; see LICENSE.
//
// Every copy of the app talks to this through its own engine (engine/community.py), never from the page itself.
// A player is known only by a random install id the app makes on first use (header X-PLE-Install, 32 hex). It is
// hashed with SALT before it is stored or compared, so the database never holds it. The admin (the app's owner) sends
// X-PLE-Admin with the ADMIN_KEY secret to take builds down, bring them back and pick the build of the week.
//
// Version 3 (Dec 12): MODS and the ADMIN PAGE's numbers.
// - The admin makes a mod key for a person (POST /admin/mods {name}); the key is shown once and only its hash (with
//   SALT) is kept. A mod sends it as X-PLE-Mod and can see reported and taken-down builds and take a build down or
//   bring it back (never delete it for good, make mods or see the numbers). Every take-down names who did it in the log.
//   A mod key, not a GarlicSaves username, because a username is only what the app sends: anyone could type one.
// - Usage numbers: the app says hello once a day (POST /hello, its install id only, which the user can turn off in the
//   app's Settings); a build made in My Builds is counted (POST /event). Days are in TZ (default America/Chicago).
//   Kept: per install hash its first and last day; per day the counts; an activity log (180 days). No IP addresses
//   (only the per-hour limits use a salted hash of one, as before), no names but the builds' own maker names.
//
// Endpoints (JSON in and out, except photos):
//   GET  /health                      {ok, version}
//   GET  /builds?sort=top|new|week|adds&model=&q=&offset=&limit=   (each with its share code)
//   GET  /builds/:id                  one build with its share code
//   GET  /builds/:id/photo            the first picture (image/jpeg or image/webp)
//   GET  /builds/:id/photo/:n         picture n (0 = the first), version 2
//   POST /builds                      {name, maker, model, modelLabel, tags, descr, code, photos: [base64, …up to 4]}
//                                     (photo: one base64 picture, as version 1 sent it, still works)
// The maker is the player's GarlicSaves username as the app sends it (the app signs in to GarlicSaves; this server
// can't check that sign-in, so it's a name, not a proof).
//   POST /builds/:id/rate             {score: 1..10}  (one rating per player, changeable)
//   POST /builds/:id/report           {reason}        (3 different players hide it until the admin looks)
//   POST /builds/:id/added            counts a player adding it to a garage (once per player)
//   POST /builds/:id/delete           the uploader or the admin
//   GET  /botw                        the build of the week
//   GET  /compat                      {models: {model: {kit: [works, doesnt]}}}
//   POST /compat                      {model, kit, works: true | false | null}
//   GET  /admin/reported              (admin) builds with reports
//   POST /admin/hide                  (admin) {id, hidden: 0 | 2}
//   POST /admin/botw                  (admin) {id}  this week's build of the week
//   GET  /mod/me                      {name, admin}  who the sent mod or admin key belongs to (403 not_mod)
//   POST /hello                       {}  the app was opened today (once a day per install)
//   POST /event                       {kind: 'build_created', model}  a build made in My Builds (the car's model only)
//   GET  /admin/discord-count        (admin) update the Discord "Build count" channel now (the Cron trigger does it every 10 min)
//   GET  /admin/stats?days=30         (admin) per day: users, new, created, uploaded, removed, reports; totals
//   GET  /admin/log?before=&kind=     (admin) the activity log, newest first, 100 at a time
//   GET  /admin/mods                  (admin) the mods
//   POST /admin/mods                  (admin) {name}  a new mod: answers its key, once
//   POST /admin/mods/remove           (admin) {id}  the key stops working
// GET /admin/reported and POST /admin/hide also take a mod key.
//
// Version 4 (Dec 15): LEONIDUH ONLINE, the phone website (web/ in the repo, on GitHub Pages). The website calls this
// server straight from the browser (CORS open: no cookies, keys only in headers). A phone is known by its own random
// id (header X-PLE-Web, 32 hex), hashed with SALT like an install id. A build made on the website gets a build code
// (PLE-XXXX-XXXX) anyone can open in the desktop app; a phone linked to a PC also drops each build in that PC's inbox.
//   POST /web/builds                  (phone) {label, tags, modelLabel, car}  -> {code, sent}  (sent: in the linked PC's inbox)
//   POST /web/builds/:code            (phone, the maker) the same, to update a build; it goes to the PC's inbox again
//   GET  /web/builds/:code            {build: {code, label, tags, modelLabel, car, created, updated}}
//   POST /link/new                    (PC) -> {code, expires}  a 6-letter code the phone types, good for 10 minutes
//   GET  /link/status                 (PC) -> {phones: [{id, name, created, last}]}
//   POST /link/unlink                 (PC {id}, or the phone itself {})
//   POST /link/claim                  (phone) {code, name}  -> {ok}  links this phone to the PC that made the code
//   GET  /link/me                     (phone) -> {linked, created}
//   GET  /inbox                       (PC) -> {items: [{id, at, build}]}  builds its phones sent, not yet taken
//   POST /inbox/ack                   (PC) {ids}  taken into My Builds

const VERSION = 5;
const MAX_PHOTO = 900 * 1024, MAX_PHOTOS = 4;
const LIMITS = {upload: [8, 20], rate: [200, 400], report: [30, 60], added: [200, 400], compat: [300, 600], del: [30, 60], hello: [30, 600], event: [60, 600],
  webbuild: [60, 200], link: [20, 60], claim: [15, 40]};

// version 4: the phone website calls from the browser. Open CORS is safe here: nothing uses cookies, and the admin and mod
// keys only ever travel in headers the app's engine sets.
const CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-PLE-Web, X-PLE-Install', 'Access-Control-Max-Age': '86400'};
const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {status,
  headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...CORS, ...extra}});
const fail = (status, error, detail) => json(detail ? {error, detail} : {error}, status);
const now = () => Math.floor(Date.now() / 1000);
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const HEX8 = /^[0-9a-f]{8}$/, ID = /^[0-9a-f]{10}$/, INSTALL = /^[0-9a-f]{32}$/, KIT = /^[a-z0-9_-]{1,24}$/, MODKEY = /^mod-[A-Za-z0-9]{32}$/, MODID = /^[0-9a-f]{8}$/;
const LOG_KINDS = ['new_user', 'build_created', 'upload', 'delete', 'report', 'auto_hidden', 'take_down', 'bring_back', 'botw', 'mod_added', 'mod_removed'];
// SGV1 (base64url) and SGV2 (base62, what the app's Save Garage 1.57+ engine writes) vehicle share codes
const CODE = /^SGV1-[A-Za-z0-9_-]{8,6000}$|^SGV2-[A-Za-z0-9]{8,6000}$/;

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
function sameKey(a, b) {                       // constant-time compare for the admin key
  if (typeof a !== 'string' || typeof b !== 'string' || !b) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
function isoWeek(t = Date.now()) {
  const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const w1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return `${d.getUTCFullYear()}-W${String(1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0')}`;
}
function b64bytes(s) {
  const bin = atob(String(s || '').replace(/^data:[^,]*,/, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function imageType(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

// ---- version 3: days, counts and the log
function dayOf(env, t = Date.now()) {          // YYYY-MM-DD in the server's time zone
  try { return new Intl.DateTimeFormat('en-CA', {timeZone: env.TZ || 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(t)); }
  catch { return new Date(t).toISOString().slice(0, 10); }
}
function dayBack(day, n) { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d) - n * 864e5).toISOString().slice(0, 10); }
const count = (env, day, kind, n = 1) => env.DB.prepare('INSERT INTO counts (day, kind, n) VALUES (?1, ?2, ?3) ON CONFLICT (day, kind) DO UPDATE SET n = n + ?3').bind(day, kind, n);
// who did it: 'admin', 'mod <name>' or a player's short tag (the first 6 of their install hash, the same tag every time)
const logRow = (env, kind, by, detail) => env.DB.prepare('INSERT INTO log (at, day, kind, by, detail) VALUES (?, ?, ?, ?, ?)').bind(Date.now(), dayOf(env), kind, String(by || '').slice(0, 40), clean(detail, 240));
const tag = who => who ? 'player ' + who.slice(0, 6) : 'someone';
async function markSeen(env, who) {             // a daily user (and a new one the first time)
  const t = now(), day = dayOf(env), was = await env.DB.prepare('SELECT 1 FROM users WHERE who = ?').bind(who).first();
  const out = [env.DB.prepare('INSERT INTO users (who, first, day, last) VALUES (?1, ?2, ?3, ?2) ON CONFLICT (who) DO UPDATE SET last = ?2').bind(who, t, day)];
  if (!was) out.push(count(env, day, 'new'), logRow(env, 'new_user', tag(who), 'first time the app was opened'));
  await env.DB.batch(out);
  const seen = await env.DB.prepare('INSERT OR IGNORE INTO seen (day, who) VALUES (?, ?)').bind(day, who).run();
  if (seen.meta?.changes) await count(env, day, 'users').run();
  return !was;
}
async function tidy(env) {                      // now and then: old per-day dedupe rows, old log rows, spent limits
  await env.DB.batch([env.DB.prepare('DELETE FROM seen WHERE day < ?').bind(dayBack(dayOf(env), 2)),
    env.DB.prepare('DELETE FROM log WHERE at < ?').bind(Date.now() - 180 * 864e5), env.DB.prepare('DELETE FROM limits WHERE reset < ?').bind(now())]);
}

async function limit(env, action, who, ipHash) {
  const [perPlayer, perIp] = LIMITS[action];
  for (const [key, max] of [[`${action}:${who}`, perPlayer], [`${action}:ip:${ipHash}`, perIp]]) {
    const t = now(), row = await env.DB.prepare('SELECT n, reset FROM limits WHERE key = ?').bind(key).first();
    if (!row || row.reset < t) await env.DB.prepare('INSERT OR REPLACE INTO limits (key, n, reset) VALUES (?, 1, ?)').bind(key, t + 3600).run();
    else if (row.n >= max) return false;
    else await env.DB.prepare('UPDATE limits SET n = n + 1 WHERE key = ?').bind(key).run();
  }
  return true;
}

function card(r, who) {
  return {id: r.id, name: r.name, maker: r.maker, model: r.model, modelLabel: r.model_label, tags: JSON.parse(r.tags || '[]'),
    descr: r.descr, created: r.created, adds: r.adds, n: r.rating_n, avg: r.rating_n ? Math.round(10 * r.rating_sum / r.rating_n) / 10 : null,
    photo: !!r.has_photo || (r.n_photos || 0) > 0, photos: (r.has_photo ? 1 : 0) + (r.n_photos || 0), mine: !!who && r.owner === who, myScore: r.my_score ?? null, hidden: r.hidden || 0, reports: r.reports || 0,
    bg: BACKGROUNDS.has(r.bg) ? r.bg : null};
}
// version 5 (1.4.0): the 3D view background the builder picked (the app's GARAGE_THEMES keys), in build_bg
const BACKGROUNDS = new Set(['room', 'shop', 'chop', 'neon', 'studio', 'parking', 'sunset', 'hall', 'plain']);
const COLS = 'b.id, b.name, b.maker, b.model, b.model_label, b.tags, b.descr, b.created, b.adds, b.rating_n, b.rating_sum, b.owner, b.hidden, b.reports, (b.photo IS NOT NULL) AS has_photo, (SELECT COUNT(*) FROM photos p WHERE p.build = b.id) AS n_photos, (SELECT g.bg FROM build_bg g WHERE g.build = b.id) AS bg';

async function botw(env, who) {
  const week = isoWeek(), pick = await env.DB.prepare('SELECT build FROM botw WHERE week = ?').bind(week).first();
  const q = `SELECT ${COLS}, b.code, r.score AS my_score FROM builds b LEFT JOIN ratings r ON r.build = b.id AND r.who = ?2 WHERE b.hidden = 0`;
  let row = pick ? await env.DB.prepare(`${q} AND b.id = ?1`).bind(pick.build, who || '').first() : null, how = 'picked';
  if (!row) { how = 'top new'; row = await env.DB.prepare(`${q} AND b.created > ?1 AND b.rating_n >= 3 ORDER BY (1.0 * b.rating_sum / b.rating_n) DESC, b.rating_n DESC LIMIT 1`).bind(now() - 14 * 86400, who || '').first(); }
  if (!row) { how = 'top rated'; row = await env.DB.prepare(`${q} AND b.rating_n >= 3 ORDER BY (1.0 * b.rating_sum / b.rating_n) DESC, b.rating_n DESC LIMIT 1`).bind('', who || '').first(); }
  return {week, how, build: row ? {...card(row, who), code: row.code} : null};
}

// ---- Discord: a locked voice channel at the top of the server named "🔧 Build count: 1,234" (builds made, all time).
// Runs from the Cron trigger (every 5 minutes; Discord allows 2 renames per 10 minutes, so that is the fastest). Needs the secret
// DISCORD_BOT_TOKEN (a bot in the server with Manage Channels). BUILD_COUNT_START (optional) is added to the count.
// DISCORD_GUILD_ID is optional: without it the bot's first
// server is used. The channel is made the first time if it isn't there.
async function discordCount(env) {
  const tok = env.DISCORD_BOT_TOKEN;
  if (!tok || !env.DB) return {skipped: 'no_token'};
  const api = (p, init = {}) => fetch('https://discord.com/api/v10' + p, {...init, headers: {Authorization: 'Bot ' + tok,
    'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (https://github.com/Predatuh/Predatuh-Leoniduh-Edituh, 1)'}});
  // BUILD_COUNT_START (optional plain variable): a number added on top, e.g. builds made before counting began.
  // Without it the count starts at 3284 (Tanner, Dec 15).
  const start = Math.max(0, parseInt(String(env.BUILD_COUNT_START ?? '3284').replace(/[^0-9]/g, ''), 10) || 0);
  // BUILD_COUNT_TIMES (optional plain variable): each counted build adds this many. Without it: 2 (Tanner, Dec 15).
  const times = Math.max(1, parseInt(String(env.BUILD_COUNT_TIMES ?? '2'), 10) || 1);
  const n = start + times * ((await env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM counts WHERE kind = 'created'").first())?.n || 0);
  const name = `🔧 Build count: ${Number(n).toLocaleString('en-US')}`;
  let guild = env.DISCORD_GUILD_ID;
  if (!guild) {
    const gs = await (await api('/users/@me/guilds')).json();
    if (!Array.isArray(gs) || !gs.length) return {error: 'bot_not_in_a_server'};
    guild = gs[0].id;
  }
  const chans = await (await api(`/guilds/${guild}/channels`)).json();
  if (!Array.isArray(chans)) return {error: 'cant_read_channels', detail: chans};
  const ch = chans.find(c => c.type === 2 && /build count/i.test(c.name));
  if (!ch) {
    // everyone sees it, nobody can join it (VIEW_CHANNEL allowed, CONNECT denied)
    const r = await api(`/guilds/${guild}/channels`, {method: 'POST', body: JSON.stringify({name, type: 2, position: 0,
      permission_overwrites: [{id: guild, type: 0, allow: '1024', deny: '1048576'}]})});
    return r.ok ? {created: name} : {error: 'cant_create', status: r.status, detail: await r.text()};
  }
  if (ch.name === name) return {same: name};
  const r = await api(`/channels/${ch.id}`, {method: 'PATCH', body: JSON.stringify({name})});
  return r.ok ? {renamed: name} : {error: r.status === 429 ? 'rate_limited' : 'cant_rename', status: r.status};
}

// ---- version 4: LEONIDUH ONLINE (the phone website): build codes, linking a phone to a PC, the PC's inbox
const WEBID = /^[0-9a-f]{32}$/, ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';     // no I, O, 0 or 1
const BCODE = /^[A-HJ-NP-Z2-9]{8}$/, LCODE = /^[A-HJ-NP-Z2-9]{6}$/;
const rcode = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ALPHA[x % 32]).join('');
// what people type: "ple-7k3x 9qf2", "7K3X9QF2", "K7Q 4MZ"; O and I read as 0 and 1 don't exist, so they're mistakes
const typed = (s, n) => { let t = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (t.length === n + 3 && t.startsWith('PLE')) t = t.slice(3); return t.length === n ? t : ''; };
const showCode = c => `PLE-${c.slice(0, 4)}-${c.slice(4)}`;
function webCar(c) {                           // the same shape the app's My Builds keep (engine/mybuilds.py from_parts)
  if (!c || typeof c !== 'object') return null;
  const plate = String(c.plate ?? '');
  if (!HEX8.test(c.model) || !HEX8.test(c.preset) || !Array.isArray(c.name) || c.name.length !== 2 || !c.name.every(x => HEX8.test(x))) return null;
  if (plate.length !== 8 || !/^[A-Z0-9 ]{8}$/.test(plate)) return null;
  if (!Array.isArray(c.words) || !c.words.length || c.words.length > 800 || !c.words.every(x => HEX8.test(x))) return null;
  return {model: c.model, preset: c.preset, name: [...c.name], plate, words: [...c.words], rows: []};
}
function webBuild(body) {
  const car = webCar(body.car);
  if (!car) return null;
  const tags = Array.isArray(body.tags) ? body.tags.slice(0, 8).map(t => clean(t, 24)).filter(Boolean) : [];
  return {label: clean(body.label, 60) || 'My build', tags, modelLabel: clean(body.modelLabel, 40), car};
}
const pcOfPhone = (env, web) => env.DB.prepare('SELECT pc FROM links WHERE web = ?').bind(web).first();
async function phone(env, m, path, body, who, web, ipHash) {
  let mm;
  // a build from the website: a new one, or the maker's own one again
  if (m === 'POST' && (path === '/web/builds' || (mm = path.match(/^\/web\/builds\/([^/]+)$/)))) {
    if (!web) return fail(400, 'no_web_id');
    const b = webBuild(body);
    if (!b) return fail(400, 'bad_build');
    const data = JSON.stringify(b);
    if (data.length > 64 * 1024) return fail(413, 'too_big');
    if (!await limit(env, 'webbuild', web, ipHash)) return fail(429, 'slow_down');
    const t = now();
    let code;
    if (mm) {
      code = typed(decodeURIComponent(mm[1]), 8);
      const row = code && await env.DB.prepare('SELECT owner FROM web_builds WHERE code = ?').bind(code).first();
      if (!row) return fail(404, 'not_found');
      if (row.owner !== web) return fail(403, 'not_yours');
      await env.DB.prepare('UPDATE web_builds SET model = ?, data = ?, updated = ? WHERE code = ?').bind(b.car.model, data, t, code).run();
    } else {
      for (let i = 0; i < 5 && !code; i++) {
        const c = rcode(8), r = await env.DB.prepare('INSERT OR IGNORE INTO web_builds (code, owner, model, data, created, updated) VALUES (?, ?, ?, ?, ?, ?)').bind(c, web, b.car.model, data, t, t).run();
        if (r.meta?.changes) code = c;
      }
      if (!code) return fail(500, 'no_code');
      await env.DB.batch([count(env, dayOf(env), 'created'), logRow(env, 'build_created', 'website', `a ${b.modelLabel || b.car.model} build`)]);
    }
    const link = await pcOfPhone(env, web);
    if (link) await env.DB.batch([env.DB.prepare('UPDATE inbox SET taken = 1 WHERE pc = ? AND code = ? AND taken = 0').bind(link.pc, code),
      env.DB.prepare('INSERT INTO inbox (pc, code, at) VALUES (?, ?, ?)').bind(link.pc, code, t),
      env.DB.prepare('UPDATE links SET last = ? WHERE web = ?').bind(t, web)]);
    return json({code: showCode(code), sent: !!link});
  }
  if (m === 'GET' && (mm = path.match(/^\/web\/builds\/([^/]+)$/))) {
    const code = typed(decodeURIComponent(mm[1]), 8);
    const row = code && await env.DB.prepare('SELECT code, data, created, updated FROM web_builds WHERE code = ?').bind(code).first();
    if (!row) return fail(404, 'not_found');
    return json({build: {code: showCode(row.code), ...JSON.parse(row.data), created: row.created, updated: row.updated}});
  }
  // linking: the PC makes a code, the phone types it
  if (m === 'POST' && path === '/link/new') {
    if (!who) return fail(400, 'no_install');
    if (!await limit(env, 'link', who, ipHash)) return fail(429, 'slow_down');
    const code = rcode(6), expires = now() + 600;
    await env.DB.batch([env.DB.prepare('DELETE FROM link_codes WHERE pc = ? OR expires < ?').bind(who, now()),
      env.DB.prepare('INSERT INTO link_codes (code, pc, expires) VALUES (?, ?, ?)').bind(code, who, expires)]);
    return json({code, expires});
  }
  if (m === 'POST' && path === '/link/claim') {
    if (!web) return fail(400, 'no_web_id');
    if (!await limit(env, 'claim', web, ipHash)) return fail(429, 'slow_down');
    const code = typed(body.code, 6);
    const row = code && await env.DB.prepare('SELECT pc, expires FROM link_codes WHERE code = ?').bind(code).first();
    if (!row) return fail(404, 'bad_link_code');
    if (row.expires < now()) return fail(410, 'link_code_expired');
    const t = now();
    await env.DB.batch([env.DB.prepare('INSERT OR REPLACE INTO links (web, pc, name, created, last) VALUES (?, ?, ?, ?, ?)').bind(web, row.pc, clean(body.name, 40) || 'Phone', t, t),
      env.DB.prepare('DELETE FROM link_codes WHERE code = ?').bind(code)]);
    return json({ok: true});
  }
  if (m === 'GET' && path === '/link/me') {
    if (!web) return fail(400, 'no_web_id');
    const r = await env.DB.prepare('SELECT created FROM links WHERE web = ?').bind(web).first();
    return json({linked: !!r, created: r?.created || null});
  }
  if (m === 'GET' && path === '/link/status') {
    if (!who) return fail(400, 'no_install');
    const r = await env.DB.prepare('SELECT web, name, created, last FROM links WHERE pc = ? ORDER BY created').bind(who).all();
    return json({phones: (r.results || []).map(x => ({id: x.web.slice(0, 12), name: x.name, created: x.created, last: x.last}))});
  }
  if (m === 'POST' && path === '/link/unlink') {
    if (web && !who) { await env.DB.prepare('DELETE FROM links WHERE web = ?').bind(web).run(); return json({ok: true}); }
    if (!who) return fail(400, 'no_install');
    const id = String(body.id || '');
    if (!/^[0-9a-f]{12}$/.test(id)) return fail(400, 'bad_request');
    await env.DB.prepare('DELETE FROM links WHERE pc = ? AND substr(web, 1, 12) = ?').bind(who, id).run();
    return json({ok: true});
  }
  // the PC's inbox: builds its phones sent
  if (m === 'GET' && path === '/inbox') {
    if (!who) return fail(400, 'no_install');
    const r = await env.DB.prepare('SELECT i.id, i.at, w.code, w.data, w.created, w.updated FROM inbox i JOIN web_builds w ON w.code = i.code WHERE i.pc = ? AND i.taken = 0 ORDER BY i.id LIMIT 20').bind(who).all();
    return json({items: (r.results || []).map(x => ({id: x.id, at: x.at, build: {code: showCode(x.code), ...JSON.parse(x.data), created: x.created, updated: x.updated}}))});
  }
  if (m === 'POST' && path === '/inbox/ack') {
    if (!who) return fail(400, 'no_install');
    const ids = (Array.isArray(body.ids) ? body.ids : []).filter(x => Number.isInteger(x) && x > 0).slice(0, 50);
    if (ids.length) await env.DB.batch(ids.map(id => env.DB.prepare('UPDATE inbox SET taken = 1 WHERE id = ? AND pc = ?').bind(id, who)));
    if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM inbox WHERE taken = 1 AND at < ?').bind(now() - 30 * 86400).run();
    return json({ok: true});
  }
  return fail(404, 'not_found');
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(discordCount(env).catch(() => null));
  },

  async fetch(req, env) {
    try {
      const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/', m = req.method;
      if (m === 'OPTIONS') return new Response(null, {status: 204, headers: CORS});
      if (m === 'GET' && path === '/health') return json({ok: true, version: VERSION});
      if (!env.DB) return fail(500, 'no_database');
      const install = req.headers.get('X-PLE-Install') || '';
      const who = INSTALL.test(install) ? await sha(`${env.SALT || 'ple'}:${install}`) : null;
      const webId = req.headers.get('X-PLE-Web') || '';
      const web = WEBID.test(webId) ? await sha(`${env.SALT || 'ple'}:web:${webId}`) : null;
      const ipHash = await sha(`${env.SALT || 'ple'}:ip:${req.headers.get('CF-Connecting-IP') || ''}`);
      const admin = sameKey(req.headers.get('X-PLE-Admin') || '', env.ADMIN_KEY || '');
      const modKey = req.headers.get('X-PLE-Mod') || '';
      const mod = !admin && MODKEY.test(modKey) ? await env.DB.prepare('SELECT id, name FROM mods WHERE key = ? AND gone = 0').bind(await sha(`${env.SALT || 'ple'}:mod:${modKey}`)).first() : null;
      if (mod) await env.DB.prepare('UPDATE mods SET last = ? WHERE id = ?').bind(now(), mod.id).run();
      const staff = admin || !!mod, by = admin ? 'admin' : mod ? `mod ${mod.name}` : null;
      let body = {};
      if (m === 'POST') {
        const len = +(req.headers.get('Content-Length') || 0);
        if (len > 5.5 * 1024 * 1024) return fail(413, 'too_big');
        try { body = await req.json(); } catch { return fail(400, 'bad_json'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_json');
        if (!who && !staff && !web) return fail(400, 'no_install');
      }
      let mm;
      if (/^\/(web|link|inbox)(\/|$)/.test(path)) return await phone(env, m, path, body, who, web, ipHash);
      if (m === 'POST' && !who && !staff) return fail(400, 'no_install');   // the phone website's id only opens the routes above

      // ---- version 3: who a key belongs to, hello, events
      if (m === 'GET' && path === '/mod/me') return staff ? json({name: admin ? 'admin' : mod.name, admin}) : fail(403, 'not_mod');
      if (m === 'POST' && path === '/hello') {
        if (!who) return fail(400, 'no_install');
        if (!await limit(env, 'hello', who, ipHash)) return fail(429, 'slow_down');
        const fresh = await markSeen(env, who);
        if (Math.random() < 0.05) await tidy(env);
        return json({ok: true, new: fresh, day: dayOf(env)});
      }
      if (m === 'POST' && path === '/event') {
        if (!who) return fail(400, 'no_install');
        if (body.kind !== 'build_created') return fail(400, 'bad_event');
        if (!await limit(env, 'event', who, ipHash)) return fail(429, 'slow_down');
        await markSeen(env, who);
        const model = clean(body.model, 40);
        await env.DB.batch([count(env, dayOf(env), 'created'), logRow(env, 'build_created', tag(who), model ? `a ${model} build` : 'a build')]);
        return json({ok: true});
      }

      // ---- list
      if (m === 'GET' && path === '/builds') {
        const sort = url.searchParams.get('sort') || 'top', model = url.searchParams.get('model') || '', q = clean(url.searchParams.get('q'), 40).toLowerCase();
        const lim = Math.min(48, Math.max(1, +url.searchParams.get('limit') || 24)), off = Math.max(0, +url.searchParams.get('offset') || 0);
        const where = ['(b.hidden = 0' + (who ? ' OR b.owner = ?1' : '') + (staff ? ' OR 1' : '') + ')'], args = [who || ''];
        if (HEX8.test(model)) { where.push(`b.model = ?${args.length + 1}`); args.push(model); }
        if (q) { where.push(`(lower(b.name) LIKE ?${args.length + 1} OR lower(b.maker) LIKE ?${args.length + 1} OR lower(b.model_label) LIKE ?${args.length + 1} OR lower(b.tags) LIKE ?${args.length + 1})`); args.push(`%${q.replace(/[%_]/g, '')}%`); }
        if (sort === 'week') { where.push(`b.created > ?${args.length + 1}`); args.push(now() - 7 * 86400); }
        const order = sort === 'new' ? 'b.created DESC' : sort === 'adds' ? 'b.adds DESC, b.created DESC'
          : '(CASE WHEN b.rating_n = 0 THEN 0 ELSE (1.0 * b.rating_sum + 6.0 * 2) / (b.rating_n + 2) END) DESC, b.rating_n DESC, b.created DESC';
        const sql = `SELECT ${COLS}, b.code, r.score AS my_score FROM builds b LEFT JOIN ratings r ON r.build = b.id AND r.who = ?1 WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${lim} OFFSET ${off}`;
        const rows = (await env.DB.prepare(sql).bind(...args).all()).results || [];
        const total = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM builds b WHERE ${where.join(' AND ')}`).bind(...args).first())?.n || 0;
        return json({builds: rows.map(r => ({...card(r, who), code: r.code})), total, offset: off});
      }
      if (m === 'GET' && (mm = path.match(/^\/builds\/([0-9a-f]{10})$/))) {
        const r = await env.DB.prepare(`SELECT ${COLS}, b.code, r.score AS my_score FROM builds b LEFT JOIN ratings r ON r.build = b.id AND r.who = ?2 WHERE b.id = ?1`).bind(mm[1], who || '').first();
        if (!r || (r.hidden && !staff && r.owner !== who)) return fail(404, 'not_found');
        return json({build: {...card(r, who), code: r.code}});
      }
      if (m === 'GET' && (mm = path.match(/^\/builds\/([0-9a-f]{10})\/photo(?:\/([0-3]))?$/))) {
        // a version 1 build keeps its one picture in builds.photo (picture 0); version 2 pictures are in photos, after it
        const b = await env.DB.prepare('SELECT photo, photo_type, hidden, owner FROM builds WHERE id = ?').bind(mm[1]).first();
        if (!b || (b.hidden && !staff && b.owner !== who)) return fail(404, 'not_found');
        let n = +(mm[2] || 0), pic = null;
        if (b.photo) { if (n === 0) pic = {data: b.photo, type: b.photo_type}; else n -= 1; }
        if (!pic) pic = await env.DB.prepare('SELECT data, type FROM photos WHERE build = ? ORDER BY n LIMIT 1 OFFSET ?').bind(mm[1], n).first();
        if (!pic || !pic.data) return fail(404, 'not_found');
        return new Response(new Uint8Array(pic.data), {headers: {'Content-Type': pic.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
          'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox"}});
      }
      if (m === 'GET' && path === '/botw') return json(await botw(env, who));
      if (m === 'GET' && path === '/compat') {
        const rows = (await env.DB.prepare('SELECT model, kit, SUM(works) AS yes, SUM(1 - works) AS no FROM compat GROUP BY model, kit').all()).results || [];
        const mine = who ? (await env.DB.prepare('SELECT model, kit, works FROM compat WHERE who = ?').bind(who).all()).results || [] : [];
        const models = {};
        for (const r of rows) (models[r.model] ||= {})[r.kit] = [r.yes || 0, r.no || 0];
        return json({models, mine: mine.map(r => [r.model, r.kit, !!r.works])});
      }

      // ---- upload
      if (m === 'POST' && path === '/builds') {
        if (!who) return fail(400, 'no_install');
        const name = clean(body.name, 40), maker = clean(body.maker, 32), model = String(body.model || ''), label = clean(body.modelLabel, 40);
        const code = String(body.code || '').trim(), descr = clean(body.descr, 600);
        const tags = Array.isArray(body.tags) ? body.tags.map(t => clean(t, 20)).filter(Boolean).slice(0, 6) : [];
        if (!name || !maker || !HEX8.test(model) || !label) return fail(400, 'missing', 'name, maker, model and modelLabel are needed');
        if (!CODE.test(code)) return fail(400, 'bad_code');
        const sent = Array.isArray(body.photos) ? body.photos.filter(Boolean) : body.photo ? [body.photo] : [];
        if (sent.length > MAX_PHOTOS) return fail(400, 'too_many_photos', `up to ${MAX_PHOTOS} pictures`);
        const photos = [];
        for (const p of sent) {
          let bytes;
          try { bytes = b64bytes(p); } catch { return fail(400, 'bad_photo'); }
          const type = imageType(bytes);
          if (!type || bytes.length > MAX_PHOTO) return fail(400, 'bad_photo', 'JPEG or WebP pictures up to 900 KB each');
          photos.push({bytes, type});
        }
        if (!await limit(env, 'upload', who, ipHash)) return fail(429, 'slow_down');
        const dup = await env.DB.prepare('SELECT id FROM builds WHERE owner = ? AND code = ? AND hidden < 2').bind(who, code).first();
        if (dup) return fail(409, 'already_shared', dup.id);
        const id = [...crypto.getRandomValues(new Uint8Array(5))].map(b => b.toString(16).padStart(2, '0')).join('');
        await env.DB.batch([
          env.DB.prepare('INSERT INTO builds (id, name, maker, model, model_label, tags, descr, code, photo, photo_type, owner, created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
            .bind(id, name, maker, model, label, JSON.stringify(tags), descr, code, null, null, who, now()),
          ...photos.map((p, i) => env.DB.prepare('INSERT INTO photos (build, n, data, type) VALUES (?, ?, ?, ?)').bind(id, i, p.bytes, p.type)),
          ...(BACKGROUNDS.has(body.bg) ? [env.DB.prepare('INSERT OR REPLACE INTO build_bg (build, bg) VALUES (?, ?)').bind(id, body.bg)] : []),
          count(env, dayOf(env), 'uploaded'),
          logRow(env, 'upload', maker, `${name} (${label}) · ${id}${photos.length ? ` · ${photos.length} photo${photos.length === 1 ? '' : 's'}` : ''}`)]);
        await markSeen(env, who);
        return json({id});
      }
      if (m === 'POST' && (mm = path.match(/^\/builds\/([0-9a-f]{10})\/(rate|report|added|delete)$/))) {
        const [, id, act] = mm, b = await env.DB.prepare('SELECT id, owner, hidden, name, maker, model_label FROM builds WHERE id = ?').bind(id).first();
        if (!b || (b.hidden === 2 && !staff)) return fail(404, 'not_found');
        if (act === 'delete') {
          if (!admin && b.owner !== who) return fail(403, 'not_yours');
          if (!admin && !await limit(env, 'del', who, ipHash)) return fail(429, 'slow_down');
          await env.DB.batch([...['builds WHERE id', 'ratings WHERE build', 'reports WHERE build', 'added WHERE build', 'photos WHERE build'].map(t => env.DB.prepare(`DELETE FROM ${t} = ?`).bind(id)),
            logRow(env, 'delete', admin ? 'admin' : `${b.maker} (their own)`, `${b.name} (${b.model_label}) · ${id}`)]);
          return json({ok: true});
        }
        if (!who) return fail(400, 'no_install');
        if (!await limit(env, act === 'rate' ? 'rate' : act, who, ipHash)) return fail(429, 'slow_down');
        if (act === 'rate') {
          const score = body.score === null ? null : Math.round(+body.score);
          if (score !== null && !(score >= 1 && score <= 10)) return fail(400, 'bad_score');
          if (b.owner === who) return fail(403, 'own_build');
          await env.DB.batch([
            score === null ? env.DB.prepare('DELETE FROM ratings WHERE build = ? AND who = ?').bind(id, who)
              : env.DB.prepare('INSERT INTO ratings (build, who, score, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (build, who) DO UPDATE SET score = ?3, at = ?4').bind(id, who, score, now()),
            env.DB.prepare('UPDATE builds SET rating_sum = (SELECT COALESCE(SUM(score), 0) FROM ratings WHERE build = ?1), rating_n = (SELECT COUNT(*) FROM ratings WHERE build = ?1) WHERE id = ?1').bind(id)]);
          const r = await env.DB.prepare('SELECT rating_sum, rating_n FROM builds WHERE id = ?').bind(id).first();
          return json({n: r.rating_n, avg: r.rating_n ? Math.round(10 * r.rating_sum / r.rating_n) / 10 : null, myScore: score});
        }
        if (act === 'report') {
          const reason = clean(body.reason, 200) || 'reported';
          const got = await env.DB.prepare('INSERT OR IGNORE INTO reports (build, who, reason, at) VALUES (?, ?, ?, ?)').bind(id, who, reason, now()).run();
          const res = await env.DB.batch([env.DB.prepare('UPDATE builds SET reports = (SELECT COUNT(*) FROM reports WHERE build = ?1) WHERE id = ?1').bind(id),
            env.DB.prepare('UPDATE builds SET hidden = 1 WHERE id = ? AND hidden = 0 AND reports >= 3').bind(id)]);
          if (got.meta?.changes) await env.DB.batch([count(env, dayOf(env), 'reports'), logRow(env, 'report', tag(who), `${b.name} (${b.model_label}) · ${id} · ${reason}`),
            ...(res[1]?.meta?.changes ? [logRow(env, 'auto_hidden', 'reports', `${b.name} (${b.model_label}) · ${id} · hidden after 3 reports`)] : [])]);
          return json({ok: true});
        }
        const ins = await env.DB.prepare('INSERT OR IGNORE INTO added (build, who, at) VALUES (?, ?, ?)').bind(id, who, now()).run();
        if (ins.meta?.changes) await env.DB.prepare('UPDATE builds SET adds = adds + 1 WHERE id = ?').bind(id).run();
        return json({ok: true});
      }
      if (m === 'POST' && path === '/compat') {
        const model = String(body.model || ''), kit = String(body.kit || '');
        if (!who || !HEX8.test(model) || !KIT.test(kit)) return fail(400, 'bad_vote');
        if (!await limit(env, 'compat', who, ipHash)) return fail(429, 'slow_down');
        if (body.works === null) await env.DB.prepare('DELETE FROM compat WHERE model = ? AND kit = ? AND who = ?').bind(model, kit, who).run();
        else await env.DB.prepare('INSERT INTO compat (model, kit, who, works, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (model, kit, who) DO UPDATE SET works = ?4, at = ?5')
          .bind(model, kit, who, body.works ? 1 : 0, now()).run();
        const r = await env.DB.prepare('SELECT SUM(works) AS yes, SUM(1 - works) AS no FROM compat WHERE model = ? AND kit = ?').bind(model, kit).first();
        return json({model, kit, votes: [r?.yes || 0, r?.no || 0]});
      }

      // ---- admin (and mods: reported builds, take down, bring back)
      if (path.startsWith('/admin/')) {
        const modOk = (m === 'GET' && path === '/admin/reported') || (m === 'POST' && path === '/admin/hide');
        if (!admin && !(mod && modOk)) return fail(403, mod ? 'not_admin' : MODKEY.test(modKey) ? 'not_mod' : 'not_admin');
        if (m === 'GET' && path === '/admin/reported') {
          const rows = (await env.DB.prepare(`SELECT ${COLS}, NULL AS my_score FROM builds b WHERE b.reports > 0 OR b.hidden > 0 ORDER BY b.reports DESC, b.created DESC LIMIT 100`).all()).results || [];
          const out = [];
          for (const r of rows) out.push({...card(r, null), reasons: ((await env.DB.prepare('SELECT reason FROM reports WHERE build = ? LIMIT 10').bind(r.id).all()).results || []).map(x => x.reason)});
          return json({builds: out});
        }
        if (m === 'POST' && path === '/admin/hide') {
          if (!ID.test(String(body.id || '')) || ![0, 2].includes(body.hidden)) return fail(400, 'bad_request');
          const b = await env.DB.prepare('SELECT name, model_label, maker, hidden FROM builds WHERE id = ?').bind(body.id).first();
          if (!b) return fail(404, 'not_found');
          const why = clean(body.reason, 120);
          await env.DB.batch([env.DB.prepare('UPDATE builds SET hidden = ? WHERE id = ?').bind(body.hidden, body.id),
            ...(body.hidden === 0 ? [env.DB.prepare('DELETE FROM reports WHERE build = ?').bind(body.id), env.DB.prepare('UPDATE builds SET reports = 0 WHERE id = ?').bind(body.id)] : []),
            ...(b.hidden !== body.hidden ? [logRow(env, body.hidden ? 'take_down' : 'bring_back', by, `${b.name} by ${b.maker} (${b.model_label}) · ${body.id}${why ? ` · ${why}` : ''}`),
              ...(body.hidden ? [count(env, dayOf(env), 'removed')] : []), ...(mod && body.hidden ? [env.DB.prepare('UPDATE mods SET removals = removals + 1 WHERE id = ?').bind(mod.id)] : [])] : [])]);
          return json({ok: true});
        }
        if (m === 'POST' && path === '/admin/botw') {
          if (!ID.test(String(body.id || ''))) return fail(400, 'bad_request');
          await env.DB.prepare('INSERT OR REPLACE INTO botw (week, build, at) VALUES (?, ?, ?)').bind(isoWeek(), body.id, now()).run();
          const b = await env.DB.prepare('SELECT name, model_label FROM builds WHERE id = ?').bind(body.id).first();
          await logRow(env, 'botw', 'admin', `${b ? `${b.name} (${b.model_label})` : body.id} · ${isoWeek()}`).run();
          return json(await botw(env, who));
        }
        if (m === 'GET' && path === '/admin/stats') {
          const n = Math.min(365, Math.max(1, +url.searchParams.get('days') || 30)), today = dayOf(env), from = dayBack(today, n - 1);
          const rows = (await env.DB.prepare('SELECT day, kind, n FROM counts WHERE day >= ? ORDER BY day').bind(from).all()).results || [];
          const by = {};
          for (const r of rows) (by[r.day] ||= {})[r.kind] = r.n;
          const days = [];
          for (let i = n - 1; i >= 0; i--) { const d = dayBack(today, i), c = by[d] || {};
            days.push({day: d, users: c.users || 0, new: c.new || 0, created: c.created || 0, uploaded: c.uploaded || 0, removed: c.removed || 0, reports: c.reports || 0}); }
          const one = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first())?.n || 0;
          const t = now(), all = (await env.DB.prepare('SELECT kind, SUM(n) AS n FROM counts GROUP BY kind').all()).results || [];
          const ever = Object.fromEntries(all.map(r => [r.kind, r.n]));
          return json({tz: env.TZ || 'America/Chicago', today, days, totals: {
            users: await one('SELECT COUNT(*) AS n FROM users'), active7: await one('SELECT COUNT(*) AS n FROM users WHERE last > ?', t - 7 * 86400),
            active30: await one('SELECT COUNT(*) AS n FROM users WHERE last > ?', t - 30 * 86400),
            builds: await one('SELECT COUNT(*) AS n FROM builds'), shown: await one('SELECT COUNT(*) AS n FROM builds WHERE hidden = 0'),
            reported: await one('SELECT COUNT(*) AS n FROM builds WHERE reports > 0 OR hidden = 1'),
            created: ever.created || 0, uploaded: ever.uploaded || 0, removed: ever.removed || 0,
            mods: await one('SELECT COUNT(*) AS n FROM mods WHERE gone = 0'), adds: await one('SELECT COALESCE(SUM(adds), 0) AS n FROM builds'),
            ratings: await one('SELECT COUNT(*) AS n FROM ratings')}});
        }
        if (m === 'GET' && path === '/admin/discord-count') return json(await discordCount(env));
        if (m === 'GET' && path === '/admin/log') {
          const before = +url.searchParams.get('before') || 9e15, kinds = (url.searchParams.get('kind') || '').split(',').filter(k => LOG_KINDS.includes(k));
          const lim = Math.min(500, Math.max(1, +url.searchParams.get('limit') || 100));
          const rows = (await env.DB.prepare(`SELECT at, day, kind, by, detail FROM log WHERE at < ?${kinds.length ? ` AND kind IN (${kinds.map(() => '?').join(',')})` : ''} ORDER BY at DESC, rowid DESC LIMIT ${lim + 1}`)
            .bind(before, ...kinds).all()).results || [];
          return json({rows: rows.slice(0, lim), more: rows.length > lim});
        }
        if (m === 'GET' && path === '/admin/mods')
          return json({mods: (await env.DB.prepare('SELECT id, name, added, last, removals, gone FROM mods ORDER BY gone, added DESC').all()).results || []});
        if (m === 'POST' && path === '/admin/mods') {
          const name = clean(body.name, 32);
          if (!name) return fail(400, 'missing', 'a name for the mod');
          const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
          const key = 'mod-' + [...crypto.getRandomValues(new Uint8Array(32))].map(b => abc[b % 62]).join('');
          const id = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
          await env.DB.batch([env.DB.prepare('INSERT INTO mods (id, key, name, added, last, removals, gone) VALUES (?, ?, ?, ?, 0, 0, 0)').bind(id, await sha(`${env.SALT || 'ple'}:mod:${key}`), name, now()),
            logRow(env, 'mod_added', 'admin', `${name} is a mod`)]);
          return json({key, mod: {id, name, added: now(), last: 0, removals: 0, gone: 0}});
        }
        if (m === 'POST' && path === '/admin/mods/remove') {
          const id = String(body.id || '');
          if (!MODID.test(id)) return fail(400, 'bad_request');
          const r = await env.DB.prepare('SELECT name FROM mods WHERE id = ? AND gone = 0').bind(id).first();
          if (!r) return fail(404, 'not_found');
          await env.DB.batch([env.DB.prepare('UPDATE mods SET gone = 1 WHERE id = ?').bind(id), logRow(env, 'mod_removed', 'admin', `${r.name} is no longer a mod`)]);
          return json({ok: true});
        }
      }
      return fail(404, 'not_found');
    } catch (e) {
      return fail(500, 'server_error', String(e && e.message || e).slice(0, 200));
    }
  }
};
