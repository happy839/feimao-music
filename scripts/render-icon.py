"""用主人选定的 concept-c 原图生成各尺寸图标和默认封面。"""
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / 'assets/icon/concept-c-owner-choice.png'
PUBLIC = ROOT / 'client/public/icons'
RES = ROOT / 'client/android/app/src/main/res'
ELECTRON = ROOT / 'electron/icon.ico'


def is_gold(r: int, g: int, b: int, a: int) -> bool:
    if a < 200:
        return False
    if r < 150 or g < 100:
        return False
    if r < b + 55 or g < b + 30:
        return False
    return r + g > 300


def cat_mask(master: Image.Image) -> Image.Image:
    rgba = master.convert('RGBA')
    px = rgba.load()
    mask = Image.new('L', rgba.size, 0)
    mp = mask.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            if is_gold(*px[x, y]):
                mp[x, y] = 255
    # 闭上的眼是细缝，填上，避免缩小时碎掉。月牙空洞很大，不会被填上。
    closed = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    return closed


def bbox(mask: Image.Image) -> tuple[int, int, int, int]:
    return mask.getbbox() or (0, 0, mask.width, mask.height)


def downscale(master: Image.Image, size: int) -> Image.Image:
    image = master.resize((size, size), Image.Resampling.LANCZOS)
    if size <= 32:
        image = image.filter(ImageFilter.UnsharpMask(radius=0.8, percent=70, threshold=1))
    return image


def circle_mask(size: int) -> Image.Image:
    mask = Image.new('L', (size, size), 0)
    # 用高分辨率圆再缩小，边缘更干净
    big = max(size * 4, 64)
    canvas = Image.new('L', (big, big), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(canvas).ellipse((0, 0, big - 1, big - 1), fill=255)
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def as_round(image: Image.Image) -> Image.Image:
    out = image.copy()
    out.putalpha(circle_mask(image.width))
    return out


def gold_gradient(size: int) -> Image.Image:
    image = Image.new('RGBA', (size, size))
    px = image.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            r = round(0xF2 + (0xE3 - 0xF2) * t)
            g = round(0xC2 + (0x9A - 0xC2) * t)
            b = round(0x7B + (0x45 - 0x7B) * t)
            px[x, y] = (r, g, b, 255)
    return image


def cover_art(mask: Image.Image, size: int = 512) -> Image.Image:
    box = bbox(mask)
    cat = mask.crop(box)
    art = gold_gradient(size)
    target = int(size * 0.78)
    scale = target / max(cat.size)
    resized = cat.resize((max(1, round(cat.width * scale)), max(1, round(cat.height * scale))), Image.Resampling.LANCZOS)
    dark = Image.new('RGBA', resized.size, (0x2A, 0x1A, 0x0E, 255))
    dark.putalpha(resized)
    art.alpha_composite(dark, ((size - resized.width) // 2, (size - resized.height) // 2))
    return art


def foreground(master: Image.Image, mask: Image.Image, size: int, fill: tuple[int, int, int] | None) -> Image.Image:
    box = bbox(mask)
    crop = master.crop(box).convert('RGBA') if fill is None else Image.new('RGBA', (box[2] - box[0], box[3] - box[1]), (*fill, 255))
    if fill is None:
        alpha = mask.crop(box)
        crop.putalpha(alpha)
    else:
        crop.putalpha(mask.crop(box))
    limit = size * 0.66
    scale = limit / max(crop.size)
    resized = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((size - resized.width) // 2, (size - resized.height) // 2))
    return canvas


def png_bytes(image: Image.Image) -> bytes:
    from io import BytesIO
    buf = BytesIO()
    image.save(buf, format='PNG')
    return buf.getvalue()


def write_ico(path: Path, images: list[Image.Image]) -> None:
    blobs = [(image.width, png_bytes(image)) for image in images]
    header = bytearray(6)
    header[2:4] = (1).to_bytes(2, 'little')
    header[4:6] = len(blobs).to_bytes(2, 'little')
    offset = 6 + 16 * len(blobs)
    entries = bytearray()
    body = bytearray()
    for size, blob in blobs:
        entry = bytearray(16)
        entry[0] = 0 if size >= 256 else size
        entry[1] = 0 if size >= 256 else size
        entry[4:6] = (1).to_bytes(2, 'little')
        entry[6:8] = (32).to_bytes(2, 'little')
        entry[8:12] = len(blob).to_bytes(4, 'little')
        entry[12:16] = offset.to_bytes(4, 'little')
        entries += entry
        body += blob
        offset += len(blob)
    path.write_bytes(bytes(header + entries + body))


def main() -> None:
    master = Image.open(MASTER).convert('RGBA')
    mask = cat_mask(master)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    sizes = [16, 24, 32, 36, 48, 64, 72, 96, 144, 192, 256, 512]
    icons = {size: downscale(master, size) for size in sizes}
    for size, image in icons.items():
        if size in (16, 32, 36, 48, 192, 512):
            image.save(PUBLIC / f'icon-{size}.png')
    # 可遮罩图标铺满正方形，透明角用外圈深棕色补上
    maskable = Image.new('RGBA', (512, 512), (0x12, 0x0E, 0x0C, 255))
    maskable.alpha_composite(icons[512])
    maskable.save(PUBLIC / 'icon-maskable-512.png')
    cover = cover_art(mask)
    cover.save(PUBLIC / 'cover-fallback.png')
    # 旧的手绘封面不再使用
    old_svg = PUBLIC / 'cover-fallback.svg'
    if old_svg.exists():
        old_svg.unlink()
    face = PUBLIC / 'cat-face.svg'
    if face.exists():
        face.unlink()

    ico_sizes = [16, 24, 32, 48, 64, 256]
    write_ico(ROOT / 'assets/icon/icon.ico', [icons[s] for s in ico_sizes])
    write_ico(ELECTRON, [icons[s] for s in ico_sizes])
    write_ico(PUBLIC / 'favicon.ico', [icons[s] for s in (16, 32, 48)])

    legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    fg_size = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
    for dpi, size in legacy.items():
        folder = RES / f'mipmap-{dpi}'
        folder.mkdir(parents=True, exist_ok=True)
        icons[size].save(folder / 'ic_launcher.png')
        as_round(icons[size]).save(folder / 'ic_launcher_round.png')
        foreground(master, mask, fg_size[dpi], None).save(folder / 'ic_launcher_foreground.png')
    mono_dir = RES / 'drawable-nodpi'
    mono_dir.mkdir(parents=True, exist_ok=True)
    foreground(master, mask, 432, (0, 0, 0)).save(mono_dir / 'ic_launcher_monochrome.png')
    print('已用主人选定的飞猫图生成图标')


if __name__ == '__main__':
    main()
