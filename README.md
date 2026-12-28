<h1 align="center">Pred's Mod Garage</h1>

<p align="center"><img src="assets/banner.png" width="100%" alt="Pred’s Mod Garage: a GTA VI story save editor"></p>

<h2 align="center"><a href="https://github.com/Predatuh/Predatuh-Leoniduh-Edituh/releases/latest/download/PredsModGarage-Setup.exe">⬇️ Download for Windows</a></h2>

<p align="center">Click the link above: the installer downloads straight away. Run it, and the app updates itself after that.<br>
If Windows says "Windows protected your PC", click <b>More info</b> → <b>Run anyway</b>.<br>
<a href="https://discord.gg/JvdXExeV5">Join the Discord</a> for help, builds and news.</p>

**Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage)**

This is a modified version of Save Garage, not the official one. NotHGM doesn't make, check or support it, so please
don't take problems with it to Save Garage. It's under the same licence as Save Garage: the GNU GPL v3 ([LICENSE](LICENSE))
with the additional terms in [NOTICE](NOTICE).

This app used to be called Predatuh's Leoniduh Edituh. It's the same app: installed copies update to the new name by
themselves and keep their saves, builds and settings.

A GTA VI story-save editor with a neon interface, for saves from your PS5 or decrypted save files on your PC. It runs
as a Windows desktop app in its own window and updates itself from this repository's releases.

## What it adds to Save Garage

Everything Save Garage edits (money, ammo, the wardrobe, weapons, the characters, the world, 100% completion, stats,
trophies, save data) is here too, plus:

- **Add a car, sorted.** Every car that can go in, in categories with sub-categories (cars by class, police and
  emergency by department, standouts and game looks, special vehicles), with pictures.
- **Predatuh's Ready Modded.** Finished builds that were made and driven on a PS5: add one to a free garage spot, or put
  it in place of one of your cars.
- **Garage mods.** A 3D mod shop for any car parked in your garages, with a picture of every part (rims, tires,
  bumpers, lights…), the shop's own part names, rim types (donk, off-road, lowrider…), wheel size 1 to 27, and the
  shop's finishes, plate designs and colors.
- **Wheels & stacking kits.** Lift and lowering kits that stack, the biggest rim a car takes, chrome rims, and a check
  that never saves a car without a rim or a tire.
- **Copy parts** from one car to another, **Reset to stock**, **Remove parts**, and a part finder.
- **Phone names.** Name any parked car, or a car you add, the way the phone's vehicle app shows it.
- **My Builds and Community builds.** Save any car as a build of your own, give it an in-game screenshot, and share it:
  everyone can add shared builds to a garage, rate them 1 to 10 (the average shows), favorite them and report them.
  There's a build of the week. The server is a free Cloudflare Worker (see `community/SETUP.md`).
  **Usage numbers:** when the community server is set up, the app tells it once a day that it was opened (only a random
  install id, no names, saves or account details) and counts builds saved in My Builds by car model, so the server's
  owner can see how many people use it. Turn it off in Settings → Community. The owner can make **mods**, who can remove
  shared builds.
- **What works on which car.** Each ride height and wheel kit says whether it was tested on that car, and players can
  answer "did it work on your car?" so everyone sees the results.
- **Staggered wheels.** A different rim on the back wheels of any car (tested on a PS5), and a different rear tire on
  the cars that come with one.
- **Favorites and themes.** Star garage cars and builds. Pick a look in Settings: Neon Vice, Gator, Sunset Strip or
  Lights & Sirens.

Experimental features are marked in the app. Keep a backup of your save.

## Use it

Install it with `PredsModGarage-<version>-Setup.exe` from the latest release. No admin prompt: it goes into
your user's programs folder, with a Start menu entry, an optional desktop shortcut and an uninstaller.

1. **Home** → open a decrypted save file (`SARC0001`…`SARC0010`, or `memory.dat` for the Autosave), or get saves from
   the PS5: Find my PS5 → Sign in to GarlicSaves → Start pairing (once) → Download my saves.
2. Edit: **Garage**, **Add a car**, **Garage mods**, **Copy parts**, and the rest from the sidebar.
3. **Save & download** → Save these edits, then put the save back on the PS5 (delete GTA VI's saved data on the PS5
   first) or export the file.

## Updates

On every start the app asks this repository for its latest release and, when it is newer, installs it and starts
again. A public repository needs nothing set up. If the repository is private, add a fine-grained personal access
token with **Contents: Read-only** on this repository once, under **Settings → Updates**. It's kept on your PC, never
in the repo.

To publish an update: change the code, raise `"version"` in [`ple.json`](ple.json) (for example `1.0.0` → `1.0.1`),
commit and push to `main`. GitHub Actions ([`.github/workflows/release.yml`](.github/workflows/release.yml)) builds
the app and the installer on Windows and publishes release `v1.0.1` with the setup attached. A push that keeps the
same version builds nothing.

## Build it yourself

`scripts\build_windows.bat` (double-click). It needs Python 3.10+ (python.org's is easiest) and installs the rest
into `.venv` on the first run; Inno Setup 6 for the installer (the script installs it with winget when it's missing).
Output: `build_out\installer\PredsModGarage-<version>-Setup.exe`, and the app folder in `build_out\dist`.

To run it from source without building: `scripts\run_from_source.bat` (opens in the browser).

## Layout

| Path | What |
| --- | --- |
| `ui/index.html`, `ui/ple/` | the neon interface (`app.js`, `neon.css`, fonts) |
| `ui/classic.html` | Save Garage's own editor (More tools) |
| `engine/desktop.py` | the desktop app: the engine in its own window (pywebview / WebView2) |
| `engine/pleupdate.py` | the updater (GitHub releases of this repo) |
| `engine/` | the save engine and the local API ([docs/API.md](docs/API.md)) |
| `engine/premades.py` | Predatuh's Ready Modded builds (Add a car) |
| `installer/ple.iss` | the Inno Setup installer |
| `ple.json` | name, **version** and update repository |

The save engine's own notes are in [docs/engine-readme.md](docs/engine-readme.md).
