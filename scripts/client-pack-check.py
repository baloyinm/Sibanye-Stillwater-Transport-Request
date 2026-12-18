#!/usr/bin/env python3
"""Checks the client handover edition of the documentation pack (docs/guides/pack/pack-client.json) without issuing it.

The library builder (rules/user-guide-template 2.4.0) refuses a DRAFT client edition, and issuing is the owner's step, so
the committed file stays DRAFT. This builds a temporary copy marked ISSUED with --no-render --strict, so the client word
check (no vendor names, file paths, internal costs) runs now. Usage: LIBRARY=<Re-usable-Component clone> python3 scripts/client-pack-check.py
To issue (owner): set "status": "ISSUED", "approvedBy" and "nextReview" in pack-client.json, then run npm run guide:client.
"""
import json, os, subprocess, sys, tempfile
from pathlib import Path

pack = Path(__file__).resolve().parent.parent / "docs/guides/pack"
lib = os.environ.get("LIBRARY")
builder = Path(lib or "") / "rules/user-guide-template/pack/build_pack.py"
if not lib or not builder.exists():
    print("client pack check: NOT RUN (set LIBRARY to the Re-usable-Component clone)"); sys.exit(0)
cfg = json.loads((pack / "pack-client.json").read_text())
cfg["status"] = "ISSUED"
with tempfile.NamedTemporaryFile("w", suffix=".json", dir=pack, delete=False) as f:
    json.dump(cfg, f); tmp = f.name
try:
    r = subprocess.run([sys.executable, str(builder), tmp, "--strict", "--no-render"], capture_output=True, text=True)
finally:
    os.unlink(tmp)
out = (r.stdout + r.stderr).strip().splitlines()
for line in out:
    if line.startswith("PROBLEM"): print(line)
print("client pack check:", out[-1] if out else "no output")
sys.exit(1 if any(l.startswith("PROBLEM") for l in out) else 0)
