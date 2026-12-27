"""Малює приклад плану для розпізнавання: client/img/plan.png. Розміри відомі, тому за ним перевіряється tests/sample.test.js."""
import os
import zlib
from PIL import Image, ImageDraw, ImageFont
K, M = 110, 190                                   # точок на метр, поле
W, H = 10.0, 8.0
im = Image.new('L', (int(W * K + 2 * M), int(H * K + 2 * M)), 255)
d = ImageDraw.Draw(im)
font = lambda s: ImageFont.truetype('C:/Windows/Fonts/arial.ttf', s)
P = lambda x, y: (round(M + x * K), round(M + y * K))
wall = lambda a, b, c, e: d.rectangle([P(a, b), (P(c, e)[0] - 1, P(c, e)[1] - 1)], fill=40)
hole = lambda a, b, c, e: d.rectangle([P(a, b), (P(c, e)[0] - 1, P(c, e)[1] - 1)], fill=255)
for r in [(0, 0, W, .4), (0, H - .4, W, H), (0, 0, .4, H), (W - .4, 0, W, H), (.4, 3.94, W - .4, 4.06), (4.94, .4, 5.06, 3.94), (3.44, 4.06, 3.56, H - .4), (6.94, 4.06, 7.06, H - .4)]:
    wall(*r)


def window(x, y, w, h):
    hole(x, y, x + w, y + h)
    a, b = P(x, y), P(x + w, y + h)
    d.rectangle([a, b], outline=40, width=2)
    m = ((a[0] + b[0]) // 2, (a[1] + b[1]) // 2)
    d.line([(a[0], m[1]), (b[0], m[1])] if w > h else [(m[0], a[1]), (m[0], b[1])], fill=40, width=2)


for r in [(1.4, 0, 1.5, .4), (6, 0, 1.5, .4), (1.2, H - .4, 1.5, .4), (W - .4, 5.5, .4, .6)]:
    window(*r)


def door(x, y, w, thick, upright, side):
    """Отвір, полотно й дуга. side: у який бік відчиняється, 1 вниз або вправо, -1 вгору або вліво."""
    hole(*((x, y, x + thick, y + w) if upright else (x, y, x + w, y + thick)))
    if upright:
        c = (x + (thick if side > 0 else 0), y)
        d.line([P(*c), P(c[0] + side * w, c[1])], fill=40, width=5)
        d.arc([P(c[0] - w, c[1] - w), P(c[0] + w, c[1] + w)], *((0, 90) if side > 0 else (90, 180)), fill=40, width=2)
    else:
        c = (x, y + (thick if side > 0 else 0))
        d.line([P(*c), P(c[0], c[1] + side * w)], fill=40, width=5)
        d.arc([P(c[0] - w, c[1] - w), P(c[0] + w, c[1] + w)], *((0, 90) if side > 0 else (270, 360)), fill=40, width=2)


door(4.8, H - .4, 1.0, .4, False, -1)
door(3.8, 3.94, .9, .12, False, -1)
door(5.5, 3.94, .9, .12, False, -1)
door(3.44, 5.2, .9, .12, True, -1)
door(6.94, 5.2, .8, .12, True, 1)


def chain(points, at, upright=False):
    """Розмірна лінія із засічками та числами в міліметрах."""
    line = lambda a, b: d.line([P(at, a), P(at, b)] if upright else [P(a, at), P(b, at)], fill=60, width=2)
    line(points[0], points[-1])
    for p in points:
        x, y = P(at, p) if upright else P(p, at)
        d.line([(x - 8, y + 8), (x + 8, y - 8)], fill=40, width=3)
        d.line([(x - 14, y), (x + 14, y)] if upright else [(x, y - 14), (x, y + 14)], fill=60, width=2)
    for a, b in zip(points, points[1:]):
        text, f = str(round((b - a) * 1000)), font(24)
        box = d.textbbox((0, 0), text, font=f)
        t = Image.new('L', (box[2] + 4, box[3] + 4), 255)
        ImageDraw.Draw(t).text((2, 2), text, 40, font=f)
        x, y = P(at, (a + b) / 2) if upright else P((a + b) / 2, at)
        if upright:
            t = t.rotate(90, expand=True)
            im.paste(t, (x - t.width - 6, y - t.height // 2))
        else:
            im.paste(t, (x - t.width // 2, y - t.height - 6))


chain([0, 1.4, 2.9, 6, 7.5, 10], -.55)
chain([0, 10], -1.1)
chain([0, 8], -.7, True)
chain([0, 1.2, 2.7, 4.8, 5.8, 10], 8.75)
chain([0, 5.5, 6.1, 8], 10.95, True)
for name, x, y in [('Вітальня', 2.7, 1.9), ('Кухня', 7.3, 1.9), ('Спальня', 1.9, 6.2), ('Коридор', 5.25, 5.4), ('Санвузол', 8.4, 6.6)]:
    d.text(P(x, y), name, 40, font=font(30), anchor='mm')
out = os.path.join(os.path.dirname(__file__), '..', 'client', 'img', 'plan.png')
im.save(out, optimize=True)
open(os.path.join(os.path.dirname(__file__), '..', 'tests', 'sample.bin'), 'wb').write(zlib.compress(b'%d %d\n' % im.size + im.tobytes(), 9))
print(im.size, os.path.getsize(out))
