"""Synthetic bootstrap data for dialect-aware Arabic reading-error classification.
Labels come from HOW each example was built (which perturbation was applied), not from the rule engine.
IMPORTANT: this is NOT real child data. A model trained on it learns these perturbation rules only.
It cannot be used to claim accuracy. Real labeled readings from specialists are required (see DATA_FORMAT.md)."""
import json, random, re, sys
random.seed(7)
src = open('../js/data/lexicon.js', encoding='utf-8').read()
passages = re.findall(r"text: '([^']+)'", src)
DIALECT = {'egypt': {'ق': ['ء'], 'ث': ['ت', 'س'], 'ذ': ['د', 'ز'], 'ظ': ['ز']}, 'gulf': {'ج': ['ي'], 'ض': ['ظ']}}
PHON = ['طت', 'صس', 'ضد', 'قك', 'سش', 'عغ', 'حه', 'فق']
VIS = ['بتثني', 'جحخ']
def swap(ch, groups):
    for g in groups:
        if ch in g:
            return random.choice([c for c in g if c != ch])
def sub_word(w, table_fn):
    idx = [i for i, c in enumerate(w) if table_fn(c)]
    if not idx: return None
    i = random.choice(idx); return w[:i] + table_fn(w[i]) + w[i+1:]
def make(dialect):
    words = random.choice(passages).split(); out = []
    consistent = random.random() < 0.7  # child applies the dialect rule every time
    labels = []
    for w in words:
        read, lab = w, 'ok'
        r = random.random()
        if dialect != 'none' and r < 0.6:
            tab = DIALECT[dialect]
            n = sub_word(w, lambda c: random.choice(tab[c]) if c in tab else None)
            if n and (consistent or random.random() < 0.5): read, lab = n, 'dialect'
        elif r < 0.75:
            n = sub_word(w, lambda c: swap(c, PHON)); 
            if n: read, lab = n, 'phonological'
        elif r < 0.82:
            n = sub_word(w, lambda c: swap(c, VIS))
            if n: read, lab = n, 'visual'
        elif r < 0.87 and len(w) > 3:
            i = random.randrange(1, len(w) - 2); read, lab = w[:i] + w[i+1] + w[i] + w[i+2:], 'order'
        elif r < 0.90:
            read, lab = '', 'omission'
        out.append({'target': w, 'read': read, 'label': lab})
    reading = ' '.join(o['read'] for o in out if o['read'])
    return {'passage': ' '.join(words), 'reading': reading, 'dialect': dialect, 'words': out, 'source': 'synthetic'}
def to_chat(ex):
    user = ('Child dialect: %s. TARGET: %s\nREAD: %s\nLabel each target word: ok, dialect, phonological, visual, order, omission, other. JSON only.'
            % (ex['dialect'], ex['passage'], ex['reading']))
    return {'messages': [{'role': 'user', 'content': user},
                         {'role': 'assistant', 'content': json.dumps({'words': ex['words']}, ensure_ascii=False)}],
            'meta': {'source': ex['source'], 'dialect': ex['dialect']}}
if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 2000
    with open('train.synthetic.jsonl', 'w', encoding='utf-8') as f:
        for k in range(n):
            f.write(json.dumps(to_chat(make(random.choice(['none', 'egypt', 'gulf']))), ensure_ascii=False) + '\n')
    print('wrote', n, 'synthetic examples (NOT real data)')
