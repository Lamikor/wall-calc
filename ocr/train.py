"""Навчання мережі, що читає символи на планах.  Запуск: python ocr/train.py

Мережа: вхід 16×20 -> згортка 3×3 (10 каналів) -> максимум 2×2 -> згортка 3×3 (20 каналів)
-> максимум 2×2 -> 112 нейронів -> класи. Результат: client/js/glyphs.js та ocr/report.json.
"""
import argparse
import base64
import json
import os
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

import dataset as D

HERE = os.path.dirname(os.path.abspath(__file__))
C1, C2, HID = 10, 20, 112


class GlyphNet(nn.Module):
    def __init__(self, classes):
        super().__init__()
        self.a = nn.Conv2d(1, C1, 3, padding=1)
        self.b = nn.Conv2d(C1, C2, 3, padding=1)
        self.c = nn.Linear(C2 * 5 * 4 + 1, HID)                         # +1: відношення ширини до висоти
        self.d = nn.Linear(HID, classes)
        self.drop = nn.Dropout(.15)

    def forward(self, x, aspect):
        x = F.max_pool2d(F.relu(self.a(x)), 2)
        x = F.max_pool2d(F.relu(self.b(x)), 2)
        x = x.permute(0, 2, 3, 1).flatten(1)                            # порядок рядок-стовпець-канал, як у reader.js
        return self.d(self.drop(F.relu(self.c(torch.cat([x, aspect[:, None]], 1)))))


def tensors(data, dev):
    X, A, Y = data
    return torch.from_numpy(X)[:, None].to(dev), torch.from_numpy(A).to(dev), torch.from_numpy(Y).to(dev)


@torch.no_grad()
def predict(net, X, A):
    net.eval()
    return torch.cat([net(X[i:i + 8192], A[i:i + 8192]).argmax(1) for i in range(0, len(X), 8192)])


def pack(w, axis_out):
    """Ваги стискаються до цілих -127..127 з одним множником на кожен вихід."""
    w = np.moveaxis(w, axis_out, -1)
    s = np.abs(w).reshape(-1, w.shape[-1]).max(0) / 127
    q = np.clip(np.round(w / s), -127, 127).astype(np.int8)
    return base64.b64encode(q.tobytes()).decode(), base64.b64encode(s.astype('<f4').tobytes()).decode(), np.moveaxis(q * s, -1, axis_out)


def export(net, path):
    out = {'k': [C1, C2], 'h': HID, 'cls': D.NAMES}
    with torch.no_grad():
        # reader.js чекає порядок: рядок, стовпець, вхідний канал, вихідний канал
        for k, layer in zip('abcd', (net.a, net.b, net.c, net.d)):
            w = layer.weight.cpu().numpy()
            w = w.transpose(2, 3, 1, 0) if w.ndim == 4 else w.T
            out['w' + k], out['s' + k], back = pack(w, -1)
            back = back.transpose(3, 2, 0, 1) if back.ndim == 4 else back.T
            layer.weight.copy_(torch.from_numpy(np.ascontiguousarray(back.astype(np.float32))))        # далі міряємо вже стиснуту мережу
            out['b' + k] = base64.b64encode(layer.bias.cpu().numpy().astype('<f4').tobytes()).decode()
    with open(path, 'w', encoding='utf-8') as f:
        f.write('// Ваги мережі для читання символів. Створено скриптом ocr/train.py, вручну не змінювати.\n')
        f.write('const GLYPHS = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
        f.write("if (typeof module !== 'undefined') module.exports = GLYPHS;\n")


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--samples', type=int, default=600_000)
    p.add_argument('--epochs', type=int, default=25)
    p.add_argument('--out', default=os.path.join(HERE, '..', 'client', 'js', 'glyphs.js'))
    o = p.parse_args()
    torch.manual_seed(1)
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    t0 = time.time()
    good = D.fonts()
    train, val, test, held = D.split(good)
    print(f'шрифтів: {len(train)} навчання, {len(val)} перевірка, {len(test)} тест ({", ".join(held)}); {dev}', flush=True)
    X, A, Y = tensors(D.make(train, o.samples, 1), dev)
    Xv, Av, Yv = tensors(D.make(val, 40_000, 2), dev)
    Xt, At, Yt = tensors(D.make(test, 40_000, 3), dev)
    print(f'дані готові за {time.time() - t0:.0f} с', flush=True)

    net = GlyphNet(len(D.NAMES) + 1).to(dev)
    size, log = 512, []
    steps = o.epochs * (len(X) // size)
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-4)
    plan = torch.optim.lr_scheduler.OneCycleLR(opt, 6e-3, total_steps=steps)
    best, keep = 0, None
    for epoch in range(o.epochs):
        net.train()
        total = 0.
        order = torch.randperm(len(X), device=dev)
        for i in range(0, len(X) - size + 1, size):
            j = order[i:i + size]
            loss = F.cross_entropy(net(X[j], A[j]), Y[j], label_smoothing=.02)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            plan.step()
            total += loss.item()
        acc = (predict(net, Xv, Av) == Yv).float().mean().item()
        log.append({'epoch': epoch + 1, 'loss': round(total / (len(X) // size), 4), 'val': round(acc, 4)})
        print(log[-1], flush=True)
        if acc > best:                                                  # залишаємо найкращу мережу за перевіркою, тест не чіпаємо
            best, keep = acc, {k: v.clone() for k, v in net.state_dict().items()}
    net.load_state_dict(keep)
    export(net, o.out)

    got = predict(net, Xt, At)
    ok, names = got == Yt, D.NAMES + ['—']
    digit = Yt < 10
    pairs = {}
    for a, b in zip(Yt[~ok].tolist(), got[~ok].tolist()):
        pairs[names[a] + ' → ' + names[b]] = pairs.get(names[a] + ' → ' + names[b], 0) + 1
    report = {
        'fonts': {'train': len(train), 'val': len(val), 'test': len(test), 'test_families': held},
        'samples': {'train': len(X), 'val': len(Xv), 'test': len(Xt)},
        'parameters': sum(q.numel() for q in net.parameters()), 'classes': len(names),
        'val_accuracy': round(best, 4), 'test_accuracy': round(ok.float().mean().item(), 4),
        'test_digits': round(ok[digit].float().mean().item(), 4),
        'per_class': {names[k]: round(ok[Yt == k].float().mean().item(), 3) for k in range(len(names))},
        'worst_pairs': dict(sorted(pairs.items(), key=lambda q: -q[1])[:15]),
        'history': log, 'seconds': round(time.time() - t0),
    }
    with open(os.path.join(HERE, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print({k: report[k] for k in ('test_accuracy', 'test_digits', 'worst_pairs', 'seconds')}, flush=True)


if __name__ == '__main__':
    main()
