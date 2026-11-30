"""Generate booth PNGs from a live, publicly accessible Iceberg Clinic deployment."""
import argparse
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, urlencode
from urllib.request import urlopen

import qrcode
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument("url", help="Public HTTPS homepage")
parser.add_argument("--font", required=True, help="Path to a TrueType or OpenType font")
parser.add_argument("--output", type=Path, default=Path("booth"))
args = parser.parse_args()
with urlopen(args.url, timeout=20) as response:
    final = urlsplit(response.geturl())
    if final.scheme != "https" or b"The Iceberg Clinic" not in response.read(500_000):
        parser.error("The public HTTPS page must contain The Iceberg Clinic.")
url = urlunsplit((final.scheme, final.netloc, final.path,
                  urlencode({"utm_source":"booth","utm_medium":"qr"}), ""))
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=6, box_size=22)
qr.add_data(url)
qr.make(fit=True)
code = qr.make_image(fill_color="black", back_color="white").convert("RGB")
args.output.mkdir(parents=True, exist_ok=True)
code.save(args.output / "clinic-qr.png")
canvas = Image.new("RGB", (1290,2796), "#091820")
draw = ImageDraw.Draw(canvas)
def line(y, message, size, color):
    draw.text((645,y), message, font=ImageFont.truetype(args.font,size),
              fill=color, anchor="mt")
icon = Image.open(Path(__file__).resolve().parents[1] / "assets/iceberg-icon.png").convert("RGBA")
canvas.paste(icon, (597,670), icon)
line(820, "The Iceberg Clinic", 96, "#9aedda")
line(980, "What’s slowing down your Iceberg tables?", 47, "white")
modules = qr.modules_count + 2 * qr.border
side = modules * (1000 // modules)
canvas.paste(code.resize((side,side), Image.Resampling.NEAREST), ((1290-side)//2,1140))
line(2240, "AWS re:Invent ’26  ·  Booth 1822", 45, "#b0c2c7")
canvas.save(args.output / "clinic-lock-screen.png")
print(url)
