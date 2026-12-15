#!/usr/bin/env python3
"""
Lo-Fi Chill Space — Real-Pixel 2.5D Rig & Desk Props Visual Stress QA
Accurately replicates src/engines/rig/rigRenderer.ts affine transforms on real WebP assets:
  1) art-workbench/qa/stress_eri_chin_3x3.png
     9 zoomed closeups of Eri's head/chin/neck/collar/doze-hand/adjust-glasses under extreme poses
     + quantitative pixel-level chin/neck gap & alpha-overlap audit.
  2) art-workbench/qa/stress_desk_props_both.png
     Side-by-side full 1344x756 composites of ALL 8 Xiaoyu desk props (over summer-fireworks-town.webp)
     and ALL 8 Eri desk props (over midnight-film-skyline.webp).
  3) art-workbench/qa/stress_desk_props_annotated.png
     Annotated twin with hitRect/drawRect/core-hitRegion outlines and pixel-collision audit.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
MANIFEST_TS = ROOT / "src" / "engines" / "rig" / "manifest.ts"
QA_DIR = ROOT / "art-workbench" / "qa"


# ---------------------------------------------------------------------------
# Parse live manifest constants from src/engines/rig/manifest.ts
# ---------------------------------------------------------------------------
def _extract_ts_literal(source: str, var_name: str, open_char: str, close_char: str) -> str:
    m = re.search(rf"\b(?:export\s+)?const\s+{re.escape(var_name)}\b[^=]*=\s*", source)
    if not m:
        raise RuntimeError(f"Could not locate `{var_name}` in {MANIFEST_TS}")
    start = source.find(open_char, m.end())
    if start < 0:
        raise RuntimeError(f"Could not find `{open_char}` for `{var_name}`")

    depth = 0
    in_str: str | None = None
    escaped = False
    i = start
    n = len(source)
    while i < n:
        ch = source[i]
        if in_str:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_str:
                in_str = None
        else:
            if ch == "/" and i + 1 < n and source[i + 1] == "/":
                nl = source.find("\n", i)
                i = n if nl < 0 else nl
            elif ch == "/" and i + 1 < n and source[i + 1] == "*":
                end = source.find("*/", i + 2)
                i = n if end < 0 else end + 1
            elif ch in ("'", '"', "`"):
                in_str = ch
            elif ch == open_char:
                depth += 1
            elif ch == close_char:
                depth -= 1
                if depth == 0:
                    return source[start : i + 1]
        i += 1
    raise RuntimeError(f"Unterminated literal for `{var_name}`")


def _ts_literal_to_python(ts_text: str, symbol_map: dict[str, Any] | None = None) -> Any:
    """Convert a clean TypeScript object/array literal into Python data via JSON normalization."""
    symbol_map = symbol_map or {}
    # Tokenize strings vs code so comments and identifiers inside strings stay untouched
    out: list[str] = []
    i = 0
    n = len(ts_text)
    while i < n:
        ch = ts_text[i]
        if ch in ("'", '"'):
            quote = ch
            j = i + 1
            chars: list[str] = []
            while j < n:
                c = ts_text[j]
                if c == "\\" and j + 1 < n:
                    nxt = ts_text[j + 1]
                    if nxt == "'":
                        chars.append("'")
                    elif nxt == '"':
                        chars.append('\\"')
                    else:
                        chars.append("\\" + nxt)
                    j += 2
                    continue
                if c == quote:
                    break
                if c == '"':
                    chars.append('\\"')
                else:
                    chars.append(c)
                j += 1
            out.append('"' + "".join(chars) + '"')
            i = j + 1
        elif ch == "/" and i + 1 < n and ts_text[i + 1] == "/":
            nl = ts_text.find("\n", i)
            i = n if nl < 0 else nl + 1
        elif ch == "/" and i + 1 < n and ts_text[i + 1] == "*":
            end = ts_text.find("*/", i + 2)
            i = n if end < 0 else end + 2
        else:
            out.append(ch)
            i += 1

    cleaned = "".join(out)
    # Substitute known identifier references (e.g. ERI_RIG_MOTION_ENVELOPE)
    for sym, val in symbol_map.items():
        cleaned = re.sub(rf"\b{re.escape(sym)}\b", lambda _m, v=json.dumps(val): v, cleaned)
    # Quote bare object keys (identifier followed by ':')
    cleaned = re.sub(r"([{,\n\r]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)", r'\1"\2"\3', cleaned)
    # Remove trailing commas before } or ]
    cleaned = re.sub(r",(\s*[}\]])", r"\1", cleaned)
    return json.loads(cleaned)


def load_manifests() -> dict[str, Any]:
    src = MANIFEST_TS.read_text(encoding="utf-8")
    symbols: dict[str, Any] = {}
    for name, oc, cc in [
        ("DEFAULT_WARM_BEHAVIOR_PROFILE", "{", "}"),
        ("ERI_COOL_BEHAVIOR_PROFILE", "{", "}"),
        ("DEFAULT_RIG_MOTION_ENVELOPE", "{", "}"),
        ("ERI_RIG_MOTION_ENVELOPE", "{", "}"),
        ("XIAOYU_DESK_PROPS", "[", "]"),
        ("ERI_DESK_PROPS", "[", "]"),
    ]:
        lit = _extract_ts_literal(src, name, oc, cc)
        symbols[name] = _ts_literal_to_python(lit, symbols)

    for name in ("XIAOYU_RIG_MANIFEST", "ERI_RIG_MANIFEST"):
        lit = _extract_ts_literal(src, name, "{", "}")
        symbols[name] = _ts_literal_to_python(lit, symbols)

    return symbols


# ---------------------------------------------------------------------------
# Canvas2D-compatible 3x3 Affine Matrix Stack & Premultiplied Compositor
# ---------------------------------------------------------------------------
def mat_identity() -> np.ndarray:
    return np.eye(3, dtype=np.float64)


def mat_translate(tx: float, ty: float) -> np.ndarray:
    return np.array([[1.0, 0.0, tx], [0.0, 1.0, ty], [0.0, 0.0, 1.0]], dtype=np.float64)


def mat_rotate(rad: float) -> np.ndarray:
    c = math.cos(rad)
    s = math.sin(rad)
    return np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)


def mat_scale(sx: float, sy: float) -> np.ndarray:
    return np.array([[sx, 0.0, 0.0], [0.0, sy, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)


def mat_transform(a: float, b: float, c: float, d: float, e: float, f: float) -> np.ndarray:
    return np.array([[a, c, e], [b, d, f], [0.0, 0.0, 1.0]], dtype=np.float64)


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


class ImageCache:
    def __init__(self) -> None:
        self._cache: dict[str, Image.Image] = {}

    def get(self, asset_url: str | None) -> Image.Image | None:
        if not asset_url:
            return None
        if asset_url in self._cache:
            return self._cache[asset_url]
        rel = asset_url.lstrip("/")
        path = PUBLIC_DIR / rel
        if not path.exists():
            return None
        im = Image.open(path).convert("RGBA")
        self._cache[asset_url] = im
        return im


def _to_premult_rgba(im: Image.Image) -> Image.Image:
    arr = np.asarray(im, dtype=np.float32)
    a = arr[:, :, 3:4] / 255.0
    pm = np.empty_like(arr)
    pm[:, :, :3] = arr[:, :, :3] * a
    pm[:, :, 3] = arr[:, :, 3]
    return Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8))


def _from_premult_rgba(pm_im: Image.Image) -> Image.Image:
    arr = np.asarray(pm_im, dtype=np.float32)
    a = arr[:, :, 3:4]
    out = np.zeros_like(arr)
    mask = a[:, :, 0] > 0.5
    out[mask, :3] = np.clip(arr[mask, :3] / (a[mask] / 255.0), 0, 255)
    out[:, :, 3] = arr[:, :, 3]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def warp_rgba_affine(src: Image.Image, matrix: np.ndarray, out_size: tuple[int, int]) -> Image.Image:
    """Warp RGBA image by forward Canvas2D matrix using premultiplied bicubic resampling."""
    w, h = out_size
    if src.size == (w, h) and np.allclose(matrix, np.eye(3), atol=1e-7):
        return src.copy()
    # Account for source-to-logical scaling if src size differs from out_size
    if src.size != (w, h):
        sx = w / src.width
        sy = h / src.height
        full_m = matrix @ mat_scale(sx, sy)
    else:
        full_m = matrix
    inv_m = np.linalg.inv(full_m)
    coeffs = (
        float(inv_m[0, 0]),
        float(inv_m[0, 1]),
        float(inv_m[0, 2]),
        float(inv_m[1, 0]),
        float(inv_m[1, 1]),
        float(inv_m[1, 2]),
    )
    pm = _to_premult_rgba(src)
    warped_pm = pm.transform((w, h), Image.Transform.AFFINE, coeffs, resample=Image.Resampling.BICUBIC)
    return _from_premult_rgba(warped_pm)


def resize_premultiplied(im: Image.Image, size: tuple[int, int]) -> Image.Image:
    if im.size == size:
        return im.copy()
    pm = _to_premult_rgba(im)
    resized = pm.resize(size, Image.Resampling.LANCZOS)
    return _from_premult_rgba(resized)


def composite_layer(
    canvas: Image.Image,
    layer: Image.Image,
    alpha: float = 1.0,
    clip_mask: Image.Image | None = None,
) -> None:
    if alpha <= 0.005:
        return
    if alpha < 0.995 or clip_mask is not None:
        arr = np.asarray(layer, dtype=np.float32).copy()
        if alpha < 0.995:
            arr[:, :, 3] *= alpha
        if clip_mask is not None:
            m = np.asarray(clip_mask, dtype=np.float32) / 255.0
            arr[:, :, 3] *= m
        layer = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    canvas.alpha_composite(layer)


def composite_screen_radial(
    canvas: Image.Image,
    cx: float,
    cy: float,
    radius: float,
    rgb: tuple[int, int, int],
    peak_alpha: float,
) -> None:
    w, h = canvas.size
    x0 = max(0, int(math.floor(cx - radius)))
    y0 = max(0, int(math.floor(cy - radius)))
    x1 = min(w, int(math.ceil(cx + radius)))
    y1 = min(h, int(math.ceil(cy + radius)))
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    dist = np.hypot(xx - cx, yy - cy) / max(1.0, radius)
    falloff = np.clip(1.0 - dist, 0.0, 1.0) ** 1.8
    a = falloff * peak_alpha

    region = np.asarray(canvas.crop((x0, y0, x1, y1)), dtype=np.float32)
    dst_rgb = region[:, :, :3] / 255.0
    src_rgb = np.array(rgb, dtype=np.float32)[None, None, :] / 255.0
    # Screen blend weighted by alpha
    screened = 1.0 - (1.0 - dst_rgb) * (1.0 - src_rgb * a[:, :, None])
    region[:, :, :3] = np.clip(screened * 255.0, 0, 255)
    canvas.paste(Image.fromarray(region.astype(np.uint8)), (x0, y0))


def composite_prop_shadow(
    canvas: Image.Image, cx: float, base_y: float, rx: float, ry: float
) -> None:
    w, h = canvas.size
    x0 = max(0, int(math.floor(cx - rx - 2)))
    y0 = max(0, int(math.floor(base_y - ry - 2)))
    x1 = min(w, int(math.ceil(cx + rx + 2)))
    y1 = min(h, int(math.ceil(base_y + ry + 2)))
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    dist = np.hypot((xx - cx) / max(1.0, rx), (yy - base_y) / max(1.0, ry))
    a = np.where(dist < 0.65, 0.24 - (dist / 0.65) * 0.14, np.clip((1.0 - dist) / 0.35, 0.0, 1.0) * 0.10)
    a = np.clip(a, 0.0, 1.0)
    overlay = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
    overlay[:, :, 0] = 20
    overlay[:, :, 1] = 14
    overlay[:, :, 2] = 10
    overlay[:, :, 3] = np.clip(a * 255.0, 0, 255).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(overlay), dest=(x0, y0))


# ---------------------------------------------------------------------------
# Faithful rigRenderer.ts replication
# ---------------------------------------------------------------------------
def render_desk_props_layer(
    canvas: Image.Image,
    manifest: dict[str, Any],
    cache: ImageCache,
    layer: str,
    prop_states: dict[str, str] | None = None,
    unlocked_ids: set[str] | None = None,
) -> list[dict[str, Any]]:
    prop_states = prop_states or {}
    rendered: list[dict[str, Any]] = []
    for prop in manifest.get("deskProps", []):
        if prop["layer"] != layer:
            continue
        if unlocked_ids is not None and prop["id"] not in unlocked_ids:
            continue
        state_key = prop_states.get(prop["id"], prop["defaultState"])
        url = prop["stateAssets"].get(state_key) or prop["stateAssets"][prop["defaultState"]]
        img = cache.get(url)
        if img is None:
            continue

        rect = prop.get("drawRect") or prop["hitRect"]
        dw = max(1.0, float(rect["maxX"] - rect["minX"]))
        dh = max(1.0, float(rect["maxY"] - rect["minY"]))
        fit = min(dw / img.width, dh / img.height)
        rw = max(1, int(round(img.width * fit)))
        rh = max(1, int(round(img.height * fit)))
        dx = int(round(rect["minX"] + (dw - rw) * 0.5))
        dy = int(round(rect["maxY"] - rh))

        cx = dx + rw * 0.5
        base_y = dy + rh - 2.0
        composite_prop_shadow(canvas, cx, base_y, max(10.0, rw * 0.42), max(4.0, rh * 0.085))

        scaled = resize_premultiplied(img, (rw, rh))
        canvas.alpha_composite(scaled, dest=(dx, dy))

        effect = prop.get("ambientEffect", "none")
        pivot = prop.get("effectPivot") or {"x": cx, "y": dy + rh * 0.22}
        if effect == "candle-glow" and state_key != "off":
            composite_screen_radial(canvas, pivot["x"], pivot["y"], 58.0, (255, 210, 128), 0.38)
        elif effect == "pulse-red" and state_key in ("active", "on"):
            composite_screen_radial(canvas, pivot["x"], pivot["y"], 16.0, (255, 68, 68), 0.55)
            d = ImageDraw.Draw(canvas)
            px, py = pivot["x"], pivot["y"]
            d.ellipse((px - 2.6, py - 2.6, px + 2.6, py + 2.6), fill=(255, 76, 76, 235))

        rendered.append(
            {
                "id": prop["id"],
                "layer": layer,
                "dx": dx,
                "dy": dy,
                "rw": rw,
                "rh": rh,
                "img": scaled,
                "rect": rect,
                "hitRect": prop["hitRect"],
            }
        )
    return rendered


def render_rig_frame(
    manifest: dict[str, Any],
    cache: ImageCache,
    *,
    bg_url: str | None = None,
    pose: str = "idle",
    expression: str = "calm",
    hairstyle: str = "bun",
    glasses_on: bool = False,
    lamp_lit: bool = True,
    head_x: float = 0.0,
    head_y: float = 0.0,
    head_z: float = 0.0,
    gaze_x: float = 0.0,
    gaze_y: float = 0.0,
    body_x: float = 0.0,
    body_z: float = 0.0,
    breath: float = 0.5,
    eye_open: float | None = None,
    adjust_glasses_weight: float = 0.0,
    include_room: bool = True,
    include_props: bool = False,
    prop_states: dict[str, str] | None = None,
    unlocked_props: set[str] | None = None,
) -> tuple[Image.Image, dict[str, Image.Image]]:
    """
    Replicates renderRigHierarchy() from src/engines/rig/rigRenderer.ts.
    Returns (composite_rgba, debug_layers_dict) where debug_layers_dict has individual
    warped body/head/dozeHand alpha layers for pixel-accurate gap inspection.
    """
    W = int(manifest["width"])
    H = int(manifest["height"])
    desk_back_edge_y = int(manifest.get("deskBackEdgeY", 642))
    debug_layers: dict[str, Image.Image] = {}

    if bg_url:
        bg = cache.get(bg_url)
        if bg is not None:
            canvas = resize_premultiplied(bg, (W, H))
        else:
            canvas = Image.new("RGBA", (W, H), (22, 26, 36, 255))
    else:
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    def draw_static(url: str | None, alpha: float = 1.0) -> None:
        im = cache.get(url)
        if im is None:
            return
        if im.size != (W, H):
            im = resize_premultiplied(im, (W, H))
        composite_layer(canvas, im, alpha=alpha)

    def draw_warped(
        url: str | None,
        matrix: np.ndarray,
        alpha: float = 1.0,
        clip_mask: Image.Image | None = None,
        record_key: str | None = None,
    ) -> None:
        im = cache.get(url)
        if im is None or alpha <= 0.005:
            return
        warped = warp_rgba_affine(im, matrix, (W, H))
        if record_key is not None:
            debug_layers[record_key] = warped
        composite_layer(canvas, warped, alpha=alpha, clip_mask=clip_mask)

    # Layer A: roomDesk + roomDeskLit
    if include_room:
        draw_static(manifest["staticLayers"]["roomDesk"])
        if lamp_lit and manifest["staticLayers"].get("roomDeskLit"):
            draw_static(manifest["staticLayers"]["roomDeskLit"], alpha=1.0)

        # Layer B: lamp, mugDesk, behind-body props
        draw_static(
            manifest["staticLayers"]["lampOn"] if lamp_lit else manifest["staticLayers"]["lampOff"]
        )
        if pose != "break":
            draw_static(manifest["staticLayers"]["mugDesk"])
        if include_props:
            render_desk_props_layer(
                canvas, manifest, cache, "behind-body", prop_states=prop_states, unlocked_ids=unlocked_props
            )

    # Layer C: Exact bone transforms from rigRenderer.ts
    pivots = manifest["pivots"]
    env = manifest["motionEnvelope"]
    max_head_shift_x = float(env["maxHeadShiftX"])
    max_head_shift_y = float(env["maxHeadShiftY"])
    head_pitch_up_scale = float(env.get("headPitchUpScale", 1.0))
    max_head_rot = float(env["maxHeadRotRad"])
    max_head_skew_x = float(env["maxHeadSkewX"])
    max_body_shift_x = float(env.get("maxBodyShiftX", 7.5))
    max_body_rot = float(env.get("maxBodyRotRad", 0.036))
    doze_follow_x = float(env.get("dozeHandHeadFollowX", 0.0))
    doze_follow_y = float(env.get("dozeHandHeadFollowY", 0.0))

    breath_delta = breath - 0.5
    breath_amp = 0.0085 if pose == "focus" else 0.0125 if pose == "doze" else 0.0115
    body_shift_x = body_x * max_body_shift_x
    body_shift_y = 0.0
    body_rot = body_z * max_body_rot
    body_scale_y = 1.0 + breath_delta * breath_amp
    body_scale_x = 1.0 - breath_delta * (breath_amp * 0.28)
    inv_body_scale_x = 1.0 / body_scale_x
    inv_body_scale_y = 1.0 / body_scale_y

    head_shift_x = head_x * max_head_shift_x
    raw_head_shift_y = head_y * max_head_shift_y
    head_shift_y = raw_head_shift_y * head_pitch_up_scale if raw_head_shift_y < 0 else raw_head_shift_y
    head_rot = head_z * max_head_rot
    fs_x = clamp(max_head_shift_x / 8.5, 0.4, 1.0)
    fs_y = clamp(max_head_shift_y / 7.8, 0.4, 1.0)
    head_scale_x = 1.0 - abs(head_x) * 0.036 * fs_x
    head_scale_y = 1.0 - abs(head_y) * 0.026 * fs_y
    head_skew_x = -head_x * max_head_skew_x

    torso = pivots["torso"]
    neck = pivots["neck"]
    m_body = (
        mat_translate(torso["x"] + body_shift_x, torso["y"] + body_shift_y)
        @ mat_rotate(body_rot)
        @ mat_scale(body_scale_x, body_scale_y)
        @ mat_translate(-torso["x"], -torso["y"])
    )
    m_head = (
        m_body
        @ mat_translate(neck["x"] + head_shift_x, neck["y"] + head_shift_y)
        @ mat_scale(inv_body_scale_x, inv_body_scale_y)
        @ mat_rotate(head_rot)
        @ mat_transform(head_scale_x, 0.0, head_skew_x, head_scale_y, 0.0, 0.0)
        @ mat_translate(-neck["x"], -neck["y"])
    )

    hair_spec = manifest["hairstyles"].get(hairstyle) or manifest["hairstyles"]["bun"]

    # C1) Back hair clipped at deskBackEdgeY in canvas space
    bp = hair_spec["backPivot"]
    back_parallax_x = -head_x * 2.4
    back_parallax_y = -head_y * 0.9
    m_back = (
        m_head
        @ mat_translate(bp["x"] + back_parallax_x, bp["y"] + back_parallax_y)
        @ mat_translate(-bp["x"], -bp["y"])
    )
    desk_clip = None
    if include_room:
        desk_clip = Image.new("L", (W, H), 0)
        ImageDraw.Draw(desk_clip).rectangle((0, 0, W, desk_back_edge_y), fill=255)
    draw_warped(hair_spec["back"], m_back, clip_mask=desk_clip, record_key="hairBack")

    # C2) Body
    if pose == "focus" and manifest["bodies"].get("focusBase") and manifest.get("foregroundArms", {}).get("focusPen"):
        draw_warped(manifest["bodies"]["focusBase"], m_body, record_key="body")
        draw_warped(manifest["foregroundArms"]["focusPen"], m_body)
    else:
        body_url = manifest["bodies"].get(pose) or manifest["bodies"]["idle"]
        draw_warped(body_url, m_body, record_key="body")

    # C3) Head base / sclera + 3-layer eyes + 0px locked expression patches
    head_assets = manifest["head"]
    has_gaze_split = cache.get(head_assets["sclera"]) is not None and cache.get(head_assets["irises"]) is not None
    draw_warped(head_assets["sclera"] if has_gaze_split else head_assets["base"], m_head, record_key="head")

    avg_eye = (0.0 if pose == "doze" else 0.46 if expression == "sleepy" else 1.0) if eye_open is None else eye_open
    eye_closed_active = avg_eye < 0.24
    eye_happy_active = (not eye_closed_active) and expression == "happy" and cache.get(head_assets.get("eyeHappy")) is not None
    eye_half_active = (not eye_closed_active) and (not eye_happy_active) and avg_eye < 0.72

    if has_gaze_split and not (eye_closed_active or eye_happy_active):
        radii = manifest["eyeSocketRadii"]
        gx = gaze_x * float(radii["maxGazeX"])
        gy = gaze_y * float(radii["maxGazeY"])
        # Eye socket mask in head-local coordinates, then warped with m_head
        eye_mask_local = Image.new("L", (W, H), 0)
        emd = ImageDraw.Draw(eye_mask_local)
        for pt in (pivots["leftEye"], pivots["rightEye"]):
            ex, ey = pt["x"], pt["y"] + 4
            emd.ellipse((ex - radii["rx"], ey - radii["ry"], ex + radii["rx"], ey + radii["ry"]), fill=255)
        eye_mask_canvas = warp_rgba_affine(
            Image.merge("RGBA", (eye_mask_local, eye_mask_local, eye_mask_local, eye_mask_local)),
            m_head,
            (W, H),
        ).getchannel("A")
        draw_warped(head_assets["irises"], m_head @ mat_translate(gx, gy), clip_mask=eye_mask_canvas)
        draw_warped(head_assets["eyeRim"], m_head)

    # Expression overlays (exact 0px registration to m_head, 100% opaque — zero ghosting!)
    if eye_closed_active:
        draw_warped(head_assets["eyeClosed"], m_head)
    elif eye_happy_active:
        draw_warped(head_assets["eyeHappy"], m_head)
    elif eye_half_active:
        draw_warped(head_assets["eyeHalf"], m_head)
    elif expression == "cool":
        if cache.get(head_assets.get("eyeCool")):
            draw_warped(head_assets["eyeCool"], m_head)
        else:
            draw_warped(head_assets["eyeHalf"], m_head, alpha=0.32)
    elif expression == "think" and cache.get(head_assets.get("eyeThink")):
        draw_warped(head_assets["eyeThink"], m_head)
    elif expression == "smirk" and cache.get(head_assets.get("eyeCool")):
        draw_warped(head_assets["eyeCool"], m_head)

    if expression == "surprised":
        draw_warped(head_assets["mouthSurprised"], m_head)
    elif expression == "happy":
        draw_warped(head_assets["mouthHappy"], m_head)
    elif expression == "smirk" and cache.get(head_assets.get("mouthSmirk")):
        draw_warped(head_assets["mouthSmirk"], m_head)
    elif expression == "think" and cache.get(head_assets.get("mouthFlat")):
        draw_warped(head_assets["mouthFlat"], m_head)

    # Glasses (0px locked to head)
    if glasses_on:
        draw_warped(manifest["accessories"]["glasses"], m_head)

    # C4) Front hair
    front_shift_x = head_x * 1.4
    front_shift_y = head_y * 0.65
    for side_key, pivot_key in (("sideLeft", "sideLeftPivot"), ("sideRight", "sideRightPivot")):
        if hair_spec.get(side_key) and hair_spec.get(pivot_key):
            sp = hair_spec[pivot_key]
            m_side = (
                m_head
                @ mat_translate(sp["x"] + front_shift_x, sp["y"] + front_shift_y)
                @ mat_translate(-sp["x"], -sp["y"])
            )
            draw_warped(hair_spec[side_key], m_side)

    bgp = hair_spec["bangsPivot"]
    m_bangs = (
        m_head
        @ mat_translate(bgp["x"] + front_shift_x, bgp["y"] + front_shift_y)
        @ mat_translate(-bgp["x"], -bgp["y"])
    )
    draw_warped(hair_spec["bangs"], m_bangs)

    # C4.5) Glasses lens glint instead of overlapping 3rd-arm ghost
    if glasses_on and adjust_glasses_weight > 0.02:
        for eye_key in ("leftEye", "rightEye"):
            ep = pivots[eye_key]
            composite_screen_radial(canvas, ep["x"], ep["y"], 20.0, (240, 246, 255), 0.35 * clamp(adjust_glasses_weight, 0.0, 1.0))

    # C5) Foreground doze hand
    doze_url = manifest.get("foregroundArms", {}).get("dozeHand")
    if pose == "doze" and doze_url and cache.get(doze_url):
        m_doze = m_body @ mat_translate(head_shift_x * doze_follow_x, head_shift_y * doze_follow_y)
        draw_warped(doze_url, m_doze, record_key="dozeHand")

    # Layer C6: front-desk props
    if include_room and include_props:
        render_desk_props_layer(
            canvas, manifest, cache, "front-desk", prop_states=prop_states, unlocked_ids=unlocked_props
        )

    return canvas, debug_layers


# ---------------------------------------------------------------------------
# Quantitative Chin / Neck Gap Detector + Desk Prop Overlap Audit
# ---------------------------------------------------------------------------
def measure_eri_chin_neck_metrics(
    debug_layers: dict[str, Image.Image],
    manifest: dict[str, Any],
) -> dict[str, Any]:
    """
    Inspect the head-base + body alpha union around Eri's jaw & neck column (x=642..700, y=300..355).
    Detects any horizontal transparent row (complete gap) or transparent hole pixels inside the neck column,
    plus measures head bottom-most jaw pixel and body top-most neck pixel along the centerline.
    """
    head_a = np.asarray(debug_layers["head"], dtype=np.uint8)[:, :, 3]
    body_a = np.asarray(debug_layers["body"], dtype=np.uint8)[:, :, 3]
    combined = np.maximum(head_a, body_a)

    # Measure centerline (x=666..676)
    cx0, cx1 = 666, 677
    head_ys = np.where(head_a[:, cx0:cx1].max(axis=1) > 128)[0]
    body_ys = np.where(body_a[:, cx0:cx1].max(axis=1) > 128)[0]
    jaw_bottom_y = int(head_ys.max()) if len(head_ys) else -1
    neck_top_y = int(body_ys.min()) if len(body_ys) else -1
    overlap_px = jaw_bottom_y - neck_top_y

    # Check neck corridor (x=654..688, y=neck_top_y..jaw_bottom_y) for any transparent pixels (alpha < 180)
    y_lo = max(0, min(neck_top_y, jaw_bottom_y))
    y_hi = min(manifest["height"], max(neck_top_y, jaw_bottom_y) + 1)
    corridor = combined[y_lo:y_hi, 654:689]
    transparent_px = int((corridor < 180).sum()) if corridor.size else 0

    # Check chin-collar zone (x=646..696, y=310..346) for transparent gaps in combined head+body
    collar_zone = combined[310:346, 646:696]
    collar_gap_px = int((collar_zone < 180).sum())

    return {
        "jaw_bottom_y": jaw_bottom_y,
        "neck_top_y": neck_top_y,
        "vertical_overlap_px": overlap_px,
        "corridor_transparent_px": transparent_px,
        "collar_zone_transparent_px": collar_gap_px,
    }


def audit_desk_props_pixels(
    manifest: dict[str, Any], cache: ImageCache, prop_states: dict[str, str]
) -> list[dict[str, Any]]:
    """Measure pixel overlap between every desk prop and core scene assets (body-idle, lamp-on, mug-desk)."""
    W, H = int(manifest["width"]), int(manifest["height"])

    def alpha_mask(url: str) -> np.ndarray:
        im = cache.get(url)
        if im is None:
            return np.zeros((H, W), dtype=bool)
        if im.size != (W, H):
            im = resize_premultiplied(im, (W, H))
        return np.asarray(im, dtype=np.uint8)[:, :, 3] > 64

    body_mask = alpha_mask(manifest["bodies"]["idle"])
    focus_mask = alpha_mask(manifest["bodies"]["focus"])
    lamp_mask = alpha_mask(manifest["staticLayers"]["lampOn"])
    mug_mask = alpha_mask(manifest["staticLayers"]["mugDesk"])

    results: list[dict[str, Any]] = []
    for prop in manifest.get("deskProps", []):
        st = prop_states.get(prop["id"], prop["defaultState"])
        url = prop["stateAssets"][st]
        im = cache.get(url)
        if im is None:
            continue
        rect = prop.get("drawRect") or prop["hitRect"]
        dw = max(1.0, float(rect["maxX"] - rect["minX"]))
        dh = max(1.0, float(rect["maxY"] - rect["minY"]))
        fit = min(dw / im.width, dh / im.height)
        rw = max(1, int(round(im.width * fit)))
        rh = max(1, int(round(im.height * fit)))
        dx = int(round(rect["minX"] + (dw - rw) * 0.5))
        dy = int(round(rect["maxY"] - rh))

        scaled = resize_premultiplied(im, (rw, rh))
        pmask = np.zeros((H, W), dtype=bool)
        s_alpha = np.asarray(scaled, dtype=np.uint8)[:, :, 3] > 64
        x0, y0 = max(0, dx), max(0, dy)
        x1, y1 = min(W, dx + rw), min(H, dy + rh)
        pmask[y0:y1, x0:x1] = s_alpha[(y0 - dy) : (y1 - dy), (x0 - dx) : (x1 - dx)]
        total_px = int(pmask.sum()) or 1

        # Compute actual bottom-most opaque y of prop to verify tabletop grounding
        opaque_ys = np.where(pmask.any(axis=1))[0]
        bottom_y = int(opaque_ys.max()) if len(opaque_ys) else dy + rh

        results.append(
            {
                "id": prop["id"],
                "layer": prop["layer"],
                "drawBox": (dx, dy, dx + rw, dy + rh),
                "bottom_y": bottom_y,
                "total_px": total_px,
                "overlap_body_idle_px": int((pmask & body_mask).sum()),
                "overlap_body_focus_px": int((pmask & focus_mask).sum()),
                "overlap_lamp_px": int((pmask & lamp_mask).sum()),
                "overlap_mug_px": int((pmask & mug_mask).sum()),
            }
        )
    return results


# ---------------------------------------------------------------------------
# Sheet Builders
# ---------------------------------------------------------------------------
def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        "C:/Windows/Fonts/consolab.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ):
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def build_eri_chin_3x3(eri_manifest: dict[str, Any], cache: ImageCache) -> Path:
    bg_url = "/art/scenes/urban-neon-rain.webp"
    cases: list[tuple[str, dict[str, Any]]] = [
        ("1. Idle Neutral (0, 0, 0)", dict(pose="idle", expression="calm", head_x=0, head_y=0, head_z=0)),
        (
            "2. Extreme Look Up (0, -1, 0)",
            dict(pose="idle", expression="calm", head_x=0, head_y=-1, head_z=0, gaze_y=-1),
        ),
        (
            "3. Extreme Look Down (0, +1, 0)",
            dict(pose="idle", expression="calm", head_x=0, head_y=1, head_z=0, gaze_y=1),
        ),
        (
            "4. Extreme Left + Tilt (-1, 0, -1)",
            dict(pose="idle", expression="calm", head_x=-1, head_y=0, head_z=-1, body_z=-0.3, gaze_x=-1),
        ),
        (
            "5. Extreme Right + Tilt (+1, 0, +1)",
            dict(pose="idle", expression="calm", head_x=1, head_y=0, head_z=1, body_z=0.3, gaze_x=1),
        ),
        (
            "6. Extreme Upper-Right (+1, -1, +1)",
            dict(pose="idle", expression="calm", head_x=1, head_y=-1, head_z=1, body_z=0.3, gaze_x=1, gaze_y=-1),
        ),
        (
            "7. Doze + hand-doze-front + Sway",
            dict(pose="doze", expression="sleepy", head_x=-0.35, head_y=0.25, head_z=-0.35, eye_open=0.0),
        ),
        (
            "8. Cool + Smirk + Glasses + Bangs",
            dict(pose="idle", expression="smirk", glasses_on=True, head_x=0.45, head_y=-0.3, head_z=0.35, gaze_x=0.5),
        ),
        (
            "9. Think + adjust_glasses Arm",
            dict(
                pose="idle",
                expression="think",
                glasses_on=True,
                head_x=0.0,
                head_y=0.16,
                head_z=-0.07,
                gaze_y=-0.12,
                adjust_glasses_weight=1.0,
            ),
        ),
    ]

    # Zoomed closeup crop around Eri's head, chin, neck, collar, doze-hand & adjust-glasses arm
    crop_box = (472, 95, 872, 455)  # 400 x 360
    tile_w, tile_h = 560, 504  # 1.4x zoom
    header_h = 38
    pad = 16
    top_banner = 58
    sheet_w = pad + 3 * (tile_w + pad)
    sheet_h = top_banner + pad + 3 * (tile_h + header_h + pad)

    sheet = Image.new("RGBA", (sheet_w, sheet_h), (18, 21, 28, 255))
    draw = ImageDraw.Draw(sheet)
    font_title = load_font(22)
    font_label = load_font(15)
    font_metric = load_font(13)

    env = eri_manifest["motionEnvelope"]
    title = (
        f"Eri 2.5D Rig Real-Pixel Chin/Collar Stress (3x3)  |  "
        f"Envelope: maxX={env['maxHeadShiftX']}, maxY={env['maxHeadShiftY']}, "
        f"upScale={env['headPitchUpScale']}, maxRot={env['maxHeadRotRad']}rad"
    )
    draw.text((pad, 16), title, fill=(235, 240, 248, 255), font=font_title)

    print("\n=== ERI CHIN / NECK / COLLAR STRESS METRICS ===")
    for idx, (label, kwargs) in enumerate(cases):
        frame, dbg_layers = render_rig_frame(eri_manifest, cache, bg_url=bg_url, **kwargs)
        metrics = measure_eri_chin_neck_metrics(dbg_layers, eri_manifest)
        print(
            f"  [{idx + 1}] {label:38s} -> jawY={metrics['jaw_bottom_y']}, "
            f"neckTopY={metrics['neck_top_y']}, overlap={metrics['vertical_overlap_px']:+d}px, "
            f"corridorGaps={metrics['corridor_transparent_px']}px, "
            f"collarZoneGaps={metrics['collar_zone_transparent_px']}px"
        )

        cropped = frame.crop(crop_box).resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        row, col = divmod(idx, 3)
        x0 = pad + col * (tile_w + pad)
        y0 = top_banner + pad + row * (tile_h + header_h + pad)

        # Header bar
        status_ok = metrics["vertical_overlap_px"] >= 8 and metrics["corridor_transparent_px"] == 0
        bar_bg = (30, 42, 54, 255) if status_ok else (82, 28, 32, 255)
        draw.rectangle((x0, y0, x0 + tile_w, y0 + header_h), fill=bar_bg)
        draw.text((x0 + 10, y0 + 8), label, fill=(242, 246, 252, 255), font=font_label)
        badge = f"ov:{metrics['vertical_overlap_px']}px gap:{metrics['corridor_transparent_px']}"
        draw.text((x0 + tile_w - 138, y0 + 11), badge, fill=(170, 232, 192, 255) if status_ok else (255, 160, 160, 255), font=font_metric)

        sheet.paste(cropped, (x0, y0 + header_h))
        draw.rectangle((x0, y0, x0 + tile_w, y0 + header_h + tile_h), outline=(66, 78, 96, 255), width=2)

    QA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = QA_DIR / "stress_eri_chin_3x3.png"
    sheet.convert("RGB").save(out_path, format="PNG")
    return out_path


def build_desk_props_both(
    xiaoyu_manifest: dict[str, Any],
    eri_manifest: dict[str, Any],
    cache: ImageCache,
) -> tuple[Path, Path]:
    xiaoyu_all = {p["id"] for p in xiaoyu_manifest["deskProps"]}
    eri_all = {p["id"] for p in eri_manifest["deskProps"]}
    xiaoyu_states = {"candle": "on", "cassette": "on"}
    eri_states = {"cat": "awake", "camera": "active"}

    xiaoyu_frame, _ = render_rig_frame(
        xiaoyu_manifest,
        cache,
        bg_url="/art/scenes/summer-fireworks-town.webp",
        pose="idle",
        expression="calm",
        hairstyle="bun",
        glasses_on=False,
        lamp_lit=True,
        include_room=True,
        include_props=True,
        prop_states=xiaoyu_states,
        unlocked_props=xiaoyu_all,
    )
    eri_frame, _ = render_rig_frame(
        eri_manifest,
        cache,
        bg_url="/art/scenes/midnight-film-skyline.webp",
        pose="idle",
        expression="cool",
        hairstyle="bun",
        glasses_on=True,
        lamp_lit=True,
        include_room=True,
        include_props=True,
        prop_states=eri_states,
        unlocked_props=eri_all,
    )

    print("\n=== DESK PROPS PIXEL AUDIT: XIAOYU (8 PROPS) ===")
    xy_audit = audit_desk_props_pixels(xiaoyu_manifest, cache, xiaoyu_states)
    for r in xy_audit:
        print(
            f"  xiaoyu:{r['id']:10s} [{r['layer']:11s}] box={r['drawBox']} bottomY={r['bottom_y']} "
            f"ovBodyIdle={r['overlap_body_idle_px']}px ovBodyFocus={r['overlap_body_focus_px']}px "
            f"ovLamp={r['overlap_lamp_px']}px ovMug={r['overlap_mug_px']}px"
        )

    print("\n=== DESK PROPS PIXEL AUDIT: ERI (8 PROPS) ===")
    er_audit = audit_desk_props_pixels(eri_manifest, cache, eri_states)
    for r in er_audit:
        print(
            f"  eri:{r['id']:13s} [{r['layer']:11s}] box={r['drawBox']} bottomY={r['bottom_y']} "
            f"ovBodyIdle={r['overlap_body_idle_px']}px ovBodyFocus={r['overlap_body_focus_px']}px "
            f"ovLamp={r['overlap_lamp_px']}px ovMug={r['overlap_mug_px']}px"
        )

    W, H = 1344, 756
    pad = 16
    top_h = 52
    sheet_w = pad * 3 + W * 2
    sheet_h = top_h + H + pad
    font_title = load_font(20)
    font_small = load_font(13)

    # 1) Clean real-pixel composite
    clean = Image.new("RGBA", (sheet_w, sheet_h), (16, 18, 24, 255))
    cd = ImageDraw.Draw(clean)
    cd.text(
        (pad, 14),
        "Xiaoyu Study Desk — All 8 Props Unlocked (over summer-fireworks-town.webp)",
        fill=(242, 236, 224, 255),
        font=font_title,
    )
    cd.text(
        (pad * 2 + W, 14),
        "Eri Urban Desk — All 8 Props Unlocked (over midnight-film-skyline.webp)",
        fill=(224, 236, 248, 255),
        font=font_title,
    )
    clean.paste(xiaoyu_frame, (pad, top_h))
    clean.paste(eri_frame, (pad * 2 + W, top_h))

    QA_DIR.mkdir(parents=True, exist_ok=True)
    clean_path = QA_DIR / "stress_desk_props_both.png"
    clean.convert("RGB").save(clean_path, format="PNG")

    # 2) Annotated diagnostic copy with hitRect/drawRect + core hitRegions
    annot = clean.copy()
    ad = ImageDraw.Draw(annot)
    for offset_x, manifest in ((pad, xiaoyu_manifest), (pad * 2 + W, eri_manifest)):
        # Desk back edge reference line
        dby = manifest["deskBackEdgeY"]
        ad.line([(offset_x, top_h + dby), (offset_x + W, top_h + dby)], fill=(255, 220, 80, 180), width=1)
        ad.text((offset_x + 6, top_h + dby - 16), f"deskBackEdgeY={dby}", fill=(255, 220, 80, 230), font=font_small)

        # Core hit regions (dashed-like cyan)
        for name, hr in manifest["hitRegions"].items():
            box = (offset_x + hr["minX"], top_h + hr["minY"], offset_x + hr["maxX"], top_h + hr["maxY"])
            ad.rectangle(box, outline=(80, 210, 255, 200), width=2)
            ad.text((box[0] + 4, box[1] + 2), f"core:{name}", fill=(80, 210, 255, 255), font=font_small)

        # Props (green=behind-body, magenta=front-desk)
        for prop in manifest["deskProps"]:
            hr = prop["hitRect"]
            color = (96, 240, 148, 255) if prop["layer"] == "behind-body" else (255, 118, 200, 255)
            box = (offset_x + hr["minX"], top_h + hr["minY"], offset_x + hr["maxX"], top_h + hr["maxY"])
            ad.rectangle(box, outline=color, width=2)
            ad.text((box[0] + 3, box[1] - 15), prop["id"], fill=color, font=font_small)

    annot_path = QA_DIR / "stress_desk_props_annotated.png"
    annot.convert("RGB").save(annot_path, format="PNG")
    return clean_path, annot_path


def main() -> None:
    manifests = load_manifests()
    cache = ImageCache()
    eri_path = build_eri_chin_3x3(manifests["ERI_RIG_MANIFEST"], cache)
    props_path, annot_path = build_desk_props_both(
        manifests["XIAOYU_RIG_MANIFEST"], manifests["ERI_RIG_MANIFEST"], cache
    )
    print("\nSaved QA sheets:")
    print(f"  - {eri_path}")
    print(f"  - {props_path}")
    print(f"  - {annot_path}")


if __name__ == "__main__":
    main()
