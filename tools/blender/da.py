"""Direction artistique d'Empire Cubique : palette, lumière et géométrie des sprites.

Ambiance : médiéval-fantastique sombre et pictural. Acier argenté, forêts d'automne
dorées, prairies semées de fleurs blanches et rouges, châteaux gothiques, nuit d'encre.
Toutes les couleurs sont en sRGB (hexadécimal) ; la conversion linéaire est faite dans kit.py.
"""

import math

# ---------------------------------------------------------------------------
# Géométrie des sprites (doit rester alignée avec src/ui/MapView.tsx)
# ---------------------------------------------------------------------------
# Projection dimétrique 2:1 : une case de 1 x 1 unité Blender fait TILE_W pixels de large
# et TILE_W / 2 de haut. Toutes les images partagent la même caméra et le même cadrage :
# le centre de la face supérieure de la case (origine du monde) tombe toujours sur
# le pixel (ANCHOR_X, ANCHOR_Y), mesuré depuis le coin supérieur gauche.
CANVAS_W = 320
CANVAS_H = 480
TILE_W = 256
ANCHOR_X = CANVAS_W // 2
ANCHOR_Y = 320

CAM_TILT_DEG = 60.0  # 60° depuis la verticale = élévation de 30° : ratio 2:1
CAM_YAW_DEG = 45.0
ORTHO_SCALE = math.sqrt(2) * CANVAS_W / TILE_W  # largeur visible en unités monde

# ---------------------------------------------------------------------------
# Palette
# ---------------------------------------------------------------------------
INK = "#15110d"  # traits d'encre (Freestyle)

# Tribus : teintes héraldiques désaturées, même famille de teinte que src/game/data.ts.
TRIBES = {
    "montagnards": "#a3242a",  # gueules (rouge sang)
    "sylvains": "#7a4a24",  # brun de cuir
    "nomades": "#c9a227",  # or
    "insulaires": "#2f6b3f",  # sinople
    "batisseurs": "#2a4d8f",  # azur
    "chasseurs": "#5e2a6e",  # pourpre
    "givrins": "#8fc9dc",  # givre
}
NEUTRAL = "#8a7a4a"  # chaume des villages neutres

P = {
    # Matières communes
    "steel": "#a9aeb3",
    "steel_dark": "#5b5f63",
    "gold": "#c9a227",
    "leather": "#4a3322",
    "wood": "#5a3f28",
    "wood_dark": "#3a2a1e",
    "plaster": "#b8a888",
    "stone": "#8a857c",
    "stone_dark": "#55524d",
    "slate": "#3b3f45",
    "thatch": "#8a7a4a",
    "cloth_dark": "#23201c",
    "fur_white": "#e8e6e0",
    "void": "#0b0a09",
    # Sol
    "grass": "#56762c",
    "grass_dark": "#3f5626",
    "tuft": "#3d5a1e",
    "dirt": "#4a3526",
    "dirt_light": "#6b5640",
    "bedrock": "#3b3a3a",
    "rock": "#6b675f",
    "snow": "#e6e8ea",
    "water": "#1f3d44",
    "water_side": "#16292e",
    "water_fleck": "#5f8a8b",
    "ice": "#cfe3ea",
    "ice_side": "#9fc0cc",
    "ice_crack": "#7fa3b0",
    "fog_top": "#1d2026",
    "fog_side": "#14161a",
    "fog_puff": "#3a3f47",
    # Végétation d'automne
    "leaf_gold": "#c48a1a",
    "leaf_ochre": "#a8641c",
    "leaf_rust": "#7d3a17",
    "leaf_amber": "#d4a52a",
    "pine": "#2b3a22",
    "bush": "#3f5a28",
    # Fleurs des prés
    "flower_white": "#e8e4d6",
    "flower_red": "#9e1b1b",
    "flower_yellow": "#d9b13b",
    "berry": "#9e1b1b",
    "wheat": "#c9a227",
}

# ---------------------------------------------------------------------------
# Lumière : soleil d'automne bas et chaud, contre-jour froid.
# Directions exprimées vers la source lumineuse (monde Blender, Z vers le haut).
# ---------------------------------------------------------------------------
KEY_DIR = (-0.55, -0.85, 1.15)
KEY_COLOR = "#ffd9a0"
KEY_ENERGY = 4.0
KEY_ANGLE_DEG = 8.0
RIM_DIR = (0.9, 0.6, 0.7)
RIM_COLOR = "#9fb4ff"
RIM_ENERGY = 1.8
WORLD_COLOR = "#3a4150"
WORLD_STRENGTH = 1.4

# Rendu
SAMPLES = 48
OUTLINE_PX = 1.5
UNIT_SCALE = 1.3  # agrandissement des unités pour la lisibilité à petite taille
