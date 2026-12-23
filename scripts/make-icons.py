# Makes this app's logo, favicon and phone icons from brand/app-brand.json with the library component
# ui/brand-asset-pack-script (app_mark.py): one settings file, contrast-checked, files written where they live.
#   REUSABLE_LIB=/path/to/re-usable-component python3 scripts/make-icons.py
import os, subprocess, sys, tempfile
lib = os.environ.get("REUSABLE_LIB") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "re-usable-component")
tool = os.path.join(lib, "ui", "brand-asset-pack-script", "app_mark.py")
if not os.path.exists(tool):
    sys.exit("set REUSABLE_LIB to a clone of the component library (needs ui/brand-asset-pack-script 1.6.0 or later)")
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.exit(subprocess.call([sys.executable, tool, os.path.join(root, "brand", "app-brand.json"), tempfile.mkdtemp(), "--install", root]))
