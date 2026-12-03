#!/usr/bin/python3
# 피켓 꿀됑 — Codex 그림(빈 피켓)에 주아체 글자를 얹고 서랍 크기(320 webp)로 만든다.
# 쓰는 법: /usr/bin/python3 make_picket.py <입력.png> <출력이름> "줄1" "줄2" [색모드]
#   색모드: red(둘째 줄 빨강, 기본) | brown(둘 다 갈색)
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

JUA = '/System/Library/AssetsV2/com_apple_MobileAsset_Font8/b37171b0cb7d2044e39dd8001c23a0e540f91207.asset/AssetData/BMJua-Regular.otf'
BROWN = (74, 51, 40)
RED = (214, 64, 48)


def dehaze(im):
    """Codex 투명 그림의 옅은 안개 정리: 몸에서 3px 넘게 떨어진 옅은 알파는 0, 거의 불투명은 255."""
    a = np.array(im).astype(np.int32)
    al = a[:, :, 3]
    solid = al >= 200
    near = ndimage.maximum_filter(solid.astype(np.uint8), size=7) > 0
    al[(al < 120) & ~near] = 0
    al[al >= 240] = 255
    a[:, :, 3] = al
    return Image.fromarray(a.astype(np.uint8))


def find_board(im):
    """가장 큰 밝은(크림·흰) 덩어리 = 피켓 판. 안쪽 구멍까지 채운 뒤 테두리 상자."""
    a = np.array(im).astype(np.int32)
    rgb, al = a[:, :, :3], a[:, :, 3]
    mx, mn = rgb.max(2), rgb.min(2)
    m = (al >= 250) & (mn >= 205) & ((mx - mn) <= 45)
    m = ndimage.binary_opening(m, iterations=2)
    lab, n = ndimage.label(m)
    if n == 0:
        raise SystemExit('판을 못 찾음')
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    comp = ndimage.binary_fill_holes(lab == k)
    ys, xs = np.where(comp)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    fill = comp.sum() / ((x1 - x0 + 1) * (y1 - y0 + 1))
    return (x0, y0, x1, y1), fill


def put_text(im, box, lines, mode):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    ix0, ix1 = x0 + w * 0.06, x1 - w * 0.06
    iy0, iy1 = y0 + h * 0.09, y1 - h * 0.09
    iw, ih = ix1 - ix0, iy1 - iy0
    d = ImageDraw.Draw(im)
    gap = 0.10
    size = 400
    while size > 10:
        f = ImageFont.truetype(JUA, size)
        bbs = [d.textbbox((0, 0), t, font=f) for t in lines]
        lw = max(b[2] - b[0] for b in bbs)
        lh = [b[3] - b[1] for b in bbs]
        tot = sum(lh) + gap * size * (len(lines) - 1)
        if lw <= iw and tot <= ih:
            break
        size -= 4
    colors = [BROWN, RED] if mode == 'red' else [BROWN, BROWN]
    y = iy0 + (ih - tot) / 2
    for t, bb, hh, c in zip(lines, bbs, lh, colors):
        x = ix0 + (iw - (bb[2] - bb[0])) / 2 - bb[0]
        d.text((x, y - bb[1]), t, font=f, fill=c + (255,))
        y += hh + gap * size
    return size


def to_sticker(im, out_webp, side=320, inner=300):
    al = np.array(im)[:, :, 3]
    ys, xs = np.where(al > 8)
    crop = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    s = inner / max(crop.size)
    crop = crop.resize((max(1, round(crop.width * s)), max(1, round(crop.height * s))), Image.LANCZOS)
    can = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    can.alpha_composite(crop, ((side - crop.width) // 2, (side - crop.height) // 2))
    can.save(out_webp, 'WEBP', quality=86, method=6)
    return can


if __name__ == '__main__':
    src, name, l1, l2 = sys.argv[1:5]
    mode = sys.argv[5] if len(sys.argv) > 5 else 'red'
    im = dehaze(Image.open(src).convert('RGBA'))
    box, fill = find_board(im)
    print('판', box, '채움 %.2f' % fill)
    size = put_text(im, box, [l1, l2], mode)
    print('글자 크기', size)
    os.makedirs('out', exist_ok=True)
    im.save(f'out/{name}-full.png')
    to_sticker(im, f'out/{name}.webp')
