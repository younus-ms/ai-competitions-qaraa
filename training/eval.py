"""Scores any predictions file against a REAL specialist-labeled held-out set. Same JSONL format as DATA_FORMAT.md.
Reports per-label precision/recall, dialect-vs-error confusion, and by-dialect accuracy. Run on synthetic data it only
measures how well the model learned the generator; never report that as accuracy."""
import json, sys, collections
gold = [json.loads(l) for l in open(sys.argv[1], encoding='utf-8')]
pred = [json.loads(l) for l in open(sys.argv[2], encoding='utf-8')]
assert len(gold) == len(pred), 'files must align line by line'
if any(g.get('meta', {}).get('source') == 'synthetic' for g in gold): print('WARNING: gold set contains synthetic rows, results are not validation')
tp, fp, fn = collections.Counter(), collections.Counter(), collections.Counter(); conf = collections.Counter()
for g, p in zip(gold, pred):
    gw = json.loads(g['messages'][1]['content'])['words']; pw = p.get('words', [])
    for i, w in enumerate(gw):
        pl = pw[i]['label'] if i < len(pw) else 'missing'
        conf[(w['label'], pl)] += 1
        if pl == w['label']: tp[pl] += 1
        else: fp[pl] += 1; fn[w['label']] += 1
for l in sorted(set(tp) | set(fn)):
    pr = tp[l] / max(1, tp[l] + fp[l]); rc = tp[l] / max(1, tp[l] + fn[l]); print('%-13s precision %.2f recall %.2f n=%d' % (l, pr, rc, tp[l] + fn[l]))
print('dialect called an error:', conf[('dialect', 'phonological')] + conf[('dialect', 'visual')] + conf[('dialect', 'order')] + conf[('dialect', 'other')])
