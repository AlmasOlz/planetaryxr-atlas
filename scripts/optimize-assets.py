"""Optional asset regeneration: python -m pip install Pillow==12.3.0"""
from PIL import Image
from pathlib import Path
import json

root = Path(__file__).resolve().parent.parent
out = root / 'assets' / 'optimized'
previews = root / 'assets' / 'marker-images'
out.mkdir(exist_ok=True)
previews.mkdir(exist_ok=True)
report = []
for src in sorted((root / 'assets' / 'textures').iterdir()):
    if src.suffix.lower() not in ('.jpg', '.png'): continue
    image = Image.open(src)
    original_size = image.size
    image.thumbnail((1024, 1024) if 'ring' in src.stem else (2048, 1024), Image.Resampling.LANCZOS)
    dest = out / (src.stem + '.webp')
    image.save(dest, 'WEBP', quality=84, method=6)
    report.append({'file': src.name, 'sourceBytes': src.stat().st_size, 'optimizedBytes': dest.stat().st_size, 'sourceSize': original_size, 'size': image.size})
for pat in sorted((root / 'assets' / 'markers').glob('*.pat')):
    values = list(map(int, pat.read_text().split()))
    assert len(values) == 3072, pat
    pixels = [(values[512+i], values[256+i], values[i]) for i in range(256)]
    # ARToolKit patternRatio=0.5: a 16px pattern inside a 32px black square.
    marker = Image.new('RGB', (40,40), 'white')
    marker.paste('black',(4,4,36,36))
    pattern = Image.new('RGB',(16,16))
    pattern.putdata(pixels)
    marker.paste(pattern,(12,12))
    marker.resize((640,640), Image.Resampling.NEAREST).save(previews / (pat.stem+'.png'))
(out / 'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'sourceBytes':sum(x['sourceBytes'] for x in report),'optimizedBytes':sum(x['optimizedBytes'] for x in report),'textures':len(report),'markers':len(list(previews.glob('*.png')))},indent=2))
