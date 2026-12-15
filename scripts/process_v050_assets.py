#!/usr/bin/env python3
"""
Lo-Fi Chill Space v0.5.0 Asset Processing Pipeline
Processes raw images in art-workbench/trial-builtin/ into production WebP assets:
  A) 2x2 chroma-key sprite sheets -> transparent RGBA WebP (12 pets + 20 props)
  B) 0px-aligned expression & arm diff patches (1344x756 RGBA WebP)
  C) 5 new 1344x756 window scenes (WebP q=88)
  D) 7 new 1280x720 story milestone CGs (WebP q=88)
  E) QA preview sheets in art-workbench/qa/
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "art-workbench" / "trial-builtin"
QA_DIR = ROOT / "art-workbench" / "qa"
PUBLIC_ART = ROOT / "public" / "art"

RIG_W, RIG_H = 1344, 756
CG_W, CG_H = 1280, 720
PET_SIZE = 512
PET_BOTTOM_Y = 492
PET_UNIFORM_SCALE = 1.04
PROP_MAX_SIDE = 360
PROP_PAD = 8


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def load_rgba(path: Path) -> Image.Image:
    return Image.open(path).convert("RGBA")


def load_rgb(path: Path) -> Image.Image:
    return Image.open(path).convert("RGB")


def save_webp(im: Image.Image, out_path: Path, quality: int = 90, method: int = 6) -> dict[str, Any]:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, format="WEBP", quality=quality, method=method)
    return {
        "path": str(out_path.relative_to(ROOT)).replace("\\", "/"),
        "width": im.width,
        "height": im.height,
        "bytes": out_path.stat().st_size,
    }


def resize_premultiplied(im: Image.Image, target_size: tuple[int, int]) -> Image.Image:
    """Premultiplied Lanczos resize to avoid dark/colored fringes along transparent edges."""
    if im.size == target_size:
        return im.copy()
    arr = np.asarray(im.convert("RGBA"), dtype=np.float32)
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


def make_checkerboard(w: int, h: int, cell: int = 16) -> Image.Image:
    ys = (np.arange(h) // cell)[:, None]
    xs = (np.arange(w) // cell)[None, :]
    odd = ((xs + ys) % 2) == 1
    bg = np.empty((h, w, 4), dtype=np.uint8)
    bg[~odd] = (32, 36, 44, 255)
    bg[odd] = (46, 51, 61, 255)
    return Image.fromarray(bg)


def remove_tiny_islands(arr: np.ndarray, alpha_thresh: int = 12, min_px: int = 14) -> np.ndarray:
    out = arr.copy()
    a = out[:, :, 3]
    active = a >= alpha_thresh
    labeled, n = ndimage.label(active, structure=np.ones((3, 3), dtype=int))
    if n > 1:
        sizes = ndimage.sum(active, labeled, range(1, n + 1))
        max_sz = float(np.max(sizes)) if len(sizes) else 0.0
        for idx, sz in enumerate(sizes, start=1):
            if sz < min_px and sz < max_sz * 0.05:
                a[labeled == idx] = 0
    a[a < alpha_thresh] = 0
    out[a == 0, :3] = 0
    out[:, :, 3] = a
    return out


# ---------------------------------------------------------------------------
# A) Hybrid Border Flood-Fill + Interior Neon Hole + Soft-Alpha Unmixing Keyer
# ---------------------------------------------------------------------------
def chroma_key_rgba(
    im_rgb: Image.Image,
    *,
    preserve_natural_green: bool = False,
    protect_green_roi: tuple[int, int, int, int] | None = None,
    allow_tiny_neon_holes: bool = True,
    min_island_px: int = 14,
) -> Image.Image:
    """
    Studio-grade chroma-keying for #00FF00 anime line art sheets:
      1. Seed definite background via border flood-fill + interior neon hole detection
         (catches tiny JPEG-darkened 2-4px holes like film sprockets, cat paw gaps, hair V-crevices,
         while sparing natural olive/forest green inside protect_green_roi or preserve_natural_green).
      2. Compute soft alpha + foreground color unmixing in a 3.5px edge band adjacent to background.
      3. Apply edge + crevice despill so edges have ZERO green halo on dark backgrounds.
    """
    rgb = np.asarray(im_rgb.convert("RGB"), dtype=np.float32)
    h, w = rgb.shape[:2]
    R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    max_rb = np.maximum(R, B)
    g_dom = G - max_rb

    # Build per-pixel natural-green protection mask (True where muted natural green may exist)
    nat_mask = np.zeros((h, w), dtype=bool)
    if preserve_natural_green:
        nat_mask[:, :] = True
    elif protect_green_roi is not None:
        rx0, ry0, rx1, ry1 = protect_green_roi
        nat_mask[max(0, ry0) : min(h, ry1), max(0, rx0) : min(w, rx1)] = True

    # Stage 1a: Definite neon chroma green reachable from the 4 outer borders
    border_cand = (G >= 180.0) & (g_dom >= 115.0) & (R <= 105.0) & (B <= 105.0)
    labeled, n_comp = ndimage.label(border_cand)
    border_labels = set()
    if n_comp > 0:
        border_labels.update(np.unique(labeled[0, :]).tolist())
        border_labels.update(np.unique(labeled[-1, :]).tolist())
        border_labels.update(np.unique(labeled[:, 0]).tolist())
        border_labels.update(np.unique(labeled[:, -1]).tolist())
        border_labels.discard(0)
    border_bg = np.isin(labeled, list(border_labels)) if border_labels else np.zeros((h, w), dtype=bool)

    # Stage 1b: Interior enclosed neon holes
    if allow_tiny_neon_holes:
        # Strict neon ratio inside natural-green zones (punches out pure #00FF00 triangles between vase stems
        # while preserving warm earthy olive/sage stems where G/max(R,B) <= 1.85)
        neon_in_nat = (G >= 165.0) & (g_dom >= 115.0) & (G >= 2.0 * np.maximum(max_rb, 1.0)) & (R <= 90.0) & (B <= 90.0)
        # Stronger tiny-hole punch outside natural-green zones (catches 3px film sprockets, cat paw gap, hair V-crevices)
        neon_non_nat = (G >= 105.0) & (g_dom >= 55.0) & (G >= 1.50 * np.maximum(max_rb, 1.0)) & (R <= 135.0) & (B <= 135.0)
        interior_neon = np.where(nat_mask, neon_in_nat, neon_non_nat)
    else:
        interior_neon = np.zeros((h, w), dtype=bool)

    seeds = border_bg | interior_neon

    # Expand seeds into immediately connected chroma-green pixels
    grow_nat = (G >= 165.0) & (g_dom >= 115.0) & (G >= 1.95 * np.maximum(max_rb, 1.0)) & (R <= 95.0) & (B <= 95.0)
    grow_non_nat = (G >= 95.0) & (g_dom >= 48.0) & (G >= 1.45 * np.maximum(max_rb, 1.0)) & (R <= 140.0) & (B <= 140.0)
    grow_cand = np.where(nat_mask, grow_nat, grow_non_nat)
    bg_core = ndimage.binary_propagation(seeds, mask=(seeds | grow_cand))

    # Stage 2: Distance from definite background
    dist = ndimage.distance_transform_edt(~bg_core)
    edge_band = (~bg_core) & (dist <= 3.5)

    alpha = np.where(bg_core, 0.0, 1.0).astype(np.float32)
    out_r = R.copy()
    out_g = G.copy()
    out_b = B.copy()

    # Soft alpha estimation + green-screen color unmixing on edge_band
    matte_zone = (~bg_core) & (dist <= 2.4)
    excess = np.maximum(0.0, g_dom)

    # Non-natural-green pixels: crisp zero-halo matte
    m_std = matte_zone & (~nat_mask) & (excess > 10.0)
    if np.any(m_std):
        bg_frac = np.clip((excess[m_std] - 10.0) / (155.0 - 10.0), 0.0, 1.0)
        dist_w = np.clip((2.5 - dist[m_std]) / 1.5, 0.0, 1.0)
        a_est = np.clip(1.0 - bg_frac * (0.45 + 0.55 * dist_w), 0.0, 1.0)
        alpha[m_std] = a_est
        a_safe = np.maximum(a_est, 0.18)
        bg_g = (1.0 - a_est) * 255.0
        out_r[m_std] = np.clip(R[m_std] / a_safe, 0.0, 255.0)
        out_b[m_std] = np.clip(B[m_std] / a_safe, 0.0, 255.0)
        out_g[m_std] = np.clip((G[m_std] - bg_g) / a_safe, 0.0, 255.0)

    # Natural-green protected pixels (vase stems / tomato calyx): only matte pixels clearly contaminated by neon #00FF00
    m_nat = matte_zone & nat_mask & (excess > 55.0) & (G > 1.72 * np.maximum(max_rb, 1.0))
    if np.any(m_nat):
        bg_frac = np.clip((excess[m_nat] - 55.0) / (195.0 - 55.0), 0.0, 1.0)
        dist_w = np.clip((2.5 - dist[m_nat]) / 1.5, 0.0, 1.0)
        a_est = np.clip(1.0 - bg_frac * (0.45 + 0.55 * dist_w), 0.0, 1.0)
        alpha[m_nat] = a_est
        a_safe = np.maximum(a_est, 0.18)
        bg_g = (1.0 - a_est) * 255.0
        out_r[m_nat] = np.clip(R[m_nat] / a_safe, 0.0, 255.0)
        out_b[m_nat] = np.clip(B[m_nat] / a_safe, 0.0, 255.0)
        out_g[m_nat] = np.clip((G[m_nat] - bg_g) / a_safe, 0.0, 255.0)

    # Stage 3: Despill suppression
    # 3a) Strict despill on edge_band & residual green crevices outside natural-green zones
    despill_std = (~nat_mask) & (alpha > 0.0) & (edge_band | ((out_g - np.maximum(out_r, out_b)) > 12.0))
    if np.any(despill_std):
        dw = np.where(edge_band[despill_std], np.clip((3.6 - dist[despill_std]) / 1.8, 0.35, 1.0), 1.0)
        ref_max = np.maximum(out_r[despill_std], out_b[despill_std])
        ref_avg = 0.5 * (out_r[despill_std] + out_b[despill_std])
        g_cap = ref_max + 2.0
        cur_g = out_g[despill_std]
        over = cur_g > g_cap
        if np.any(over):
            new_g = cur_g * (1.0 - dw) + np.minimum(cur_g, g_cap) * dw
            dark = ref_max < 95.0
            new_g = np.where(dark & over, cur_g * (1.0 - dw) + np.minimum(cur_g, ref_avg + 2.0) * dw, new_g)
            out_g[despill_std] = new_g

    # 3b) Gentle neon-only despill on edge_band of natural-green zones (keeps earthy olive/leaf green vibrant!)
    despill_nat = nat_mask & edge_band & (alpha > 0.0) & (out_g > 1.65 * np.maximum(np.maximum(out_r, out_b), 1.0) + 18.0)
    if np.any(despill_nat):
        ref_max = np.maximum(out_r[despill_nat], out_b[despill_nat])
        g_cap = np.minimum(175.0, ref_max * 1.55 + 22.0)
        out_g[despill_nat] = np.minimum(out_g[despill_nat], g_cap)

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[:, :, 0] = np.clip(np.round(out_r), 0, 255).astype(np.uint8)
    rgba[:, :, 1] = np.clip(np.round(out_g), 0, 255).astype(np.uint8)
    rgba[:, :, 2] = np.clip(np.round(out_b), 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)

    rgba = remove_tiny_islands(rgba, alpha_thresh=14, min_px=min_island_px)
    return Image.fromarray(rgba)


def split_2x2(im: Image.Image) -> tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
    w, h = im.size
    hw, hh = w // 2, h // 2
    return (
        im.crop((0, 0, hw, hh)),
        im.crop((hw, 0, w, hh)),
        im.crop((0, hh, hw, h)),
        im.crop((hw, hh, w, h)),
    )


# ---------------------------------------------------------------------------
# Pet 512x512 Consistent Framing
# ---------------------------------------------------------------------------
def place_pet_canvas(
    im_rgba: Image.Image,
    scale: float = PET_UNIFORM_SCALE,
    canvas_size: int = PET_SIZE,
    bottom_y: int = PET_BOTTOM_Y,
) -> Image.Image:
    arr = np.asarray(im_rgba)
    a = arr[:, :, 3]
    ys, xs = np.where(a >= 16)
    if len(xs) == 0:
        return Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))

    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    # Seated horizontal anchor: centroid of bottom 30% opaque pixels so outstretched arms don't shift torso
    ys_s, xs_s = np.where(a >= 128)
    y_bot0 = int(y0 + (y1 - y0) * 0.70)
    bot_mask = ys_s >= y_bot0
    seated_cx = float(xs_s[bot_mask].mean()) if np.any(bot_mask) else (x0 + x1) * 0.5
    rel_cx = seated_cx - x0

    crop = im_rgba.crop((x0, y0, x1, y1))
    nw = max(1, int(round(crop.width * scale)))
    nh = max(1, int(round(crop.height * scale)))
    # Safety cap if ever larger than canvas - 24px
    max_dim = canvas_size - 24
    if nw > max_dim or nh > max_dim:
        s2 = min(max_dim / nw, max_dim / nh)
        nw = max(1, int(round(nw * s2)))
        nh = max(1, int(round(nh * s2)))
        rel_cx *= scale * s2
    else:
        rel_cx *= scale

    scaled = resize_premultiplied(crop, (nw, nh))
    dst_x = int(round(canvas_size * 0.5 - rel_cx))
    dst_x = max(12, min(canvas_size - 12 - nw, dst_x))
    dst_y = bottom_y - nh
    dst_y = max(8, min(canvas_size - 8 - nh, dst_y))

    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    canvas.paste(scaled, (dst_x, dst_y), scaled)
    return canvas


# ---------------------------------------------------------------------------
# Props Trimming & Paired Toggle Alignment
# ---------------------------------------------------------------------------
def tight_bbox(im_rgba: Image.Image, alpha_thresh: int = 16) -> tuple[int, int, int, int]:
    a = np.asarray(im_rgba)[:, :, 3]
    ys, xs = np.where(a >= alpha_thresh)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def place_prop_single(im_rgba: Image.Image, max_side: int = PROP_MAX_SIDE, pad: int = PROP_PAD) -> Image.Image:
    x0, y0, x1, y1 = tight_bbox(im_rgba, alpha_thresh=16)
    crop = im_rgba.crop((x0, y0, x1, y1))
    inner_max = max_side - 2 * pad
    scale = min(1.0, inner_max / max(crop.width, crop.height))
    # Always normalize large props cleanly to max_side (or scale up slightly if near-full so desktop props stay consistent)
    scale = inner_max / max(crop.width, crop.height)
    nw = max(1, int(round(crop.width * scale)))
    nh = max(1, int(round(crop.height * scale)))
    scaled = resize_premultiplied(crop, (nw, nh))
    canvas = Image.new("RGBA", (nw + 2 * pad, nh + 2 * pad), (0, 0, 0, 0))
    canvas.paste(scaled, (pad, pad), scaled)
    return canvas


def warp_rgba_scale_shift(im: Image.Image, scale: float, dx: float, dy: float, canvas_size: tuple[int, int]) -> Image.Image:
    """Scale around canvas center and shift by (dx, dy) in premultiplied RGBA space."""
    w, h = im.size
    cx, cy = w * 0.5, h * 0.5
    arr = np.asarray(im.convert("RGBA"), dtype=np.float32)
    a = arr[:, :, 3:4] / 255.0
    pm = np.empty_like(arr)
    pm[:, :, :3] = arr[:, :, :3] * a
    pm[:, :, 3] = arr[:, :, 3]

    # PIL Affine maps output (x_out, y_out) -> input (x_in, y_in):
    # x_out = (x_in - cx) * scale + cx + dx  =>  x_in = (x_out - cx - dx)/scale + cx
    inv_s = 1.0 / scale
    tx = cx - (cx + dx) * inv_s
    ty = cy - (cy + dy) * inv_s
    coeffs = (inv_s, 0.0, tx, 0.0, inv_s, ty)

    pm_img = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8))
    warped = pm_img.transform(canvas_size, Image.Transform.AFFINE, coeffs, resample=Image.Resampling.BICUBIC)
    w_arr = np.asarray(warped, dtype=np.float32)
    wa = w_arr[:, :, 3:4]
    out = np.zeros_like(w_arr)
    mask = wa[:, :, 0] > 0.5
    out[mask, :3] = np.clip(w_arr[mask, :3] / (wa[mask] / 255.0), 0, 255)
    out[:, :, 3] = w_arr[:, :, 3]
    out[out[:, :, 3] < 14, :] = 0
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def align_and_place_prop_pair(
    im_a: Image.Image,
    im_b: Image.Image,
    *,
    match_bottom_frac: float = 1.0,
    max_side: int = PROP_MAX_SIDE,
    pad: int = PROP_PAD,
) -> tuple[Image.Image, Image.Image, dict[str, Any]]:
    """
    Align state B onto state A (optimizing scale + dx + dy on shared silhouette/body)
    so both states share identical canvas dimensions and 0-jump anchor framing.
    For candle-on/off, match_bottom_frac=0.72 matches strictly on the jar below the flame.
    """
    ax0, ay0, ax1, ay1 = tight_bbox(im_a, 24)
    bx0, by0, bx1, by1 = tight_bbox(im_b, 24)

    # Initial estimate from shared lower-body bbox
    a_match_y0 = int(ay1 - (ay1 - ay0) * match_bottom_frac)
    a_arr = np.asarray(im_a)
    a_sub = a_arr[a_match_y0:ay1, :, 3] >= 128
    ays, axs = np.where(a_sub)
    a_body_w = float(axs.max() - axs.min() + 1)
    a_body_h = float(ays.max() - ays.min() + 1)
    a_body_cx = float((axs.min() + axs.max()) * 0.5)
    a_body_by = float(a_match_y0 + ays.max())

    b_arr = np.asarray(im_b)
    b_sub = b_arr[:, :, 3] >= 128
    bys, bxs = np.where(b_sub)
    b_body_w = float(bxs.max() - bxs.min() + 1)
    b_body_h = float(bys.max() - bys.min() + 1)
    b_body_cx = float((bxs.min() + bxs.max()) * 0.5)
    b_body_by = float(bys.max())

    # Initial scale estimate from width (robust when flame adds height on candle-on!)
    s0 = a_body_w / max(1.0, b_body_w)
    if match_bottom_frac >= 0.99:
        s0 = 0.5 * (a_body_w / max(1.0, b_body_w) + a_body_h / max(1.0, b_body_h))

    w, h = im_a.size
    cx, cy = w * 0.5, h * 0.5
    # Where b_body_cx / b_body_by land after scale s0 around (cx, cy):
    b_cx_s = (b_body_cx - cx) * s0 + cx
    b_by_s = (b_body_by - cy) * s0 + cy
    dx0 = a_body_cx - b_cx_s
    dy0 = a_body_by - b_by_s

    # Build evaluation ROI mask on A (lower body)
    eval_y0 = a_match_y0
    a_alpha_eval = (a_arr[eval_y0:, :, 3] >= 128).astype(np.float32)
    a_rgb_eval = a_arr[eval_y0:, :, :3].astype(np.float32)

    def score_transform(sc: float, dx: float, dy: float) -> tuple[float, float]:
        wb = warp_rgba_scale_shift(im_b, sc, dx, dy, (w, h))
        wb_arr = np.asarray(wb)
        b_alpha_eval = (wb_arr[eval_y0:, :, 3] >= 128).astype(np.float32)
        inter = float(np.sum((a_alpha_eval > 0.5) & (b_alpha_eval > 0.5)))
        union = float(np.sum((a_alpha_eval > 0.5) | (b_alpha_eval > 0.5)))
        iou = inter / max(1.0, union)
        both = (a_alpha_eval > 0.5) & (b_alpha_eval > 0.5)
        rgb_mad = float(np.abs(wb_arr[eval_y0:, :, :3].astype(np.float32)[both] - a_rgb_eval[both]).mean()) if np.any(both) else 255.0
        # Maximize IoU and minimize RGB MAD
        loss = (1.0 - iou) * 200.0 + rgb_mad * 0.5
        return loss, iou

    best = (1e9, 0.0, s0, dx0, dy0)
    # Coarse search
    for ds in np.linspace(-0.024, 0.024, 5):
        sc = s0 + float(ds)
        b_cx_t = (b_body_cx - cx) * sc + cx
        b_by_t = (b_body_by - cy) * sc + cy
        base_dx = a_body_cx - b_cx_t
        base_dy = a_body_by - b_by_t
        for ddx in range(-4, 5, 2):
            for ddy in range(-4, 5, 2):
                loss, iou = score_transform(sc, base_dx + ddx, base_dy + ddy)
                if loss < best[0]:
                    best = (loss, iou, sc, base_dx + ddx, base_dy + ddy)

    # Fine search around best
    _, _, bs, bdx, bdy = best
    for ds in np.linspace(-0.008, 0.008, 5):
        sc = bs + float(ds)
        for ddx in range(-2, 3):
            for ddy in range(-2, 3):
                loss, iou = score_transform(sc, bdx + ddx, bdy + ddy)
                if loss < best[0]:
                    best = (loss, iou, sc, bdx + ddx, bdy + ddy)

    _, best_iou, best_s, best_dx, best_dy = best
    im_b_aligned = warp_rgba_scale_shift(im_b, best_s, best_dx, best_dy, (w, h))

    # Union bounding box of A and aligned B
    ax0, ay0, ax1, ay1 = tight_bbox(im_a, 16)
    bx0, by0, bx1, by1 = tight_bbox(im_b_aligned, 16)
    ux0, uy0 = min(ax0, bx0), min(ay0, by0)
    ux1, uy1 = max(ax1, bx1), max(ay1, by1)

    crop_a = im_a.crop((ux0, uy0, ux1, uy1))
    crop_b = im_b_aligned.crop((ux0, uy0, ux1, uy1))

    inner_max = max_side - 2 * pad
    out_scale = inner_max / max(crop_a.width, crop_a.height)
    nw = max(1, int(round(crop_a.width * out_scale)))
    nh = max(1, int(round(crop_a.height * out_scale)))

    out_a = Image.new("RGBA", (nw + 2 * pad, nh + 2 * pad), (0, 0, 0, 0))
    out_b = Image.new("RGBA", (nw + 2 * pad, nh + 2 * pad), (0, 0, 0, 0))
    sa = resize_premultiplied(crop_a, (nw, nh))
    sb = resize_premultiplied(crop_b, (nw, nh))
    out_a.paste(sa, (pad, pad), sa)
    out_b.paste(sb, (pad, pad), sb)

    info = {
        "align_scale": round(best_s, 4),
        "align_dx": round(best_dx, 2),
        "align_dy": round(best_dy, 2),
        "body_iou": round(best_iou, 4),
        "canvas": f"{out_a.width}x{out_a.height}",
    }
    return out_a, out_b, info


# ---------------------------------------------------------------------------
# B) 0px-Aligned Expression & Arm Diff Patches (1344x756)
# ---------------------------------------------------------------------------
def estimate_integer_drift(
    base_arr: np.ndarray,
    var_arr: np.ndarray,
    lock_mask: np.ndarray,
    max_shift: int = 6,
) -> tuple[int, int, float, float]:
    ys, xs = np.where(lock_mask)
    if len(xs) < 100:
        return 0, 0, 0.0, 0.0
    h, w = base_arr.shape[:2]
    y0c = max(max_shift, int(ys.min()))
    y1c = min(h - max_shift, int(ys.max()) + 1)
    x0c = max(max_shift, int(xs.min()))
    x1c = min(w - max_shift, int(xs.max()) + 1)
    rm = lock_mask[y0c:y1c, x0c:x1c]
    base_rgb = base_arr[y0c:y1c, x0c:x1c, :3].astype(np.float32)

    best_dx, best_dy, best_mad, zero_mad = 0, 0, 1e9, 1e9
    for dy in range(-max_shift, max_shift + 1):
        for dx in range(-max_shift, max_shift + 1):
            sh = var_arr[y0c - dy : y1c - dy, x0c - dx : x1c - dx, :3].astype(np.float32)
            mad = float(np.abs(sh[rm] - base_rgb[rm]).mean())
            if dx == 0 and dy == 0:
                zero_mad = mad
            if mad < best_mad:
                best_mad = mad
                best_dx, best_dy = dx, dy
    return best_dx, best_dy, best_mad, zero_mad


def shift_rgba(arr: np.ndarray, dx: int, dy: int) -> np.ndarray:
    if dx == 0 and dy == 0:
        return arr.copy()
    out = np.zeros_like(arr)
    h, w = arr.shape[:2]
    sy0, sy1 = max(0, -dy), min(h, h - dy)
    sx0, sx1 = max(0, -dx), min(w, w - dx)
    dy0, dx0 = max(0, dy), max(0, dx)
    out[dy0 : dy0 + (sy1 - sy0), dx0 : dx0 + (sx1 - sx0)] = arr[sy0:sy1, sx0:sx1]
    return out


def smooth_capsule_mask(
    h: int,
    w: int,
    boxes: list[tuple[float, float, float, float, float]],
    feather: float = 6.0,
) -> np.ndarray:
    """
    Create a smooth [0,1] union mask from rounded ellipses/capsules.
    Each item in boxes is (cx, cy, rx, ry, power) where power=2 is ellipse, power=3 is superellipse/capsule.
    """
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    mask = np.zeros((h, w), dtype=np.float32)
    for cx, cy, rx, ry, p in boxes:
        d = (np.abs((xx - cx) / rx) ** p + np.abs((yy - cy) / ry) ** p) ** (1.0 / p)
        inner = max(0.05, 1.0 - feather / max(rx, ry))
        w_map = np.clip((1.0 - d) / max(1e-5, 1.0 - inner), 0.0, 1.0)
        w_map = w_map * w_map * (3.0 - 2.0 * w_map)
        mask = np.maximum(mask, w_map)
    return mask


def extract_head_patches(
    base_path: Path,
    var_path: Path,
    character: str,
    eye_out: Path,
    mouth_out: Path,
    *,
    include_glabella: bool = False,
) -> dict[str, Any]:
    base_im = load_rgba(base_path)
    var_im = resize_premultiplied(load_rgba(var_path), base_im.size)
    base_arr = np.asarray(base_im)
    var_arr = np.asarray(var_im)
    h, w = base_arr.shape[:2]

    # Lock mask: opaque head pixels excluding eyes+brows+mouth expression zones
    lock = base_arr[:, :, 3] >= 200
    if character == "eri":
        lock[200:262, 600:744] = False  # eyes + brows
        lock[282:320, 642:702] = False  # mouth
        skin_roi = (172, 198, 636, 708)  # clean forehead skin for color match
    else:
        lock[222:290, 598:746] = False  # eyes + brows
        lock[306:348, 638:704] = False  # mouth
        skin_roi = (195, 222, 634, 710)

    dx, dy, best_mad, zero_mad = estimate_integer_drift(base_arr, var_arr, lock, max_shift=6)
    if dx != 0 or dy != 0:
        var_arr = shift_rgba(var_arr, dx, dy)
    dx2, dy2, post_mad, post_zero = estimate_integer_drift(base_arr, var_arr, lock, max_shift=4)

    # Local skin white-balance match (keeps dark ink lines crisp while matching base skin seamlessly)
    sy0, sy1, sx0, sx1 = skin_roi
    base_skin = base_arr[sy0:sy1, sx0:sx1, :3].astype(np.float32)
    var_skin = var_arr[sy0:sy1, sx0:sx1, :3].astype(np.float32)
    skin_scale = np.clip(np.median(base_skin, axis=(0, 1)) / np.maximum(1.0, np.median(var_skin, axis=(0, 1))), 0.94, 1.06)

    matched_rgb = np.clip(var_arr[:, :, :3].astype(np.float32) * skin_scale[None, None, :], 0.0, 255.0)

    # Safe face interior mask (eroded 6px inside head-base so patches NEVER touch outer contour/ears)
    face_safe = ndimage.binary_erosion(base_arr[:, :, 3] >= 220, iterations=6).astype(np.float32)
    face_safe = ndimage.gaussian_filter(face_safe, sigma=1.5)

    # Eye (+ eyebrow) mask
    if character == "eri":
        eye_boxes: list[tuple[float, float, float, float, float]] = [
            # Left eye (matches existing eri patch-eye-half L=(608,221,661,255) + eyebrow up to y=204)
            (634.5, 238.0, 27.5, 18.0, 2.0),
            (635.5, 217.5, 28.0, 13.5, 2.4),
            # Right eye + eyebrow
            (708.5, 238.0, 27.5, 18.0, 2.0),
            (707.5, 217.5, 28.0, 13.5, 2.4),
        ]
        if include_glabella:
            # Cover knitted furrow lines between Eri's eyebrows in think expression
            eye_boxes.append((671.5, 219.0, 22.0, 13.0, 2.2))
        mouth_boxes = [(672.0, 300.5, 25.5, 16.0, 2.0)]
    else:
        eye_boxes = [
            # Xiaoyu left eye (matches rig/patch-eye-half L=(604,249,658,285)) + focused eyebrow (y=227..248)
            (631.0, 267.0, 28.0, 19.0, 2.0),
            (631.5, 238.5, 28.5, 14.5, 2.4),
            # Right eye + focused eyebrow
            (712.0, 267.0, 28.0, 19.0, 2.0),
            (711.5, 238.5, 28.5, 14.5, 2.4),
        ]
        mouth_boxes = [(671.0, 327.0, 27.5, 16.5, 2.0)]

    eye_env = smooth_capsule_mask(h, w, eye_boxes, feather=6.0) * face_safe
    mouth_env = smooth_capsule_mask(h, w, mouth_boxes, feather=6.0) * face_safe

    def build_patch(env: np.ndarray, out_path: Path) -> dict[str, Any]:
        a_u8 = np.clip(np.round(env * 255.0), 0, 255).astype(np.uint8)
        a_u8[a_u8 < 5] = 0
        out = np.zeros((h, w, 4), dtype=np.uint8)
        keep = a_u8 > 0
        out[keep, :3] = np.clip(np.round(matched_rgb[keep]), 0, 255).astype(np.uint8)
        out[keep, 3] = a_u8[keep]
        meta = save_webp(Image.fromarray(out), out_path, quality=92)
        ys, xs = np.where(keep)
        meta["bbox"] = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]
        meta["px"] = int(keep.sum())
        return meta

    eye_meta = build_patch(eye_env, eye_out)
    mouth_meta = build_patch(mouth_env, mouth_out)
    return {
        "source": var_path.name,
        "base": str(base_path.relative_to(ROOT)).replace("\\", "/"),
        "initial_shift": [dx, dy],
        "initial_zero_mad": round(zero_mad, 2),
        "post_shift": [dx2, dy2],
        "post_zero_mad": round(post_zero, 2),
        "skin_scale": [round(float(x), 4) for x in skin_scale],
        "eye": eye_meta,
        "mouth": mouth_meta,
    }


def extract_eri_arm_adjust_glasses(
    body_idle_path: Path,
    adj_path: Path,
    out_path: Path,
) -> dict[str, Any]:
    """
    Isolate Eri's raised right forearm + cuff + hand from eri-body-adjust-glasses.jpg
    as a clean 1344x756 transparent RGBA WebP overlay (zero neck/vest/shoulder leak,
    zero white halo, 0px aligned with body-idle.webp).
    """
    body_arr = np.asarray(load_rgba(body_idle_path))
    adj_im = resize_premultiplied(load_rgba(adj_path), (RIG_W, RIG_H))
    adj_arr = np.asarray(adj_im)
    h, w = adj_arr.shape[:2]

    # Verify alignment on locked right half of torso + collar/tie
    lock = body_arr[:, :, 3] >= 200
    lock[:, :675] = False
    dx, dy, best_mad, zero_mad = estimate_integer_drift(body_arr, adj_arr, lock, max_shift=8)
    if dx != 0 or dy != 0:
        adj_arr = shift_rgba(adj_arr, dx, dy)
    dx2, dy2, post_mad, post_zero = estimate_integer_drift(body_arr, adj_arr, lock, max_shift=4)

    rgb = adj_arr[:, :, :3].astype(np.float32)
    R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

    # Step 1: Border flood-fill pure white background keying
    white_cand = (R >= 242.0) & (G >= 242.0) & (B >= 242.0) & (np.abs(R - G) <= 10.0) & (np.abs(G - B) <= 10.0)
    labeled, n_comp = ndimage.label(white_cand)
    border_labels = set()
    if n_comp > 0:
        border_labels.update(np.unique(labeled[0, :]).tolist())
        border_labels.update(np.unique(labeled[-1, :]).tolist())
        border_labels.update(np.unique(labeled[:, 0]).tolist())
        border_labels.update(np.unique(labeled[:, -1]).tolist())
        border_labels.discard(0)
    white_bg = np.isin(labeled, list(border_labels)) if border_labels else np.zeros((h, w), dtype=bool)

    # Soft anti-aliased edge unmixing against pure white (255,255,255) on 2px outer border of dark ink
    dist_w = ndimage.distance_transform_edt(~white_bg)
    alpha_bg = np.where(white_bg, 0.0, 1.0).astype(np.float32)
    out_rgb = rgb.copy()

    w_edge = (~white_bg) & (dist_w <= 2.1)
    if np.any(w_edge):
        # Luma / min channel measures white blend on dark ink outline
        lum = 0.299 * R[w_edge] + 0.587 * G[w_edge] + 0.114 * B[w_edge]
        # Pixels brighter than 165 right adjacent to white_bg are anti-aliased white blends
        a_est = np.clip((248.0 - lum) / (248.0 - 150.0), 0.0, 1.0)
        # Keep d=2 crisp unless very bright
        a_est = np.where(dist_w[w_edge] > 1.45, np.maximum(a_est, np.clip((246.0 - lum) / 40.0, 0.0, 1.0)), a_est)
        alpha_bg[w_edge] = a_est
        # Unmix C = a*F + (1-a)*255 -> F = (C - (1-a)*255) / a
        a_safe = np.maximum(a_est, 0.18)[:, None]
        unmixed = np.clip((rgb[w_edge] - (1.0 - a_est[:, None]) * 255.0) / a_safe, 0.0, 255.0)
        # Blend unmixed only where a_est < 0.99
        u_mask = a_est < 0.99
        cur = out_rgb[w_edge]
        cur[u_mask] = unmixed[u_mask]
        out_rgb[w_edge] = cur

    # Step 2: Precise polygon isolating raised right forearm + cuff + hand (traced from 3x pixel grid)
    # Excludes neck stub (x>=658 at y~325), shirt collar, dark vest, and upper-arm shoulder sleeve.
    poly = [
        # Exterior white above/right of fingertips (tightly avoids neck stub at x>=655, y>=292!)
        (555, 225),
        (672, 225),
        (672, 250),
        (654, 273),
        (636, 291),
        (648, 296),
        # Curled ring & pinky finger boundary separating cleanly from neck stub
        (658, 309),
        (659, 326),
        (654, 339),
        (648, 346),
        (641, 345),
        (638, 334),
        # Inner palm/wrist boundary separating cleanly from shirt collar
        (630, 336),
        (624, 345),
        (619, 360),
        (612, 376),
        (604, 392),
        (592, 404),
        (578, 419),
        # Right edge of cuff & raised forearm sleeve separating cleanly from dark vest
        (585, 434),
        (578, 452),
        (569, 474),
        (564, 496),
        (564, 518),
        (561, 532),
        (552, 543),
        (547, 562),
        (546, 581),
        (542, 595),
        (532, 611),
        (518, 624),
        (500, 635),
        # Bottom elbow curve (exterior white)
        (478, 636),
        (458, 624),
        (444, 602),
        (437, 576),
        (437, 550),
        # Outer (left) forearm fold separating raised forearm from upper-arm shoulder sleeve
        (446, 536),
        (461, 524),
        (475, 510),
        (483, 492),
        (489, 475),
        (505, 464),
        (516, 449),
        (525, 428),
        (534, 411),
        (541, 412),
        # Outer left edge of wrist/hand (exterior white above shoulder)
        (545, 397),
        (553, 378),
        (558, 354),
        (562, 324),
        (569, 290),
    ]

    poly_img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(poly_img).polygon(poly, fill=255)
    poly_arr = np.asarray(poly_img, dtype=np.float32) / 255.0

    # Slight 0.8px anti-aliasing blur on polygon cut edges so internal seams are silky smooth
    poly_soft = ndimage.gaussian_filter(poly_arr, sigma=0.75)

    # Combine white-keyed alpha with polygon mask
    final_alpha = np.clip(alpha_bg * poly_soft, 0.0, 1.0)
    a_u8 = np.clip(np.round(final_alpha * 255.0), 0, 255).astype(np.uint8)
    out = np.zeros((h, w, 4), dtype=np.uint8)
    keep = a_u8 >= 10
    out[keep, :3] = np.clip(np.round(out_rgb[keep]), 0, 255).astype(np.uint8)
    out[keep, 3] = a_u8[keep]
    out = remove_tiny_islands(out, alpha_thresh=10, min_px=24)

    meta = save_webp(Image.fromarray(out), out_path, quality=92)
    ys, xs = np.where(out[:, :, 3] > 0)
    meta.update({
        "initial_shift": [dx, dy],
        "initial_zero_mad": round(zero_mad, 2),
        "post_shift": [dx2, dy2],
        "post_zero_mad": round(post_zero, 2),
        "bbox": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
        "px": int((out[:, :, 3] > 0).sum()),
    })
    return meta


# ---------------------------------------------------------------------------
# QA Contact Sheets
# ---------------------------------------------------------------------------
def build_qa_sheets() -> None:
    QA_DIR.mkdir(parents=True, exist_ok=True)

    # 1) QA Pets sheet (2 rows x 6 cols on dark checkerboard + baseline/centerline guides)
    pet_rows = [
        ("xiaoyu", ["idle", "focus", "break", "alert", "sleep", "cheer"]),
        ("eri", ["idle", "focus", "break", "alert", "sleep", "glasses"]),
    ]
    tw, th = 256, 256
    pet_sheet = Image.new("RGBA", (tw * 6, th * 2 + 48), (18, 20, 24, 255))
    for r, (char, states) in enumerate(pet_rows):
        for c, st in enumerate(states):
            p = PUBLIC_ART / "pet" / char / f"{st}.webp"
            im = load_rgba(p)
            tile = make_checkerboard(tw, th, cell=12)
            thumb = resize_premultiplied(im, (tw, th))
            tile.alpha_composite(thumb)
            d = ImageDraw.Draw(tile, "RGBA")
            # Guide lines: bottom_y = 492/2 = 246, center_x = 128
            d.line([(0, PET_BOTTOM_Y // 2), (tw, PET_BOTTOM_Y // 2)], fill=(255, 80, 80, 160), width=1)
            d.line([(tw // 2, 0), (tw // 2, th)], fill=(80, 190, 255, 110), width=1)
            d.rectangle([(0, 0), (tw, 22)], fill=(12, 14, 18, 200))
            d.text((6, 5), f"{char}/{st}", fill=(255, 240, 180, 255))
            pet_sheet.paste(tile, (c * tw, r * (th + 24)))
    pet_sheet.convert("RGB").save(QA_DIR / "qa_pets.png")

    # 2) QA Props Xiaoyu + Eri (2 rows x 5 cols each on dark checkerboard)
    def save_prop_sheet(char: str, names: list[str], out_name: str) -> None:
        cell_w, cell_h = 260, 260
        cols = 5
        rows = (len(names) + cols - 1) // cols
        sh = Image.new("RGBA", (cell_w * cols, cell_h * rows), (18, 20, 24, 255))
        for idx, nm in enumerate(names):
            r, c = divmod(idx, cols)
            p = PUBLIC_ART / "props" / char / f"{nm}.webp"
            im = load_rgba(p)
            tile = make_checkerboard(cell_w, cell_h, cell=12)
            # Fit inside (230, 220) keeping aspect
            s = min(226 / im.width, 212 / im.height)
            th_im = resize_premultiplied(im, (max(1, int(round(im.width * s))), max(1, int(round(im.height * s)))))
            ox = (cell_w - th_im.width) // 2
            oy = 26 + (cell_h - 32 - th_im.height) // 2
            tile.alpha_composite(th_im, (ox, oy))
            d = ImageDraw.Draw(tile, "RGBA")
            d.rectangle([(0, 0), (cell_w, 22)], fill=(12, 14, 18, 205))
            d.text((6, 5), f"{char}/{nm} ({im.width}x{im.height})", fill=(255, 240, 180, 255))
            sh.paste(tile, (c * cell_w, r * cell_h))
        sh.convert("RGB").save(QA_DIR / out_name)

    save_prop_sheet(
        "xiaoyu",
        ["cassette-off", "cassette-on", "candle-on", "candle-off", "calendar", "cat", "kettle", "globe", "polaroid", "vase"],
        "qa_props_xiaoyu.png",
    )
    save_prop_sheet(
        "eri",
        ["clock", "camera-idle", "camera-active", "cradle", "cat-awake", "cat-sleep", "handheld", "hourglass", "turntable", "filmcan"],
        "qa_props_eri.png",
    )

    # 3) Close-up Edge/Green-Halo + Toggle-Pair Alignment Inspection Strip
    zoom_items = [
        ("xiaoyu/alert tomato (2.5x)", PUBLIC_ART / "pet" / "xiaoyu" / "alert.webp", (80, 210, 250, 380)),
        ("xiaoyu/vase stems (1.5x)", PUBLIC_ART / "props" / "xiaoyu" / "vase.webp", None),
        ("xiaoyu/candle-on flame (1.5x)", PUBLIC_ART / "props" / "xiaoyu" / "candle-on.webp", None),
        ("eri/cradle wires (1.5x)", PUBLIC_ART / "props" / "eri" / "cradle.webp", None),
        ("eri/hourglass glass (1.5x)", PUBLIC_ART / "props" / "eri" / "hourglass.webp", None),
        ("eri/filmcan sprockets (1.5x)", PUBLIC_ART / "props" / "eri" / "filmcan.webp", None),
    ]
    zw, zh = 300, 320
    z_sheet = Image.new("RGBA", (zw * 3, zh * 3), (18, 20, 24, 255))
    for i, (title, p, crop_box) in enumerate(zoom_items):
        r, c = divmod(i, 3)
        im = load_rgba(p)
        if crop_box:
            im = im.crop(crop_box)
        tile = make_checkerboard(zw, zh, cell=10)
        s = min((zw - 16) / im.width, (zh - 36) / im.height)
        nw, nh = max(1, int(round(im.width * s))), max(1, int(round(im.height * s)))
        scaled = resize_premultiplied(im, (nw, nh)) if s < 1.0 else im.resize((nw, nh), Image.Resampling.NEAREST)
        tile.alpha_composite(scaled, ((zw - nw) // 2, 28 + (zh - 34 - nh) // 2))
        d = ImageDraw.Draw(tile, "RGBA")
        d.rectangle([(0, 0), (zw, 24)], fill=(12, 14, 18, 210))
        d.text((6, 6), title, fill=(255, 235, 160, 255))
        z_sheet.paste(tile, (c * zw, r * zh))

    # Bottom row of z_sheet: Toggle-pair overlay check (50% red/cyan blend to prove ZERO jump!)
    pairs = [
        ("TOGGLE: candle on/off", PUBLIC_ART / "props/xiaoyu/candle-on.webp", PUBLIC_ART / "props/xiaoyu/candle-off.webp"),
        ("TOGGLE: cassette off/on", PUBLIC_ART / "props/xiaoyu/cassette-off.webp", PUBLIC_ART / "props/xiaoyu/cassette-on.webp"),
        ("TOGGLE: camera idle/active", PUBLIC_ART / "props/eri/camera-idle.webp", PUBLIC_ART / "props/eri/camera-active.webp"),
    ]
    for c, (title, pa, pb) in enumerate(pairs):
        ia = load_rgba(pa)
        ib = load_rgba(pb)
        aa = np.asarray(ia, dtype=np.float32)
        ab = np.asarray(ib, dtype=np.float32)
        # Overlay A (normal) + B alpha contour diff highlighted in cyan
        blend = np.zeros_like(aa)
        blend[:, :, :3] = 0.5 * aa[:, :, :3] + 0.5 * ab[:, :, :3]
        # Highlight differences (flame, LED, tape) clearly in warm red/yellow
        diff = np.max(np.abs(aa - ab), axis=2) > 30
        blend[diff, 0] = np.minimum(255, blend[diff, 0] + 100)
        blend[:, :, 3] = np.maximum(aa[:, :, 3], ab[:, :, 3])
        bl_im = Image.fromarray(np.clip(blend, 0, 255).astype(np.uint8))
        tile = make_checkerboard(zw, zh, cell=10)
        s = min((zw - 16) / bl_im.width, (zh - 36) / bl_im.height)
        nw, nh = max(1, int(round(bl_im.width * s))), max(1, int(round(bl_im.height * s)))
        tile.alpha_composite(resize_premultiplied(bl_im, (nw, nh)), ((zw - nw) // 2, 28 + (zh - 34 - nh) // 2))
        d = ImageDraw.Draw(tile, "RGBA")
        d.rectangle([(0, 0), (zw, 24)], fill=(12, 14, 18, 210))
        d.text((6, 6), f"{title} ({ia.width}x{ia.height})", fill=(170, 255, 210, 255))
        z_sheet.paste(tile, (c * zw, 2 * zh))
    z_sheet.convert("RGB").save(QA_DIR / "qa_closeups_and_toggles.png")

    # 4) QA Patches + Arm Composite Sheet
    eri_dir = PUBLIC_ART / "packs" / "eri"
    rig_dir = PUBLIC_ART / "rig"
    pw, ph = 340, 340
    patch_sheet = Image.new("RGBA", (pw * 4, ph * 2), (18, 20, 24, 255))

    def render_face_qa(
        d_dir: Path,
        layers: list[str],
        crop_box: tuple[int, int, int, int],
        title: str,
    ) -> Image.Image:
        canvas = make_checkerboard(RIG_W, RIG_H, cell=12)
        for nm in layers:
            p = d_dir / nm
            if p.exists():
                canvas.alpha_composite(load_rgba(p))
        crop = canvas.crop(crop_box).resize((pw, ph), Image.Resampling.NEAREST)
        d = ImageDraw.Draw(crop, "RGBA")
        d.rectangle([(0, 0), (pw, 24)], fill=(10, 12, 16, 210))
        d.text((6, 6), title, fill=(255, 240, 170, 255))
        return crop

    eri_face_box = (580, 165, 765, 350)
    xy_face_box = (580, 195, 765, 380)

    row0 = [
        render_face_qa(eri_dir, ["head-base.webp", "hair-short-bangs.webp"], eri_face_box, "Eri Base + Bangs (ref)"),
        render_face_qa(eri_dir, ["head-base.webp", "patch-eye-cool.webp", "patch-mouth-smirk.webp", "hair-short-bangs.webp"], eri_face_box, "Eri Cool + Smirk + Bangs"),
        render_face_qa(eri_dir, ["head-base.webp", "patch-eye-think.webp", "patch-mouth-flat.webp", "hair-short-bangs.webp"], eri_face_box, "Eri Think + Flat + Bangs"),
        render_face_qa(eri_dir, ["head-base.webp", "patch-eye-cool.webp", "patch-mouth-smirk.webp", "acc-glasses.webp", "hair-short-bangs.webp"], eri_face_box, "Eri Cool + Smirk + Glasses"),
    ]
    # Also render isolated arm & full composite with arm!
    row1 = [
        render_face_qa(rig_dir, ["head-base.webp", "hair-bun-bangs.webp"], xy_face_box, "Xiaoyu Base + Bangs (ref)"),
        render_face_qa(rig_dir, ["head-base.webp", "patch-eye-think.webp", "patch-mouth-flat.webp", "hair-bun-bangs.webp"], xy_face_box, "Xiaoyu Think + Flat + Bangs"),
        render_face_qa(eri_dir, ["arm-adjust-glasses.webp"], (415, 195, 705, 650), "Eri arm-adjust-glasses (isolated)"),
        render_face_qa(
            eri_dir,
            ["hair-short-back.webp", "body-idle.webp", "head-base.webp", "patch-eye-cool.webp", "patch-mouth-smirk.webp", "acc-glasses.webp", "hair-short-bangs.webp", "arm-adjust-glasses.webp"],
            (400, 110, 910, 670),
            "Eri Full Composite + Arm Overlay",
        ),
    ]
    # Note: keep aspect nicely on panels 6 & 7
    for c, im in enumerate(row0):
        patch_sheet.paste(im, (c * pw, 0))
    for c, im in enumerate(row1):
        patch_sheet.paste(im, (c * pw, ph))
    patch_sheet.convert("RGB").save(QA_DIR / "qa_patches_and_arm.png")

    # 5) QA Scenes & CGs Contact Sheet (3 rows x 4 cols)
    sc_items = [
        ("scene: summer-fireworks", PUBLIC_ART / "scenes/summer-fireworks-town.webp"),
        ("scene: autumn-maple-rain", PUBLIC_ART / "scenes/autumn-maple-rain.webp"),
        ("scene: blue-hour-harbor", PUBLIC_ART / "scenes/blue-hour-harbor.webp"),
        ("scene: midnight-film-skyline", PUBLIC_ART / "scenes/midnight-film-skyline.webp"),
        ("scene: dawn-cloud-sea", PUBLIC_ART / "scenes/dawn-cloud-sea.webp"),
        ("cg: xiaoyu-10h", PUBLIC_ART / "cg/xiaoyu-10h.webp"),
        ("cg: xiaoyu-35h", PUBLIC_ART / "cg/xiaoyu-35h.webp"),
        ("cg: xiaoyu-100h", PUBLIC_ART / "cg/xiaoyu-100h.webp"),
        ("cg: eri-10h", PUBLIC_ART / "cg/eri-10h.webp"),
        ("cg: eri-35h", PUBLIC_ART / "cg/eri-35h.webp"),
        ("cg: eri-100h", PUBLIC_ART / "cg/eri-100h.webp"),
        ("cg: hidden-night-lamps", PUBLIC_ART / "cg/hidden-night-lamps.webp"),
    ]
    sw, sh = 384, 216
    sc_sheet = Image.new("RGB", (sw * 4, sh * 3), (18, 20, 24))
    for i, (label, p) in enumerate(sc_items):
        r, c = divmod(i, 4)
        im = Image.open(p).convert("RGB")
        th_im = im.resize((sw, sh), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(th_im)
        d.rectangle([(0, 0), (sw, 22)], fill=(12, 14, 18))
        d.text((6, 5), f"{label} ({im.width}x{im.height})", fill=(255, 240, 180))
        sc_sheet.paste(th_im, (c * sw, r * sh))
    sc_sheet.save(QA_DIR / "qa_scenes_and_cgs.png")


# ---------------------------------------------------------------------------
# Main Pipeline Execution
# ---------------------------------------------------------------------------
def main() -> int:
    manifest: dict[str, Any] = {
        "pets": [],
        "props": [],
        "prop_toggle_alignments": {},
        "patches": [],
        "arm": {},
        "scenes": [],
        "cgs": [],
    }

    # --- A1: Desktop Pet 2x2 Sprite Sheets ---
    print("[A1] Processing 12 Desktop Pet sprites (512x512 transparent RGBA WebP)...")
    # Each spec: (char, state, protect_green_roi_in_quadrant)
    pet_jobs: list[tuple[str, list[tuple[str, str, tuple[int, int, int, int] | None]]]] = [
        (
            "xiaoyu-pet-sheet-2x2.jpg",
            [
                ("xiaoyu", "idle", None),
                ("xiaoyu", "focus", None),
                ("xiaoyu", "break", None),
                ("xiaoyu", "alert", (105, 188, 165, 226)),  # protect tomato leaf calyx ONLY
            ],
        ),
        (
            "eri-pet-sheet-2x2.jpg",
            [
                ("eri", "idle", None),
                ("eri", "focus", None),
                ("eri", "break", None),
                ("eri", "alert", (120, 254, 148, 274)),  # protect tiny clapperboard tomato leaf ONLY
            ],
        ),
        (
            "dual-pet-bonus-2x2.jpg",
            [
                ("xiaoyu", "sleep", None),
                ("eri", "sleep", None),
                ("xiaoyu", "cheer", None),
                ("eri", "glasses", None),
            ],
        ),
    ]
    for sheet_name, specs in pet_jobs:
        quads = split_2x2(load_rgb(RAW_DIR / sheet_name))
        for q, (char, state, roi) in zip(quads, specs):
            keyed = chroma_key_rgba(q, protect_green_roi=roi)
            placed = place_pet_canvas(keyed)
            out_p = PUBLIC_ART / "pet" / char / f"{state}.webp"
            meta = save_webp(placed, out_p, quality=90)
            manifest["pets"].append(meta)
            print(f"  [OK] {meta['path']:38s} {meta['width']}x{meta['height']}  {meta['bytes']:7d} B")

    # --- A2: Desk Props 2x2 Sprite Sheets (including paired toggle alignment!) ---
    print("\n[A2] Processing 20 Desk Prop sprites (max side 360px, 8px pad, paired toggles aligned)...")
    xy_p1 = split_2x2(load_rgb(RAW_DIR / "xiaoyu-props-2x2.jpg"))
    xy_p2 = split_2x2(load_rgb(RAW_DIR / "xiaoyu-props-pack2-2x2.jpg"))
    er_p1 = split_2x2(load_rgb(RAW_DIR / "eri-props-2x2.jpg"))
    er_p2 = split_2x2(load_rgb(RAW_DIR / "eri-props-pack2-2x2.jpg"))
    toggles = split_2x2(load_rgb(RAW_DIR / "props-toggle-states-2x2.jpg"))

    # Key all raw prop quadrants first
    raw_props: dict[str, Image.Image] = {
        "xiaoyu/cassette-off": chroma_key_rgba(xy_p1[0]),
        "xiaoyu/candle-on": chroma_key_rgba(xy_p1[1]),
        "xiaoyu/calendar": chroma_key_rgba(xy_p1[2]),
        "xiaoyu/cat": chroma_key_rgba(xy_p1[3]),
        "xiaoyu/kettle": chroma_key_rgba(xy_p2[0]),
        "xiaoyu/globe": chroma_key_rgba(xy_p2[1]),
        "xiaoyu/polaroid": chroma_key_rgba(xy_p2[2]),
        "xiaoyu/vase": chroma_key_rgba(xy_p2[3], preserve_natural_green=True),
        "eri/clock": chroma_key_rgba(er_p1[0]),
        "eri/camera-idle": chroma_key_rgba(er_p1[1]),
        "eri/cradle": chroma_key_rgba(er_p1[2], min_island_px=6),
        "eri/cat-awake": chroma_key_rgba(er_p1[3]),
        "eri/handheld": chroma_key_rgba(er_p2[0]),
        "eri/hourglass": chroma_key_rgba(er_p2[1]),
        "eri/turntable": chroma_key_rgba(er_p2[2]),
        "eri/filmcan": chroma_key_rgba(er_p2[3], min_island_px=6),
        "xiaoyu/candle-off": chroma_key_rgba(toggles[0]),
        "xiaoyu/cassette-on": chroma_key_rgba(toggles[1]),
        "eri/camera-active": chroma_key_rgba(toggles[2]),
        "eri/cat-sleep": chroma_key_rgba(toggles[3]),
    }

    # Paired toggle alignment
    paired_specs = [
        ("xiaoyu/candle-on", "xiaoyu/candle-off", 0.74),
        ("xiaoyu/cassette-off", "xiaoyu/cassette-on", 1.00),
        ("eri/camera-idle", "eri/camera-active", 1.00),
    ]
    handled: set[str] = set()
    for key_a, key_b, bfrac in paired_specs:
        out_a, out_b, align_info = align_and_place_prop_pair(raw_props[key_a], raw_props[key_b], match_bottom_frac=bfrac)
        meta_a = save_webp(out_a, PUBLIC_ART / "props" / f"{key_a}.webp", quality=90)
        meta_b = save_webp(out_b, PUBLIC_ART / "props" / f"{key_b}.webp", quality=90)
        manifest["props"].extend([meta_a, meta_b])
        manifest["prop_toggle_alignments"][f"{key_a} <-> {key_b}"] = align_info
        handled.update([key_a, key_b])
        print(f"  [PAIR] {key_a:20s} <-> {key_b:20s} {align_info}")
        print(f"    [OK] {meta_a['path']:38s} {meta_a['width']}x{meta_a['height']}  {meta_a['bytes']:7d} B")
        print(f"    [OK] {meta_b['path']:38s} {meta_b['width']}x{meta_b['height']}  {meta_b['bytes']:7d} B")

    # Remaining single props
    for key, keyed_im in raw_props.items():
        if key in handled:
            continue
        placed = place_prop_single(keyed_im)
        meta = save_webp(placed, PUBLIC_ART / "props" / f"{key}.webp", quality=90)
        manifest["props"].append(meta)
        print(f"  [OK] {meta['path']:38s} {meta['width']}x{meta['height']}  {meta['bytes']:7d} B")

    # --- B: 0px-Aligned Expression & Arm Diff Patches ---
    print("\n[B] Extracting 0px-aligned expression patches & Eri arm-adjust-glasses...")
    patch_jobs = [
        (
            PUBLIC_ART / "packs/eri/head-base.webp",
            RAW_DIR / "eri-head-cool-smirk.jpg",
            "eri",
            PUBLIC_ART / "packs/eri/patch-eye-cool.webp",
            PUBLIC_ART / "packs/eri/patch-mouth-smirk.webp",
            False,
        ),
        (
            PUBLIC_ART / "packs/eri/head-base.webp",
            RAW_DIR / "eri-head-think.jpg",
            "eri",
            PUBLIC_ART / "packs/eri/patch-eye-think.webp",
            PUBLIC_ART / "packs/eri/patch-mouth-flat.webp",
            True,
        ),
        (
            PUBLIC_ART / "rig/head-base.webp",
            RAW_DIR / "xiaoyu-head-focused.jpg",
            "xiaoyu",
            PUBLIC_ART / "rig/patch-eye-think.webp",
            PUBLIC_ART / "rig/patch-mouth-flat.webp",
            False,
        ),
    ]
    for base_p, var_p, char, eye_out, mouth_out, glab in patch_jobs:
        res = extract_head_patches(base_p, var_p, char, eye_out, mouth_out, include_glabella=glab)
        manifest["patches"].append(res)
        print(
            f"  [OK] {var_p.name:26s} shift={res['post_shift']} MAD={res['post_zero_mad']} "
            f"skin_scale={res['skin_scale']}"
        )
        print(f"       eye  : {res['eye']['path']} ({res['eye']['bytes']} B, bbox={res['eye']['bbox']})")
        print(f"       mouth: {res['mouth']['path']} ({res['mouth']['bytes']} B, bbox={res['mouth']['bbox']})")

    arm_res = extract_eri_arm_adjust_glasses(
        PUBLIC_ART / "packs/eri/body-idle.webp",
        RAW_DIR / "eri-body-adjust-glasses.jpg",
        PUBLIC_ART / "packs/eri/arm-adjust-glasses.webp",
    )
    manifest["arm"] = arm_res
    print(
        f"  [OK] {arm_res['path']:42s} {arm_res['width']}x{arm_res['height']} {arm_res['bytes']:7d} B "
        f"shift={arm_res['post_shift']} bbox={arm_res['bbox']}"
    )

    # --- C: 5 New 1344x756 Window Scenes (WebP q=88) ---
    print("\n[C] Converting 5 new 1344x756 window scenes (WebP q=88)...")
    scene_jobs = [
        ("scene-summer-fireworks-town.jpg", "summer-fireworks-town.webp"),
        ("scene-autumn-maple-rain.jpg", "autumn-maple-rain.webp"),
        ("scene-blue-hour-harbor.jpg", "blue-hour-harbor.webp"),
        ("scene-midnight-film-skyline.jpg", "midnight-film-skyline.webp"),
        ("scene-dawn-cloud-sea.jpg", "dawn-cloud-sea.webp"),
    ]
    for src_name, dst_name in scene_jobs:
        im = load_rgb(RAW_DIR / src_name)
        if im.size != (RIG_W, RIG_H):
            im = im.resize((RIG_W, RIG_H), Image.Resampling.LANCZOS)
        meta = save_webp(im, PUBLIC_ART / "scenes" / dst_name, quality=88)
        manifest["scenes"].append(meta)
        print(f"  [OK] {meta['path']:46s} {meta['width']}x{meta['height']}  {meta['bytes']:7d} B")

    # --- D: 7 New 1280x720 Story Milestone CGs (WebP q=88) ---
    print("\n[D] Converting 7 new 1280x720 story milestone CGs (WebP q=88)...")
    cg_jobs = [
        ("cg-xiaoyu-10h-tram.jpg", "xiaoyu-10h.webp"),
        ("cg-xiaoyu-35h-pourover.jpg", "xiaoyu-35h.webp"),
        ("cg-xiaoyu-100h-finale.jpg", "xiaoyu-100h.webp"),
        ("cg-eri-10h-metro.jpg", "eri-10h.webp"),
        ("cg-eri-35h-vending.jpg", "eri-35h.webp"),
        ("cg-eri-100h-finale.jpg", "eri-100h.webp"),
        ("cg-hidden-night-lamps.jpg", "hidden-night-lamps.webp"),
    ]
    for src_name, dst_name in cg_jobs:
        im = load_rgb(RAW_DIR / src_name)
        if im.size != (CG_W, CG_H):
            im = im.resize((CG_W, CG_H), Image.Resampling.LANCZOS)
        meta = save_webp(im, PUBLIC_ART / "cg" / dst_name, quality=88)
        manifest["cgs"].append(meta)
        print(f"  [OK] {meta['path']:46s} {meta['width']}x{meta['height']}  {meta['bytes']:7d} B")

    # --- E: Build QA Sheets & Save Manifest JSON in art-workbench/qa ---
    print("\n[E] Generating QA preview sheets in art-workbench/qa/...")
    build_qa_sheets()
    (QA_DIR / "v050_manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    total_files = (
        len(manifest["pets"])
        + len(manifest["props"])
        + len(manifest["patches"]) * 2
        + 1
        + len(manifest["scenes"])
        + len(manifest["cgs"])
    )
    print(f"\nDONE! Processed {total_files} production WebP files + 5 QA sheets.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
