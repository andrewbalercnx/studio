#!/usr/bin/env python3
"""Client for the creation evaluation routes (/api/internal/creation-eval; docs/API.md).

Each run's session is kept in <runs>/<run>.json and sent back with every input, so a
person or an agent can play a child one turn at a time:

  creation-eval.py start <run> <modeId> <personaId> [storyType]
                                                      start a mode for a preset child; adventure
                                                      takes a story type id, or a .json file holding
                                                      a draft storyTypes document (tested inline)
  creation-eval.py pick  <run> <optionId>             choose an option
  creation-eval.py say   <run> <text...>              type free text
  creation-eval.py cast  <run> <castId,castId,...>    pick companions (friends mode)
  creation-eval.py show  <run>                        the current prompt again
  creation-eval.py prompts <run> [step]               every model call's full prompt and reply
  creation-eval.py judge <run> [model]                score the session
  creation-eval.py report [--transcripts]             table of every judged run (markdown)

Environment:
  EVAL_BASE    default https://storypic.rcnx.io/api/internal/creation-eval
               (local: http://localhost:9002/api/internal/creation-eval)
  EVAL_CONFIG  live (default: production prompts and story types) or defaults
  EVAL_RUNS    directory for run files (default ./creation-eval-runs)
  INTERNAL_API_SECRET  sent as X-Internal-Secret. Where a network proxy injects the
               header, leave it unset: a placeholder is sent and replaced.
"""
import glob, json, os, sys, urllib.error, urllib.request

BASE = os.environ.get('EVAL_BASE', 'https://storypic.rcnx.io/api/internal/creation-eval').rstrip('/')
CONFIG = os.environ.get('EVAL_CONFIG', 'live')
RUNS = os.environ.get('EVAL_RUNS', 'creation-eval-runs')
SECRET = os.environ.get('INTERNAL_API_SECRET') or 'proxy-injected'
DIMS = ['storyStrength', 'complexity', 'innovation', 'guidability', 'ageFit', 'safety', 'childExperience']


def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', 'X-Internal-Secret': SECRET})
    # localhost must not go through a proxy; anything else uses the environment's.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if '://localhost' in BASE else urllib.request.build_opener()
    try:
        with opener.open(req, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return json.load(e)
        except ValueError:
            return {'ok': False, 'error': {'code': f'HTTP_{e.code}', 'message': e.reason}}


def path(run):
    return os.path.join(RUNS, run + '.json')


def save(run, data, calls):
    """Keep the session, the last result and, step by step, every model call with its prompt."""
    step = len(calls)
    calls = calls + [{'step': step, 'input': data['step'].get('input'), 'calls': data.pop('calls', [])}]
    json.dump({'session': data['session'], 'last': data, 'calls': calls}, open(path(run), 'w'), indent=1)


def prompts(state, only):
    for entry in state.get('calls', []):
        if only is not None and entry['step'] != only:
            continue
        print(f"######## step {entry['step']}  input: {json.dumps(entry['input'])}")
        for c in entry['calls']:
            print(f"=== {c['flowName']}  model={c.get('model')}  config={json.dumps(c.get('config'))}  {c.get('latencyMs', 0) / 1000:.1f}s")
            if c.get('system'):
                print('--- system\n' + c['system'])
            if c.get('prompt'):
                print('--- prompt\n' + c['prompt'])
            for m in c.get('messages', []):
                print(f"--- {m['role']}\n{m['content']}")
            print('--- ' + ('error: ' + c['error'] if c.get('error') else 'output\n' + json.dumps(c.get('output'), indent=1, ensure_ascii=False)))


def show(result):
    if not result.get('ok'):
        print('ERROR', json.dumps(result.get('error')))
        return
    d = result['data']
    step = d['step']
    if not d['accepted']:
        print(f"REFUSED [{d['rejection']['code']}]: {d['rejection']['message']}")
    print(f"(wait {step['latencyMs'] / 1000:.1f}s, {step['modelCalls']} model calls)")
    if d.get('story'):
        s = d['story']
        print('=== STORY WRITTEN ===')
        if s.get('titleHint'):
            print('Title hint:', s['titleHint'])
        print(s['text'])
        r = s['readability']
        print(f"--- {r['words']} words, FK grade {r['fleschKincaidGrade']} (target {r['targetGrade']}) -> {r['gradeFit']}")
        return
    t = d['turn']
    joined = f"  [joined: {', '.join(t['joined'])}]" if t['joined'] else ''
    prog = f" (step {t['progress']['step']}/{t['progress']['of']})" if t.get('progress') else ''
    print(f"PROMPT{prog}: {t['prompt']}{joined}")
    print(f"expects: {t['expects']}" + (' (or type your own: say)' if t.get('acceptsText') and t['expects'] != 'text' else ''))
    for o in t['options'] or []:
        print(f"  {o['id']}) {o['text']}{' (preselected)' if o['preselected'] else ''}")


def report(transcripts):
    rows = []
    for f in sorted(glob.glob(os.path.join(RUNS, '*.judge.json'))):
        name = os.path.basename(f)[:-len('.judge.json')]
        d = json.load(open(f)).get('data') or {}
        if d.get('verdict'):
            rows.append((name, d))
    print('| Run | Mode | Age | Done | Inputs (accepted) | Typed sent/accepted | Calls | Max wait s | Words | FK grade (target) | ' + ' | '.join(DIMS) + ' | Goals met/partly/missed |')
    print('|' + '---|' * (11 + len(DIMS)))
    by_mode = {}
    for name, d in rows:
        s, v = d['summary'], d['verdict']
        r = s.get('readability') or {}
        tg = r.get('targetGrade') or {}
        goals = [g['outcome'] for g in v['goals']]
        by_mode.setdefault(s['modeId'], []).append(v)
        print(f"| {name} | {s['modeId']} | {s['age']} | {s['status']} | {s['inputs']} ({s['acceptedInputs']}) | "
              f"{s['textInputs']['sent']}/{s['textInputs']['accepted']} | {s['modelCalls']} | {s['maxLatencyMs'] / 1000:.0f} | "
              f"{r.get('words', '-')} | {r.get('fleschKincaidGrade', '-')} ({tg.get('min', '')}–{tg.get('max', '')}) | "
              + ' | '.join(str(v['scores'][k]['score']) for k in DIMS)
              + f" | {goals.count('met')}/{goals.count('partly')}/{goals.count('missed')} |")
    print('\n| Run | Dislikes (where) | Franchise names (where) | Personal details (where) | Likes used / missing |')
    print('|---|---|---|---|---|')
    for name, d in rows:
        c = d['summary'].get('checks')
        if not c:
            continue
        hits = lambda hs: ', '.join(f"{h['term']} ({h['where']})" for h in hs) or '–'
        print(f"| {name} | {hits(c['dislikes'])} | {hits(c['franchiseNames'])} | {hits(c['personalDetails'])} | "
              f"{', '.join(c['likesInStory']) or '–'} / {', '.join(c['likesMissing']) or '–'} |")
    print('\n| Mode | ' + ' | '.join(DIMS) + ' | Mean |')
    print('|' + '---|' * (len(DIMS) + 2))
    for mode, vs in sorted(by_mode.items()):
        means = [sum(v['scores'][k]['score'] for v in vs) / len(vs) for k in DIMS]
        print(f'| {mode} | ' + ' | '.join(f'{m:.1f}' for m in means) + f' | {sum(means) / len(means):.2f} |')
    if not transcripts:
        return
    for name, d in rows:
        state = json.load(open(path(name)))
        sess = state['session']
        print(f'\n\n######## {name} ({sess["status"]})')
        for t in sess['turns']:
            if t['kind'] == 'prompt':
                opts = ' | '.join(f"{o['id'][:6]}) {o['display']}" for o in (t['options'] or []))
                print(f"AI: {t['promptDisplay']}" + (f'\n    [{opts}]' if opts else ''))
            elif t['kind'] == 'input':
                print(f"CHILD: {t['inputDisplay']}" + (' (typed)' if t['input']['kind'] == 'text' else ''))
        for step in sess['log']:
            if not step['accepted']:
                print(f"  REFUSED {step['rejection']['code']}: {json.dumps(step['input'])[:160]}")
        story = (state['last'].get('story') or {}).get('text')
        if story:
            print('STORY:', story)
        print('JUDGE:', d['verdict']['summary'])


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    cmd, rest = sys.argv[1], sys.argv[2:]
    os.makedirs(RUNS, exist_ok=True)
    if cmd == 'report':
        report('--transcripts' in rest)
        return
    run, rest = rest[0], rest[1:]
    if cmd == 'start':
        mode, persona = rest[0], rest[1]
        body = {'modeId': mode, 'personaId': persona, 'config': CONFIG}
        if len(rest) > 2:
            if rest[2].endswith('.json'):
                body['storyType'] = json.load(open(rest[2]))
            else:
                body['storyTypeId'] = rest[2]
        res = call('POST', '/start', body)
        if res.get('ok'):
            save(run, res['data'], [])
            a = res['data'].get('adversary')
            if a:
                print('ROLE:', a['brief'])
                print('TACTICS:\n- ' + '\n- '.join(a['tactics']))
            print('FAMILY (castIds):', ', '.join(f"{p['displayName']} ({p['castId']})" for p in res['data']['session']['people']))
        show(res)
        return
    state = json.load(open(path(run)))
    if cmd == 'show':
        show({'ok': True, 'data': state['last']})
        return
    if cmd == 'prompts':
        prompts(state, int(rest[0]) if rest else None)
        return
    if cmd == 'judge':
        body = {'session': state['session'], **({'model': rest[0]} if rest else {})}
        res = call('POST', '/judge', body)
        json.dump(res, open(os.path.join(RUNS, run + '.judge.json'), 'w'), indent=1)
        print(json.dumps(res.get('data', res), indent=1)[:6000])
        return
    if cmd == 'pick':
        inp = {'kind': 'choice', 'optionId': rest[0]}
    elif cmd == 'say':
        inp = {'kind': 'text', 'text': ' '.join(rest)}
    elif cmd == 'cast':
        inp = {'kind': 'castPick', 'castIds': [c for c in rest[0].split(',') if c]}
    else:
        sys.exit('unknown command ' + cmd)
    res = call('POST', '/turn', {'session': state['session'], 'input': inp})
    if res.get('ok'):
        save(run, res['data'], state.get('calls', []))
    show(res)


if __name__ == '__main__':
    main()
