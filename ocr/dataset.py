"""Навчальні дані для розпізнавання символів на планах будинків.

Готового набору фотографій немає, тому символи малюються шрифтами цього комп'ютера,
а потім псуються так, як їх псують сканер і телефон: розмиття, шум, нахил, залишки ліній.
Шрифти поділено на три частини, що не перетинаються: навчання, перевірка, тест.
Отже, на тесті мережа бачить шрифти, яких не було під час навчання.
"""
import glob
import os
import random
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 16, 20                      # розмір входу мережі, як GW і GH у client/js/reader.js

# Клас -> символи, які після обрізання по контуру виглядають однаково (О, о та 0; З, з та 3).
CLASSES = {
    '0': '0oOоО', '1': '1lI|', '2': '2²', '3': '3зЗ', '4': '4', '5': '5', '6': '6б', '7': '7', '8': '8', '9': '9',
    'a': 'aа', 'b': 'b', 'c': 'cCсС', 'd': 'd', 'e': 'eе', 'f': 'f', 'g': 'g', 'h': 'h', 'і': 'iі', 'j': 'j',
    'k': 'kKкК', 'm': 'mMмМ', 'n': 'n', 'p': 'pPрР', 'q': 'q', 'r': 'r', 's': 'sS', 't': 't', 'u': 'uU',
    'v': 'vV', 'w': 'wW', 'x': 'xXхХ×', 'y': 'yуУY', 'z': 'zZ',
    'A': 'AА', 'B': 'BВ', 'D': 'D', 'E': 'EЕ', 'F': 'F', 'G': 'G', 'H': 'HНн', 'L': 'L', 'N': 'N', 'Q': 'Q', 'R': 'R', 'T': 'TТт',
    'в': 'в', 'г': 'гГ', 'д': 'дД', 'ж': 'жЖ', 'и': 'иИ', 'й': 'йЙ', 'л': 'лЛ', 'п': 'пП', 'ф': 'фФ', 'ц': 'цЦ',
    'ч': 'чЧ', 'ш': 'шШ', 'щ': 'щЩ', 'ь': 'ьЬ', 'ю': 'юЮ', 'я': 'яЯ', 'Б': 'Б', 'є': 'єЄ', 'ї': 'їЇ',
    '/': '/', '&': '&', 'm²': ['m²', 'м²'],
}
NAMES = list(CLASSES)
JUNK = len(NAMES)                  # останній клас: не символ (уламки ліній, дві літери разом)
SKIP = ('symbol', 'wingd', 'webd', 'marlett', 'segmdl', 'segoeic', 'seguiemj', 'holomdl', 'mtextra', 'refspcl', 'outlook', 'bssym')
# курсив і рукописні шрифти, де літери мають інші форми (т як m)
CURSIVE = ('segoesc', 'inkfree', 'gabriola', 'mistral', 'monotype', 'script', 'comic', 'mtcorsva', 'segoepr')


def draw(font, text):
    """Символ чорним по білому без полів, або None."""
    box = font.getbbox(text)
    if box[2] - box[0] < 1 or box[3] - box[1] < 4:
        return None
    im = Image.new('L', (box[2] - box[0] + 24, box[3] - box[1] + 24), 0)
    ImageDraw.Draw(im).text((12 - box[0], 12 - box[1]), text, 255, font=font)
    return im


def fonts():
    """Файли шрифтів, у яких справді є і цифри, і українські літери."""
    good = []
    for path in sorted(glob.glob('C:/Windows/Fonts/*.tt[fc]') + glob.glob('C:/Windows/Fonts/*.otf')):
        name = os.path.basename(path).lower()
        if name.startswith(SKIP) or any(c in name for c in CURSIVE):
            continue
        try:
            font = ImageFont.truetype(path, 40)
            if 'italic' in (font.getname()[1] or '').lower() or 'oblique' in (font.getname()[1] or '').lower():
                continue
            shapes = {c: np.asarray(draw(font, c)).tobytes() for c in '\uffff48жЖїЇщдєbЯ' if draw(font, c)}
            if len(shapes) >= 11 and len(set(shapes.values())) >= len(shapes) - 0 and shapes.get('ж') != shapes.get('\uffff'):
                good.append((font.getname()[0], path))
        except OSError:
            continue
    return good


def split(good, seed=1):
    """Ділимо за родинами, щоб Arial Bold не опинився в тесті, коли Arial був у навчанні."""
    families = sorted({f for f, _ in good})
    random.Random(seed).shuffle(families)
    n = max(3, round(len(families) * .15))
    of = lambda part: [p for f, p in good if f in part]
    return of(families[2 * n:]), of(families[n:2 * n]), of(families[:n]), families[:n]


def crop(ink):
    """Те саме обрізання і зменшення до 16×20, що й у guess() у reader.js. ink: 0 папір, 1 чорнило."""
    ys, xs = np.where(ink > .45)
    if not len(ys) or ys.max() - ys.min() < 3:
        return None
    y0, x0, h, w = ys.min(), xs.min(), ys.max() - ys.min() + 1, xs.max() - xs.min() + 1
    k = H / h
    kx = min(k, W / w)
    ox = (W - w * kx) / 2
    part = np.pad(ink[y0:y0 + h, x0:x0 + w], 4)
    ty = np.clip((np.arange(H * 3) / 3 + 1 / 6) / k - .5, -2, h + 1) + 4
    tx = np.clip((np.arange(W * 3) / 3 + 1 / 6 - ox) / kx - .5, -2, w + 1) + 4
    iy, ix = np.floor(ty).astype(int), np.floor(tx).astype(int)
    v, u = (ty - iy)[:, None], (tx - ix)[None]
    at = lambda a, b: part[np.ix_(a, b)]
    s = (at(iy, ix) * (1 - u) + at(iy, ix + 1) * u) * (1 - v) + (at(iy + 1, ix) * (1 - u) + at(iy + 1, ix + 1) * u) * v
    return s.reshape(H, 3, W, 3).mean((1, 3)) * 2 - 1, min(2, w / h) - .5


def damage(im, r, junk=False):
    """Псує малюнок так, як це робить сканер або камера."""
    if r.random() < .5:
        im = im.rotate(r.uniform(-4, 4), Image.BICUBIC)
    if r.random() < .35:                                                # товстіші або тонші штрихи
        im = im.filter(ImageFilter.MaxFilter(3) if r.random() < .6 else ImageFilter.MinFilter(3))
    size = r.choice([9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 34, 40])
    k = size / max(1, im.height - 24)
    im = im.resize((max(3, round(im.width * k * r.uniform(.85, 1.15))), max(6, round(im.height * k))), Image.BOX if k < .5 else Image.BICUBIC)
    if r.random() < .6:
        im = im.filter(ImageFilter.GaussianBlur(r.uniform(.2, .035 * size + .25)))
    a = np.asarray(im, np.float32) / 255
    if r.random() < .5:
        a = a + np.random.default_rng(r.getrandbits(32)).normal(0, r.uniform(.02, .1), a.shape)
    if not junk and r.random() < .08:                                   # уламок розмірної лінії біля символу
        a = a.copy()
        a[-1 if r.random() < .5 else 0] = np.maximum(a[-1], r.uniform(.3, .8))
    return np.clip(a / max(.3, a.max()), 0, 1)


def rubbish(font, r):
    """Приклади для класу «не символ»."""
    kind = r.random()
    if kind < .45:                                                      # два символи злилися
        two = draw(font, r.choice('0123456789') + r.choice('0123456789абвгд'))
        return two
    im = Image.new('L', (64, 64), 0)
    d = ImageDraw.Draw(im)
    if kind < .75:                                                      # перехрестя, засічки, кути
        for _ in range(r.randint(2, 4)):
            d.line([r.randint(8, 56) for _ in range(4)], 255, r.randint(2, 6))
    elif kind < .9:                                                     # дуга дверей
        d.arc([r.randint(-30, 10), r.randint(-30, 10), r.randint(40, 90), r.randint(40, 90)], r.randint(0, 180), r.randint(200, 360), 255, r.randint(2, 5))
    else:                                                               # частина символу
        one = draw(font, r.choice('08BДЖШ'))
        if not one:
            return None
        return one.crop((0, 0, one.width, one.height // 2 + 4))
    return im


def batch(args):
    paths, count, seed = args
    r = random.Random(seed)
    X, A, Y = [], [], []
    ready = [ImageFont.truetype(p, 56) for p in paths]
    while len(Y) < count:
        font = r.choice(ready)
        y = JUNK if r.random() < .06 else r.randrange(10) if r.random() < .25 else r.randrange(JUNK)       # цифри потрібні найчастіше
        im = rubbish(font, r) if y == JUNK else draw(font, r.choice(CLASSES[NAMES[y]]))
        got = im and crop(damage(im, r, y == JUNK))
        if got:
            X.append(got[0]); A.append(got[1]); Y.append(y)
    return np.asarray(X, np.float32), np.asarray(A, np.float32), np.asarray(Y, np.int64)


def make(paths, count, seed, workers=12):
    part = 5000
    jobs = [(paths, min(part, count - i), seed * 100000 + i) for i in range(0, count, part)]
    with ProcessPoolExecutor(workers) as pool:
        got = list(pool.map(batch, jobs))
    return tuple(np.concatenate(z) for z in zip(*got))
