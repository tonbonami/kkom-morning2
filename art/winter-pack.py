# 「겨울」 팩 20장 — 크리스마스 8 + 겨울 일상 8 + 연말 인사 4 (우댕 「다 OK, 꼼톡에 넣어줘」 2026-11-29).
#   원본: kkom-upgrade/art/{xmas8,winter8,ye8} (Codex, 흰 배경) → 바깥에 이어진 흰 배경만 빼기 + 가장자리 링 → 글자 없이 그림만 320 webp(plain). 글자(ITEMS 셋째 칸)는 검색 이름으로만 쓴다.
#   /usr/bin/python3 art/winter-pack.py
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'couple16'))
from make_couple import make  # (배지판 — 안 씀. 우댕 「촌스럽게 왜 다 글자 넣었어? 글자 없어도 충분히 의미 전달 되잖아」 2026-11-29)
W = H = 320
def plain(c, pad=12):
    """글자 없이 그림만 — 320 투명 칸 가운데(아래쪽 살짝 붙임)."""
    k = min((W - 2 * pad) / c.width, (H - 2 * pad) / c.height)
    cc = c.resize((max(1, int(c.width * k)), max(1, int(c.height * k))), Image.LANCZOS)
    cv = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cv.alpha_composite(cc, ((W - cc.width) // 2, H - pad - cc.height))
    return cv
SRC = '/Users/mydang/Claude_Code/kkom-upgrade/art'
OUT = os.path.join(HERE, '..', 'public', 'emo', 'winter')
ITEMS = [
  ('xmas8/xmas-merry', 'w01-merry', '메리크리스마스'), ('xmas8/xmas-santa', 'w02-santa', '산타 왔다'),
  ('xmas8/xmas-rudolph', 'w03-rudolph', '루돌프'), ('xmas8/xmas-gift', 'w04-gift', '선물이야'),
  ('xmas8/xmas-snowman', 'w05-snowman', '눈사람'), ('xmas8/xmas-snowball', 'w06-snowball', '눈싸움!'),
  ('xmas8/xmas-cocoa', 'w07-cocoa', '따뜻해'), ('xmas8/xmas-carol', 'w08-carol', '징글벨'),
  ('winter8/win-cold', 'w09-cold', '추워'), ('winter8/win-bungeo', 'w10-bungeo', '붕어빵'),
  ('winter8/win-goguma', 'w11-goguma', '반띵'), ('winter8/win-hotpack', 'w12-hotpack', '핫팩 줄게'),
  ('winter8/win-firstsnow', 'w13-firstsnow', '첫눈!'), ('winter8/win-mittens', 'w14-mittens', '손잡자'),
  ('winter8/win-padding', 'w15-padding', '빵빵'), ('winter8/win-blanket', 'w16-blanket', '이불 밖 위험'),
  ('ye8/ye-thanks', 'w17-thanks', '올해도 고마워'), ('ye8/ye-nextyear', 'w18-nextyear', '내년에도 함께'),
  ('ye8/ye-fireworks', 'w19-fireworks', '해피뉴이어'), ('ye8/ye-party', 'w20-party', '송년회'),
]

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

os.makedirs(OUT, exist_ok=True)
for src, name, text in ITEMS:
    plain(cut(f'{SRC}/{src}.png', **({'thr': 249, 'div': 40} if name == 'w17-thanks' else {}))).save(os.path.join(OUT, name + '.webp'), quality=86)
    print(name, text)
