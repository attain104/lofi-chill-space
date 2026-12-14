#!/usr/bin/env python3
"""
Lo-Fi Chill Space — Local Art Pipeline & QA Workbench (for Nano Banana 3 Web-UI Workflow)

Dependencies: Python 3.10+, Pillow, NumPy (zero extra packages required).

Subcommands:
  audit              Inspect all .webp/.png layers for ghost noise, bboxes, and stray islands.
  make-guides        Generate visual reference guides & binary masks for web-UI editing.
  sanitize-existing  Backup and clean ghost pixels / tiny islands (and optionally trim eye-patch corners).
  clean-batch        Resize (premultiplied Lanczos), denoise, and convert web-UI downloads to WebP.
  extract-patch      Diff a full-face expression variant against head-base to extract a 0px-locked patch.
  extract-light      Extract a warm lamp relighting overlay from lit vs. unlit room-desk images.
  preview            Render a 3x3 QA contact sheet + 2x close-up strip (with ±12° hair rotation stress test).
"""

from __future__ import annotations

import argparse
import shutil
import sys
from collections import deque
from pathlib import Path
from typing import Iterable

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# Default coordinate reference matching src/engines/rig/manifest.ts (XIAOYU_RIG_MANIFEST)
DEFAULT_W = 1344
DEFAULT_H = 756
DESK_BACK_EDGE_Y = 642

XIAOYU_PIVOTS: dict[str, tuple[int, int]] = {
    "torso": (671, 658),
    "neck": (671, 362),
    "headCenter": (671, 266),
    "leftEye": (631, 267),
    "rightEye": (712, 267),
    "mouth": (671, 325),
    "cheekLeft": (620, 297),
    "cheekRight": (722, 297),
    "lampBulb": (300, 463),
    "mugDeskRim": (972, 622),
    "mugBreakRim": (672, 576),
    "bunSideL": (598, 222),
    "bunSideR": (744, 222),
    "longSideL": (595, 224),
    "longSideR": (747, 224),
    "bangs": (671, 158),
}

IMAGE_EXTS = {".png", ".webp", ".jpg", ".jpeg"}


def parse_size(size_str: str) -> tuple[int, int]:
    parts = size_str.lower().split("x")
    if len(parts) != 2:
        raise ValueError(f"Invalid size '{size_str}', expected WxH (e.g. 1344x756)")
    return int(parts[0]), int(parts[1])


def load_rgba(path: Path) -> Image.Image:
    return Image.open(path).convert("RGBA")


def resize_premultiplied(im: Image.Image, target_size: tuple[int, int]) -> Image.Image:
    """Resize RGBA image in premultiplied space to prevent dark fringes on transparent edges."""
    if im.size == target_size:
        return im.copy()
    arr = np.asarray(im, dtype=np.float32)
    alpha = arr[:, :, 3:4] / 255.0
    pm = np.empty_like(arr)
    pm[:, :, :3] = arr[:, :, :3] * alpha
    pm[:, :, 3] = arr[:, :, 3]
    pm_img = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8))
    resized = pm_img.resize(target_size, Image.Resampling.LANCZOS)
    r_arr = np.asarray(resized, dtype=np.float32)
    r_a = r_arr[:, :, 3:4]
    out = np.zeros_like(r_arr)
    mask = r_a[:, :, 0] > 0.5
    out[mask, :3] = np.clip(r_arr[mask, :3] / (r_a[mask] / 255.0), 0, 255)
    out[:, :, 3] = r_arr[:, :, 3]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def find_connected_components(binary_mask: np.ndarray) -> list[tuple[int, np.ndarray, np.ndarray]]:
    """Pure-Python/NumPy 8-connected components on nonzero pixels (fast on sparse rig masks)."""
    h, w = binary_mask.shape
    visited = np.zeros((h, w), dtype=bool)
    ys_all, xs_all = np.where(binary_mask)
    components: list[tuple[int, np.ndarray, np.ndarray]] = []
    if len(xs_all) == 0:
        return components

    # Fast lookup by looping only over True pixels
    for sy, sx in zip(ys_all.tolist(), xs_all.tolist()):
        if visited[sy, sx]:
            continue
        q: deque[tuple[int, int]] = deque([(sy, sx)])
        visited[sy, sx] = True
        comp_y: list[int] = []
        comp_x: list[int] = []
        while q:
            cy, cx = q.popleft()
            comp_y.append(cy)
            comp_x.append(cx)
            y0 = max(0, cy - 1)
            y1 = min(h, cy + 2)
            x0 = max(0, cx - 1)
            x1 = min(w, cx + 2)
            for ny in range(y0, y1):
                for nx in range(x0, x1):
                    if binary_mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        q.append((ny, nx))
        components.append((len(comp_x), np.array(comp_y, dtype=np.int32), np.array(comp_x, dtype=np.int32)))
    return components


def clean_rgba_array(
    arr: np.ndarray,
    alpha_floor: int = 12,
    min_island_px: int = 16,
) -> tuple[np.ndarray, int, int]:
    """
    Zero faint ghost alpha pixels (< alpha_floor), remove tiny disconnected islands (< min_island_px),
    and clear RGB on fully transparent pixels for clean WebP encoding.
    Returns (cleaned_arr, faint_removed_px, island_removed_px).
    """
    out = arr.copy()
    a = out[:, :, 3]

    faint_mask = (a > 0) & (a < alpha_floor)
    faint_removed = int(faint_mask.sum())
    a[faint_mask] = 0

    island_removed = 0
    if min_island_px > 1:
        # Only inspect connected components when total active pixels are reasonable (skip huge opaque backdrops)
        active = a >= alpha_floor
        active_count = int(active.sum())
        if 0 < active_count < (arr.shape[0] * arr.shape[1] * 0.45):
            comps = find_connected_components(active)
            max_comp = max((c[0] for c in comps), default=0)
            dynamic_floor = max(min_island_px, min(220, int(max_comp * 0.015)))
            for size, cy, cx in comps:
                if size < dynamic_floor:
                    a[cy, cx] = 0
                    island_removed += size

    zero_mask = a == 0
    out[zero_mask, :3] = 0
    out[:, :, 3] = a
    return out, faint_removed, island_removed


def save_webp(im: Image.Image, out_path: Path, quality: int = 90) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, format="WEBP", quality=quality, method=4)


def make_checkerboard(w: int, h: int, cell: int = 16) -> Image.Image:
    ys = (np.arange(h) // cell)[:, None]
    xs = (np.arange(w) // cell)[None, :]
    odd = ((xs + ys) % 2) == 1
    bg = np.empty((h, w, 4), dtype=np.uint8)
    bg[~odd] = (34, 38, 46, 255)
    bg[odd] = (46, 51, 61, 255)
    return Image.fromarray(bg)


def rotate_layer_around_pivot(im: Image.Image, pivot: tuple[int, int], deg: float) -> Image.Image:
    """Rotate a full-canvas RGBA layer around a canvas pivot (counter-clockwise in PIL, negated for canvas CW)."""
    return im.rotate(-deg, resample=Image.Resampling.BICUBIC, center=pivot)


def trim_eye_patch_image(
    im: Image.Image,
    left_eye: tuple[int, int] = XIAOYU_PIVOTS["leftEye"],
    right_eye: tuple[int, int] = XIAOYU_PIVOTS["rightEye"],
    rx: float = 28.0,
    ry: float = 19.0,
    feather: float = 5.5,
) -> Image.Image:
    """Tighten twin-ellipse alpha envelope on eye patches to eliminate dark outer temple edge bleed."""
    arr = np.asarray(im, dtype=np.float32).copy()
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    def ellipse_weight(cx: float, cy: float) -> np.ndarray:
        d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
        inner = max(0.05, 1.0 - feather / max(rx, ry))
        w_map = np.clip((1.0 - d) / max(1e-5, 1.0 - inner), 0.0, 1.0)
        # Smoothstep falloff
        return w_map * w_map * (3.0 - 2.0 * w_map)

    mask = np.maximum(ellipse_weight(*left_eye), ellipse_weight(*right_eye))
    arr[:, :, 3] = np.round(arr[:, :, 3] * mask)
    arr[arr[:, :, 3] < 11, :] = 0
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------------------
# Subcommand: audit
# ---------------------------------------------------------------------------
def cmd_audit(args: argparse.Namespace) -> int:
    rig_dir = Path(args.rig_dir)
    exp_w, exp_h = parse_size(args.size)
    files = sorted(p for p in rig_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    if not files:
        print(f"No images found in {rig_dir}")
        return 1

    print(f"Auditing {len(files)} assets in {rig_dir} (expected {exp_w}x{exp_h})\n")
    header = (
        f"{'File':28s} {'Size':10s} {'CoreBBox(a>=24)':24s} "
        f"{'Faint(a<=10)':12s} {'SemiRatio':9s} {'Flags'}"
    )
    print(header)
    print("-" * 112)

    issues = 0
    for p in files:
        im = load_rgba(p)
        arr = np.asarray(im)
        a = arr[:, :, 3]
        faint_px = int(((a > 0) & (a <= 10)).sum())
        opaque_px = int((a >= 250).sum())
        semi_px = int(((a > 0) & (a < 250)).sum())
        total_nz = opaque_px + semi_px
        semi_ratio = (semi_px / total_nz) if total_nz > 0 else 0.0

        ys_all, xs_all = np.where(a > 0)
        ys_core, xs_core = np.where(a >= 24)
        full_bbox = (int(xs_all.min()), int(ys_all.min()), int(xs_all.max()), int(ys_all.max())) if len(xs_all) else None
        core_bbox = (int(xs_core.min()), int(ys_core.min()), int(xs_core.max()), int(ys_core.max())) if len(xs_core) else None

        flags: list[str] = []
        if im.size != (exp_w, exp_h):
            flags.append(f"SIZE!={exp_w}x{exp_h}")
        if faint_px >= 100:
            flags.append(f"GHOST_NOISE({faint_px})")
        if full_bbox and core_bbox:
            pad_span = max(
                core_bbox[0] - full_bbox[0],
                core_bbox[1] - full_bbox[1],
                full_bbox[2] - core_bbox[2],
                full_bbox[3] - core_bbox[3],
            )
            if pad_span > 25:
                flags.append(f"OUTER_SCATTER(+{pad_span}px)")
        if semi_ratio > 0.38 and opaque_px > 5000:
            flags.append(f"SMEARED_ALPHA({semi_ratio:.0%})")
        if "bangs" in p.name and core_bbox and core_bbox[3] > 280:
            flags.append(f"BANGS_TOO_LOW(y={core_bbox[3]})")

        if flags:
            issues += 1
        print(
            f"{p.name:28s} {f'{im.size[0]}x{im.size[1]}':10s} {str(core_bbox):24s} "
            f"{faint_px:12d} {semi_ratio:8.1%}  {', '.join(flags) if flags else 'OK'}"
        )

    print(f"\nSummary: {issues}/{len(files)} files flagged with visual/pixel issues.")
    return 0


# ---------------------------------------------------------------------------
# Subcommand: make-guides
# ---------------------------------------------------------------------------
def compose_rig_state(
    rig_dir: Path,
    backdrop: Image.Image | None,
    *,
    pose: str = "idle",
    hair: str = "bun",
    lamp_on: bool = True,
    glasses: bool = False,
    eye_patch: str | None = None,
    mouth_patch: str | None = None,
    side_rot_deg: float = 0.0,
    bangs_rot_deg: float = 0.0,
    use_lamp_light: bool = True,
) -> Image.Image:
    w, h = DEFAULT_W, DEFAULT_H
    canvas = backdrop.resize((w, h), Image.Resampling.LANCZOS).convert("RGBA") if backdrop else make_checkerboard(w, h)

    def paste_file(name: str, rotate_pivot: tuple[int, int] | None = None, deg: float = 0.0, clip_y: int | None = None) -> None:
        p = rig_dir / name
        if not p.exists():
            return
        layer = load_rgba(p)
        if layer.size != (w, h):
            layer = resize_premultiplied(layer, (w, h))
        if rotate_pivot and abs(deg) > 1e-3:
            layer = rotate_layer_around_pivot(layer, rotate_pivot, deg)
        if clip_y is not None:
            arr = np.asarray(layer).copy()
            arr[clip_y:, :, :] = 0
            layer = Image.fromarray(arr)
        canvas.alpha_composite(layer)

    if use_lamp_light and lamp_on and (rig_dir / "room-desk-lit.webp").exists():
        paste_file("room-desk-lit.webp")
    else:
        paste_file("room-desk.webp")
        if use_lamp_light and lamp_on:
            light_path = rig_dir / "room-desk-lamp-light.webp"
            if light_path.exists():
                # Screen-like additive blend for extracted lamp light overlay
                light = load_rgba(light_path)
                if light.size != (w, h):
                    light = resize_premultiplied(light, (w, h))
                c_arr = np.asarray(canvas, dtype=np.float32)
                l_arr = np.asarray(light, dtype=np.float32)
                la = l_arr[:, :, 3:4] / 255.0
                screen_rgb = 255.0 - (255.0 - c_arr[:, :, :3]) * (255.0 - l_arr[:, :, :3]) / 255.0
                c_arr[:, :, :3] = c_arr[:, :, :3] * (1.0 - la) + screen_rgb * la
                canvas = Image.fromarray(np.clip(c_arr, 0, 255).astype(np.uint8))

    paste_file("lamp-on.webp" if lamp_on else "lamp-off.webp")
    if pose != "break":
        paste_file("mug-desk.webp")

    paste_file(f"hair-{hair}-back.webp", clip_y=DESK_BACK_EDGE_Y)
    if pose == "focus" and (rig_dir / "body-focus-base.webp").exists() and (rig_dir / "arm-focus-pen.webp").exists():
        paste_file("body-focus-base.webp")
        paste_file("arm-focus-pen.webp")
    else:
        paste_file(f"body-{pose}.webp")
    paste_file("head-base.webp")

    if eye_patch:
        paste_file(eye_patch)
    if mouth_patch:
        paste_file(mouth_patch)
    if glasses:
        paste_file("acc-glasses.webp")

    side_l_piv = XIAOYU_PIVOTS["bunSideL" if hair == "bun" else "longSideL"]
    side_r_piv = XIAOYU_PIVOTS["bunSideR" if hair == "bun" else "longSideR"]
    paste_file(f"hair-{hair}-side-l.webp", rotate_pivot=side_l_piv, deg=-side_rot_deg)
    paste_file(f"hair-{hair}-side-r.webp", rotate_pivot=side_r_piv, deg=side_rot_deg)
    paste_file(f"hair-{hair}-bangs.webp", rotate_pivot=XIAOYU_PIVOTS["bangs"], deg=bangs_rot_deg)

    if pose == "doze":
        paste_file("hand-doze-front.webp")

    return canvas


def cmd_make_guides(args: argparse.Namespace) -> int:
    rig_dir = Path(args.rig_dir)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Clean composite of current rig (with rain scene if available)
    scene_path = rig_dir.parent / "scenes" / "window-rain.webp"
    backdrop = load_rgba(scene_path) if scene_path.exists() else None
    comp = compose_rig_state(rig_dir, backdrop, pose="idle", hair="bun", lamp_on=True)
    comp.save(out_dir / "composite-current.png")

    # 2. Desk + Lamp only (transparent window) — ideal reference for Relighting
    desk_only = Image.new("RGBA", (DEFAULT_W, DEFAULT_H), (0, 0, 0, 0))
    for fname in ("room-desk.webp", "lamp-on.webp", "mug-desk.webp"):
        p = rig_dir / fname
        if p.exists():
            desk_only.alpha_composite(load_rgba(p))
    desk_only.save(out_dir / "desk-with-lamp.png")

    # 3. Coordinate grid + pivots + DESK_BACK_EDGE_Y overlay (true alpha composited)
    grid_img = comp.copy()
    grid_ov = Image.new("RGBA", (DEFAULT_W, DEFAULT_H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(grid_ov)
    for x in range(0, DEFAULT_W, 100):
        draw.line([(x, 0), (x, DEFAULT_H)], fill=(255, 255, 255, 48), width=1)
        draw.text((x + 3, 4), str(x), fill=(255, 255, 255, 210))
    for y in range(0, DEFAULT_H, 100):
        draw.line([(0, y), (DEFAULT_W, y)], fill=(255, 255, 255, 48), width=1)
        draw.text((4, y + 3), str(y), fill=(255, 255, 255, 210))

    # Desk back edge line
    draw.line([(0, DESK_BACK_EDGE_Y), (DEFAULT_W, DESK_BACK_EDGE_Y)], fill=(255, 220, 60, 230), width=2)
    draw.rectangle([(10, DESK_BACK_EDGE_Y - 22), (210, DESK_BACK_EDGE_Y - 4)], fill=(15, 18, 22, 195))
    draw.text((16, DESK_BACK_EDGE_Y - 19), f"DESK_BACK_EDGE_Y = {DESK_BACK_EDGE_Y}", fill=(255, 230, 80, 255))

    label_offsets: dict[str, tuple[int, int]] = {
        "bangs": (10, -14),
        "bunSideL": (-145, -16),
        "longSideL": (-155, 4),
        "bunSideR": (12, -16),
        "longSideR": (12, 4),
        "leftEye": (-120, -18),
        "headCenter": (-48, -28),
        "rightEye": (12, -18),
        "cheekLeft": (-138, 6),
        "cheekRight": (12, 6),
        "mouth": (12, -6),
        "neck": (12, -6),
        "torso": (12, 4),
        "lampBulb": (12, -8),
        "mugDeskRim": (12, -8),
        "mugBreakRim": (12, -8),
    }
    for name, (px, py) in XIAOYU_PIVOTS.items():
        draw.ellipse([(px - 4, py - 4), (px + 4, py + 4)], fill=(255, 65, 65, 240), outline=(255, 255, 255, 255), width=1)
        ox, oy = label_offsets.get(name, (10, -6))
        tx, ty = px + ox, py + oy
        txt = f"{name}({px},{py})"
        tb = draw.textbbox((tx, ty), txt)
        draw.rectangle([(tb[0] - 3, tb[1] - 1), (tb[2] + 3, tb[3] + 2)], fill=(14, 16, 20, 185))
        draw.text((tx, ty), txt, fill=(255, 244, 210, 255))
    grid_img.alpha_composite(grid_ov)
    grid_img.save(out_dir / "guide-grid-pivots.png")

    # 4. Natural hair-strand zones guide over head-base (true translucent alpha overlay)
    hair_guide = make_checkerboard(DEFAULT_W, DEFAULT_H)
    if (rig_dir / "head-base.webp").exists():
        hair_guide.alpha_composite(load_rgba(rig_dir / "head-base.webp"))
    hair_ov = Image.new("RGBA", (DEFAULT_W, DEFAULT_H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hair_ov)
    # Bangs zone (translucent green)
    hd.rounded_rectangle([(560, 125), (782, 260)], radius=32, fill=(70, 220, 120, 75), outline=(70, 240, 130, 235), width=2)
    hd.text((602, 106), "BANGS ONLY (y=125..260)", fill=(130, 255, 170, 255))
    # Side-L zone (translucent cyan) with tapered root hint
    hd.polygon([(598, 188), (618, 220), (618, 385), (558, 385), (562, 218)], fill=(70, 190, 255, 80), outline=(90, 210, 255, 235))
    hd.text((425, 245), "SIDE-L (tapered root)", fill=(120, 225, 255, 255))
    # Side-R zone (translucent magenta)
    hd.polygon([(744, 188), (724, 220), (724, 385), (784, 385), (780, 218)], fill=(240, 110, 240, 80), outline=(255, 140, 255, 235))
    hd.text((792, 245), "SIDE-R (tapered root)", fill=(255, 170, 255, 255))
    hair_guide.alpha_composite(hair_ov)
    hair_guide.save(out_dir / "guide-hair-zones.png")

    # 5. Standard binary PNG masks (black=locked, white=editable)
    def save_mask(filename: str, draw_fn) -> None:
        m = Image.new("L", (DEFAULT_W, DEFAULT_H), 0)
        d = ImageDraw.Draw(m)
        draw_fn(d)
        m.save(out_dir / filename)

    # Arms-only editable mask (locks neck stub, collar, headphones, shoulders)
    save_mask(
        "mask-arms-editable.png",
        lambda d: d.polygon(
            [(410, 500), (545, 500), (585, 565), (757, 565), (797, 500), (935, 500), (935, 730), (410, 730)],
            fill=255,
        ),
    )
    # Eyes-only editable mask
    save_mask(
        "mask-eyes-editable.png",
        lambda d: (
            d.ellipse([(600, 246), (662, 288)], fill=255),
            d.ellipse([(681, 246), (743, 288)], fill=255),
        ),
    )
    # Mouth-only editable mask
    save_mask(
        "mask-mouth-editable.png",
        lambda d: d.ellipse([(642, 308), (700, 344)], fill=255),
    )

    print(f"Generated reference guides & binary masks in: {out_dir}")
    for f in sorted(out_dir.iterdir()):
        print(f"  - {f.name}")
    return 0


# ---------------------------------------------------------------------------
# Subcommand: sanitize-existing
# ---------------------------------------------------------------------------
def cmd_sanitize_existing(args: argparse.Namespace) -> int:
    rig_dir = Path(args.rig_dir)
    backup_dir = Path(args.backup_dir)

    if not args.dry_run:
        if backup_dir.exists() and not args.force_backup:
            print(f"Backup already exists at {backup_dir} (keeping existing backup intact).")
        else:
            backup_dir.mkdir(parents=True, exist_ok=True)
            for p in rig_dir.glob("*.webp"):
                shutil.copy2(p, backup_dir / p.name)
            print(f"Backed up existing .webp assets to {backup_dir}")

    gentle_names = {"acc-glasses.webp", "eyes-irises.webp", "head-eye-rim.webp"}
    eye_patch_names = {"patch-eye-closed.webp", "patch-eye-half.webp", "patch-eye-happy.webp"}

    total_faint = 0
    total_islands = 0
    trimmed_eyes = 0

    for p in sorted(rig_dir.glob("*.webp")):
        im = load_rgba(p)
        arr = np.asarray(im)

        if p.name == "room-desk.webp":
            # Only clean faint haze inside the transparent window opening; keep desk edges untouched
            out = arr.copy()
            win = out[45:430, 140:1160, 3]
            faint = int(((win > 0) & (win <= 8)).sum())
            win[win <= 8] = 0
            out[45:430, 140:1160, 3] = win
            out[out[:, :, 3] == 0, :3] = 0
            total_faint += faint
            cleaned_im = Image.fromarray(out)
        else:
            min_island = 6 if p.name in gentle_names else args.min_island
            alpha_floor = 8 if p.name in gentle_names else args.alpha_floor
            cleaned_arr, faint, islands = clean_rgba_array(arr, alpha_floor=alpha_floor, min_island_px=min_island)
            total_faint += faint
            total_islands += islands
            cleaned_im = Image.fromarray(cleaned_arr)

            if args.trim_eye_patches and p.name in eye_patch_names:
                cleaned_im = trim_eye_patch_image(cleaned_im)
                trimmed_eyes += 1

        if not args.dry_run:
            save_webp(cleaned_im, p, quality=args.quality)

    mode = "[DRY-RUN] " if args.dry_run else ""
    print(
        f"{mode}Sanitized {rig_dir}: removed {total_faint} faint ghost px, "
        f"{total_islands} stray island px, trimmed {trimmed_eyes} eye patches."
    )
    return 0


# ---------------------------------------------------------------------------
# Subcommand: clean-batch
# ---------------------------------------------------------------------------
def cmd_clean_batch(args: argparse.Namespace) -> int:
    in_dir = Path(args.input)
    out_dir = Path(args.out)
    target_size = parse_size(args.size)
    out_dir.mkdir(parents=True, exist_ok=True)

    files = sorted(p for p in in_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    if not files:
        print(f"No images found in inbox: {in_dir}")
        return 1

    print(f"Processing {len(files)} files from {in_dir} -> {out_dir} ({target_size[0]}x{target_size[1]})")
    for p in files:
        im = load_rgba(p)
        resized = resize_premultiplied(im, target_size)
        arr = np.asarray(resized)
        gentle = any(k in p.stem for k in ("glasses", "irises", "eye-rim"))
        cleaned, faint, islands = clean_rgba_array(
            arr,
            alpha_floor=8 if gentle else args.alpha_floor,
            min_island_px=6 if gentle else args.min_island,
        )
        out_path = out_dir / f"{p.stem}.webp"
        save_webp(Image.fromarray(cleaned), out_path, quality=args.quality)
        print(
            f"  [OK] {p.name:28s} -> {out_path.name:26s} "
            f"(orig {im.size[0]}x{im.size[1]}, removed faint={faint}, islands={islands})"
        )
    return 0


# ---------------------------------------------------------------------------
# Subcommand: extract-patch (full-face diff -> 0px-locked expression patch)
# ---------------------------------------------------------------------------
def estimate_integer_drift(
    base_arr: np.ndarray,
    var_arr: np.ndarray,
    exclude_mask: np.ndarray,
    max_shift: int = 4,
) -> tuple[int, int, float, float]:
    """
    Search integer shifts (dx, dy) in [-max_shift..max_shift] that minimize RGB MAD
    on locked opaque head pixels outside exclude_mask.
    Returns (best_dx, best_dy, best_mad, zero_mad).
    """
    lock_mask = (base_arr[:, :, 3] >= 200) & (~exclude_mask)
    ys, xs = np.where(lock_mask)
    if len(xs) < 100:
        return 0, 0, 0.0, 0.0

    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    h, w = base_arr.shape[:2]

    # Clamp ROI so shifted indexing stays in bounds
    y0c = max(max_shift, y0)
    y1c = min(h - max_shift, y1)
    x0c = max(max_shift, x0)
    x1c = min(w - max_shift, x1)

    roi_mask = lock_mask[y0c:y1c, x0c:x1c]
    base_rgb = base_arr[y0c:y1c, x0c:x1c, :3].astype(np.float32)

    best_dx, best_dy = 0, 0
    best_mad = 1e9
    zero_mad = 1e9

    for dy in range(-max_shift, max_shift + 1):
        for dx in range(-max_shift, max_shift + 1):
            shifted = var_arr[y0c - dy : y1c - dy, x0c - dx : x1c - dx, :3].astype(np.float32)
            mad = float(np.abs(shifted[roi_mask] - base_rgb[roi_mask]).mean())
            if dx == 0 and dy == 0:
                zero_mad = mad
            if mad < best_mad:
                best_mad = mad
                best_dx, best_dy = dx, dy
    return best_dx, best_dy, best_mad, zero_mad


def shift_rgba(arr: np.ndarray, dx: int, dy: int) -> np.ndarray:
    if dx == 0 and dy == 0:
        return arr
    out = np.zeros_like(arr)
    h, w = arr.shape[:2]
    src_y0 = max(0, -dy)
    src_y1 = min(h, h - dy)
    src_x0 = max(0, -dx)
    src_x1 = min(w, w - dx)
    dst_y0 = max(0, dy)
    dst_y1 = dst_y0 + (src_y1 - src_y0)
    dst_x0 = max(0, dx)
    dst_x1 = dst_x0 + (src_x1 - src_x0)
    out[dst_y0:dst_y1, dst_x0:dst_x1] = arr[src_y0:src_y1, src_x0:src_x1]
    return out


def cmd_extract_patch(args: argparse.Namespace) -> int:
    base_im = load_rgba(Path(args.base))
    var_im = resize_premultiplied(load_rgba(Path(args.variant)), base_im.size)
    base_arr = np.asarray(base_im)
    var_arr = np.asarray(var_im)
    h, w = base_arr.shape[:2]

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    if args.region == "eyes":
        lx, ly = XIAOYU_PIVOTS["leftEye"]
        rx, ry = XIAOYU_PIVOTS["rightEye"]
        d1 = np.sqrt(((xx - lx) / 29.0) ** 2 + ((yy - ly) / 20.0) ** 2)
        d2 = np.sqrt(((xx - rx) / 29.0) ** 2 + ((yy - ry) / 20.0) ** 2)
        d = np.minimum(d1, d2)
        envelope = np.clip((1.0 - d) / 0.25, 0.0, 1.0)
        envelope = envelope * envelope * (3.0 - 2.0 * envelope)
        exclude_mask = d <= 1.15
    elif args.region == "mouth":
        mx, my = XIAOYU_PIVOTS["mouth"]
        d = np.sqrt(((xx - mx) / 28.0) ** 2 + ((yy - my) / 18.0) ** 2)
        envelope = np.clip((1.0 - d) / 0.28, 0.0, 1.0)
        envelope = envelope * envelope * (3.0 - 2.0 * envelope)
        exclude_mask = d <= 1.2
    else:
        coords = [int(v) for v in args.region.split(",")]
        if len(coords) != 4:
            raise ValueError("--region must be 'eyes', 'mouth', or 'x0,y0,x1,y1'")
        x0, y0, x1, y1 = coords
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        rx_c, ry_c = max(1.0, (x1 - x0) * 0.5), max(1.0, (y1 - y0) * 0.5)
        d = np.sqrt(((xx - cx) / rx_c) ** 2 + ((yy - cy) / ry_c) ** 2)
        envelope = np.clip((1.0 - d) / 0.22, 0.0, 1.0)
        envelope = envelope * envelope * (3.0 - 2.0 * envelope)
        exclude_mask = d <= 1.1

    dx, dy, best_mad, zero_mad = estimate_integer_drift(base_arr, var_arr, exclude_mask, max_shift=4)
    print(f"Alignment check on locked face area: zero-shift MAD={zero_mad:.2f}, best shift=({dx:+d},{dy:+d}) MAD={best_mad:.2f}")
    if (dx != 0 or dy != 0) and args.auto_shift:
        if abs(dx) <= 3 and abs(dy) <= 3:
            var_arr = shift_rgba(var_arr, dx, dy)
            print(f"Applied automatic sub-register correction shift ({dx:+d}, {dy:+d}).")
        else:
            print("WARNING: Drift > 3px! Recommend regenerating in web UI with tighter mask.")

    # Diff-guided mask inside safe envelope so unchanged skin around edges blends invisibly
    rgb_diff = np.max(np.abs(var_arr[:, :, :3].astype(np.float32) - base_arr[:, :, :3].astype(np.float32)), axis=2)
    changed = (rgb_diff >= args.diff_threshold) & (envelope > 0.05)

    # Dilate changed mask smoothly with PIL GaussianBlur to keep opaque interior & feathered skin border
    mask_u8 = (changed.astype(np.uint8) * 255)
    mask_pil = Image.fromarray(mask_u8)
    mask_dilated = mask_pil.filter(ImageFilter.MaxFilter(size=9)).filter(ImageFilter.GaussianBlur(radius=3.2))
    soft_diff = np.clip(np.asarray(mask_dilated, dtype=np.float32) / 255.0 * 1.45, 0.0, 1.0)

    final_alpha = np.round(255.0 * soft_diff * envelope * (base_arr[:, :, 3] / 255.0))
    out = np.zeros_like(var_arr)
    keep = final_alpha >= 6
    out[keep, :3] = var_arr[keep, :3]
    out[keep, 3] = np.clip(final_alpha[keep], 0, 255).astype(np.uint8)

    out_path = Path(args.out)
    save_webp(Image.fromarray(out), out_path, quality=args.quality)
    print(f"Extracted clean 0px-locked patch -> {out_path} ({int(keep.sum())} px)")
    return 0


# ---------------------------------------------------------------------------
# Subcommand: extract-light (unlit vs lit desk -> warm lighting overlay)
# ---------------------------------------------------------------------------
def cmd_extract_light(args: argparse.Namespace) -> int:
    unlit_im = load_rgba(Path(args.unlit))
    lit_im = resize_premultiplied(load_rgba(Path(args.lit)), unlit_im.size)

    u = np.asarray(unlit_im, dtype=np.float32)
    l = np.asarray(lit_im, dtype=np.float32)

    # Only allow light overlay where room-desk actually has opaque/visible surfaces (window stays alpha=0!)
    surface_alpha = u[:, :, 3] / 255.0
    delta = np.clip(l[:, :, :3] - u[:, :, :3], 0.0, 255.0)

    # Suppress compression noise below floor
    strength = np.max(delta, axis=2)
    alpha = np.clip((strength - args.noise_floor) / max(1.0, 140.0 - args.noise_floor), 0.0, 1.0)
    alpha = alpha * surface_alpha * args.gain
    alpha_u8 = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)

    # Smooth the alpha slightly for seamless blending
    alpha_soft = np.asarray(Image.fromarray(alpha_u8).filter(ImageFilter.GaussianBlur(radius=1.5)), dtype=np.float32)
    alpha_soft[u[:, :, 3] < 20] = 0

    out = np.zeros_like(u, dtype=np.uint8)
    valid = alpha_soft >= 4
    # Store warm lit RGB normalized for screen blending
    out[valid, :3] = np.clip(l[valid, :3], 0, 255).astype(np.uint8)
    out[valid, 3] = np.clip(alpha_soft[valid], 0, 255).astype(np.uint8)

    out_path = Path(args.out)
    save_webp(Image.fromarray(out), out_path, quality=args.quality)
    print(f"Extracted lamp light overlay -> {out_path} ({int(valid.sum())} illuminated px)")
    return 0


# ---------------------------------------------------------------------------
# Subcommand: preview (3x3 QA sheet + 2x close-up inspection strip)
# ---------------------------------------------------------------------------
def cmd_preview(args: argparse.Namespace) -> int:
    rig_dir = Path(args.rig_dir)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    scene_path = Path(args.scene) if args.scene else (rig_dir.parent / "scenes" / "window-rain.webp")
    backdrop = load_rgba(scene_path) if scene_path.exists() else None

    tiles_spec: list[tuple[str, dict]] = [
        ("1. Idle + Bun + Lamp ON", dict(pose="idle", hair="bun", lamp_on=True)),
        ("2. Focus (Writing) + Lamp ON", dict(pose="focus", hair="bun", lamp_on=True)),
        ("3. Break (Tea Mug)", dict(pose="break", hair="bun", lamp_on=True)),
        ("4. Doze (Chin Rest)", dict(pose="doze", hair="bun", lamp_on=True, eye_patch="patch-eye-half.webp")),
        ("5. Long Hair + Glasses + Lamp OFF", dict(pose="idle", hair="long", lamp_on=False, glasses=True)),
        ("6. Eyes Closed + Talk Mouth", dict(pose="idle", hair="bun", lamp_on=True, eye_patch="patch-eye-closed.webp", mouth_patch="patch-mouth-talk.webp")),
        ("7. Eyes Happy + Happy Mouth", dict(pose="idle", hair="long", lamp_on=True, eye_patch="patch-eye-happy.webp", mouth_patch="patch-mouth-happy.webp")),
        ("8. STRESS: Bun Side Hair ±12°", dict(pose="idle", hair="bun", lamp_on=True, side_rot_deg=12.0, bangs_rot_deg=5.0)),
        ("9. STRESS: Long Side Hair ±12°", dict(pose="idle", hair="long", lamp_on=True, side_rot_deg=12.0, bangs_rot_deg=-5.0)),
    ]

    tw, th = 672, 378
    sheet = Image.new("RGBA", (tw * 3, th * 3), (18, 20, 24, 255))
    rendered_cache: dict[str, Image.Image] = {}

    for idx, (label, kwargs) in enumerate(tiles_spec):
        full = compose_rig_state(rig_dir, backdrop, **kwargs)
        rendered_cache[label] = full
        thumb = full.resize((tw, th), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(thumb, "RGBA")
        d.rectangle([(0, 0), (tw, 28)], fill=(12, 14, 18, 195))
        d.text((10, 8), label, fill=(255, 240, 200, 255))
        r, c = divmod(idx, 3)
        sheet.paste(thumb, (c * tw, r * th))

    sheet.convert("RGB").save(out_path, quality=92)
    print(f"Saved 3x3 QA sheet -> {out_path}")

    # Bonus 2x close-up artifact inspection strip (on dark checkerboard for ruthless edge visibility)
    chk = make_checkerboard(DEFAULT_W, DEFAULT_H, cell=12)
    crops_spec = [
        ("Lamp ON (edge check)", compose_rig_state(rig_dir, chk, pose="idle", lamp_on=True), (110, 350, 410, 730)),
        ("Lamp OFF (edge check)", compose_rig_state(rig_dir, chk, pose="idle", lamp_on=False), (110, 350, 410, 730)),
        ("Mug Desk (edge check)", compose_rig_state(rig_dir, chk, pose="idle", lamp_on=True), (890, 575, 1080, 745)),
        ("Face Closed + Bun ±12°", compose_rig_state(rig_dir, chk, pose="idle", hair="bun", eye_patch="patch-eye-closed.webp", side_rot_deg=12.0), (535, 105, 805, 405)),
        ("Face Long ±12°", compose_rig_state(rig_dir, chk, pose="idle", hair="long", side_rot_deg=12.0), (535, 105, 805, 435)),
    ]

    panel_h = 460
    panels: list[Image.Image] = []
    for title, img, box in crops_spec:
        crop = img.crop(box)
        scale = panel_h / crop.height
        pw = max(240, int(round(crop.width * scale)))
        zoomed = crop.resize((pw, panel_h), Image.Resampling.NEAREST)
        panel = Image.new("RGBA", (pw, panel_h + 32), (20, 22, 26, 255))
        panel.paste(zoomed, (0, 32))
        d = ImageDraw.Draw(panel)
        d.text((8, 10), title, fill=(255, 225, 150, 255))
        panels.append(panel)

    total_w = sum(p.width for p in panels) + 8 * (len(panels) - 1)
    strip = Image.new("RGBA", (total_w, panel_h + 32), (10, 12, 15, 255))
    x_cur = 0
    for panel in panels:
        strip.paste(panel, (x_cur, 0))
        x_cur += panel.width + 8

    closeup_path = out_path.with_name(f"{out_path.stem}-closeup.png")
    strip.convert("RGB").save(closeup_path, quality=92)
    print(f"Saved 2x close-up QA strip -> {closeup_path}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Lo-Fi Chill Space Local Art Pipeline & QA Workbench")
    sub = p.add_subparsers(dest="cmd", required=True)

    p_audit = sub.add_parser("audit", help="Audit all rig layers for ghost noise, sizes, and bounding boxes")
    p_audit.add_argument("--rig-dir", required=True)
    p_audit.add_argument("--size", default=f"{DEFAULT_W}x{DEFAULT_H}")
    p_audit.set_defaults(func=cmd_audit)

    p_guides = sub.add_parser("make-guides", help="Generate visual guides and binary masks for web-UI editing")
    p_guides.add_argument("--rig-dir", required=True)
    p_guides.add_argument("--out", required=True)
    p_guides.set_defaults(func=cmd_make_guides)

    p_san = sub.add_parser("sanitize-existing", help="Backup and remove ghost noise / stray islands on existing assets")
    p_san.add_argument("--rig-dir", required=True)
    p_san.add_argument("--backup-dir", required=True)
    p_san.add_argument("--alpha-floor", type=int, default=12)
    p_san.add_argument("--min-island", type=int, default=20)
    p_san.add_argument("--quality", type=int, default=90)
    p_san.add_argument("--trim-eye-patches", action="store_true")
    p_san.add_argument("--force-backup", action="store_true")
    p_san.add_argument("--dry-run", action="store_true")
    p_san.set_defaults(func=cmd_sanitize_existing)

    p_clean = sub.add_parser("clean-batch", help="Resize and denoise downloaded web-UI images into WebP rig layers")
    p_clean.add_argument("--in", dest="input", required=True)
    p_clean.add_argument("--out", required=True)
    p_clean.add_argument("--size", default=f"{DEFAULT_W}x{DEFAULT_H}")
    p_clean.add_argument("--alpha-floor", type=int, default=12)
    p_clean.add_argument("--min-island", type=int, default=16)
    p_clean.add_argument("--quality", type=int, default=90)
    p_clean.set_defaults(func=cmd_clean_batch)

    p_patch = sub.add_parser("extract-patch", help="Extract a clean 0px-locked eye/mouth patch from a full-face variant")
    p_patch.add_argument("--base", required=True)
    p_patch.add_argument("--variant", required=True)
    p_patch.add_argument("--out", required=True)
    p_patch.add_argument("--region", default="eyes", help="'eyes', 'mouth', or 'x0,y0,x1,y1'")
    p_patch.add_argument("--diff-threshold", type=float, default=14.0)
    p_patch.add_argument("--auto-shift", action="store_true")
    p_patch.add_argument("--quality", type=int, default=92)
    p_patch.set_defaults(func=cmd_extract_patch)

    p_light = sub.add_parser("extract-light", help="Extract a warm lamp light overlay from lit vs unlit room-desk")
    p_light.add_argument("--unlit", required=True)
    p_light.add_argument("--lit", required=True)
    p_light.add_argument("--out", required=True)
    p_light.add_argument("--noise-floor", type=float, default=8.0)
    p_light.add_argument("--gain", type=float, default=0.85)
    p_light.add_argument("--quality", type=int, default=90)
    p_light.set_defaults(func=cmd_extract_light)

    p_prev = sub.add_parser("preview", help="Render 3x3 QA contact sheet + 2x close-up inspection strip")
    p_prev.add_argument("--rig-dir", required=True)
    p_prev.add_argument("--out", required=True)
    p_prev.add_argument("--scene", default="")
    p_prev.set_defaults(func=cmd_preview)

    return p


def main(argv: Iterable[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(list(argv) if argv is not None else None)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
