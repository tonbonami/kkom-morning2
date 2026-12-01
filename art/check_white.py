# 새 스티커·이모티콘을 앱에 넣기 전에 흰 찌꺼기 검사 — 12/1 우댕 「최근 이모티콘 하얀 찌꺼기 전수 조사해. 일 똑바로 안 하냐?」
#   전수 조사(191장)에서 19장이 걸렸다: 다리 사이·발밑에 갇힌 흰 칸 10, 발밑 흰 바닥·그림자 7, 거칠게 잘린 배경 빛 2.
#   /usr/bin/python3 art/check_white.py public/emo/새팩/*.webp
# 장마다(움직이는 그림은 모든 장면) 잰다:
#   알파   투명 채널이 있나(없으면 배경째 — 일부러 배경 있는 장면 그림이 아니면 실패)
#   아래칸 그림 아래 40% 안의 평평한 순백 덩어리(≥30칸, 어두운 테두리 안 눈 반짝이 제외) — 다리 사이 흰 칸
#   바닥   맨 아래 15% 안에서 바깥 투명과 맞닿은 무채색 흰 칸 — 발밑 흰 바닥·그림자
#   크림바닥 발밑 살구·크림빛 바닥 그림자(12/1 2차: 꼼이가 「메리크리스마스」 흰 부분을 찾음 — 위 「바닥」은 무채색만 봐서 22장을 놓쳤다)
#          고치는 도구는 저장소 밖에 뒀다가 아래 [[gotcha-sticker-white-pockets]] 기억에 방법을 적었다
# ⚠️ 숫자는 「볼 곳」이다. 눈사람·마스크·공기청정기·비눗방울·휴대폰 화면처럼 원래 흰 물건도 걸린다 —
#    반드시 어두운 바탕(#2E3446)과 꼼톡 크림 바탕에 얹어 눈으로 본다. 고치는 법은 [[gotcha-sticker-white-pockets]] 기억.
import sys
import numpy as np
from PIL import Image, ImageSequence
from scipy import ndimage

CREAM = 60  # 크림바닥 문턱 — 12/1 2차에서 진짜 바닥은 73~1507, 흰 털·눈·구름 같은 원래 흰 것도 30~500 → 60부터 눈으로 본다


def frame(rgba):
    a = rgba[..., 3].astype(int); rgb = rgba[..., :3].astype(int); mn = rgb.min(2); ch = rgb.max(2) - mn
    if not (a < 255).any():
        return False, 0, 0, 0
    ys, _ = np.where(a > 20)
    if not len(ys):
        return True, 0, 0, 0
    bot = ys.max(); h = bot - ys.min() + 1
    rows = np.arange(a.shape[0])[:, None]
    lab, n = ndimage.label((a > 240) & (mn >= 250) & (ch <= 6) & (rows >= bot - h * 0.40))
    low = 0
    for k in range(1, n + 1):
        m = lab == k
        if m.sum() < 30: continue
        ring = ndimage.binary_dilation(m, iterations=3) & ~m
        if np.median(mn[ring]) < 120: continue
        low += int(m.sum())
    outer = (a > 0) & ndimage.binary_dilation(a == 0, iterations=2) & (rows >= bot - h * 0.15)
    floor = int(((mn >= 238) & (ch <= 14) & (a >= 150) & outer).sum())
    # 크림 바닥(12/1 2차 — 살구·크림빛 바닥 그림자는 위 「바닥」 문턱에 안 걸렸다): 맨 아래 7% 안에서 끝나는 열마다
    # 그 열 맨 아래 칸부터 위로 14칸, 옅은 칸은 넘기고 밝은 불투명 칸(mn≥195, ch≤40)을 세다가 진한 칸(발·상자 테두리)에서 멈춘다.
    cream = 0
    for x in range(a.shape[1]):
        col = np.where(a[:, x] > 0)[0]
        if not len(col) or col.max() < bot - h * 0.07:
            continue
        for y in range(col.max(), col.max() - 14, -1):
            if a[y, x] == 0 or a[y, x] < 40 or (a[y, x] < 200 and mn[y, x] >= 150):
                continue
            if mn[y, x] >= 195 and ch[y, x] <= 40:
                cream += 1
            else:
                break
    return True, low, floor, cream


bad = 0
for p in sys.argv[1:]:
    im = Image.open(p)
    res = [frame(np.asarray(fr.convert('RGBA'))) for fr in ImageSequence.Iterator(im)]
    alpha = all(r[0] for r in res); low = max(r[1] for r in res); floor = max(r[2] for r in res); cream = max(r[3] for r in res)
    flag = (not alpha) or low >= 30 or floor >= 40 or cream >= CREAM
    bad += flag
    print(f"{'⚠️ 볼 것' if flag else '✅'}  알파 {'O' if alpha else 'X'}  아래칸 {low:4d}  바닥 {floor:4d}  크림바닥 {cream:4d}  {p}")
print(f"\n{len(sys.argv) - 1}장 중 {bad}장은 어두운 바탕에서 눈으로 확인할 것")
