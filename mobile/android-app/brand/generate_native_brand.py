"""Generate the Acervo Play Android raster brand resources.

Vector resources (adaptive icon layers and the Android 12+ splash icon) are
hand-written XML in android/app/src/main/res. This script renders only the
PNG fallbacks that Android needs per screen density, using the official
BrandMark paths from src/components/Brand.tsx and the brand fonts.

Run from mobile/android-app:  python3 brand/generate_native_brand.py
Requires Python Playwright with Chromium and network access to Google Fonts.
"""
import asyncio
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"

TERRACOTTA = "#B55234"
SAND = "#EADCC8"
BROWN = "#5B3A2E"
CREAM = "#F9F5ED"

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

MARK = """<svg viewBox="0 0 120 88" fill="none" xmlns="http://www.w3.org/2000/svg" style="{style}">
<g stroke="{color}" stroke-width="4.5" stroke-linecap="round"><path d="M60 5v31M50 13v15M40 20v6M70 13v15M80 20v6"/></g>
<g fill="{color}"><path d="M60 75C43 48 25 34 17 33L10 51C30 51 47 59 60 75ZM60 75C77 48 95 34 103 33L110 51C90 51 73 59 60 75Z"/><path d="M60 82C39 63 21 61 7 62L3 72C23 69 42 73 60 86C78 73 97 69 117 72L113 62C99 61 81 63 60 82Z"/><path d="M60 69C49 44 32 28 23 26L19 32C38 41 50 55 60 69ZM60 69C71 44 88 28 97 26L101 32C82 41 70 55 60 69Z"/></g>
</svg>"""

FONTS = (
    '<link rel="preconnect" href="https://fonts.googleapis.com">'
    '<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@600&'
    'family=Playfair+Display:ital,wght@0,500;1,400&display=block" rel="stylesheet">'
)


def page(body: str, width: float, height: float) -> str:
    return f"""<!doctype html><html><head><meta charset="utf-8">{FONTS}<style>
html,body{{margin:0;padding:0;background:transparent}}
#art{{width:{width}px;height:{height}px;position:relative;overflow:hidden;display:flex;
flex-direction:column;align-items:center;justify-content:center}}
.serif{{font-family:'Playfair Display',serif}} .sans{{font-family:'Montserrat',sans-serif}}
</style></head><body><div id="art">{body}</div></body></html>"""


def icon_body(size: int, shape: str) -> str:
    """Legacy launcher icon: terracotta tile with the cream mark."""
    inset = size / 24
    tile = size - inset * 2
    radius = "50%" if shape == "round" else f"{tile * 0.18}px"
    mark_width = tile * 0.64
    return (
        f'<div style="position:absolute;left:{inset}px;top:{inset}px;width:{tile}px;height:{tile}px;'
        f'border-radius:{radius};background:{TERRACOTTA};display:flex;align-items:center;justify-content:center">'
        + MARK.format(color=CREAM, style=f"width:{mark_width}px;margin-top:{-tile * 0.02}px")
        + "</div>"
    )


SPLASH_CONTENT = (
    MARK.format(color=TERRACOTTA, style="width:128px")
    + f'<div class="serif" style="margin-top:18px;font-size:46px;font-weight:500;line-height:1;color:{BROWN};letter-spacing:.04em">ACERVO</div>'
    + f'<div class="sans" style="margin-top:9px;font-size:11px;font-weight:600;color:{TERRACOTTA};letter-spacing:.42em;padding-left:.42em">— PLAY —</div>'
    + f'<div style="margin-top:26px;width:44px;height:1.5px;background:{SAND}"></div>'
    + f'<div class="serif" style="margin-top:20px;font-size:21px;font-style:italic;color:{BROWN}">Leia. Ouça. Aprenda.</div>'
)

SPLASH_BRANDING = (
    f'<div class="sans" style="font-size:9px;font-weight:600;color:{TERRACOTTA};letter-spacing:.42em;padding-left:.42em">ACERVO PLAY</div>'
    + f'<div class="serif" style="margin-top:9px;font-size:19px;font-style:italic;color:{BROWN}">Leia. Ouça. Aprenda.</div>'
)


async def render(browser, html: str, width: float, height: float, scale: float, out: Path):
    context = await browser.new_context(viewport={"width": int(width), "height": int(height)}, device_scale_factor=scale)
    tab = await context.new_page()
    await tab.set_content(html, wait_until="networkidle")
    await tab.evaluate(
        "Promise.all(['500 20px \"Playfair Display\"','italic 20px \"Playfair Display\"','600 12px Montserrat'].map(f => document.fonts.load(f, 'Leia Ouça ACERVO PLAY')))"
    )
    await tab.evaluate("document.fonts.ready")
    ok = await tab.evaluate(
        "document.fonts.check('500 20px \"Playfair Display\"') && document.fonts.check('italic 20px \"Playfair Display\"') && document.fonts.check('600 12px Montserrat')"
    )
    if not ok:
        raise RuntimeError("Brand fonts did not load")
    out.parent.mkdir(parents=True, exist_ok=True)
    await tab.locator("#art").screenshot(path=str(out), omit_background=True)
    await context.close()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for name, scale in DENSITIES.items():
            for shape, file in (("square", "ic_launcher.png"), ("round", "ic_launcher_round.png")):
                await render(browser, page(icon_body(48, shape), 48, 48), 48, 48, scale, RES / f"mipmap-{name}" / file)
            await render(browser, page(SPLASH_CONTENT, 288, 320), 288, 320, scale, RES / f"drawable-{name}" / "splash_content.png")
            await render(browser, page(SPLASH_BRANDING, 200, 80), 200, 80, scale, RES / f"drawable-{name}" / "splash_branding.png")
        # Google Play listing icon: full-bleed square, Play applies its own mask.
        store = f'<div style="position:absolute;inset:0;background:{TERRACOTTA};display:flex;align-items:center;justify-content:center">' + MARK.format(color=CREAM, style="width:310px;margin-top:-8px") + "</div>"
        await render(browser, page(store, 512, 512), 512, 512, 1, ROOT / "android/app/src/main/ic_launcher-playstore.png")
        await browser.close()


asyncio.run(main())
