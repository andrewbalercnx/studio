"""Metadata only. Stdout must go directly into the encryption process."""
import hashlib
import json
import os
import re
import sys
from collections import Counter
from difflib import SequenceMatcher
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request

ROOT = 'https://firestore.googleapis.com/v1/projects/studio-6508342045-13669/databases/(default)/documents/'
PILOT = 'd7f79b9ee0a66e063beb8d3caa1d8cfeaf77cafbbc70345e44f52f5689ef71ed'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def decode(value):
    key, x = next(iter(value.items()))
    if key == 'mapValue':
        return fields(x)
    if key == 'arrayValue':
        return [decode(v) for v in x.get('values', [])]
    return int(x) if key == 'integerValue' else x


def fields(doc):
    return {k: decode(v) for k, v in doc['fields'].items()}


def get(path):
    req = Request(ROOT + path, headers={'Authorization': 'Bearer ' + os.environ['READ_TOKEN']}, method='GET')
    with build_opener(NoRedirect()).open(req, timeout=15) as response:
        return json.load(response)


def checked(doc):
    data = fields(doc)
    if hashlib.sha256(data['ownerUid'].encode()).hexdigest() != PILOT:
        raise ValueError()
    return data


def rows(path, key):
    result, cursor = [], ''
    for _ in range(10):
        batch = get(path + '?' + urlencode({'pageSize': 100, 'pageToken': cursor}))
        result.extend(checked(d) for d in batch.get('documents', []))
        cursor = batch.get('nextPageToken')
        if not cursor:
            return sorted(result, key=lambda d: d[key])
    raise ValueError()


def words(text):
    return re.findall(r'\w+', (text or '').casefold())


def signals(text):
    return sorted(set(words(text)) & {'bodhi', 'coach', 'dancer', 'dancers'})


def repeats(tokens):
    windows = Counter(tuple(tokens[i:i+12]) for i in range(len(tokens)-11))
    return sum(n-1 for n in windows.values())


def analyse(story, turns, pages, physical):
    cast = {c['castId']: i for i, c in enumerate(story['cast'])}
    source = words(story['text'])
    result = dict(castSize=len(cast), sourceWords=len(source), repeatedSourceWindows=repeats(source),
                  turnCount=story.get('turnCount'), turns=[], pages=[], physical=[])
    for t in turns:
        text = ' '.join(t.get(k) or '' for k in ('prompt', 'inputDisplay', 'promptDisplay'))
        result['turns'].append([t['index'], signals(text), [cast.get(i) for i in t.get('addedCast', [])]])
    history, seen, mapping, art = [], {}, {}, {}
    for p in pages:
        n, scene, text = p['pageNumber'], p['scene'], p['text']
        tokens = tuple(words(text))
        match = SequenceMatcher(None, history, tokens, autojunk=False).find_longest_match()
        result['pages'].append(dict(page=n, words=len(tokens), mentions=signals(text),
            sceneMentions=signals(json.dumps(scene)), cast=[cast.get(i) for i in scene['presentCast']],
            extras=len(scene.get('supportingFigures', [])), duplicateOf=seen.get(tokens),
            longestEarlierPhraseWords=match.size))
        if tokens:
            seen.setdefault(tokens, n)
        history.extend(tokens)
    result['repeatedManuscriptWindows'] = repeats(history)
    for p in physical:
        n, m, url = p['pageNumber'], p.get('manuscriptPage'), p.get('artUrl')
        result['physical'].append([n, m, mapping.get(m), art.get(url), bool(url)])
        if m is not None:
            mapping.setdefault(m, n)
        if url:
            art.setdefault(url, n)
    return result


def report(book_id):
    if not re.fullmatch(r'bk_[a-f0-9]{24}', book_id):
        raise ValueError()
    path = 'books/' + book_id
    book = checked(get(path))
    story_id, manuscript_id = book['storyId'], book['manuscriptId']
    if not all(re.fullmatch(r'[A-Za-z0-9_-]{1,200}', v) for v in (story_id, manuscript_id)):
        raise ValueError()
    s, m = 'stories/' + story_id, 'manuscripts/' + manuscript_id
    story, manuscript = checked(get(s)), checked(get(m))
    if manuscript['storyId'] != story_id or any(d['childId'] != book['childId'] for d in (story, manuscript)):
        raise ValueError()
    return analyse(story, rows(s+'/turns', 'index'), rows(m+'/pages', 'pageNumber'),
                   rows(path+'/pages', 'pageNumber'))


if __name__ == '__main__':
    try:
        print(json.dumps(report(os.environ['BOOK_ID'])))
    except HTTPError as exc:
        sys.exit(f'Firestore read failed (HTTP {exc.code})')
    except Exception:
        sys.exit('Check target secret, pilot ownership, document links and schema.')
