"""Post a release of Predatuh's Leoniduh Edituh to the Discord server.

    python tools/discord_release.py --version 1.2.8 --alpha      # test build  -> #alpha-builds
    python tools/discord_release.py --version 1.2.8 --public     # promoted    -> #releases
    python tools/discord_release.py --backfill                   # every public release so far -> #releases
    add --dry-run to print the messages instead of sending them

The webhook comes from DISCORD_WEBHOOK (the release workflow fills it from the repo secrets
DISCORD_ALPHA_WEBHOOK / DISCORD_RELEASES_WEBHOOK). With no webhook it says so and exits 0, so a
release never fails because of Discord. GH_TOKEN / GITHUB_TOKEN is used for the GitHub API if set.

The text comes from the What's new list (CHANGES in ui/ple/app.js). A public post lists every version
since the previous public release, the same way the app's What's new pop-up does.
Standard library only.
"""

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_JS = ROOT / "ui" / "ple" / "app.js"
NAME = "Predatuh's Leoniduh Edituh"
PUBLIC_COLOR = 0x00E5C7   # teal
ALPHA_COLOR = 0xFF9F1C    # orange

# releases from before the What's new list existed
EARLY_NOTES = {
    "1.0.0": ["First public release: a GTA VI story-save editor in its own neon window, built on Save Garage.",
              "Everything Save Garage edits (money, weapons, wardrobe, the world, 100% completion, stats), plus "
              "**Add a car** with pictures, a **3D mod shop** for any car in your garages, lift and lowering kits "
              "that stack, **Copy parts** between cars and **phone names**.",
              "Updates itself from GitHub every time it starts."],
    "1.0.1": ["**Add PS5 parts from a decrypted .zip.**"],
    "1.0.2": ["Updated to the Save Garage 1.59.5 engine, with **send back to your PS5** through GarlicSaves.",
              "New **Tuning** page with simple sliders: camber, offset, wheel width, wheel size and ride height.",
              "**Community builds**: My Builds, the Showroom, 1–10 ratings, favorites and build of the week.",
              "**Build mode**: plan builds with no save open, and edit your saved My Builds later.",
              "Live pictures of camber and lift as you move the sliders."],
}


def vkey(v):
    return tuple(int(p) if p.isdigit() else 0 for p in str(v).lstrip("v").split("."))


def load_changes():
    src = APP_JS.read_text(encoding="utf-8")
    start = src.index("const CHANGES = [")
    end = src.index("]]];", start) + 4
    block = src[start:end]
    out = {}
    for m in re.finditer(r"\['(\d+\.\d+\.\d+)',\s*'([^']*)',\s*\[(.*?)\]\]", block, re.S):
        items = [bytes(s, "utf-8").decode("unicode_escape").encode("latin-1").decode("utf-8")
                 if "\\" in s else s
                 for s in re.findall(r"'((?:[^'\\]|\\.)*)'", m.group(3))]
        out[m.group(1)] = {"date": m.group(2), "items": [to_markdown(i) for i in items]}
    for v, items in EARLY_NOTES.items():
        out.setdefault(v, {"date": "", "items": items})
    return out


def to_markdown(s):
    if 'class="news-big"' in s:                     # a headline line (1.4.1): a Discord heading, no bullet
        return "# " + html.unescape(re.sub(r"<[^>]+>", "", s)).strip()
    s = re.sub(r"</?b>", "**", s)
    s = re.sub(r"</?i>", "*", s)
    s = re.sub(r"<[^>]+>", "", s)
    return html.unescape(s).strip()


def gh_get(path):
    repo = os.environ.get("GITHUB_REPOSITORY") or json.loads((ROOT / "ple.json").read_text("utf-8"))["repo"]
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/{path}",
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "ple-discord"})
    tok = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if tok:
        req.add_header("Authorization", f"Bearer {tok}")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def releases():
    rels = [r for r in gh_get("releases?per_page=100") if not r.get("draft")]
    return sorted(rels, key=lambda r: vkey(r["tag_name"]))


def setup_link(rel):
    """Download links: Windows' Setup.exe and the Mac disk images (Apple Silicon, Intel), or the release page."""
    labels = (("setup.exe", "Windows"), ("-macos-applesilicon.dmg", "Mac (Apple Silicon)"), ("-macos-intel.dmg", "Mac (Intel)"))
    links = []
    for end, label in labels:
        for a in rel.get("assets", []):
            if a["name"].lower().endswith(end):
                links.append(f"[{label}]({a['browser_download_url']})")
                break
    return " · ".join(links) if links else f"[Release page]({rel['html_url']})"


def build_message(rel, versions, changes, alpha, head=False):
    v = rel["tag_name"].lstrip("v")
    parts = []
    for ver in sorted(versions, key=vkey, reverse=True):
        items = changes.get(ver, {}).get("items") or ["Bug fixes."]
        hd = f"__**{ver}**__\n" if len(versions) > 1 or head else ""
        parts.append(hd + "\n".join(i if i.startswith("# ") else f"• {i}" for i in items))
    # one embed holds 4096 characters; spill into more embeds if needed
    chunks, cur = [], ""
    for p in parts:
        if cur and len(cur) + len(p) + 2 > 3900:
            chunks.append(cur)
            cur = ""
        cur = (cur + "\n\n" + p) if cur else p[:3900]
    chunks.append(cur)

    embeds = []
    for i, text in enumerate(chunks):
        e = {"description": text, "color": ALPHA_COLOR if alpha else PUBLIC_COLOR}
        if i == 0:
            e["title"] = (f"🧪 Alpha {v} (test build)" if alpha else f"{NAME} {v}")
            e["url"] = rel["html_url"]
            e["thumbnail"] = {"url": "https://raw.githubusercontent.com/Predatuh/Predatuh-Leoniduh-Edituh/main/assets/icon-256.png"}
        if i == len(chunks) - 1:
            e["fields"] = [{"name": "Download", "value": setup_link(rel)}]
            e["footer"] = {"text": ("Alpha copies update themselves. Things may break: keep a backup of your save."
                                    if alpha else
                                    "Installed copies update themselves the next time they start.")}
            if rel.get("published_at"):
                e["timestamp"] = rel["published_at"]
        embeds.append(e)
    return {"username": NAME + (" Alpha" if alpha else ""),
            "avatar_url": "https://raw.githubusercontent.com/Predatuh/Predatuh-Leoniduh-Edituh/main/assets/icon-256.png",
            "embeds": embeds, "allowed_mentions": {"parse": []}}


def send(hook, msg, dry):
    if dry:
        print(json.dumps(msg, indent=2, ensure_ascii=False))
        return
    data = json.dumps(msg).encode("utf-8")
    for _attempt in range(5):
        req = urllib.request.Request(hook + "?wait=true", data=data, method="POST",
                                     headers={"Content-Type": "application/json", "User-Agent": "ple-discord"})
        try:
            with urllib.request.urlopen(req, timeout=30):
                return
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(float(json.loads(e.read() or b"{}").get("retry_after", 2)) + 0.5)
                continue
            raise RuntimeError(f"Discord said {e.code}: {e.read()[:300]!r}")
    raise RuntimeError("Discord kept rate-limiting the post.")


def versions_for_public(rel, rels):
    """Every version after the previous public release, up to this one (test builds in between included)."""
    v = rel["tag_name"].lstrip("v")
    prev = [r for r in rels if not r["prerelease"] and vkey(r["tag_name"]) < vkey(v)]
    lo = vkey(prev[-1]["tag_name"]) if prev else (0,)
    return lo, v


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--version")
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--alpha", action="store_true")
    g.add_argument("--public", action="store_true")
    g.add_argument("--backfill", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    hook = (os.environ.get("DISCORD_WEBHOOK") or "").strip()
    if not hook and not a.dry_run:
        print("No Discord webhook set (DISCORD_WEBHOOK): nothing posted.")
        return 0

    changes = load_changes()
    rels = releases()
    by_v = {r["tag_name"].lstrip("v"): r for r in rels}

    def public_msg(rel):
        lo, v = versions_for_public(rel, rels)
        vers = [x for x in changes if lo < vkey(x) <= vkey(v)] or [v]
        # ONE UPDATE (Dec 20, Tanner: "if we push multiple to dev when we push to everybody always only one update not
        # multiple"): every version since the last public release goes into one section under this version
        items, seen = [], set()
        for x in sorted(vers, key=vkey, reverse=True):
            for it in changes.get(x, {}).get("items") or []:
                if it not in seen:
                    seen.add(it)
                    items.append(it)
        return build_message(rel, [v], {v: {"items": items or ["Bug fixes."]}}, alpha=False, head=True)

    if a.backfill:
        todo = [r for r in rels if not r["prerelease"]]
        for rel in todo:
            send(hook, public_msg(rel), a.dry_run)
            print(f"{'showed' if a.dry_run else 'posted'} {rel['tag_name']}")
            time.sleep(1.5)
        return 0

    if not a.version:
        ap.error("--version is needed")
    v = a.version.lstrip("v")
    rel = by_v.get(v)
    if rel is None:
        print(f"No GitHub release v{v}: nothing posted.")
        return 0
    msg = build_message(rel, [v], changes, alpha=True) if a.alpha else public_msg(rel)
    send(hook, msg, a.dry_run)
    print(f"{'showed' if a.dry_run else 'posted'} v{v} ({'alpha' if a.alpha else 'public'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
