from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

OUTPUT = Path("public")
OUTPUT.mkdir(exist_ok=True)

BG = "#101927"
BLUE = "#69A6FF"
FONT_PATH = "C:/Windows/Fonts/arialbd.ttf"

for size in (192, 512):
    image = Image.new("RGBA", (size, size), BG)
    draw = ImageDraw.Draw(image)

    # Rounded square background
    radius = round(size * 0.27)
    draw.rounded_rectangle(
        (0, 0, size - 1, size - 1),
        radius=radius,
        fill=BG
    )

    # P logo
    font = ImageFont.truetype(FONT_PATH, round(size * 0.64))
    bbox = draw.textbbox((0, 0), "P", font=font, stroke_width=0)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]

    x = (size - text_width) / 2 - bbox[0] - size * 0.015
    y = (size - text_height) / 2 - bbox[1] - size * 0.025

    draw.text((round(x), round(y)), "P", font=font, fill=BLUE)

    # Small blue accent
    draw.line(
        (size * 0.73, size * 0.76, size * 0.79, size * 0.76),
        fill=BLUE,
        width=max(2, round(size * 0.025))
    )

    image.convert("RGB").save(OUTPUT / f"pwa-{size}.png", quality=95)

print("PWA icons generated successfully!")