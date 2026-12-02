"""Merge the seed_knowledge_expanded entries into knowledge_corpus.json."""
import json
import sys
import importlib.util

# Load the CORPUS list from seed_knowledge_expanded without executing main()
spec = importlib.util.spec_from_file_location("seed", "seed_knowledge_expanded.py")
mod = importlib.util.module_from_spec(spec)
# Stub boto3 so the import doesn't need AWS credentials
import types
boto3_stub = types.ModuleType("boto3")
boto3_stub.Session = lambda **kw: None
boto3_stub.client = lambda *a, **kw: None
sys.modules.setdefault("boto3", boto3_stub)
spec.loader.exec_module(mod)

new_entries = mod.CORPUS

with open("knowledge_corpus.json", encoding="utf-8") as f:
    existing = json.load(f)

existing_ids = {d["id"] for d in existing}
to_add = [e for e in new_entries if e["id"] not in existing_ids]
merged = existing + to_add

with open("knowledge_corpus.json", "w", encoding="utf-8") as f:
    json.dump(merged, f, ensure_ascii=False, indent=2)

print(f"Merged: {len(existing)} existing + {len(to_add)} new = {len(merged)} total")
