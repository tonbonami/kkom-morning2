# 흰 배경 Codex 그림 → 글자 없는 투명 스티커 320 webp(바깥에 이어진 흰 배경만 빼기 + 가장자리 링).
#   /usr/bin/python3 art/plain_sticker.py <원본.png> <출력.webp> [흰 기준 238] [링 나눗수 60]
#   털이 흰 그림(꼼이)이 구멍 나면 249 40 으로. 글자 배지는 안 붙인다([[feedback-no-text-badge]]).
import sys, numpy as np
from PIL import Image
from scipy import ndimage

def cut(path, thr=238, div=60):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.int16); mn = a.min(axis=2)
    lab, _ = ndimage.label(mn > thr)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    al = np.where(bg, 0, 255).astype(np.uint8)
    ring = ndimage.binary_dilation(bg, iterations=2) & ~bg
    al[ring] = np.minimum(al[ring], np.clip((255 - mn) * 255 // div, 0, 255).astype(np.uint8)[ring])
    im = Image.fromarray(np.dstack([a.astype(np.uint8), al]))
    return im.crop(im.getbbox())

def plain(c, size=320, pad=12):
    k = min((size - 2 * pad) / c.width, (size - 2 * pad) / c.height)
    cc = c.resize((max(1, int(c.width * k)), max(1, int(c.height * k))), Image.LANCZOS)
    cv = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    cv.alpha_composite(cc, ((size - cc.width) // 2, size - pad - cc.height))
    return cv

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    thr = int(sys.argv[3]) if len(sys.argv) > 3 else 238
    div = int(sys.argv[4]) if len(sys.argv) > 4 else 60
    plain(cut(src, thr, div)).save(out, quality=86)
    print(out)
