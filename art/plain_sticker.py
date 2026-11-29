# ⛔ 새 그림은 Codex에 처음부터 투명 배경(알파 PNG)으로 그리게 할 것 — 이 스크립트는 흰 배경으로 나온 옛 그림·웹 ChatGPT 그림용(우댕 11/29).
# 흰 배경 Codex 그림 → 글자 없는 투명 스티커 320 webp.
#   ① 바깥에 이어진 흰 배경 빼기 ② 그림에 둘러싸인 흰 칸(두 캐릭터 사이·다리 사이·하트 안·손잡이 안)도 빼기 ③ 가장자리 링.
#   /usr/bin/python3 art/plain_sticker.py <원본.png> <출력.webp> [흰 기준 238] [링 나눗수 60] [--no-pockets]
#   털이 흰 그림(꼼이)이 구멍 나면 249 40 으로. 글자 배지는 안 붙인다([[feedback-no-text-badge]]).
#   ⚠️ ②는 「평평한 순백」만 지운다(털은 결이 있어 안 걸림). 그래도 둥근 물건의 반짝이(비눗방울·전조등·트리 장식)가
#      걸릴 수 있으니, 만든 뒤 --check 로 지운 자리를 분홍으로 보고 이상하면 --no-pockets 로 다시 만든다.
#      (11/29 우댕 「또 투명하게 안 그렸어? 흰 찌꺼기」 — 세배·크리스마스 등 17장 고침)
import sys, numpy as np
from PIL import Image
from scipy import ndimage

def pockets(a, bg):
    """둘러싸인 흰 칸: 순백(≥252 평균, 흔들림 ≤2)·무채색, 그림의 0.01% 이상, 테두리가 어둡지 않은(눈 반짝이 아님) 덩어리."""
    mn = a.min(axis=2); ch = a.max(axis=2) - mn
    lab, n = ndimage.label((mn >= 244) & (ch <= 10) & ~bg)
    H, W = mn.shape; out = np.zeros_like(bg)
    for k in range(1, n + 1):
        m = lab == k
        if m.sum() < H * W * 0.0001: continue
        if not (mn[m].mean() >= 252 and mn[m].std() <= 2.0): continue
        ring = ndimage.binary_dilation(m, iterations=3) & ~m
        if np.median(mn[ring]) < 120: continue
        out |= m
    return out

def cut(path, thr=238, div=60, fill_pockets=True):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.int16); mn = a.min(axis=2)
    lab, _ = ndimage.label(mn > thr)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    if fill_pockets:
        lab0, _ = ndimage.label(mn > 238)
        e0 = set(np.unique(np.concatenate([lab0[0], lab0[-1], lab0[:, 0], lab0[:, -1]]))) - {0}
        bg = bg | pockets(a, np.isin(lab0, list(e0)))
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

def check(path, out):
    """남은 흰 칸 찾기: 불투명 순백 덩어리를 분홍으로 칠해 어두운 바탕에 저장."""
    im = Image.open(path).convert('RGBA'); a = np.asarray(im).astype(np.int16)
    mn = a[..., :3].min(axis=2); ch = a[..., :3].max(axis=2) - mn
    lab, n = ndimage.label((a[..., 3] > 240) & (mn >= 250) & (ch <= 6)); H, W = mn.shape
    v = Image.new('RGBA', im.size, (46, 52, 70, 255)); v.alpha_composite(im); v = np.asarray(v.convert('RGB')).copy()
    hits = 0
    for k in range(1, n + 1):
        m = lab == k
        if m.sum() >= H * W * 0.0006 and mn[m].std() <= 2: v[m] = (255, 0, 200); hits += 1
    Image.fromarray(v).save(out); print(f'{path}: 흰 덩어리 {hits}개 → {out}')

if __name__ == '__main__':
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    if '--check' in sys.argv:
        check(args[0], args[1]); sys.exit()
    src, out = args[0], args[1]
    thr = int(args[2]) if len(args) > 2 else 238
    div = int(args[3]) if len(args) > 3 else 60
    plain(cut(src, thr, div, fill_pockets='--no-pockets' not in sys.argv)).save(out, quality=86)
    print(out)
