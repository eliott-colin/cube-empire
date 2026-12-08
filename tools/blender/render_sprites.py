"""Génère tous les sprites d'Empire Cubique avec Blender.

Usage (depuis la racine du projet) :

    blender --background --factory-startup --python tools/blender/render_sprites.py -- [options]

Options :
    --only A,B        ne rend que les sprites dont le chemin contient A ou B (ex. unit/,field)
    --samples N       échantillons Cycles (défaut : da.SAMPLES)
    --no-outline      désactive les traits d'encre (rendu plus rapide)
    --skip-render     ne refait que le manifeste, les planches et l'aperçu

Sorties :
    assets/sprites/<catégorie>/<nom>.png   sprites 320 x 480, fond transparent
    src/ui/sprites.generated.ts            table des sprites pour Metro (require)
    tools/blender/out/planche_*.png        planches de contrôle par catégorie
    tools/blender/out/apercu.png           petite carte composée avec les sprites
"""

import argparse
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import assets  # noqa: E402
import da  # noqa: E402
import kit  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SPRITES_DIR = os.path.join(ROOT, "assets", "sprites")
OUT_DIR = os.path.join(HERE, "out")
TS_FILE = os.path.join(ROOT, "src", "ui", "sprites.generated.ts")

TERRAIN_VARIANTS = 3
LEVELS = 4


def jobs():
    """Liste (chemin, constructeur, ombres portées)."""
    out = []
    for t, fn in assets.TERRAINS.items():
        for v in range(TERRAIN_VARIANTS):
            out.append((f"terrain/{t}_{v}", (lambda fn=fn, v=v: fn(v)), False))
    out.append(("terrain/fog", assets.terrain_fog, False))
    for v in range(TERRAIN_VARIANTS):
        out.append((f"overlay/trees_{v}", (lambda v=v: assets.trees(v)), True))
    out.append(("overlay/road", assets.road, True))
    out.append(("overlay/ruin", assets.ruin, True))
    for r, fn in assets.RESOURCES.items():
        out.append((f"resource/{r}", fn, True))
    for k, fn in assets.IMPROVEMENTS.items():
        out.append((f"improvement/{k}", fn, True))
    out.append(("city/walls_back", lambda: assets.walls("back"), True))
    out.append(("city/walls_front", lambda: assets.walls("front"), True))
    out.append(("city/village", assets.village, True))
    for tribe, color in da.TRIBES.items():
        for lvl in range(1, LEVELS + 1):
            out.append((f"city/{tribe}_l{lvl}", (lambda lvl=lvl, c=color: assets.city(lvl, c)), True))
        out.append((f"city/{tribe}_capital", (lambda c=color: assets.capital(c)), True))
        for u, fn in assets.UNITS.items():
            out.append((f"unit/{tribe}_{u}", (lambda fn=fn, c=color: fn(c)), True))
        out.append((f"unit/{tribe}_boat", (lambda c=color: assets.boat(c)), True))
    return out


# ---------------------------------------------------------------------------
# Images (numpy) : lecture, composition, écriture
# ---------------------------------------------------------------------------
def load_rgba(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    return buf.reshape(h, w, 4)[::-1].copy()  # de haut en bas


def save_rgba(arr, path):
    h, w, _ = arr.shape
    img = bpy.data.images.new("tmp", width=w, height=h, alpha=True, float_buffer=False)
    img.pixels.foreach_set(np.ascontiguousarray(arr[::-1]).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def over(dst, src, x, y):
    """Compose src (alpha droit) sur dst à la position (x, y), avec découpage aux bords."""
    h, w, _ = src.shape
    H, W, _ = dst.shape
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(W, x + w), min(H, y + h)
    if x0 >= x1 or y0 >= y1:
        return
    s = src[y0 - y : y1 - y, x0 - x : x1 - x]
    d = dst[y0:y1, x0:x1]
    a = s[..., 3:4]
    out_a = a + d[..., 3:4] * (1 - a)
    rgb = (s[..., :3] * a + d[..., :3] * d[..., 3:4] * (1 - a)) / np.maximum(out_a, 1e-6)
    dst[y0:y1, x0:x1, :3] = rgb
    dst[y0:y1, x0:x1, 3:4] = out_a


def background(h, w, hex_color="#101214"):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., :3] = c
    arr[..., 3] = 1
    return arr


def contact_sheets(paths):
    by_cat = {}
    for p in paths:
        by_cat.setdefault(p.split("/")[0], []).append(p)
    for cat, items in by_cat.items():
        cols = 8
        cw, ch = da.CANVAS_W // 2, da.CANVAS_H // 2
        rows = (len(items) + cols - 1) // cols
        sheet = background(rows * ch, cols * cw)
        for i, p in enumerate(items):
            spr = load_rgba(os.path.join(SPRITES_DIR, p + ".png"))[::2, ::2]
            over(sheet, spr, (i % cols) * cw, (i // cols) * ch)
        save_rgba(sheet, os.path.join(OUT_DIR, f"planche_{cat}.png"))
        print(f"[planche] {cat} : {len(items)} sprites")


def preview():
    """Petite carte 6 x 6 composée comme dans MapView (ordre du peintre)."""
    T = {
        (0, 0): "field_0", (1, 0): "field_1", (2, 0): "forest_0", (3, 0): "mountain_0", (4, 0): "mountain_1", (5, 0): "water_0",
        (0, 1): "forest_1", (1, 1): "field_2", (2, 1): "field_0", (3, 1): "forest_2", (4, 1): "water_1", (5, 1): "water_2",
        (0, 2): "field_1", (1, 2): "field_0", (2, 2): "field_2", (3, 2): "field_1", (4, 2): "water_0", (5, 2): "water_1",
        (0, 3): "forest_0", (1, 3): "forest_1", (2, 3): "field_0", (3, 3): "field_2", (4, 3): "field_1", (5, 3): "ice_0",
        (0, 4): "field_2", (1, 4): "field_1", (2, 4): "field_0", (3, 4): "mountain_2", (4, 4): "ice_1", (5, 4): "ice_2",
        (0, 5): "fog", (1, 5): "field_0", (2, 5): "forest_2", (3, 5): "field_1", (4, 5): "ice_0", (5, 5): "fog",
    }
    O = {
        (2, 0): ["overlay/trees_0"], (0, 1): ["overlay/trees_1"], (3, 1): ["overlay/trees_2"],
        (0, 3): ["overlay/trees_0", "unit/montagnards_archer"], (1, 3): ["overlay/trees_1"], (2, 5): ["overlay/trees_2"],
        (1, 0): ["resource/crop"], (0, 0): ["resource/fruit"], (4, 0): ["resource/metal"], (3, 0): ["improvement/mine"],
        (5, 0): ["resource/fish"], (1, 1): ["improvement/farm"], (0, 4): ["improvement/temple"],
        (2, 2): ["city/walls_back", "city/montagnards_l4", "city/montagnards_capital", "city/walls_front"],
        (2, 3): ["overlay/road", "unit/montagnards_swordsman"], (2, 4): ["overlay/road", "unit/montagnards_rider"],
        (4, 3): ["city/village"], (3, 2): ["unit/montagnards_warrior"], (3, 3): ["unit/batisseurs_defender"],
        (3, 4): ["unit/batisseurs_catapult"], (4, 2): ["unit/batisseurs_boat", "unit/batisseurs_warrior"],
        (1, 4): ["overlay/ruin"], (4, 1): ["improvement/port"], (5, 3): ["unit/givrins_capucin"],
        (3, 5): ["city/batisseurs_l2"], (1, 2): ["unit/batisseurs_giant"],
    }
    n = 6
    tw, th = da.TILE_W, da.TILE_W // 2
    W = n * tw + da.CANVAS_W
    H = n * th + da.CANVAS_H
    ox, oy = W // 2, da.ANCHOR_Y - th // 2
    canvas = background(H, W)
    cache = {}

    def spr(p):
        if p not in cache:
            cache[p] = load_rgba(os.path.join(SPRITES_DIR, p + ".png"))
        return cache[p]

    for s in range(2 * n - 1):
        for x in range(n):
            y = s - x
            if not 0 <= y < n:
                continue
            sx = (x - y) * tw // 2 + ox
            sy = (x + y) * th // 2 + oy
            for p in ["terrain/" + T[(x, y)]] + O.get((x, y), []):
                over(canvas, spr(p), sx - da.ANCHOR_X, sy - da.ANCHOR_Y)
    save_rgba(canvas[::2, ::2], os.path.join(OUT_DIR, "apercu.png"))
    print("[apercu] tools/blender/out/apercu.png")


def write_manifest(paths):
    lines = [
        "// Fichier généré par tools/blender/render_sprites.py : ne pas modifier à la main.",
        "",
        "/** Géométrie commune à tous les sprites (pixels de l'image source). */",
        "export const SPRITE_META = {",
        f"  width: {da.CANVAS_W},",
        f"  height: {da.CANVAS_H},",
        f"  anchorX: {da.ANCHOR_X},",
        f"  anchorY: {da.ANCHOR_Y},",
        f"  tileWidth: {da.TILE_W},",
        f"  terrainVariants: {TERRAIN_VARIANTS},",
        "} as const;",
        "",
        "export const SPRITES: Record<string, number> = {",
    ]
    for p in sorted(paths):
        lines.append(f"  '{p}': require('../../assets/sprites/{p}.png'),")
    lines += ["};", ""]
    with open(TS_FILE, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"[manifeste] {len(paths)} sprites -> src/ui/sprites.generated.ts")


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--samples", type=int, default=da.SAMPLES)
    ap.add_argument("--no-outline", action="store_true")
    ap.add_argument("--skip-render", action="store_true")
    args = ap.parse_args(argv)

    os.makedirs(OUT_DIR, exist_ok=True)
    all_jobs = jobs()
    if not args.skip_render:
        kit.setup_scene(samples=args.samples, outline=not args.no_outline)
        filters = [f for f in args.only.split(",") if f] or [""]
        todo = [j for j in all_jobs if any(f in j[0] for f in filters)]
        t0 = time.time()
        for i, (path, build, catcher) in enumerate(todo, 1):
            kit.clear_asset()
            kit.set_catcher(catcher)
            build()
            target = os.path.join(SPRITES_DIR, path + ".png")
            os.makedirs(os.path.dirname(target), exist_ok=True)
            kit.render(target)
            print(f"[{i}/{len(todo)}] {path} ({time.time() - t0:.0f} s)")

    done = [j[0] for j in all_jobs if os.path.exists(os.path.join(SPRITES_DIR, j[0] + ".png"))]
    write_manifest(done)
    contact_sheets(done)
    if len(done) == len(all_jobs):
        preview()


if __name__ == "__main__":
    main()
