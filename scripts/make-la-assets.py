#!/usr/bin/python3
"""기존 꼼모닝 그림을 Live Activity 위젯용 투명 PNG asset catalog로 줄인다."""

import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "ios/App/KkomWidget/Assets.xcassets"


def make_asset(name: str, source: Path, pixels: int) -> None:
    image = Image.open(source).convert("RGBA")
    image.thumbnail((pixels, pixels), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (pixels, pixels), (0, 0, 0, 0))
    canvas.alpha_composite(image, ((pixels - image.width) // 2, (pixels - image.height) // 2))
    folder = OUT / f"{name}.imageset"
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"{name}.png"
    canvas.save(folder / filename, optimize=True)
    contents = {
        "images": [
            {"filename": filename, "idiom": "universal", "scale": "1x"},
            {"idiom": "universal", "scale": "2x"},
            {"idiom": "universal", "scale": "3x"},
        ],
        "info": {"author": "xcode", "version": 1},
        "properties": {"preserves-vector-representation": False},
    }
    (folder / "Contents.json").write_text(json.dumps(contents, ensure_ascii=False, indent=2) + "\n")


for gift in sorted((ROOT / "public/emo/gifts").glob("*.png")):
    make_asset(f"gift_{gift.stem}", gift, 120)

for name, relative in {
    "hug_kkom": "public/emo/sai-anim/gift-still.png",   # 꼼이 혼자 선물 든 모습(두 마리 포옹 그림은 사이담 커플이라 뺌)
    "hug_kkul": "public/emo/kkuldaeng/cute2.webp",   # 글자 없는 꿀됑(「안아줘」 글자 박힌 그림 뺌)
    "air_kkom_mask": "public/emo/sai/air-mask.webp",
    "air_kkom_clear": "public/emo/sai/air-clear.webp",
    "air_kkul_bad": "public/emo/kkuldaeng/air-bad.webp",
}.items():
    make_asset(name, ROOT / relative, 210)

print("Live Activity assets generated")
