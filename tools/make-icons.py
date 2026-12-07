#!/usr/bin/env python3
"""PWA 아이콘 생성: docs/icons/icon-512.png, icon-192.png, apple-touch-icon.png

디자인: 남색(#10132B) → 보라(#5B4DE0) 그라데이션 배경 위에
중앙의 강조 원과 'M' 글자, 사방 4개 점(4개 축). maskable 안전 영역 안에 배치.
"""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'docs', 'icons')
FONT_BOLD = '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'

BG_TOP = (13, 16, 38)      # #0d1026
BG_BOTTOM = (28, 22, 74)   # 짙은 보라
ACCENT = (139, 123, 255)   # #8b7bff
ACCENT_DEEP = (91, 77, 224)  # #5b4de0
TEXT = (243, 244, 255)     # #f3f4ff


def gradient(size):
    img = Image.new('RGB', (size, size), BG_TOP)
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        for x in range(size):
            # 대각선 그라데이션 + 중앙 밝기
            d = (x / (size - 1) * 0.45 + t * 0.55)
            r = int(BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * d)
            g = int(BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * d)
            b = int(BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * d)
            px[x, y] = (r, g, b)
    return img


def radial_glow(img, center, radius, color, strength):
    """부드러운 원형 글로우를 더한다 (알파 블렌드)."""
    size = img.size[0]
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    steps = 60
    for i in range(steps, 0, -1):
        r = int(radius * i / steps)
        a = int(strength * (1 - i / steps) ** 1.6)
        d.ellipse([center[0] - r, center[1] - r, center[0] + r, center[1] + r],
                  fill=color + (a,))
    base = img.convert('RGBA')
    base.alpha_composite(layer)
    return base.convert('RGB')


def build(size):
    img = gradient(size)
    img = radial_glow(img, (size * 0.5, size * 0.42), size * 0.52, ACCENT, 90)
    draw = ImageDraw.Draw(img, 'RGBA')

    # 중앙 링 (축을 상징하는 4개 호)
    cx = cy = size / 2
    ring_r = size * 0.315
    width = max(2, int(size * 0.022))
    for start, end, col in ((200, 250, ACCENT), (290, 340, ACCENT),
                            (20, 70, ACCENT_DEEP), (110, 160, ACCENT_DEEP)):
        draw.arc([cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r],
                 start=start, end=end, fill=col, width=width)

    # 사방 4개 점 = 4개 축
    dot_r = size * 0.026
    for ang in (0, 90, 180, 270):
        import math
        a = math.radians(ang)
        dx = cx + math.cos(a) * ring_r
        dy = cy + math.sin(a) * ring_r
        draw.ellipse([dx - dot_r, dy - dot_r, dx + dot_r, dy + dot_r],
                     fill=TEXT + (235,))

    # 'M' 글자
    font_size = int(size * 0.46)
    font = ImageFont.truetype(FONT_BOLD, font_size)
    text = 'M'
    box = draw.textbbox((0, 0), text, font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    tx = cx - tw / 2 - box[0]
    ty = cy - th / 2 - box[1]
    # 그림자
    draw.text((tx + size * 0.012, ty + size * 0.014), text, font=font,
              fill=(0, 0, 0, 110))
    draw.text((tx, ty), text, font=font, fill=TEXT + (255,))

    return img


def rounded(img, radius_ratio=0.22):
    """홈 화면용 둥근 모서리 (maskable 과 별개로 any 용)."""
    size = img.size[0]
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1],
                                          radius=int(size * radius_ratio), fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    big = build(512)
    big.save(os.path.join(OUT, 'icon-512.png'))          # any maskable (full bleed)
    small = build(192)
    small.save(os.path.join(OUT, 'icon-192.png'))

    # 애플 터치 아이콘 (180, 불투명)
    build(512).resize((180, 180), Image.LANCZOS).convert('RGB').save(
        os.path.join(OUT, 'apple-touch-icon.png'))
    print('done')


if __name__ == '__main__':
    main()
