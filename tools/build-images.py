#!/usr/bin/env python3
"""
Generate responsive WebP derivatives for MagicTrails.

Reads the source photos that live beside the trek folders and writes resized
copies into img/<slug>/<stem>-<width>.webp. Originals are never modified and
images are never upscaled, so a small source simply produces fewer variants.

Usage:  python tools/build-images.py [--force]
"""

import json
import os
import re
import sys
import unicodedata

import numpy as np
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_ROOT = os.path.join(ROOT, "img")

# Photos that render inside a content column never need more than 1440px.
CONTENT_WIDTHS = [480, 960, 1440]
# Full-bleed backdrops (trek hero, slider frames, homepage hero) get one more step.
FULLBLEED_WIDTHS = [480, 960, 1440, 1920]

# Full-bleed plates are stretched edge to edge, so they carry a little more
# quality; content photos sit in a column and compress harder without showing it.
QUALITY_FULLBLEED = 80
QUALITY_CONTENT = 72
METHOD = 6  # slowest / best WebP encoder effort

# Sources are discovered from the same folder names data.js uses.
TREK_FOLDERS = [
    "Chandrashila Tungnath",
    "Buran ghati",
    "Roopkund trek",
    "Kuari pass trek",
    "Kedarkantha trek",
]
ROOT_IMAGES = ["hero.webp"]

FULLBLEED_STEMS = {"back", "title", "hero", "ground-wide", "ground-tall"}

# Treks whose whole page is laid over their own hero photograph (the alpenglow
# theme). Each gets two plates cut from back.webp - see build_ground().
GROUND_FROM_HERO = {
    "Kedarkantha trek": {
        # The snow the frame would have gone on to show, left to right: rose
        # under the flare, blue in the ridge's shadow, gold where the sun lands.
        "snow_near": [(0, (176, 146, 170)), (.22, (150, 160, 192)),
                      (.5, (160, 180, 208)), (.72, (214, 196, 178)),
                      (1, (226, 196, 158))],
        "snow_far": [(0, (222, 206, 220)), (.3, (204, 216, 234)),
                     (.6, (214, 224, 238)), (1, (242, 226, 210))],
        "haze": (186, 197, 230),
    },
}
GROUND_WIDTHS = [960, 1280]
GROUND_EXTEND = 0.5      # the soft plate runs on this much further, in photo heights
GROUND_SOFT_WIDTH = 320  # it is a blur; there is nothing finer in it than this
QUALITY_GROUND = 88      # a clear sky shows block edges long before a hillside does

# Content photographs that are shown wider than their largest ordinary step: the
# lead plate of a framed gallery runs the full column, and the lightbox opens
# both of these across the screen. They also get a variant at native width.
NATIVE_STEMS = {"camp-pines", "juda-ka-talab"}


def autocrop_letterbox(im):
    """Strip black letterbox bars from phone screenshots.

    Some sources are screen recordings/screenshots with hard black bars and,
    at the bottom, a bright home-indicator sitting inside the bar. A naive
    scan stops at that indicator, so a bar only ends where sustained image
    content begins. Photos without bars are returned untouched.
    """
    a = np.asarray(im.convert("RGB")).astype(float)

    def content_start(flags, min_run):
        run = min(min_run, len(flags))
        for i in range(len(flags)):
            if not flags[i] and (~flags[i:i + run]).sum() >= run * 0.9:
                return i
        return 0

    def bounds(means):
        dark = means < 24
        run = max(8, int(len(means) * 0.02))
        lo = content_start(dark, run)
        hi = len(means) - 1 - content_start(dark[::-1], run)
        return lo, hi

    top, bottom = bounds(a.mean(axis=(1, 2)))      # horizontal bars
    left, right = bounds(a.mean(axis=(0, 2)))      # vertical bars (pillarbox)

    w, h = im.size
    if (top, left) == (0, 0) and (bottom, right) == (h - 1, w - 1):
        return im, 0
    trimmed = top + (h - 1 - bottom) + left + (w - 1 - right)
    return im.crop((left, top, right + 1, bottom + 1)), trimmed


def slugify(name):
    """'Buran ghati' -> 'buran-ghati'. Keeps output paths URL-safe."""
    norm = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", norm.lower()).strip("-")


def variant_name(stem, width):
    return "%s-%d.webp" % (slugify(stem), width)


def widths_for(stem):
    return FULLBLEED_WIDTHS if stem in FULLBLEED_STEMS else CONTENT_WIDTHS


def quality_for(stem):
    return QUALITY_FULLBLEED if stem in FULLBLEED_STEMS else QUALITY_CONTENT


def build_one(src, out_dir, force=False):
    """Resize one source into every width it can support. Returns manifest entry."""
    stem = os.path.splitext(os.path.basename(src))[0]
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)  # honour phone orientation tags
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        im, trimmed = autocrop_letterbox(im)
        src_w, src_h = im.size
        ratio = src_h / src_w

        quality = quality_for(stem)
        made = []
        for w in widths_for(stem):
            if w > src_w:
                continue  # never upscale
            out_path = os.path.join(out_dir, variant_name(stem, w))
            made.append(w)
            if os.path.exists(out_path) and not force:
                continue
            h = max(1, round(w * ratio))
            im.resize((w, h), Image.LANCZOS).save(
                out_path, "WEBP", quality=quality, method=METHOD
            )

        # A full-bleed plate is stretched edge to edge, so serving it below its
        # own resolution is visible softness. When the source falls between two
        # steps - or under the top one - it also gets a variant at its native
        # width, capped at the widest step so a huge original is still bounded.
        if stem in FULLBLEED_STEMS or stem in NATIVE_STEMS:
            native = min(src_w, widths_for(stem)[-1])
            if native not in made:
                out_path = os.path.join(out_dir, variant_name(stem, native))
                made.append(native)
                if not os.path.exists(out_path) or force:
                    h = max(1, round(native * ratio))
                    im.resize((native, h), Image.LANCZOS).save(
                        out_path, "WEBP", quality=quality, method=METHOD
                    )

        # A source smaller than the narrowest step still needs one usable variant.
        if not made:
            out_path = os.path.join(out_dir, variant_name(stem, src_w))
            made.append(src_w)
            if not os.path.exists(out_path) or force:
                im.save(out_path, "WEBP", quality=quality, method=METHOD)

    if trimmed:
        print("      (cropped %dpx of letterbox)" % trimmed)

    return {
        "w": src_w,
        "h": src_h,
        "dir": "img/" + os.path.relpath(out_dir, OUT_ROOT).replace(os.sep, "/"),
        "stem": slugify(stem),
        "widths": sorted(made),
    }


def _box(a, r):
    """Mean over a (2r+1) square with the edges held. Any channel count."""
    k = 2 * r + 1
    p = np.pad(a, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (a.ndim - 2), mode="edge")
    c = p.cumsum(0).cumsum(1)
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)


def _blur(a, r):
    """Gaussian blur on floats, as three box passes."""
    if r < 0.6:
        return a
    pad = int(r * 3) + 2
    p = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), mode="reflect")
    br = max(1, int(round((np.sqrt(4 * r * r + 1) - 1) / 2)))
    for _ in range(3):
        p = _box(p, br)
    return p[pad:-pad, pad:-pad]


def _row(stops, w):
    xs = np.linspace(0, 1, w)
    cs = np.array([c for _, c in stops], float)
    return np.stack([np.interp(xs, [s for s, _ in stops], cs[:, k])
                     for k in range(3)], -1)[None]


def _luma(a):
    return a @ np.array([.2126, .7152, .0722])


def sky_mask(a):
    """1 over open sky, easing to 0 just above the ridge. (h, w, 1).

    The ridge is the first place in each column, coming down from just over the
    highest peak, where it darkens quickly. The line is then held to the highest
    of its neighbours and eased, so that no two columns disagree enough to leave
    a streak.
    """
    h, w = a.shape[:2]
    l = _blur(_luma(a)[..., None], 1.5)[..., 0]
    top = int(h * 0.60)                 # under the vapour trails, over the peaks
    falls = (l[top:-6] - l[top + 6:]) > 14
    ridge = np.where(falls.any(0), falls.argmax(0), falls.shape[0]) + top
    near = np.lib.stride_tricks.sliding_window_view(np.pad(ridge, 20, "edge"), 41).min(-1)
    ease = np.hanning(83)[1:-1]
    ridge = np.convolve(np.pad(near, 40, "edge"), ease / ease.sum(), "valid")
    return np.clip((ridge[None] - 3 - np.arange(h)[:, None]) / 14, 0, 1)[..., None]


def clean_sky(a):
    """Smooth the compression blocks out of an open sky and leave the rest alone.

    The source is a small, hard-compressed file, and a phone stretches it past
    three times its size, which turns the 8px blocks in the blue into a visible
    grid. A guided filter flattens anything as faint as those blocks and keeps
    whatever is stronger - the moon, the vapour trails, the sun.
    """
    c = a
    for _ in range(3):
        m = _box(c, 13)
        v = _box(c * c, 13) - m * m
        k = v / (v + 14.0)
        c = _box(k, 13) * c + _box(m * (1 - k), 13)
    sky = sky_mask(a)
    return a * (1 - sky) + c * sky


def build_ground(src, out_dir, spec):
    """Cut the two ground plates for a page that is laid over its own hero.

    ground-<w>.webp   the photograph, sky cleaned: what the hero shows
    ground-soft.webp  the same frame out of focus and hazed up to daylight,
                      running on past its foot into the snow below. Stored
                      small, because it is a blur, and lossless, because the
                      codec's blocks are the one thing that would show in it.

    The two are registered - same left edge, same top, same scale - so the page
    can cross from one to the other and it reads as the lens letting go.
    """
    with Image.open(src) as im:
        a = np.asarray(im.convert("RGB")).astype(float)
    a = clean_sky(a)
    crisp = Image.fromarray(np.clip(a + 0.5, 0, 255).astype("uint8"))
    src_w, src_h = crisp.size

    made = [w for w in GROUND_WIDTHS if w <= src_w]
    for w in made:
        crisp.resize((w, round(w * src_h / src_w)), Image.LANCZOS).save(
            os.path.join(out_dir, "ground-%d.webp" % w),
            "WEBP", quality=QUALITY_GROUND, method=METHOD)

    small = np.asarray(crisp.resize((src_w // 2, src_h // 2), Image.LANCZOS)).astype(float)
    h, w, _ = small.shape
    ext = int(h * GROUND_EXTEND)
    rng = np.random.default_rng(7)      # fixed, so a rebuild is byte-identical

    # The snowfield below the frame: colour from the spec, form from long, low
    # noise dragged sideways, which is how wind leaves it.
    near, far = _row(spec["snow_near"], w), _row(spec["snow_far"], w)
    v = np.linspace(0, 1, ext)[:, None, None] ** 0.8
    drift = _blur(rng.standard_normal((ext, w, 1)), 9)
    k = np.ones(61) / 61
    drift = np.stack([np.convolve(np.pad(r, 30, "reflect"), k, "valid")
                      for r in drift[..., 0]])[..., None]
    drift = (drift - drift.mean()) / drift.std()
    snow = near * (1 - v) + far * v + drift * 4.5

    # The frame gives way to it along the lie of the slope, not on a ruled line.
    wander = np.convolve(np.pad(rng.standard_normal(w), 60, "reflect"),
                         np.hanning(121) / np.hanning(121).sum(), "valid")
    foot = 0.90 + 0.05 * wander / np.abs(wander).max()
    seam = np.clip((np.arange(h + ext)[:, None] / h - foot[None]) / 0.10, 0, 1)
    seam = (seam * seam * (3 - 2 * seam))[..., None]
    plate = (np.concatenate([small, np.zeros((ext, w, 3))]) * (1 - seam)
             + np.concatenate([np.repeat(near, h, 0), snow]) * seam)

    # Out of focus, and further out the deeper it goes.
    deep = np.clip((np.arange(h + ext) / h - 0.86) / 0.3, 0, 1)[:, None, None]
    # Radius chosen so the ridge line and the sun stay legible as themselves:
    # it has to be recognisably this photograph, only not in focus.
    plate = _blur(plate, 3.6) * (1 - deep) + _blur(plate, 20) * deep

    # Haze. The land is dark, and dark ground between pale panels goes to mud,
    # so its shadows are lifted most of the way to the colour distance gives
    # them. The sky is left nearly alone - it is what makes the ground read as
    # the hero's. The flare's red is eased back too: at full strength it sits
    # beside the reading like a stain, and at this it is alpenglow.
    luma = _luma(plate)[..., None]
    red = np.clip((plate[..., :1] - plate[..., 1:2]) / 90, 0, 1)
    plate = plate + (luma - plate) * 0.48 * red
    land = np.clip((np.arange(h + ext) / h - 0.60) / 0.08, 0, 1)[:, None, None]
    lift = (0.14 + 0.66 * land) * (1 - luma / 255) ** 0.85
    plate = plate + (np.array(spec["haze"], float) - plate) * lift

    soft_w = GROUND_SOFT_WIDTH
    Image.fromarray(np.clip(plate + 0.5, 0, 255).astype("uint8")).resize(
        (soft_w, round(soft_w * (h + ext) / w)), Image.LANCZOS).save(
        os.path.join(out_dir, "ground-soft.webp"), "WEBP", lossless=True,
        quality=100, method=METHOD)

    return {
        "w": src_w,
        "h": src_h,
        "dir": "img/" + os.path.relpath(out_dir, OUT_ROOT).replace(os.sep, "/"),
        "stem": "ground",
        "widths": made,
        "soft": "ground-soft.webp",
    }


def main():
    force = "--force" in sys.argv
    manifest = {}
    total_src = total_out = 0

    jobs = [(f, os.path.join(ROOT, f)) for f in TREK_FOLDERS]
    jobs.append((None, ROOT))  # root-level images (hero.webp)

    for folder, abs_dir in jobs:
        if folder is None:
            sources = [os.path.join(abs_dir, n) for n in ROOT_IMAGES]
            out_dir = OUT_ROOT
            key_prefix = ""
        else:
            if not os.path.isdir(abs_dir):
                print("  skip (missing folder): %s" % folder)
                continue
            sources = [
                os.path.join(abs_dir, n)
                for n in sorted(os.listdir(abs_dir))
                if n.lower().endswith((".webp", ".jpg", ".jpeg", ".png"))
            ]
            out_dir = os.path.join(OUT_ROOT, slugify(folder))
            key_prefix = folder + "/"

        os.makedirs(out_dir, exist_ok=True)

        for src in sources:
            if not os.path.exists(src):
                print("  skip (missing file): %s" % src)
                continue
            info = build_one(src, out_dir, force)
            key = key_prefix + os.path.basename(src)
            manifest[key] = info
            total_src += os.path.getsize(src)
            print(
                "  %-58s %sx%s -> %s"
                % (
                    key,
                    info["w"],
                    info["h"],
                    ",".join(str(x) for x in info["widths"]),
                )
            )

    # Cut from a photograph that is already in the manifest, so these carry no
    # extension of their own: "<folder>/ground".
    for folder, spec in GROUND_FROM_HERO.items():
        hero = os.path.join(ROOT, folder, "back.webp")
        out_dir = os.path.join(OUT_ROOT, slugify(folder))
        if not os.path.exists(hero):
            print("  skip ground (missing hero): %s" % folder)
            continue
        manifest[folder + "/ground"] = build_ground(hero, out_dir, spec)
        print("  %-58s cut from back.webp" % (folder + "/ground"))

    for dirpath, _dirs, files in os.walk(OUT_ROOT):
        for f in files:
            if f.endswith(".webp"):
                total_out += os.path.getsize(os.path.join(dirpath, f))

    for entry in manifest.values():
        if entry["dir"] == "img/.":
            entry["dir"] = "img"

    manifest_path = os.path.join(OUT_ROOT, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1, sort_keys=True)

    # Same data as a plain script tag, so pages need no fetch() to build srcsets.
    js_path = os.path.join(ROOT, "img-manifest.js")
    with open(js_path, "w", encoding="utf-8") as fh:
        fh.write("/* Generated by tools/build-images.py - do not edit by hand. */\n")
        fh.write("window.MT_IMAGES = ")
        json.dump(manifest, fh, indent=1, sort_keys=True)
        fh.write(";\n")

    print(
        "\n%d sources (%.1f MB) -> derivatives (%.1f MB) in img/"
        % (len(manifest), total_src / 1e6, total_out / 1e6)
    )
    print("manifest: %s  +  img-manifest.js" % os.path.relpath(manifest_path, ROOT))


if __name__ == "__main__":
    main()
