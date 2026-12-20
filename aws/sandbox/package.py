"""Build the disposable demo package locally without credentials or uploads."""
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

here = Path(__file__).resolve().parent
root = here.parents[1]
site = root / 'dist'
out = root / 'output' / 'sandbox'
out.mkdir(parents=True, exist_ok=True)
files = [f.relative_to(site).as_posix() for f in site.rglob('*') if f.is_file()]
if 'index.html' not in files or not all(
    re.fullmatch(r'(assets/)?[\w-]+\.(js|css|webp|woff2|html|svg)', name) for name in files
):
    raise SystemExit('Check dist before packaging.')
scripts = ''.join(f.read_text(encoding='utf-8') for f in site.glob('assets/*.js'))
if '/api/planner' not in scripts or '.execute-api.' in scripts:
    raise SystemExit('Build the frontend without external API overrides.')
with ZipFile(out / 'function.zip', 'w', ZIP_DEFLATED) as z:
    z.write(here / 'index.mjs', 'index.mjs')
    z.write(root / '.aws-sam/build/Planner/planner.cjs', 'planner.cjs')
    z.writestr('files.json', json.dumps(files))
    for name in files:
        z.write(site / name, 'site/' + name)
with ZipFile(out / 'DhoopWorkshop.zip', 'w', ZIP_DEFLATED) as z:
    z.write(here / 'template.yaml', 'template.yaml')
    z.write(out / 'function.zip', 'function.zip')
print('Packaged', len(files), 'public files and the SAM planner.')
