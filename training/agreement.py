"""Inter-annotator agreement between two specialists on the same readings (JSONL from the app's review export).
Rows are matched by line order after sorting on (child, passage, reading); mismatched sets stop the run.
Reports word-level Cohen's kappa, percent agreement, and the dialect-vs-error disagreement count (the key one).
Usage: python agreement.py annotatorA.jsonl annotatorB.jsonl"""
import json, sys, collections
def load(p):
    rows = [json.loads(l) for l in open(p, encoding='utf-8')]
    return sorted(rows, key=lambda r: (r['meta'].get('child', ''), r['messages'][0]['content']))
def labels(r): return [w['label'] for w in json.loads(r['messages'][1]['content'])['words']]
def kappa(a, b):
    n = len(a); po = sum(x == y for x, y in zip(a, b)) / n
    ca, cb = collections.Counter(a), collections.Counter(b)
    pe = sum(ca[k] * cb[k] for k in set(a) | set(b)) / (n * n)
    return po, (1.0 if pe == 1 else (po - pe) / (1 - pe))
if __name__ == '__main__':
    A, B = load(sys.argv[1]), load(sys.argv[2])
    if [r['messages'][0]['content'] for r in A] != [r['messages'][0]['content'] for r in B]: sys.exit('annotators did not label the same readings')
    a, b = [], []
    for x, y in zip(A, B): a += labels(x); b += labels(y)
    po, k = kappa(a, b)
    iserr = lambda l: l not in ('ok', 'dialect')
    dv = sum((x == 'dialect' and iserr(y)) or (y == 'dialect' and iserr(x)) for x, y in zip(a, b))
    print('words %d  agreement %.3f  kappa %.3f  dialect-vs-error disagreements %d' % (len(a), po, k, dv))
    print('guide: kappa < 0.6 means the label definitions need revising before any model or score is evaluated')
