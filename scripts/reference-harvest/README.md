# Reference image harvester

Pulls public-domain illustration scans from Wikimedia Commons, one illustrator per collection,
for building StoryPic Styles (see `POST /api/internal/image-styles`). Slow on purpose: one request
every 8 seconds with backoff on 429, so it can run all day without being blocked.

- `config.json`: the illustrators, their death year (the UK test: 1955 or earlier) and Commons categories. Categories added later are queued on the next run; ones already walked are not walked again.
- `harvest.py`: stdlib Python. Resumable: all progress is in `<out>/state.json`.
- Run locally: `python3 scripts/reference-harvest/harvest.py --config scripts/reference-harvest/config.json --out /tmp/harvest --minutes 10`
- In CI: `.github/workflows/reference-harvest.yml` runs hourly (and on demand), 50 minutes a run,
  and commits progress to the `reference-harvest` branch: `<key>/manifest.jsonl` plus a thumbnail per image.
  Disable the workflow in the Actions tab to stop it.

Only files whose Commons licence reads public domain or CC0 are kept. A person still checks each
image for fit and for characters or trade marks before it goes into a Style.
