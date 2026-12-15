#!/usr/bin/env python3
"""Client for /api/internal/story-types (docs/API.md): author adventure story types on the live site.

  story-types.py list                         every story type: id, status, ages, steps
  story-types.py get <id>                     the whole document as JSON
  story-types.py put <file.json> [--replace]  create from a storyTypes document (its "id" names it);
                                              --replace overwrites an existing one (the old version
                                              is kept in its history)
  story-types.py live <id>                    set status live
  story-types.py draft <id>                   set status draft (children stop being offered it)
  story-types.py ages <id> <from|-> <to|->    set the age band ("-" for no bound)
  story-types.py resave <id|--all> [--dry-run]
                                              write a story type back in exactly the schema's shape
                                              (src/lib/story-type-schema.ts): the server reads it through
                                              the schema, which leaves out fields it does not know, and the
                                              rewrite removes them from Firestore. The previous version goes
                                              to history; the music track is kept. Refused if it changed
                                              since it was read.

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


SERVER_OWNED = ('id', 'lastWrittenBy', 'createdAt', 'updatedAt')


def iso(ts):
    """A Firestore Timestamp as the API serialises it ({_seconds, _nanoseconds}), to the ISO time the server compares."""
    if not isinstance(ts, dict) or '_seconds' not in ts:
        return None
    import datetime
    ms = ts['_seconds'] * 1000 + ts.get('_nanoseconds', 0) // 1_000_000
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.') + f'{ms % 1000:03d}Z'


def authored(doc):
    """The authored part of a stored document: what a writer sends back whole."""
    out = {k: v for k, v in doc.items() if k not in SERVER_OWNED and k != 'backgroundMusic'}
    prompt = (doc.get('backgroundMusic') or {}).get('prompt')
    if prompt:
        out['backgroundMusic'] = {'prompt': prompt}
    return out


def resave(story_type_id, dry_run):
    doc = done(*call('GET', '/' + story_type_id))
    body = {'storyType': authored(doc), 'replace': True}
    if iso(doc.get('updatedAt')):
        body['ifUpdatedAt'] = iso(doc['updatedAt'])
    if dry_run:
        print(f"{story_type_id}: would rewrite with {', '.join(sorted(body['storyType']))}")
        return
    s = done(*call('PUT', '/' + story_type_id, body))['summary']
    print(f"{s['id']}: rewritten ({s['status']}, {'music kept' if s['hasMusic'] else 'no music'})")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == 'list':
        for t in done(*call('GET'))['storyTypes']:
            ages = f"{t['ageFrom'] if t['ageFrom'] is not None else '-'}–{t['ageTo'] if t['ageTo'] is not None else '-'}"
            print(f"{t['id']:28} {t['status']:6} ages {ages:6} {t['steps']} steps  {t['name']}" + ('' if t['hasMusic'] else '  (no music)'))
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
    elif cmd == 'resave':
        ids = [t['id'] for t in done(*call('GET'))['storyTypes']] if rest[:1] == ['--all'] else rest[:1]
        for story_type_id in ids:
            resave(story_type_id, '--dry-run' in rest)
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
