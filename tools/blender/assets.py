"""Modèles low-poly d'Empire Cubique.

Convention : une case occupe [-0.5, 0.5] x [-0.5, 0.5], sa face supérieure est à z = 0.
La caméra regarde depuis le coin (+X, -Y) : l'avant d'un personnage est -Y, puis le
groupe est tourné de FACING degrés pour un trois-quarts lisible.
Le « fond » de la case (loin de la caméra) correspond à +Y et -X.
"""

import math
import random

import da
import kit
from kit import box, cyl, ico, mat, stick, uvs

P = da.P
FACING = 35.0
GAP = 0.985  # légère rainure entre les cases


def _rng(name: str, variant: int = 0) -> random.Random:
    return random.Random(f"{name}:{variant}")


def _void():
    return mat(P["void"], rough=1.0, paint=0.0)


# ===========================================================================
# Blocs de terrain
# ===========================================================================
def _layers(layers, top_z=0.0):
    """Empile des tranches (couleur, épaisseur, rugosité) vers le bas depuis top_z."""
    z = top_z
    for color, thick, rough in layers:
        z -= thick
        box((GAP, GAP, thick), mat(color, rough=rough), loc=(0, 0, z))


def _scatter(rng, n, margin=0.42, avoid=None):
    pts = []
    tries = 0
    while len(pts) < n and tries < n * 30:
        tries += 1
        x, y = rng.uniform(-margin, margin), rng.uniform(-margin, margin)
        if avoid and math.hypot(x - avoid[0], y - avoid[1]) < avoid[2]:
            continue
        pts.append((x, y))
    return pts


def _flowers(rng, n):
    palette = [P["flower_white"]] * 6 + [P["flower_red"]] * 3 + [P["flower_yellow"]] * 2
    for x, y in _scatter(rng, n):
        ico(0.016, mat(rng.choice(palette), rough=0.7, paint=0.0), loc=(x, y, 0.006), subd=1)


def _tufts(rng, n, color):
    for x, y in _scatter(rng, n):
        cyl(0.018, 0.0, rng.uniform(0.03, 0.05), mat(color), loc=(x, y, 0), segs=4)


def _pebbles(rng, n, color=P["stone"], r=(0.02, 0.04)):
    for x, y in _scatter(rng, n):
        ico(rng.uniform(*r), mat(color, rough=0.9), loc=(x, y, 0.0), scale=(1, 1, 0.6), jitter=0.25, rng=rng)


def terrain_field(v: int):
    rng = _rng("field", v)
    _layers([(P["grass"], 0.07, 0.9), (P["dirt"], 0.13, 0.95), (P["bedrock"], 0.1, 0.9)])
    _tufts(rng, 10, P["tuft"])
    _flowers(rng, 26)
    _pebbles(rng, rng.randint(0, 2))


def terrain_forest(v: int):
    rng = _rng("forest", v)
    _layers([(P["grass_dark"], 0.07, 0.9), (P["dirt"], 0.13, 0.95), (P["bedrock"], 0.1, 0.9)])
    leaves = [P["leaf_gold"], P["leaf_ochre"], P["leaf_rust"], P["leaf_amber"]]
    for x, y in _scatter(rng, 26):
        box((0.03, 0.022, 0.004), mat(rng.choice(leaves), paint=0.0), loc=(x, y, 0), rot=(0, 0, rng.uniform(0, 180)))
    _tufts(rng, 6, P["tuft"])


def terrain_mountain(v: int):
    rng = _rng("mountain", v)
    _layers([(P["rock"], 0.07, 0.9), (P["stone_dark"], 0.23, 0.95)])
    rock = mat(P["rock"], rough=0.9, paint=0.22)
    snow = mat(P["snow"], rough=0.6, paint=0.08)
    # Pics au fond de la case (+Y, -X) pour laisser l'avant libre aux unités.
    spots = [(-0.2, 0.18, 0.26, 0.62), (0.14, 0.24, 0.2, 0.46), (-0.27, -0.12, 0.17, 0.36)]
    if v == 1:
        spots = [(-0.12, 0.22, 0.3, 0.7), (-0.3, -0.05, 0.16, 0.34), (0.22, 0.2, 0.15, 0.3)]
    elif v == 2:
        spots = [(-0.22, 0.1, 0.24, 0.52), (0.05, 0.28, 0.22, 0.58), (0.28, 0.12, 0.12, 0.26)]
    for x, y, r, h in spots:
        kit.rocky_cone(r, h, rock, (x, y, 0), rng)
        if h > 0.4:
            cyl(r * 0.36, 0.0, h * 0.3, snow, loc=(x, y, h * 0.71), segs=6)
    _pebbles(rng, 4, P["stone"])


def terrain_water(v: int):
    rng = _rng("water", v)
    top = -0.07
    box((GAP, GAP, 0.02), mat(P["water"], rough=0.12, paint=0.25), loc=(0, 0, top - 0.02))
    _layers([(P["water_side"], 0.21, 0.4)], top_z=top - 0.02)
    for x, y in _scatter(rng, 7, margin=0.38):
        box((rng.uniform(0.06, 0.12), 0.008, 0.002), mat(P["water_fleck"], rough=0.3, paint=0.0), loc=(x, y, top), rot=(0, 0, 45))


def terrain_ice(v: int):
    rng = _rng("ice", v)
    top = -0.02
    box((GAP, GAP, 0.04), mat(P["ice"], rough=0.25, paint=0.12), loc=(0, 0, top - 0.04))
    _layers([(P["ice_side"], 0.24, 0.3)], top_z=top - 0.04)
    crack = mat(P["ice_crack"], rough=0.5, paint=0.0)
    for x, y in _scatter(rng, 5, margin=0.32):
        box((rng.uniform(0.1, 0.22), 0.006, 0.002), crack, loc=(x, y, top), rot=(0, 0, rng.uniform(0, 180)))


def terrain_fog(v: int = 0):
    rng = _rng("fog", v)
    _layers([(P["fog_top"], 0.07, 1.0), (P["fog_side"], 0.23, 1.0)])
    puff = mat(P["fog_puff"], rough=1.0, paint=0.3)
    for x, y in _scatter(rng, 6, margin=0.3):
        ico(rng.uniform(0.1, 0.17), puff, loc=(x, y, rng.uniform(0.03, 0.09)), scale=(1, 1, 0.55), subd=2, jitter=0.15, rng=rng)


TERRAINS = {
    "field": terrain_field,
    "forest": terrain_forest,
    "mountain": terrain_mountain,
    "water": terrain_water,
    "ice": terrain_ice,
}


# ===========================================================================
# Végétation (forêt dessinée séparément : la scierie la remplace)
# ===========================================================================
def tree_autumn(x, y, s, rng):
    g = kit.group("Arbre", loc=(x, y, 0), scale=s, rot_z=rng.uniform(0, 360))
    cyl(0.028, 0.018, 0.17, mat(P["wood_dark"]), parent=g, segs=6)
    leaves = [P["leaf_gold"], P["leaf_ochre"], P["leaf_rust"], P["leaf_amber"]]
    for dx, dy, dz, r in [(0, 0, 0.24, 0.12), (0.06, 0.02, 0.2, 0.085), (-0.05, -0.03, 0.21, 0.08)]:
        ico(r, mat(rng.choice(leaves), rough=0.85, paint=0.25), loc=(dx, dy, dz), parent=g, jitter=0.18, rng=rng)


def tree_pine(x, y, s, rng):
    g = kit.group("Pin", loc=(x, y, 0), scale=s, rot_z=rng.uniform(0, 360))
    cyl(0.02, 0.016, 0.06, mat(P["wood_dark"]), parent=g, segs=5)
    m = mat(P["pine"], rough=0.9, paint=0.2)
    for z, r, h in [(0.05, 0.1, 0.16), (0.13, 0.08, 0.14), (0.21, 0.055, 0.12)]:
        cyl(r, 0.0, h, m, loc=(0, 0, z), parent=g, segs=6)


def trees(v: int):
    rng = _rng("trees", v)
    pts = _scatter(rng, 5, margin=0.33, avoid=(0.05, -0.05, 0.16))
    for i, (x, y) in enumerate(pts):
        s = rng.uniform(0.85, 1.15)
        (tree_pine if i % 3 == 2 else tree_autumn)(x, y, s, rng)


# ===========================================================================
# Ressources (placées vers le coin droit de la case, l'unité occupe le centre)
# ===========================================================================
RES_POS = (0.2, 0.17)


def res_fruit():
    rng = _rng("fruit")
    g = kit.group("Baies", loc=(*RES_POS, 0))
    for dx, dy, r in [(0, 0, 0.075), (0.06, 0.04, 0.055), (-0.05, 0.05, 0.05)]:
        ico(r, mat(P["bush"], paint=0.25), loc=(dx, dy, r * 0.7), parent=g, jitter=0.2, rng=rng)
    berry = mat(P["berry"], rough=0.4, paint=0.0)
    for _ in range(12):
        a = rng.uniform(0, 2 * math.pi)
        ico(0.013, berry, loc=(math.cos(a) * 0.07, math.sin(a) * 0.07, rng.uniform(0.03, 0.1)), parent=g)


def res_crop():
    rng = _rng("crop")
    g = kit.group("Ble", loc=(*RES_POS, 0))
    wheat = mat(P["wheat"], rough=0.8, paint=0.2)
    for x, y in [(rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1)) for _ in range(22)]:
        h = rng.uniform(0.07, 0.11)
        stick((x, y, 0), (x + rng.uniform(-0.01, 0.01), y, h), 0.004, wheat, parent=g, segs=4)
        uvs(0.01, wheat, loc=(x, y, h), scale=(1, 1, 2.0), parent=g, segs=5, rings=3)


def res_animal():
    """Loup blanc couché (clin d'œil à la planche de référence)."""
    g = kit.group("Loup", loc=(*RES_POS, 0), rot_z=-20)
    fur = mat(P["fur_white"], rough=0.95, paint=0.15)
    uvs(1.0, fur, loc=(0, 0, 0.045), scale=(0.12, 0.05, 0.045), parent=g, segs=8, rings=6)
    ico(0.042, fur, loc=(0.11, -0.015, 0.075), parent=g)
    stick((0.13, -0.02, 0.07), (0.185, -0.03, 0.06), 0.022, fur, parent=g, r_end=0.011)
    ico(0.008, _void(), loc=(0.186, -0.03, 0.062), parent=g)
    for dy in (-0.022, 0.012):
        cyl(0.012, 0.0, 0.03, fur, loc=(0.1, dy - 0.01, 0.105), parent=g, segs=4)
    stick((-0.11, 0.0, 0.04), (-0.19, 0.03, 0.015), 0.016, fur, parent=g, r_end=0.006)
    for dx in (0.07, 0.1):
        box((0.05, 0.018, 0.014), fur, loc=(dx + 0.02, -0.045, 0), parent=g)


def res_fish():
    rng = _rng("fish")
    g = kit.group("Poissons", loc=(*RES_POS, 0))
    scale = mat("#b9c4c9", rough=0.3, metal=0.6, paint=0.1)
    ripple = mat(P["water_fleck"], rough=0.3, paint=0.0)
    for dx, dy, dz, tilt in [(0, 0, 0.05, 30), (0.08, 0.06, 0.02, -25)]:
        f = kit.group("Poisson", loc=(dx, dy, dz), parent=g, rot=(0, tilt, rng.uniform(-30, 30)))
        uvs(1.0, scale, scale=(0.055, 0.02, 0.026), parent=f, segs=8, rings=5)
        kit.mesh([(-0.05, 0, 0), (-0.09, 0, 0.03), (-0.09, 0, -0.03)], [(0, 1, 2)], scale, parent=f)
        cyl(0.05, 0.05, 0.003, ripple, loc=(dx, dy, -0.07), parent=g, segs=12)


def res_metal():
    rng = _rng("metal")
    g = kit.group("Minerai", loc=(*RES_POS, 0))
    ico(0.07, mat(P["stone_dark"]), loc=(0, 0, 0.02), scale=(1.2, 1, 0.6), parent=g, jitter=0.2, rng=rng)
    ore = mat("#c8d0d6", rough=0.2, metal=1.0, paint=0.05)
    for _ in range(5):
        x, y = rng.uniform(-0.05, 0.05), rng.uniform(-0.04, 0.04)
        stick((x, y, 0.02), (x * 2.2, y * 2.2, rng.uniform(0.08, 0.13)), 0.018, ore, parent=g, segs=5, r_end=0.0)


RESOURCES = {"fruit": res_fruit, "crop": res_crop, "animal": res_animal, "fish": res_fish, "metal": res_metal}


# ===========================================================================
# Bâtiments communs
# ===========================================================================
def house(parent, x, y, w, d, h, roof_hex, rot_z=0.0, chimney=False):
    g = kit.group("Maison", loc=(x, y, 0), rot_z=rot_z, parent=parent)
    box((w, d, h), mat(P["plaster"], paint=0.2), parent=g)
    timber = mat(P["wood_dark"])
    for sx in (-1, 1):
        box((0.012, d + 0.004, h), timber, loc=(sx * (w / 2 - 0.006), 0, 0), parent=g)
    box((w + 0.004, d + 0.004, 0.012), timber, loc=(0, 0, h * 0.55), parent=g)
    box((0.03, 0.006, h * 0.5), _void(), loc=(0, -d / 2 - 0.002, 0), parent=g)
    kit.prism_roof(w, d, h * 0.75, mat(roof_hex, rough=0.8, paint=0.25), loc=(0, 0, h), parent=g)
    if chimney:
        box((0.025, 0.025, h * 0.7), mat(P["stone"]), loc=(w * 0.3, d * 0.2, h), parent=g)
    return g


def round_hut(parent, x, y, r, h, roof_hex):
    g = kit.group("Hutte", loc=(x, y, 0), parent=parent)
    cyl(r, r * 0.95, h, mat(P["plaster"], paint=0.25), parent=g, segs=8)
    cyl(r * 1.25, 0.0, h * 1.1, mat(roof_hex, rough=0.95, paint=0.3), loc=(0, 0, h), parent=g, segs=8)
    box((0.03, 0.01, h * 0.6), _void(), loc=(0, -r + 0.003, 0), parent=g)
    return g


def banner(parent, x, y, z, height, hex_color, size=(0.09, 0.06), finial=True):
    stick((x, y, z), (x, y, z + height), 0.007, mat(P["wood_dark"]), parent=parent)
    if finial:
        ico(0.014, kit.gold(), loc=(x, y, z + height + 0.008), parent=parent)
    w, h = size
    # Flamme fendue : rectangle + deux pointes.
    flag = kit.mesh(
        [(0, 0, 0), (w, 0, 0), (w * 0.8, 0, -h * 0.5), (w, 0, -h), (0, 0, -h)],
        [(0, 4, 3, 2, 1)],
        kit.cloth(hex_color),
        loc=(x + 0.006, y, z + height - 0.01),
        parent=parent,
    )
    return flag


def tower(parent, x, y, r, h, roof_hex, flag_hex=None):
    g = kit.group("Tour", loc=(x, y, 0), parent=parent)
    stone = mat(P["stone"], paint=0.25)
    cyl(r, r * 0.92, h, stone, parent=g, segs=8)
    cyl(r * 1.12, r * 1.12, 0.03, mat(P["stone_dark"]), loc=(0, 0, h), parent=g, segs=8)
    for i in range(3):
        box((0.012, 0.004, 0.035), _void(), loc=(0, -r * 0.95, h * (0.35 + i * 0.2)), parent=g)
    cyl(r * 1.25, 0.0, r * 2.4, mat(roof_hex, rough=0.75, paint=0.2), loc=(0, 0, h + 0.03), parent=g, segs=8)
    if flag_hex:
        banner(g, 0, 0, h + 0.03 + r * 2.3, 0.1, flag_hex, size=(0.07, 0.045))
    return g


def keep(parent, x, y, w, h, flag_hex):
    g = kit.group("Donjon", loc=(x, y, 0), parent=parent)
    stone = mat(P["stone"], paint=0.25)
    box((w, w, h), stone, parent=g)
    n = 4
    for i in range(n):
        t = -w / 2 + w * (i + 0.5) / n
        for px, py in [(t, -w / 2), (t, w / 2), (-w / 2, t), (w / 2, t)]:
            box((0.03, 0.03, 0.03), stone, loc=(px, py, h), parent=g)
    for i in range(2):
        box((0.014, 0.004, 0.04), _void(), loc=(-w * 0.2 + i * w * 0.4, -w / 2 - 0.002, h * 0.55), parent=g)
    box((0.05, 0.004, 0.08), _void(), loc=(0, -w / 2 - 0.002, 0), parent=g)
    # Flèche gothique centrale.
    cyl(w * 0.22, w * 0.2, 0.08, stone, loc=(0, 0, h), parent=g, segs=6)
    cyl(w * 0.24, 0.0, 0.3, mat(P["slate"], rough=0.6, paint=0.15), loc=(0, 0, h + 0.08), parent=g, segs=6)
    banner(g, 0, 0, h + 0.36, 0.12, flag_hex)
    return g


# ===========================================================================
# Villes
# ===========================================================================
CITY_L1_SCALE = 1.35  # la ville de niveau 1 restait masquée par une unité posée dessus


def city(level: int, tribe_hex: str):
    g = kit.group("Ville", scale=CITY_L1_SCALE if level == 1 else 1.0)
    roof = kit.darker(tribe_hex, 0.15)
    if level == 1:
        house(g, 0.02, 0.06, 0.22, 0.15, 0.12, roof, chimney=True)
        house(g, -0.18, -0.1, 0.12, 0.1, 0.08, roof, rot_z=90)
        for dx in (0.16, 0.2):
            cyl(0.022, 0.02, 0.045, mat(P["wood"]), loc=(dx, -0.16, 0), parent=g, segs=7)
        banner(g, 0.2, 0.1, 0, 0.22, tribe_hex)
    elif level == 2:
        house(g, -0.06, 0.12, 0.22, 0.15, 0.13, roof, chimney=True)
        house(g, 0.2, -0.04, 0.16, 0.12, 0.11, roof, rot_z=90)
        house(g, -0.2, -0.12, 0.13, 0.1, 0.09, roof)
        cyl(0.04, 0.04, 0.04, mat(P["stone"]), loc=(0.02, -0.18, 0), segs=8)
        cyl(0.03, 0.03, 0.005, _void(), loc=(0.02, -0.18, 0.04), segs=8)
        banner(g, 0.08, 0.26, 0, 0.26, tribe_hex)
    elif level == 3:
        tower(g, 0.0, 0.16, 0.075, 0.34, roof, flag_hex=tribe_hex)
        house(g, -0.22, 0.02, 0.15, 0.12, 0.12, roof, rot_z=90, chimney=True)
        house(g, 0.2, -0.04, 0.16, 0.12, 0.11, roof, rot_z=90)
        house(g, -0.08, -0.2, 0.16, 0.11, 0.1, roof)
        house(g, 0.14, -0.24, 0.1, 0.09, 0.08, roof)
    else:
        keep(g, -0.02, 0.06, 0.24, 0.26, tribe_hex)
        tower(g, -0.2, 0.22, 0.06, 0.34, roof)
        tower(g, 0.17, 0.2, 0.055, 0.3, roof)
        tower(g, -0.22, -0.1, 0.05, 0.26, roof)
        house(g, 0.2, -0.12, 0.14, 0.11, 0.1, roof, rot_z=90)
        house(g, -0.02, -0.25, 0.15, 0.1, 0.09, roof)
    return g


def village():
    g = kit.group("Village")
    round_hut(g, -0.06, 0.1, 0.09, 0.08, P["thatch"])
    round_hut(g, 0.16, -0.06, 0.07, 0.07, P["thatch"])
    wood = mat(P["wood"])
    for i in range(7):
        a = math.radians(200 + i * 18)
        stick((0.33 * math.cos(a), 0.33 * math.sin(a), 0), (0.33 * math.cos(a), 0.33 * math.sin(a), 0.06), 0.008, wood, segs=4)
    for i in range(3):
        a = math.radians(i * 120)
        stick((-0.12 + 0.03 * math.cos(a), -0.14 + 0.03 * math.sin(a), 0), (-0.12, -0.14, 0.04), 0.006, wood, segs=4)
    ico(0.02, mat("#ff8c2a", rough=1.0, paint=0.0, emit=6.0), loc=(-0.12, -0.14, 0.02))


def capital(tribe_hex: str):
    g = kit.group("Capitale")
    stick((-0.3, 0.3, 0), (-0.3, 0.3, 0.62), 0.01, mat(P["wood_dark"]), parent=g)
    cyl(0.03, 0.0, 0.05, kit.gold(), loc=(-0.3, 0.3, 0.62), parent=g, segs=6)
    kit.mesh(
        [(0, 0, 0), (0.17, 0, 0), (0.13, 0, -0.07), (0.17, 0, -0.14), (0, 0, -0.14)],
        [(0, 4, 3, 2, 1)],
        kit.cloth(tribe_hex),
        loc=(-0.29, 0.3, 0.6),
        parent=g,
    )
    box((0.02, 0.004, 0.06), kit.gold(), loc=(-0.23, 0.297, 0.49), parent=g)
    box((0.06, 0.004, 0.02), kit.gold(), loc=(-0.23, 0.297, 0.51), parent=g)


def _wall(parent, a, b, stone, gate=False):
    (x0, y0), (x1, y1) = a, b
    length = math.hypot(x1 - x0, y1 - y0)
    ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
    seg = kit.group("Muraille", loc=((x0 + x1) / 2, (y0 + y1) / 2, 0), rot_z=ang, parent=parent)
    parts = [(-length / 2, length / 2)]
    if gate:
        parts = [(-length / 2, -0.07), (0.07, length / 2)]
    for s0, s1 in parts:
        box((s1 - s0, 0.05, 0.12), stone, loc=((s0 + s1) / 2, 0, 0), parent=seg)
        n = max(1, int((s1 - s0) / 0.07))
        for i in range(n):
            box((0.03, 0.05, 0.03), stone, loc=(s0 + (i + 0.5) * (s1 - s0) / n, 0, 0.12), parent=seg)
    if gate:
        box((0.14, 0.055, 0.04), stone, loc=(0, 0, 0.1), parent=seg)


def walls(part: str):
    """part = 'back' (derrière la ville) ou 'front' (devant)."""
    stone = mat(P["stone"], paint=0.25)
    e = 0.43
    g = kit.group("Remparts")
    roof = mat(P["slate"], rough=0.6)

    def corner(x, y):
        cyl(0.055, 0.05, 0.17, stone, loc=(x, y, 0), parent=g, segs=8)
        cyl(0.065, 0.0, 0.09, roof, loc=(x, y, 0.17), parent=g, segs=8)

    if part == "back":
        _wall(g, (-e, e), (e, e), stone)
        _wall(g, (-e, -e), (-e, e), stone)
        corner(-e, e)
    else:
        _wall(g, (-e, -e), (e, -e), stone, gate=True)
        _wall(g, (e, -e), (e, e), stone)
        corner(e, -e)
        corner(e, e)
        corner(-e, -e)


# ===========================================================================
# Aménagements
# ===========================================================================
def imp_farm():
    rng = _rng("farm")
    g = kit.group("Ferme")
    soil = mat(P["dirt_light"], paint=0.25)
    wheat = mat(P["wheat"], rough=0.8, paint=0.2)
    for i in range(5):
        y = -0.3 + i * 0.1
        box((0.5, 0.05, 0.02), soil, loc=(0.08, y, 0), parent=g)
        for j in range(8):
            x = -0.14 + j * 0.065 + rng.uniform(-0.01, 0.01)
            stick((x, y, 0.02), (x, y, 0.02 + rng.uniform(0.04, 0.07)), 0.005, wheat, parent=g, segs=4)
    house(g, -0.24, 0.24, 0.16, 0.12, 0.11, "#6b3a2a", rot_z=90)


def imp_lumber():
    rng = _rng("lumber")
    g = kit.group("Scierie")
    house(g, -0.16, 0.16, 0.2, 0.14, 0.1, P["wood_dark"])
    log = mat(P["wood"], paint=0.25)
    for i, (dz, dy) in enumerate([(0.025, -0.05), (0.025, 0.0), (0.025, 0.05), (0.068, -0.025), (0.068, 0.025)]):
        stick((0.05, dy - 0.12, dz), (0.27, dy - 0.12, dz), 0.024, log, parent=g, segs=7)
    for x, y in [(0.2, 0.2), (-0.25, -0.18), (0.0, 0.28)]:
        cyl(0.035, 0.032, 0.04 + rng.uniform(0, 0.02), log, loc=(x, y, 0), parent=g, segs=7)
        cyl(0.028, 0.028, 0.002, mat("#b08a5a", paint=0.0), loc=(x, y, 0.05), parent=g, segs=7)


def imp_mine():
    rng = _rng("mine")
    g = kit.group("Mine")
    wood = mat(P["wood"])
    box((0.16, 0.1, 0.14), _void(), loc=(0.02, 0.04, 0), parent=g)
    for dx in (-0.07, 0.11):
        box((0.025, 0.025, 0.16), wood, loc=(dx, -0.02, 0), parent=g)
    box((0.22, 0.03, 0.025), wood, loc=(0.02, -0.02, 0.16), parent=g)
    cart = kit.group("Chariot", loc=(0.2, -0.2, 0), rot_z=20, parent=g)
    box((0.1, 0.07, 0.05), mat(P["wood_dark"]), loc=(0, 0, 0.025), parent=cart)
    for sx in (-0.035, 0.035):
        for sy in (-0.04, 0.04):
            cyl(0.02, 0.02, 0.008, mat(P["steel_dark"]), loc=(sx, sy, 0.02), rot=(90, 0, 0), parent=cart, segs=8)
    ore = mat("#c8d0d6", rough=0.25, metal=1.0, paint=0.05)
    for _ in range(4):
        ico(0.018, ore, loc=(rng.uniform(-0.03, 0.03), rng.uniform(-0.02, 0.02), 0.08), parent=cart, jitter=0.25, rng=rng)


def imp_port():
    g = kit.group("Port")
    plank = mat(P["wood"], paint=0.25)
    for i in range(6):
        box((0.06, 0.14, 0.015), plank, loc=(0.06 + i * 0.065, -0.02, 0.0), parent=g)
    for x in (0.08, 0.38):
        for y in (-0.08, 0.04):
            cyl(0.012, 0.012, 0.12, mat(P["wood_dark"]), loc=(x, y, -0.1), parent=g, segs=6)
    for dx in (0.12, 0.17):
        box((0.04, 0.04, 0.04), mat(P["wood"]), loc=(dx, 0.0, 0.015), parent=g)
    boat_hull(g, (-0.15, 0.15, -0.07), 0.55, rot_z=60)


def imp_temple():
    g = kit.group("Temple")
    stone = mat(P["stone"], paint=0.22)
    slate = mat(P["slate"], rough=0.6)
    nave = kit.group("Nef", loc=(0.02, 0.06, 0), rot_z=0, parent=g)
    box((0.3, 0.15, 0.15), stone, parent=nave)
    kit.prism_roof(0.3, 0.15, 0.1, slate, loc=(0, 0, 0.15), parent=nave)
    for i in range(3):
        box((0.018, 0.004, 0.06), mat("#c9a227", rough=0.5, paint=0.0, emit=1.5), loc=(-0.09 + i * 0.09, -0.077, 0.05), parent=nave)
    box((0.11, 0.11, 0.3), stone, loc=(0.2, 0.06, 0), parent=g)
    box((0.04, 0.004, 0.08), _void(), loc=(0.2, 0.004, 0), parent=g)
    cyl(0.085, 0.0, 0.24, slate, loc=(0.2, 0.06, 0.3), parent=g, segs=4)
    stick((0.2, 0.06, 0.54), (0.2, 0.06, 0.6), 0.005, kit.gold(), parent=g)
    box((0.035, 0.006, 0.006), kit.gold(), loc=(0.2, 0.06, 0.58), parent=g)


def imp_market():
    g = kit.group("Marche")
    stripes = ["#8e1c1c", "#d8c9a3", "#2a4d8f"]
    for i, (x, y, rz) in enumerate([(-0.18, 0.1, 0), (0.12, 0.18, 0), (0.05, -0.15, 90)]):
        s = kit.group("Etal", loc=(x, y, 0), rot_z=rz, parent=g)
        for px in (-0.07, 0.07):
            for py in (-0.05, 0.05):
                stick((px, py, 0), (px, py, 0.13), 0.006, mat(P["wood_dark"]), parent=s, segs=4)
        box((0.16, 0.12, 0.01), kit.cloth(stripes[i % 3]), loc=(0, 0, 0.13), rot=(8, 0, 0), parent=s)
        box((0.15, 0.05, 0.05), mat(P["wood"]), loc=(0, -0.04, 0), parent=s)
        for j in range(3):
            ico(0.012, mat([P["berry"], P["wheat"], "#6b8e23"][j], paint=0.0), loc=(-0.04 + j * 0.04, -0.04, 0.06), parent=s)
    for x, y in [(-0.25, -0.2), (0.27, -0.02)]:
        cyl(0.025, 0.022, 0.05, mat(P["wood"]), loc=(x, y, 0), parent=g, segs=7)


def road():
    rng = _rng("road")
    g = kit.group("Route")
    dirt = mat(P["dirt_light"], paint=0.3)
    box((GAP, 0.16, 0.012), dirt, loc=(0, 0, 0), parent=g)
    box((0.16, GAP, 0.012), dirt, loc=(0, 0, 0), parent=g)
    cob = mat(P["stone"], rough=0.9, paint=0.2)
    for _ in range(26):
        if rng.random() < 0.5:
            x, y = rng.uniform(-0.46, 0.46), rng.uniform(-0.06, 0.06)
        else:
            x, y = rng.uniform(-0.06, 0.06), rng.uniform(-0.46, 0.46)
        box((0.025, 0.02, 0.006), cob, loc=(x, y, 0.012), rot=(0, 0, rng.uniform(0, 90)), parent=g)


def ruin():
    rng = _rng("ruin")
    g = kit.group("Ruines")
    stone = mat("#9a948a", rough=0.95, paint=0.28)
    moss = mat("#4b5a2a", rough=1.0, paint=0.3)
    for x, y, h in [(-0.16, 0.1, 0.28), (0.02, 0.18, 0.18), (0.18, 0.06, 0.1)]:
        cyl(0.04, 0.038, h, stone, loc=(x, y, 0), parent=g, segs=8)
        cyl(0.05, 0.05, 0.02, stone, loc=(x, y, 0), parent=g, segs=8)
        ico(0.03, moss, loc=(x + 0.02, y - 0.02, h * 0.4), scale=(1, 1, 0.5), parent=g, jitter=0.3, rng=rng)
    box((0.22, 0.05, 0.04), stone, loc=(-0.07, 0.14, 0.28), rot=(0, -8, 30), parent=g)
    stick((-0.05, -0.2, 0.035), (0.2, -0.14, 0.035), 0.035, stone, parent=g, segs=8)
    for _ in range(5):
        ico(rng.uniform(0.02, 0.035), stone, loc=(rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.05), 0.01), parent=g, jitter=0.3, rng=rng)


IMPROVEMENTS = {
    "farm": imp_farm,
    "lumber": imp_lumber,
    "mine": imp_mine,
    "port": imp_port,
    "temple": imp_temple,
    "market": imp_market,
}


# ===========================================================================
# Unités
# ===========================================================================
def humanoid(parent, tribe_hex, helm="great", tabard=True, cape=False, plume=False):
    """Chevalier en armure, ~0,43 de haut, avant vers -Y. Mains à (±0.11, -0.02, 0.15)."""
    st = kit.steel()
    sd = kit.steel_dark()
    cl = kit.cloth(tribe_hex)
    for sx in (-1, 1):
        box((0.05, 0.06, 0.15), st, loc=(sx * 0.035, 0, 0), parent=parent)
    if tabard:
        box((0.15, 0.165, 0.2), cl, loc=(0, 0, 0.1), parent=parent)
    else:
        box((0.15, 0.16, 0.08), mat(P["leather"]), loc=(0, 0, 0.1), parent=parent)
    cyl(0.07, 0.085, 0.15, st, loc=(0, 0, 0.15), parent=parent, segs=8)
    box((0.16, 0.17, 0.022), mat(P["leather"]), loc=(0, 0, 0.15), parent=parent)
    ico(0.008, kit.gold(), loc=(0, -0.086, 0.16), parent=parent)
    for sx in (-1, 1):
        ico(0.045, st, loc=(sx * 0.09, 0, 0.28), scale=(1, 1, 0.8), parent=parent)
        stick((sx * 0.1, 0, 0.28), (sx * 0.11, -0.02, 0.15), 0.024, st, parent=parent, r_end=0.02)
        ico(0.022, sd, loc=(sx * 0.11, -0.02, 0.145), parent=parent)
    cyl(0.05, 0.045, 0.03, sd, loc=(0, 0, 0.3), parent=parent, segs=8)
    if helm == "great":
        cyl(0.055, 0.05, 0.085, st, loc=(0, 0, 0.32), parent=parent, segs=8)
        cyl(0.05, 0.02, 0.022, st, loc=(0, 0, 0.405), parent=parent, segs=8)
        box((0.07, 0.008, 0.009), _void(), loc=(0, -0.052, 0.365), parent=parent)
        box((0.008, 0.006, 0.03), _void(), loc=(0, -0.053, 0.33), parent=parent)
    elif helm == "kettle":
        box((0.05, 0.02, 0.04), _void(), loc=(0, -0.04, 0.33), parent=parent)
        ico(0.05, st, loc=(0, 0, 0.36), scale=(1, 1, 0.85), parent=parent)
        cyl(0.085, 0.075, 0.012, st, loc=(0, 0, 0.35), parent=parent, segs=10)
    elif helm == "hood":
        hood = kit.cloth(kit.darker(tribe_hex, 0.25))
        ico(0.058, hood, loc=(0, 0.004, 0.36), parent=parent)
        cyl(0.045, 0.0, 0.07, hood, loc=(0, 0.02, 0.39), rot=(-25, 0, 0), parent=parent, segs=6)
        box((0.05, 0.02, 0.045), _void(), loc=(0, -0.045, 0.335), parent=parent)
    if plume:
        stick((0, 0.01, 0.42), (0, 0.1, 0.49), 0.018, cl, parent=parent, r_end=0.006)
    if cape:
        box((0.17, 0.02, 0.25), cl, loc=(0, 0.095, 0.06), rot=(-6, 0, 0), parent=parent)


def sword(parent, hand, length=0.2, angle=(0, 20, 0), great=False):
    g = kit.group("Epee", loc=hand, rot=angle, parent=parent)
    st = kit.steel()
    w = 0.026 if great else 0.018
    box((w, 0.007, length), st, loc=(0, 0, 0.02), parent=g)
    box((w * 4, 0.014, 0.012), st, loc=(0, 0, 0.02), parent=g)
    cyl(0.009, 0.009, 0.05 if great else 0.035, mat(P["leather"]), loc=(0, 0, -0.03 if great else -0.015), parent=g, segs=5)
    ico(0.013, kit.gold(), loc=(0, 0, -0.035 if great else -0.02), parent=g)


def round_shield(parent, hand, tribe_hex):
    g = kit.group("Bouclier", loc=hand, parent=parent)
    cyl(0.085, 0.085, 0.016, kit.cloth(tribe_hex), loc=(0, -0.02, 0.02), rot=(90, 0, 0), parent=g, segs=10)
    cyl(0.09, 0.09, 0.01, mat(P["wood_dark"]), loc=(0, -0.012, 0.02), rot=(90, 0, 0), parent=g, segs=10)
    ico(0.022, kit.steel(), loc=(0, -0.038, 0.02), parent=g)


def tower_shield(parent, hand, tribe_hex):
    g = kit.group("Pavois", loc=hand, parent=parent)
    box((0.15, 0.02, 0.27), kit.steel(), loc=(0, -0.03, -0.12), parent=g)
    box((0.13, 0.02, 0.25), kit.cloth(tribe_hex), loc=(0, -0.038, -0.11), parent=g)
    box((0.022, 0.006, 0.15), kit.gold(), loc=(0, -0.05, -0.07), parent=g)
    box((0.08, 0.006, 0.022), kit.gold(), loc=(0, -0.05, 0.02), parent=g)


def spear(parent, hand, height=0.55, lean=(0, 0, 0)):
    x, y, z = hand
    top = (x + lean[0], y + lean[1], z + height - 0.15)
    stick((x, y, z - 0.15), top, 0.009, mat(P["wood"]), parent=parent, segs=5)
    stick(top, (top[0] + lean[0] * 0.15, top[1] + lean[1] * 0.15, top[2] + 0.07), 0.018, kit.steel(), parent=parent, segs=4, r_end=0.0)


def bow(parent, hand):
    g = kit.group("Arc", loc=hand, parent=parent)
    wood = mat(P["wood_dark"])
    pts = []
    for i in range(7):
        a = math.radians(-65 + i * 130 / 6)
        pts.append((0.0, -math.cos(a) * 0.05 - 0.02, math.sin(a) * 0.17))
    for a, b in zip(pts, pts[1:]):
        stick(a, b, 0.008, wood, parent=g, segs=4)
    stick(pts[0], pts[-1], 0.002, mat("#d8d0bc", paint=0.0), parent=g, segs=3)


def quiver(parent):
    g = kit.group("Carquois", loc=(0.05, 0.085, 0.14), rot=(-15, 20, 0), parent=parent)
    cyl(0.026, 0.026, 0.15, mat(P["leather"]), parent=g, segs=7)
    for dx in (-0.01, 0.0, 0.012):
        stick((dx, 0, 0.15), (dx, 0, 0.19), 0.003, mat(P["wood"]), parent=g, segs=3)
        box((0.012, 0.003, 0.02), mat(P["flower_white"], paint=0.0), loc=(dx, 0, 0.17), parent=g)


def unit_root(scale=1.0):
    return kit.group("Unite", rot_z=FACING, scale=scale * da.UNIT_SCALE)


def unit_warrior(tribe_hex):
    g = unit_root()
    humanoid(g, tribe_hex, helm="kettle")
    sword(g, (0.12, -0.03, 0.15), length=0.17, angle=(-25, 15, 0))
    round_shield(g, (-0.13, -0.02, 0.15), tribe_hex)


def unit_archer(tribe_hex):
    g = unit_root()
    humanoid(g, tribe_hex, helm="hood", tabard=False, cape=True)
    bow(g, (-0.13, -0.03, 0.2))
    quiver(g)


def unit_defender(tribe_hex):
    g = unit_root()
    humanoid(g, tribe_hex, helm="great")
    tower_shield(g, (-0.12, -0.05, 0.2), tribe_hex)
    spear(g, (0.12, -0.02, 0.15), height=0.5)


def horse(parent, tribe_hex):
    coat = mat("#3b2a20", rough=0.8, paint=0.2)
    uvs(1.0, coat, loc=(0, 0, 0.23), scale=(0.2, 0.08, 0.085), parent=parent, segs=10, rings=6)
    for sx in (-0.12, 0.12):
        for sy in (-0.04, 0.04):
            cyl(0.018, 0.014, 0.18, coat, loc=(sx, sy, 0), parent=parent, segs=5)
            box((0.03, 0.025, 0.02), mat(P["void"]), loc=(sx, sy, 0), parent=parent)
    stick((0.14, 0, 0.26), (0.22, 0, 0.37), 0.04, coat, parent=parent, r_end=0.03)
    g = kit.group("Tete", loc=(0.25, 0, 0.36), rot=(0, 35, 0), parent=parent)
    box((0.1, 0.045, 0.05), coat, loc=(0.03, 0, -0.025), parent=g)
    for dy in (-0.015, 0.015):
        cyl(0.01, 0.0, 0.03, coat, loc=(-0.01, dy, 0.02), parent=g, segs=4)
    stick((-0.19, 0, 0.26), (-0.25, 0, 0.12), 0.016, mat(P["void"]), parent=parent, r_end=0.006)
    # Caparaçon aux couleurs de la tribu.
    box((0.3, 0.18, 0.1), kit.cloth(tribe_hex), loc=(-0.01, 0, 0.17), parent=parent)
    box((0.31, 0.185, 0.012), kit.gold(), loc=(-0.01, 0, 0.17), parent=parent)


def unit_rider(tribe_hex):
    g = unit_root(scale=0.95)
    h = kit.group("Cheval", rot_z=-FACING + 10, parent=g)
    horse(h, tribe_hex)
    r = kit.group("Cavalier", loc=(-0.01, 0, 0.2), scale=0.8, parent=g)
    humanoid(r, tribe_hex, helm="great", plume=True)
    spear(r, (0.12, -0.03, 0.2), height=0.55, lean=(0.06, -0.05, 0))


def unit_swordsman(tribe_hex):
    g = unit_root()
    humanoid(g, tribe_hex, helm="great", cape=True, plume=True)
    sword(g, (0.06, -0.09, 0.15), length=0.3, angle=(-15, 25, 0), great=True)


def unit_catapult(tribe_hex):
    g = unit_root()
    wood = mat(P["wood"], paint=0.25)
    dark = mat(P["wood_dark"])
    for sy in (-0.08, 0.08):
        box((0.38, 0.03, 0.03), wood, loc=(0, sy, 0.05), parent=g)
    for sx in (-0.15, 0.15):
        box((0.03, 0.19, 0.03), wood, loc=(sx, 0, 0.05), parent=g)
        for sy in (-0.105, 0.105):
            cyl(0.05, 0.05, 0.02, dark, loc=(sx, sy, 0.05), rot=(90, 0, 0), parent=g, segs=10)
    for sy in (-0.06, 0.06):
        stick((0.02, sy, 0.08), (0.0, sy, 0.26), 0.014, wood, parent=g, segs=5)
    stick((0.0, -0.07, 0.24), (0.0, 0.07, 0.24), 0.012, dark, parent=g, segs=6)
    stick((0.1, 0, 0.16), (-0.22, 0, 0.36), 0.016, wood, parent=g, segs=5)
    box((0.07, 0.06, 0.03), dark, loc=(-0.22, 0, 0.35), parent=g)
    ico(0.03, mat(P["stone"]), loc=(-0.22, 0, 0.4), parent=g)
    box((0.08, 0.08, 0.07), mat(P["stone_dark"]), loc=(0.1, 0, 0.08), parent=g)
    banner(g, 0.17, 0.08, 0.06, 0.3, tribe_hex)


def unit_giant(tribe_hex):
    g = unit_root(scale=1.6)
    humanoid(g, tribe_hex, helm="great", cape=True)
    for dy in (-0.012, 0.012):
        stick((0, dy, 0.39), (0.0, dy * 4, 0.46), 0.012, mat(P["fur_white"], paint=0.1), parent=g, r_end=0.0)
    stick((0.12, -0.03, 0.12), (0.17, -0.06, 0.4), 0.018, mat(P["wood"]), parent=g, r_end=0.03)
    ico(0.05, mat(P["wood_dark"]), loc=(0.175, -0.065, 0.42), parent=g, jitter=0.2, rng=_rng("massue"))


def unit_capucin(tribe_hex):
    g = unit_root(scale=0.95)
    dark = kit.cloth(P["cloth_dark"])
    cyl(0.1, 0.05, 0.3, dark, parent=g, segs=8)
    box((0.13, 0.15, 0.025), kit.cloth(tribe_hex), loc=(0, 0, 0.14), rot=(0, 12, 0), parent=g)
    ico(0.058, dark, loc=(0, 0.004, 0.34), parent=g)
    cyl(0.045, 0.0, 0.08, dark, loc=(0, 0.02, 0.37), rot=(-30, 0, 0), parent=g, segs=6)
    box((0.05, 0.02, 0.045), _void(), loc=(0, -0.045, 0.315), parent=g)
    for sx in (-1, 1):
        ico(0.012, mat("#e8c47a", rough=1, paint=0.0, emit=2.0), loc=(sx * 0.015, -0.056, 0.335), parent=g, subd=1)
    stick((0.08, -0.05, 0.14), (0.12, -0.09, 0.22), 0.006, kit.steel(), parent=g, segs=4, r_end=0.0)


UNITS = {
    "warrior": unit_warrior,
    "archer": unit_archer,
    "defender": unit_defender,
    "rider": unit_rider,
    "swordsman": unit_swordsman,
    "catapult": unit_catapult,
    "giant": unit_giant,
    "capucin": unit_capucin,
}


def boat_hull(parent, loc, length=1.0, rot_z=0.0):
    g = kit.group("Coque", loc=loc, rot_z=rot_z, scale=length, parent=parent)
    verts = [
        (-0.26, -0.1, 0.02), (0.2, -0.1, 0.02), (0.2, 0.1, 0.02), (-0.26, 0.1, 0.02), (0.34, 0, 0.05),
        (-0.22, -0.04, -0.09), (0.16, -0.04, -0.09), (0.16, 0.04, -0.09), (-0.22, 0.04, -0.09), (0.28, 0, -0.06),
    ]
    faces = [
        (0, 1, 4, 2, 3), (0, 5, 6, 1), (3, 2, 7, 8), (0, 3, 8, 5), (5, 8, 7, 6),
        (1, 6, 9, 4), (2, 4, 9, 7), (6, 7, 9),
    ]
    kit.mesh(verts, faces, mat(P["wood_dark"], paint=0.25), parent=g)
    box((0.5, 0.012, 0.02), mat(P["wood"]), loc=(0.0, -0.1, 0.01), parent=g)
    box((0.5, 0.012, 0.02), mat(P["wood"]), loc=(0.0, 0.1, 0.01), parent=g)
    return g


def boat(tribe_hex):
    g = kit.group("Bateau", rot_z=FACING + 10)
    boat_hull(g, (0, 0, -0.02), 1.0)
    stick((-0.17, 0, 0.0), (-0.17, 0, 0.5), 0.01, mat(P["wood"]), parent=g)
    box((0.012, 0.22, 0.22), kit.cloth(tribe_hex), loc=(-0.17, 0, 0.24), parent=g)
    banner(g, -0.17, 0, 0.5, 0.0, tribe_hex, size=(0.07, 0.04), finial=False)
