-- Predatuh's Leoniduh Edituh: the community builds database (Cloudflare D1). Run once:
--   npx wrangler d1 execute ple-community --remote --file community/schema.sql
-- (or paste it into the database's Console in the Cloudflare dashboard).

CREATE TABLE IF NOT EXISTS builds (
  id          TEXT PRIMARY KEY,            -- 10 hex characters
  name        TEXT NOT NULL,               -- the build's name
  maker       TEXT NOT NULL,               -- who made it: their GarlicSaves username, as the app sends it
  model       TEXT NOT NULL,               -- the vehicle model hash, 8 hex
  model_label TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]',  -- JSON list of short tags
  descr       TEXT NOT NULL DEFAULT '',    -- the maker's description of the build (up to 600 characters)
  code        TEXT NOT NULL,               -- the vehicle share code (SGV1-...)
  photo       BLOB,                        -- version 1's one picture (version 2 keeps pictures in photos)
  photo_type  TEXT,
  owner       TEXT NOT NULL,               -- hash of the uploader's install id (never the id itself)
  created     INTEGER NOT NULL,            -- unix seconds
  hidden      INTEGER NOT NULL DEFAULT 0,  -- 0 shown, 1 hidden by reports, 2 taken down by the admin
  reports     INTEGER NOT NULL DEFAULT 0,
  adds        INTEGER NOT NULL DEFAULT 0,  -- how many players added it to a garage
  rating_sum  INTEGER NOT NULL DEFAULT 0,
  rating_n    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS builds_created ON builds (hidden, created DESC);
CREATE INDEX IF NOT EXISTS builds_model ON builds (hidden, model);
CREATE INDEX IF NOT EXISTS builds_owner ON builds (owner);

-- version 2: up to 4 in-game pictures per build, JPEG or WebP re-encoded by the app (no camera data), 900 KB each
CREATE TABLE IF NOT EXISTS photos  (build TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, type TEXT NOT NULL, PRIMARY KEY (build, n));
CREATE TABLE IF NOT EXISTS ratings (build TEXT NOT NULL, who TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (build, who));
CREATE TABLE IF NOT EXISTS reports (build TEXT NOT NULL, who TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (build, who));
CREATE TABLE IF NOT EXISTS added   (build TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (build, who));
-- shared compatibility: "did this ride height / wheel kit work on my car" votes, one per player, kit and model
CREATE TABLE IF NOT EXISTS compat  (model TEXT NOT NULL, kit TEXT NOT NULL, who TEXT NOT NULL, works INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (model, kit, who));
-- build of the week picked by the admin (otherwise the best-rated new build is shown)
CREATE TABLE IF NOT EXISTS botw    (week TEXT PRIMARY KEY, build TEXT NOT NULL, at INTEGER NOT NULL);
-- per-hour limits
CREATE TABLE IF NOT EXISTS limits  (key TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL);

-- version 3 (Dec 12): mods, usage numbers and the activity log (see worker.js)
-- a mod: the hash of their key (never the key), a name the admin gave them, when, how many builds they took down
CREATE TABLE IF NOT EXISTS mods    (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, added INTEGER NOT NULL, last INTEGER NOT NULL DEFAULT 0, removals INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0);
-- each install that said hello (its hash): the first time (and its day) and the last time
CREATE TABLE IF NOT EXISTS users   (who TEXT PRIMARY KEY, first INTEGER NOT NULL, day TEXT NOT NULL, last INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS users_last ON users (last);
-- who was counted today (kept two days, only so nobody counts twice in a day)
CREATE TABLE IF NOT EXISTS seen    (day TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (day, who));
-- per day: users, new, created, uploaded, removed, reports
CREATE TABLE IF NOT EXISTS counts  (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind));
-- the activity log (kept 180 days): at in milliseconds
CREATE TABLE IF NOT EXISTS log     (at INTEGER NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, by TEXT NOT NULL, detail TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS log_at ON log (at DESC);

-- version 4 (Dec 15): LEONIDUH ONLINE, the phone website (see worker.js)
-- a build made on the website: its code (8 letters, shown PLE-XXXX-XXXX), the hash of the phone's id, the build as JSON
CREATE TABLE IF NOT EXISTS web_builds (code TEXT PRIMARY KEY, owner TEXT NOT NULL, model TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS web_builds_owner ON web_builds (owner);
-- a 6-letter code a PC made for linking a phone (10 minutes)
CREATE TABLE IF NOT EXISTS link_codes (code TEXT PRIMARY KEY, pc TEXT NOT NULL, expires INTEGER NOT NULL);
-- a phone (hash of its id) linked to a PC (hash of its install id); a phone has one PC, a PC can have several phones
CREATE TABLE IF NOT EXISTS links (web TEXT PRIMARY KEY, pc TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS links_pc ON links (pc);
-- builds a phone sent to its PC; taken once the app put them in My Builds
CREATE TABLE IF NOT EXISTS inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, pc TEXT NOT NULL, code TEXT NOT NULL, at INTEGER NOT NULL, taken INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS inbox_pc ON inbox (pc, taken);

-- version 5 (1.4.0): the 3D view background a build was posted with (Custom shop, Chop shop, Sunset lot…), one row a build
CREATE TABLE IF NOT EXISTS build_bg (
  build TEXT PRIMARY KEY,                  -- builds.id
  bg    TEXT NOT NULL                      -- the app's background key: room, shop, chop, neon, studio, parking, sunset, hall, plain
);
