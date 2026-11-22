"""Generate a new ARToolKit marker; preserve all original .pat files."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
pattern = Image.new('L', (16, 16), 255)
draw = ImageDraw.Draw(pattern)
draw.ellipse((4, 4, 11, 11), fill=0)
draw.ellipse((6, 6, 9, 9), fill=255)
for x, y in [(13, 4), (13, 8), (12, 12), (8, 13), (4, 13), (2, 10), (1, 6), (4, 2)]:
    draw.rectangle((x, y, x+1, y+1), fill=0)
# An asymmetric orientation key helps avoid rotational ambiguity.
draw.rectangle((1, 1, 5, 2), fill=0)
draw.rectangle((1, 1, 2, 5), fill=0)
lines = []
for rotation in range(4):
    # Existing repository patterns use 0, +90, 180, +270 degree blocks.
    image = pattern.rotate(90 * rotation)
    for channel in range(3):
        for y in range(16):
            lines.append(' '.join(f'{image.getpixel((x, y)):3d}' for x in range(16)))
    lines.append('')
(root/'assets/markers/solar-system.pat').write_text('\n'.join(lines)+'\n', encoding='ascii')
preview = Image.new('RGB', (40, 40), 'white')
preview.paste('black', (4, 4, 36, 36))
preview.paste(pattern.convert('RGB'), (12, 12))
preview.resize((640, 640), Image.Resampling.NEAREST).save(root/'assets/marker-images/solar-system.png')
print('Created solar-system.pat and solar-system.png (patternRatio=0.5)')
