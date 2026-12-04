# 꿀됑 「배불러」 — Codex 투명 PNG 3안 → 손질 → 320 webp(글자 없음 / 「배불러」 배지) + 미리보기 판.
# 손질: ① 몸 안쪽 알파가 250~254라 살짝 비침 → 240 이상은 255로 ② 알파 10 미만 안개는 0
#       ③ B안 꿀단지 무늬가 미키마우스 머리처럼 보여 지움(주변 색으로 메움).
# 배지는 set16/make_sticker.py badge()(사이담 add-emo-label.mjs 규칙: Jua·#64493D·흰 테두리 0.05·위 24% 띠·-4도).
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'set16'))
from make_sticker import badge, W, H, BAND

def clean(path, jar_box=None):
    a = np.array(Image.open(path).convert('RGBA')).astype(np.float32)
    al = a[..., 3]
    al[al >= 240] = 255; al[al < 10] = 0
    if jar_box:
        x0, y0, x1, y1 = jar_box
        rgb = a[..., :3].astype(np.float64)
        # 무늬 자리를 타원으로 통째로 덮고(테두리 갈색 띠는 상자 밖), 단지 몸통만 남긴다.
        yy, xx = np.mgrid[0:al.shape[0], 0:al.shape[1]]
        cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
        m = (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1) & (al > 200)
        # 테두리 값에서 안쪽으로 고르게 번지게(라플라스 채움) — 흐림 평균은 위쪽 하이라이트를 끌어와 얼룩이 졌다.
        pad = 6; ys, xs = np.where(m); sy = slice(ys.min() - pad, ys.max() + pad + 1); sx = slice(xs.min() - pad, xs.max() + pad + 1)
        mm = m[sy, sx]; sub = rgb[sy, sx].copy()
        sub[mm] = sub[~mm & (al[sy, sx] > 200)].mean(0)
        for _ in range(3000):
            avg = (np.roll(sub, 1, 0) + np.roll(sub, -1, 0) + np.roll(sub, 1, 1) + np.roll(sub, -1, 1)) / 4
            sub[mm] = avg[mm]
        # 붓 자국 결은 원래 단지 몸통의 잔결을 조금 되살린다(완전 매끈하면 플라스틱처럼 보임)
        rng = np.random.default_rng(3); sub[mm] += rng.normal(0, 2.0, (mm.sum(), 1))
        rgb[sy, sx] = sub
        a[..., :3] = rgb
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def sticker(im, text):
    box = im.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox(); im = im.crop(box)
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gap = int(H * 0.04)
    if text:
        bd = badge(text, int(H * BAND * 0.62)); bx = (W - bd.size[0]) // 2; by = max(0, int(H * BAND * 0.5) - bd.size[1] // 2)
        top = by + bd.size[1]
    else:
        bd = None; top = int(H * 0.05)
    k = min(W * 0.90 / im.size[0], (H - gap - top) / im.size[1])
    im = im.resize((max(1, int(im.size[0] * k)), max(1, int(im.size[1] * k))), Image.LANCZOS)
    c.alpha_composite(im, ((W - im.size[0]) // 2, H - im.size[1] - gap))
    if bd: c.alpha_composite(bd, (bx, by))
    return c

if __name__ == '__main__':
    out = os.path.join(HERE, 'clean'); os.makedirs(out, exist_ok=True)
    jar = {'b': (45, 805, 145, 915)}
    tiles = []
    for k in 'abc':
        im = clean(os.path.join(HERE, f'full-{k}.png'), jar.get(k))
        im.save(os.path.join(out, f'full-{k}.png'))
        for text, tag in (('', ''), ('배불러', '-label')):
            s = sticker(im, text); s.save(os.path.join(out, f'full-{k}{tag}.webp'), format='WEBP', quality=86, method=6)
            tiles.append(s)
    # 미리보기: 줄 = 밝은 대화창 / 어두운 대화창, 칸 = a·a글자·b·b글자·c·c글자
    P = 20; sheet = Image.new('RGB', (len(tiles) * (W + P) + P, 2 * (H + P) + P), (255, 255, 255))
    for r, bg in enumerate([(255, 244, 228), (40, 36, 40)]):
        for i, t in enumerate(tiles):
            x, y = P + i * (W + P), P + r * (H + P)
            cell = Image.new('RGBA', (W, H), bg + (255,)); cell.alpha_composite(t); sheet.paste(cell.convert('RGB'), (x, y))
    sheet.save(os.path.join(HERE, 'full-options.jpg'), quality=86)
    print('ok', out)
