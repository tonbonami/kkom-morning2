export type ImageSize = { width: number; height: number };

/** 왜: 긴 변만 1080px로 제한하고 비율은 그대로 둬 세로 사진도 찌그러지지 않게 한다. */
export function fitWidgetPhotoSize(width: number, height: number, maxLongSide = 1080): ImageSize {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('사진 크기를 읽지 못했어. 다른 사진을 골라 줘.');
  }
  const scale = Math.min(1, maxLongSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
