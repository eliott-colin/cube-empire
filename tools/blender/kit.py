"""Boîte à outils Blender : scène, caméra, lumières, matériaux et primitives low-poly.

Toutes les primitives sont construites avec bmesh (aucun opérateur bpy.ops), ce qui
garantit un fonctionnement identique en mode --background.
"""

import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

import da

ASSET_COLLECTION = "Asset"
NOLINE_COLLECTION = "SansTrait"


# ---------------------------------------------------------------------------
# Couleurs
# ---------------------------------------------------------------------------
def _srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(hex_color: str):
    h = hex_color.lstrip("#")
    return tuple(_srgb_to_linear(int(h[i : i + 2], 16) / 255) for i in (0, 2, 4))


def rgba(hex_color: str):
    return (*rgb(hex_color), 1.0)


def mix_hex(a: str, b: str, t: float) -> str:
    """Mélange deux couleurs sRGB (t = 0 : a, t = 1 : b)."""
    ca = [int(a.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4)]
    cb = [int(b.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4)]
    return "#" + "".join(f"{round(x + (y - x) * t):02x}" for x, y in zip(ca, cb))


def darker(c: str, t: float = 0.35) -> str:
    return mix_hex(c, "#000000", t)


def lighter(c: str, t: float = 0.25) -> str:
    return mix_hex(c, "#ffffff", t)


# ---------------------------------------------------------------------------
# Matériaux : Principled BSDF + variation de valeur par bruit (effet « coup de pinceau »)
# ---------------------------------------------------------------------------
_MATS: dict = {}


def mat(hex_color: str, rough: float = 0.85, metal: float = 0.0, paint: float = 0.18, emit: float = 0.0):
    key = (hex_color, round(rough, 3), round(metal, 3), round(paint, 3), round(emit, 3))
    if key in _MATS and _MATS[key].name in bpy.data.materials:
        return _MATS[key]
    m = bpy.data.materials.new(f"M_{hex_color.lstrip('#')}_{len(_MATS)}")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit > 0:
        bsdf.inputs["Emission Color"].default_value = rgba(hex_color)
        bsdf.inputs["Emission Strength"].default_value = emit
    if paint > 0:
        # Bruit -> valeur (0.5 ± paint) -> modulation de la luminosité de la couleur de base.
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 38.0
        noise.inputs["Detail"].default_value = 3.0
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY_ADD"
        mul.inputs[1].default_value = paint * 2
        mul.inputs[2].default_value = 1.0 - paint
        hsv = nt.nodes.new("ShaderNodeHueSaturation")
        hsv.inputs["Color"].default_value = rgba(hex_color)
        nt.links.new(noise.outputs["Fac"], mul.inputs[0])
        nt.links.new(mul.outputs[0], hsv.inputs["Value"])
        nt.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = rgba(hex_color)
    _MATS[key] = m
    return m


def steel():
    return mat(da.P["steel"], rough=0.32, metal=0.9, paint=0.12)


def steel_dark():
    return mat(da.P["steel_dark"], rough=0.55, metal=0.75, paint=0.15)


def gold():
    return mat(da.P["gold"], rough=0.3, metal=1.0, paint=0.08)


def cloth(hex_color: str):
    return mat(hex_color, rough=0.9, paint=0.22)


# ---------------------------------------------------------------------------
# Scène
# ---------------------------------------------------------------------------
def _collection(name: str):
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


def setup_scene(samples: int = da.SAMPLES, outline: bool = True):
    """Réinitialise la scène et installe caméra, lumières, monde et réglages de rendu."""
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    scene = bpy.context.scene

    # Moteur : Cycles (GPU Metal si disponible), ombres portées via un « shadow catcher ».
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = "GPU"
    except Exception as exc:  # noqa: BLE001 - repli CPU silencieux
        print(f"[kit] GPU indisponible, rendu CPU ({exc})")
        scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4

    scene.render.resolution_x = da.CANVAS_W
    scene.render.resolution_y = da.CANVAS_H
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 90
    for vt in ("AgX", "Filmic", "Standard"):
        try:
            scene.view_settings.view_transform = vt
            break
        except TypeError:
            continue

    # Monde : lumière ambiante froide et sourde (le fond reste transparent).
    world = bpy.data.worlds.get("Monde") or bpy.data.worlds.new("Monde")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = rgba(da.WORLD_COLOR)
    bg.inputs["Strength"].default_value = da.WORLD_STRENGTH
    scene.world = world

    _collection(ASSET_COLLECTION)
    noline = _collection(NOLINE_COLLECTION)

    # Caméra orthographique dimétrique 2:1.
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.type = "ORTHO"
    cam_data.sensor_fit = "HORIZONTAL"
    cam_data.ortho_scale = da.ORTHO_SCALE
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    rot = Euler((math.radians(da.CAM_TILT_DEG), 0, math.radians(da.CAM_YAW_DEG)))
    cam.rotation_euler = rot
    rm = rot.to_matrix()
    forward = rm @ Vector((0, 0, -1))
    up = rm @ Vector((0, 1, 0))
    # L'origine du monde doit tomber ANCHOR_Y pixels sous le haut de l'image :
    # on vise un point situé « au-dessus » de l'origine dans le plan de l'image.
    px_per_unit = da.CANVAS_W / da.ORTHO_SCALE
    offset_px = da.ANCHOR_Y - da.CANVAS_H / 2
    target = up * (offset_px / px_per_unit)
    cam.location = target - forward * 30
    scene.camera = cam

    # Lumières.
    def sun(name, direction, color, energy, angle_deg):
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.color = rgb(color)
        ld.angle = math.radians(angle_deg)
        ob = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(ob)
        d = Vector(direction).normalized()
        ob.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        return ob

    sun("Soleil", da.KEY_DIR, da.KEY_COLOR, da.KEY_ENERGY, da.KEY_ANGLE_DEG)
    rim = sun("ContreJour", da.RIM_DIR, da.RIM_COLOR, da.RIM_ENERGY, 20)
    rim.data.use_shadow = False

    # Plan récepteur d'ombres (une case), exclu des traits d'encre.
    me = bpy.data.meshes.new("Catcher")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bm.to_mesh(me)
    bm.free()
    catcher = bpy.data.objects.new("Catcher", me)
    catcher.is_shadow_catcher = True
    noline.objects.link(catcher)

    # Traits d'encre (Freestyle) : silhouettes et contours uniquement.
    scene.render.use_freestyle = outline
    if outline:
        scene.render.line_thickness_mode = "ABSOLUTE"
        scene.render.line_thickness = da.OUTLINE_PX
        vl = scene.view_layers[0]
        vl.use_freestyle = True
        fs = vl.freestyle_settings
        ls = fs.linesets[0] if fs.linesets else fs.linesets.new("Encre")
        ls.select_by_visibility = True
        ls.select_by_edge_types = True
        ls.select_silhouette = True
        ls.select_border = True
        ls.select_external_contour = True
        ls.select_crease = False
        ls.select_by_collection = True
        ls.collection = noline
        ls.collection_negation = "EXCLUSIVE"
        ls.linestyle.color = rgb(da.INK)
        ls.linestyle.thickness = da.OUTLINE_PX
        ls.linestyle.alpha = 0.85
    return scene


def set_catcher(enabled: bool):
    ob = bpy.data.objects.get("Catcher")
    if ob:
        ob.hide_render = not enabled


def clear_asset():
    coll = bpy.data.collections[ASSET_COLLECTION]
    for ob in list(coll.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)


def render(path: str):
    scene = bpy.context.scene
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# Objets et groupes
# ---------------------------------------------------------------------------
def group(name: str = "Groupe", loc=(0, 0, 0), rot_z: float = 0.0, scale: float = 1.0, parent=None, rot=None):
    """Repère vide servant de parent : permet de construire en coordonnées locales.

    rot : rotation complète (x, y, z) en degrés ; prioritaire sur rot_z.
    """
    ob = bpy.data.objects.new(name, None)
    bpy.data.collections[ASSET_COLLECTION].objects.link(ob)
    ob.location = loc
    r = rot if rot is not None else (0, 0, rot_z)
    ob.rotation_euler = tuple(math.radians(a) for a in r)
    ob.scale = (scale, scale, scale)
    if parent is not None:
        ob.parent = parent
    return ob


def _object(name, bm, material, parent, loc, rot, scale):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.data.collections[ASSET_COLLECTION].objects.link(ob)
    if material is not None:
        me.materials.append(material)
    ob.location = loc
    ob.rotation_euler = tuple(math.radians(a) for a in rot)
    ob.scale = scale
    if parent is not None:
        ob.parent = parent
    return ob


def box(size, material, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, bottom=True, name="Boite"):
    """Pavé de dimensions size=(x, y, z). Avec bottom=True, loc désigne le centre de la face inférieure."""
    bm = bmesh.new()
    sx, sy, sz = size
    mtx = Matrix.Diagonal((sx, sy, sz, 1.0))
    if bottom:
        mtx = Matrix.Translation((0, 0, sz / 2)) @ mtx
    bmesh.ops.create_cube(bm, size=1.0, matrix=mtx)
    return _object(name, bm, material, parent, loc, rot, (1, 1, 1))


def cyl(r1, r2, h, material, loc=(0, 0, 0), rot=(0, 0, 0), segs=8, parent=None, name="Cylindre"):
    """Tronc de cône : base de rayon r1 en loc, sommet de rayon r2 à la hauteur h."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=h,
        matrix=Matrix.Translation((0, 0, h / 2)),
    )
    return _object(name, bm, material, parent, loc, rot, (1, 1, 1))


def ico(r, material, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), subd=1, parent=None, jitter=0.0, rng=None, name="Sphere"):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subd, radius=r)
    if jitter and rng is not None:
        for v in bm.verts:
            v.co += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * jitter * r
    return _object(name, bm, material, parent, loc, rot, scale)


def uvs(r, material, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), segs=8, rings=6, parent=None, name="Ellipsoide"):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    return _object(name, bm, material, parent, loc, rot, scale)


def mesh(verts, faces, material, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, name="Maillage"):
    bm = bmesh.new()
    bv = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([bv[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _object(name, bm, material, parent, loc, rot, (1, 1, 1))


def stick(p0, p1, r, material, parent=None, segs=6, r_end=None, name="Baton"):
    """Cylindre allant du point p0 au point p1 (coordonnées du parent)."""
    a = Vector(p0)
    b = Vector(p1)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r,
        radius2=r if r_end is None else r_end, depth=d.length,
        matrix=Matrix.Translation((0, 0, d.length / 2)),
    )
    ob = _object(name, bm, material, parent, tuple(a), (0, 0, 0), (1, 1, 1))
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return ob


def prism_roof(w, d, h, material, loc=(0, 0, 0), rot_z=0.0, overhang=0.015, parent=None):
    """Toit à deux pans : faîtage parallèle à l'axe X, base en loc (z = haut des murs)."""
    x = w / 2 + overhang
    y = d / 2 + overhang
    verts = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, 0, h), (x, 0, h)]
    faces = [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (3, 2, 1, 0)]
    return mesh(verts, faces, material, loc, (0, 0, rot_z), parent, name="Toit")


def rocky_cone(r, h, material, loc, rng, segs=6, parent=None):
    """Pic rocheux irrégulier : anneau de base, anneau intermédiaire bosselé, sommet unique."""
    verts = []
    for i in range(segs):
        a = 2 * math.pi * i / segs + rng.uniform(-0.2, 0.2)
        rr = r * rng.uniform(0.8, 1.15)
        verts.append((math.cos(a) * rr, math.sin(a) * rr, 0.0))
    for i in range(segs):
        a = 2 * math.pi * (i + 0.5) / segs + rng.uniform(-0.25, 0.25)
        rr = r * 0.55 * rng.uniform(0.75, 1.25)
        verts.append((math.cos(a) * rr, math.sin(a) * rr, h * rng.uniform(0.42, 0.58)))
    verts.append((rng.uniform(-0.06, 0.06) * r, rng.uniform(-0.06, 0.06) * r, h))
    apex = len(verts) - 1
    faces = [tuple(range(segs - 1, -1, -1))]
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((i, j, segs + i))
        faces.append((j, segs + j, segs + i))
        faces.append((segs + i, segs + j, apex))
    return mesh(verts, faces, material, loc, (0, 0, 0), parent, name="Pic")
