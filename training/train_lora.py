"""LoRA fine-tune of a small open multilingual model on the JSONL files. NOT RUN in this project (no GPU was available).
Needs: pip install transformers peft trl datasets accelerate bitsandbytes ; a GPU with ~16 GB VRAM for a 7B model in 4-bit (QLoRA),
or ~6-8 GB for a 1.5B-3B model. Check the base model's license before use.
Usage: python train_lora.py --base Qwen/Qwen2.5-3B-Instruct --train train.synthetic.jsonl [--real real.train.jsonl]"""
import argparse
from datasets import load_dataset, concatenate_datasets
from peft import LoraConfig
from trl import SFTTrainer, SFTConfig
ap = argparse.ArgumentParser()
ap.add_argument('--base', default='Qwen/Qwen2.5-3B-Instruct'); ap.add_argument('--train', required=True)
ap.add_argument('--real', default=None, help='specialist-labeled data; strongly recommended'); ap.add_argument('--out', default='qaraa-lora')
a = ap.parse_args()
ds = load_dataset('json', data_files=a.train)['train']
if a.real:
    real = load_dataset('json', data_files=a.real)['train']
    ds = concatenate_datasets([ds, real] + [real] * 4)  # upweight the real data
ds = ds.remove_columns([c for c in ds.column_names if c != 'messages'])
cfg = SFTConfig(output_dir=a.out, num_train_epochs=2, per_device_train_batch_size=2, gradient_accumulation_steps=8,
                learning_rate=2e-4, logging_steps=20, save_strategy='epoch', bf16=True)
SFTTrainer(model=a.base, train_dataset=ds, args=cfg,
           peft_config=LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules='all-linear', task_type='CAUSAL_LM')).train()
print('saved adapter to', a.out, '- evaluate with eval.py on REAL held-out data before any claim')
