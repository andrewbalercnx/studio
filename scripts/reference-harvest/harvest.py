#!/usr/bin/env python3
"""
Slow, resumable harvester of public-domain illustration scans from Wikimedia Commons.

One HTTP request at a time, a fixed pause between requests, and Retry-After /
exponential backoff on 429 and 5xx, so it can run all day without being blocked.
Every step is driven by a work queue saved in <out>/state.json, so a run can be
stopped at any moment and the next run carries on where it left off. Re-running
on finished state does nothing.

For each collection (one illustrator) it walks the configured Commons categories
one level deep, keeps image files whose Commons licence is public domain or CC0,
and records them in <out>/<key>/manifest.jsonl with a thumbnail in <out>/<key>/.
The UK test (artist died 1955 or earlier) comes from config, not from Commons.
Nothing here judges whether an image suits a style: a person picks from the thumbnails.

Usage: harvest.py --config config.json --out DIR [--minutes 50]
Stdlib only.
"""
import argparse, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

API = "https://commons.wikimedia.org/w/api.php"
IMAGE_RE = re.compile(r"\.(jpe?g|png|tiff?)$", re.I)
FREE_RE = re.compile(r"public domain|\bpd\b|pd-|cc0", re.I)


class Fetcher:
    def __init__(self, user_agent, gap):
        self.ua, self.gap, self.last = user_agent, gap, 0.0

    def get(self, url):
        delay = 30
        for attempt in range(8):
            wait = self.last + self.gap - time.time()
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            try:
                req = urllib.request.Request(url, headers={"User-Agent": self.ua})
                with urllib.request.urlopen(req, timeout=60) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code in (429, 500, 502, 503, 504):
                    retry = e.headers.get("Retry-After")
                    pause = int(retry) if retry and retry.isdigit() else delay
                    log(f"HTTP {e.code}, waiting {pause}s")
                    time.sleep(pause)
                    delay = min(delay * 2, 600)
                    continue
                raise
            except (urllib.error.URLError, TimeoutError) as e:
                log(f"network error {e}, waiting {delay}s")
                time.sleep(delay)
                delay = min(delay * 2, 600)
        raise RuntimeError(f"gave up on {url}")

    def api(self, **params):
        return json.loads(self.get(API + "?" + urllib.parse.urlencode({**params, "format": "json"})))


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def load_state(path, config):
    state = {"queue": [], "seenCategories": [], "pendingFiles": {}, "done": {}}
    if os.path.exists(path):
        with open(path) as f:
            state = json.load(f)
    # Queue every configured category not yet walked, so categories added to
    # config.json after the first run are picked up by the next one.
    queued = {(t["key"], t["category"]) for t in state["queue"] if t["kind"] == "category"}
    for c in config["collections"]:
        for cat in c["categories"]:
            tag = c["key"] + ":" + cat
            if tag not in state["seenCategories"] and (c["key"], cat) not in queued:
                state["queue"].append({"kind": "category", "key": c["key"], "category": cat, "depth": 0})
    return state


def save_state(path, state):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(state, f, indent=1, sort_keys=True)
    os.replace(tmp, path)


def safe_name(title):
    return re.sub(r"[^A-Za-z0-9._-]+", "_", title.replace("File:", ""))[:150]


def step(fetch, state, config, out):
    """Do one unit of work. Returns False when there is nothing left."""
    cols = {c["key"]: c for c in config["collections"]}
    limit = config["maxFilesPerCollection"]
    if not state["queue"]:
        # Turn pending file titles into info batches, 40 at a time, oldest collection first.
        for key in sorted(state["pendingFiles"]):
            titles = state["pendingFiles"][key]
            if titles:
                state["queue"].append({"kind": "info", "key": key, "titles": titles[:40]})
                state["pendingFiles"][key] = titles[40:]
                break
        else:
            return False
    task = state["queue"].pop(0)
    key = task["key"]
    if task["kind"] == "category":
        tag = f"{key}:{task['category']}"
        if tag in state["seenCategories"]:
            return True
        state["seenCategories"].append(tag)
        cont = None
        while True:
            params = dict(action="query", list="categorymembers", cmtitle="Category:" + task["category"], cmlimit=500, cmtype="file|subcat")
            if cont:
                params["cmcontinue"] = cont
            d = fetch.api(**params)
            for m in d.get("query", {}).get("categorymembers", []):
                if m["ns"] == 14 and task["depth"] < 1:
                    state["queue"].append({"kind": "category", "key": key, "category": m["title"][9:], "depth": task["depth"] + 1})
                elif m["ns"] == 6 and IMAGE_RE.search(m["title"]):
                    known = state["pendingFiles"].setdefault(key, [])
                    if m["title"] not in known and m["title"] not in state["done"].get(key, []) and len(known) + len(state["done"].get(key, [])) < limit:
                        known.append(m["title"])
            cont = d.get("continue", {}).get("cmcontinue")
            if not cont:
                break
        log(f"{key}: category {task['category']} listed, {len(state['pendingFiles'].get(key, []))} files pending")
        return True
    if task["kind"] == "info":
        d = fetch.api(action="query", titles="|".join(task["titles"]), prop="imageinfo", iiprop="url|extmetadata|size", iiurlwidth=config["thumbWidth"])
        folder = os.path.join(out, key)
        os.makedirs(folder, exist_ok=True)
        done = state["done"].setdefault(key, [])
        kept = 0
        for p in d.get("query", {}).get("pages", {}).values():
            title = p.get("title")
            if title in done:
                continue
            done.append(title)
            ii = (p.get("imageinfo") or [{}])[0]
            md = ii.get("extmetadata", {})
            lic = md.get("LicenseShortName", {}).get("value", "")
            if not FREE_RE.search(lic) or not ii.get("thumburl"):
                continue
            thumb = safe_name(title)
            if not thumb.lower().endswith((".jpg", ".jpeg", ".png")):
                thumb += ".jpg"
            with open(os.path.join(folder, thumb), "wb") as f:
                f.write(fetch.get(ii["thumburl"]))
            row = {
                "title": title, "artist": cols[key]["artist"], "died": cols[key]["died"],
                "licence": lic, "page": ii.get("descriptionurl"), "original": ii.get("url"),
                "thumb": f"{key}/{thumb}", "width": ii.get("width"), "height": ii.get("height"),
                "date": re.sub("<[^>]+>", "", md.get("DateTimeOriginal", {}).get("value", ""))[:40],
                "description": re.sub("<[^>]+>", "", md.get("ImageDescription", {}).get("value", ""))[:300],
                "harvestedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            with open(os.path.join(folder, "manifest.jsonl"), "a") as f:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
            kept += 1
        log(f"{key}: checked {len(task['titles'])} files, kept {kept} public-domain images")
        return True
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--minutes", type=float, default=50)
    a = ap.parse_args()
    with open(a.config) as f:
        config = json.load(f)
    os.makedirs(a.out, exist_ok=True)
    state_path = os.path.join(a.out, "state.json")
    state = load_state(state_path, config)
    fetch = Fetcher(config["userAgent"], config["secondsBetweenRequests"])
    deadline = time.time() + a.minutes * 60
    while time.time() < deadline:
        more = step(fetch, state, config, a.out)
        save_state(state_path, state)
        if not more:
            log("all collections finished")
            break
    counts = {k: len(v) for k, v in state["done"].items()}
    log(f"files checked so far: {counts}")


if __name__ == "__main__":
    sys.exit(main())
