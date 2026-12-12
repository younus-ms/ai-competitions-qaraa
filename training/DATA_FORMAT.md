# Training data format (one JSON object per line)
{"messages":[{"role":"user","content":"Child dialect: egypt. TARGET: <passage>\nREAD: <what the child said, as pronounced>\nLabel each target word ... JSON only."},
             {"role":"assistant","content":"{\"words\":[{\"target\":\"قال\",\"read\":\"ءال\",\"label\":\"dialect\"}, ...]}"}],
 "meta":{"source":"real|synthetic","dialect":"egypt|gulf|none","annotator":"id","consent":true}}
Labels: ok, dialect, phonological, visual, order, omission, other.

## What counts as real data
Readings recorded or typed from actual children, with parent consent and no names, labeled by a speech-language pathologist or special-education teacher
(ideally two annotators, with agreement reported). Hold out at least 20% of children (not just sentences) as the test set.
Until that exists, nothing trained here may be described as validated.
## Honest status
- gen_synthetic.py: run and checked (see README). Labels come from how each example was made, so a model learns the generator's rules.
- train_lora.py, Modelfile: written, NOT run (no GPU here).
- eval.py: run only on a synthetic self-check; has not seen real data.
