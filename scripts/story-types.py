#!/usr/bin/env python3
"""Client for /api/internal/story-types (docs/API.md): author adventure story types on the live site.

  story-types.py list                         every story type: id, status, ages, steps
  story-types.py get <id>                     the whole document as JSON
  story-types.py put <file.json> [--replace]  create from a storyTypes document (its "id" names it);
                                              --replace overwrites an existing one (the old version
                                              is kept in its history)
  story-types.py live <id>                    set status live (needs arc steps and a prompt config)
  story-types.py draft <id>                   set status draft (children stop being offered it)
  story-types.py ages <id> <from|-> <to|->    set the age band ("-" for no bound)

Environment:
  STORY_TYPES_BASE  default https://storypic.rcnx.io/api/internal/story-types
  INTERNAL_API_SECRET  sent as X-Internal-Secret. Where a network proxy injects the
               header, leave it unset: a placeholder is sent and replaced.

Stops on 401/403 rather than retrying.
"""
import json, os, sys, urllib.error, urllib.request

BASE = os.environ.get('STORY_TYPES_BASE', 'https://storypic.rcnx.io/api/internal/story-types').rstrip('/')
SECRET = os.environ.get('INTERNAL_API_SECRET') or 'proxy-injected'


def call(method, path='', body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', 'X-Internal-Secret': SECRET})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if '://localhost' in BASE else urllib.request.build_opener()
    try:
        with opener.open(req, timeout=60) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        try:
            payload = json.load(e)
        except Exception:
            payload = {'ok': False, 'errorMessage': e.reason}
        if e.code in (401, 403):
            sys.exit(f'{e.code}: {payload.get("errorMessage") or payload}. Not retrying.')
        return e.code, payload


def done(status, payload):
    if not payload.get('ok'):
        sys.exit(f'{status}: {json.dumps(payload, indent=1)[:2000]}')
    return payload['data']


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == 'list':
        for t in done(*call('GET'))['storyTypes']:
            ages = f"{t['ageFrom'] if t['ageFrom'] is not None else '-'}–{t['ageTo'] if t['ageTo'] is not None else '-'}"
            print(f"{t['id']:28} {t['status']:6} ages {ages:6} {t['steps']} steps  {t['name']}" + ('' if t['hasPromptConfig'] else '  (no prompt config)'))
    elif cmd == 'get':
        print(json.dumps(done(*call('GET', '/' + rest[0])), indent=2, ensure_ascii=False))
    elif cmd == 'put':
        doc = json.load(open(rest[0]))
        status, payload = call('PUT', '/' + doc['id'], {'storyType': doc, 'replace': '--replace' in rest})
        r = done(status, payload)
        s = r['summary']
        print(f"{'created' if r['created'] else 'replaced'} {s['id']}: {s['name']}, {s['status']}, ages {s['ageFrom']}–{s['ageTo']}, {s['steps']} steps")
    elif cmd in ('live', 'draft'):
        s = done(*call('PATCH', '/' + rest[0], {'status': cmd}))['summary']
        print(f"{s['id']} is now {s['status']}")
    elif cmd == 'ages':
        val = lambda x: None if x == '-' else int(x)
        s = done(*call('PATCH', '/' + rest[0], {'ageFrom': val(rest[1]), 'ageTo': val(rest[2])}))['summary']
        print(f"{s['id']}: ages {s['ageFrom']}–{s['ageTo']}")
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
