# Community builds server: setup

The Community page (Add a car → Builds → Community) and the shared "did it work on your car" answers come from one small
server: a Cloudflare Worker (`worker.js`) with a D1 database (`schema.sql`). Cloudflare's free plan covers it
(100,000 requests a day; 5 GB of database). Players don't need an account. Each copy of the app sends a random id it made
for itself, and the server only keeps a hash of that id. Who made a build is the player's GarlicSaves username: the app
fills it in from its own GarlicSaves sign-in, so posting needs that sign-in (the server can't check it: it's a name,
not a proof).

**Version 2 (Dec 12):** a build has a description and up to 4 in-game photos (JPEG or WebP, 900 KB each, re-encoded by
the app), kept in the `photos` table; and it accepts the SGV2 share codes the app's 1.57+ engine writes (version 1 only
took SGV1, so every post from the new engine was refused). If your server ran version 1, paste the new `worker.js`,
deploy, and run `schema.sql` once more (it only adds the missing `photos` table).

**Version 3 (Dec 12): mods and the Admin page.** Mods: you make a key for a person on the app's Admin page, they paste
it in Settings → Community → Mod key, and they can remove builds from the Community page (and bring them back). Usage
numbers: once a day each copy of the app says hello with only its install id, and a build saved in My Builds is counted
by its car model; players can turn this off in Settings. The Admin page shows daily, new and active users, builds made
and posted, removals, a chart per day and an activity log (kept 180 days, downloadable as a CSV file). Days run in
Central time; to change that, add a plain variable `TZ` (for example `America/New_York`). From version 2: paste the new
`worker.js`, deploy, and run `schema.sql` once more (it only adds the new tables: `mods`, `users`, `seen`, `counts`,
`log`).

**Version 4 (Dec 15): Mod Garage Online, the phone website.** Builds made on the website (web/, published to GitHub
Pages by .github/workflows/web.yml) get a build code (PLE-XXXX-XXXX) here, and a phone linked to a PC (a 6-letter code
the PC shows, typed on the phone once) drops each build in that PC's inbox for the app. The website calls this server
from the browser, so it answers CORS. From version 3: paste the new `worker.js`, deploy, and run `schema.sql` once more
(it only adds the new tables: `web_builds`, `link_codes`, `links`, `inbox`). `/health` then shows `"version":4`.

**Version 5 (Dec 16): garage backgrounds.** A posted build keeps the 3D view background its builder picked (Custom
shop, Chop shop, Neon night garage, White photo studio, Underground parking, Sunset lot, the game's mod shop, the Studio
hall or Plain), and the Showroom's 3D preview shows it behind the car. From version 3 or 4: paste the new `worker.js`,
deploy, and run `schema.sql` once more (it only adds the new tables; from version 3 that includes version 4's, and
`build_bg` here). `/health` then shows `"version":5`. Until then the app still posts builds; their background just
isn't kept.

You do this once. Afterwards, put the Worker's address in `ple.json` (`"community": "https://…workers.dev"`) and
release. Every copy of the app then uses it. To test before releasing, paste the address in Settings → Community →
For the server's owner.

## Option A: in the Cloudflare dashboard (no tools to install)

1. Make a free account at https://dash.cloudflare.com/sign-up and sign in.
2. **Database:** Storage & Databases → D1 SQL Database → Create → name it `ple-community` → Create.
   Open it → **Console**, paste everything in `community/schema.sql`, then press Execute.
3. **Worker:** Compute (Workers) → Workers & Pages → Create → Worker → start from "Hello World" → name it
   `ple-community` → Deploy. Then press **Edit code**, replace all the code with `community/worker.js`, and press Deploy.
4. **Connect the database:** open the Worker → Settings → Bindings → Add → D1 database. Set the variable name to
   `DB` and pick `ple-community`, then Save.
5. **Secrets:** open the Worker → Settings → Variables and Secrets → Add, and add both as type **Secret**:
   - `ADMIN_KEY`: your admin key (16 to 128 letters, numbers, `-` or `_`). It opens the app's Admin page (numbers,
     log, mods) and lets you take builds down, bring them back, delete them and pick the build of the week. Put the
     same key in the app: Settings → Community → For the server's owner. Keep it only on your PC (never in the repo).
   - `SALT`: any long random text. Set it once and don't change it, because changing it resets everyone's ratings
     and votes.
6. Copy the Worker's address (`https://ple-community.<your-subdomain>.workers.dev`). Open `/health` on it in a
   browser; it should show `{"ok":true,"version":3}`.

## Option B: with Wrangler (Node.js)

```
cd community
npx wrangler login
npx wrangler d1 create ple-community          # copy the database_id it prints into wrangler.toml
npx wrangler d1 execute ple-community --remote --file schema.sql
npx wrangler secret put ADMIN_KEY
npx wrangler secret put SALT
npx wrangler deploy
```

## Moderation

- New builds go live right away. Any player can press **Report**. After 3 different players report a build, it's
  hidden until you look at it.
- With the admin key saved in the app, every Community card has **Take down** and **Make build of the week**, and
  the menu has **Admin**: the numbers, the log, your mods, and the reported and removed builds (Bring back / Show
  again / Delete).
- **Mods:** on the Admin page, **Make someone a mod** gives you a key to send them privately (it's shown once; the
  server keeps only a hash of it). They paste it in Settings → Community → Mod key and get **Mod tools** in their
  menu and a **Remove** button on Community cards. A removal asks why, and the log names the mod. Mods can't delete
  builds for good, see the numbers or make mods. **Remove mod** stops their key at once.
- If you don't pick a build of the week, the page shows the best-rated build from the last 14 days (3 ratings or
  more), or the best-rated build overall.
- Each player is limited per hour (8 uploads, 200 ratings, 30 reports), and so is each network.

## Updating the Worker

Paste the new `worker.js` into the dashboard editor and press Deploy (or run `npx wrangler deploy`). The database
keeps its data. If a new version adds tables, run `schema.sql` again: it only creates the tables that are missing.

## Discord "Build count" channel (optional)

A locked voice channel at the top of the Discord server named `🔧 Build count: 1,234` (builds made, all time), renamed
every 10 minutes by the Worker. Nobody has to click anything: the number is in the channel list.

1. **Bot:** https://discord.com/developers/applications → your app → OAuth2 → URL Generator → tick `bot`, then
   `Manage Channels` (or `Administrator`) → open the link → add it to the server. Leave the bot in the server.
   Bot → Reset Token → copy the token.
2. **Worker code:** paste the new `worker.js` and press Deploy.
3. **Secret:** Worker → Settings → Variables and Secrets → Add → type Secret, name `DISCORD_BOT_TOKEN`, value the token.
   (Optional plain variable `DISCORD_GUILD_ID` if the bot is in more than one server, and `BUILD_COUNT_START`: a number
   the count starts from, added on top of the builds counted.)
4. **Timer:** Worker → Settings → Trigger Events → Add → Cron Triggers → every 5 minutes (`*/5 * * * *`).

Within 5 minutes the channel appears (the first run makes it) and keeps its number up to date. Discord allows only
2 renames per channel every 10 minutes, so every 5 minutes is the fastest. With the admin key, `GET /admin/discord-count` runs it
right away and says what happened.
