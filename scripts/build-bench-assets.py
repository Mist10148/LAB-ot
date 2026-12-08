"""Build LAB-ot's bench models (cup, bottle, jar, tray) from the catalog outlines.

Run headless (never against a live session; it starts from an empty factory scene):
  D:\\Blender\\blender.exe -b --factory-startup --python-exit-code 1 --python scripts/build-bench-assets.py

Reads assets/blender/profiles.json (written from catalog.ts by bench-assets.test.ts) and
writes, per item, assets/blender/<item>.blend and apps/web/public/bench/<item>.glb (High)
and <item>-mid.glb (Medium). Each GLB holds "<item>_outer" (the outside skin and the rim
bead) and, for vessels, "<item>_inner" (the inside); the app merges them for the wall and draws
its own glass materials, so the files carry geometry only: no textures, UVs or animation.
Millimetres in the JSON, metres out; Y-up in the GLB; the pivot is the base centre.
The features (lip bead, stacking foot, threads, ribs, petaloid base, moulded tray edge)
live in declared bands that bench-assets.test.ts leaves out of the ±0.5 mm outline check.
Spec: docs/BENCH-ART.md §7, docs/plans/bench-hands-on-pour.md
"""
import json
import math
import os
import sys

import bmesh
import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROFILES = json.load(open(os.path.join(ROOT, 'assets', 'blender', 'profiles.json'), encoding='utf8'))
OUT_GLB = os.path.join(ROOT, 'apps', 'web', 'public', 'bench')
OUT_BLEND = os.path.join(ROOT, 'assets', 'blender')
MM = 0.001
# Rings per feature for each level of detail (budgets: docs/plans/bench-hands-on-pour.md §7).
LODS = {
    'high': {'segs': 48, 'bead': 6, 'stack': 5, 'rib': 2, 'per_pitch': 5, 'petal': 3, 'corner': 8},
    'mid': {'segs': 32, 'bead': 3, 'stack': 3, 'rib': 2, 'per_pitch': 2, 'petal': 1, 'corner': 4},
}


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def refine(pts, lo, hi, n):
    """Add rings at n + 1 even heights from lo to hi on the rising parts of an outline."""
    ys = [lo + (hi - lo) * k / n for k in range(n + 1)]
    out = [pts[0]]
    for (r0, y0), (r1, y1) in zip(pts, pts[1:]):
        if y1 > y0:
            out += [(r0 + (r1 - r0) * (y - y0) / (y1 - y0), y) for y in ys if y0 + 1e-3 < y < y1 - 1e-3]
        out.append((r1, y1))
    return out


def bead(p, n):
    """The rim bead over the top, outside to inside (profile.ts `wallOutline`)."""
    r_top, y_top = p['outer'][-1]
    rho = max(p['lip'], p['wall'] / 2)
    rc = r_top - p['wall'] / 2
    return [(rc + rho * math.cos(a), y_top + rho * math.sin(a))
            for a in (math.pi * i / n for i in range(1, n))]


def lathe(name, rings, segs, warp=None, outward=True):
    """Spin an outline (r, y in mm, bottom-up) into a mesh in metres, Z-up in Blender.

    warp(theta, r, y) -> (r, y) bends a ring by angle for threads, ribs and feet.
    A ring at r = 0 closes to a single vertex (base centre, inside floor).
    """
    bm = bmesh.new()
    loops = []
    for r, y in rings:
        if r <= 1e-6:
            loops.append([bm.verts.new((0, 0, y * MM))])
            continue
        loop = []
        for i in range(segs):
            th = 2 * math.pi * i / segs
            rr, yy = warp(th, r, y) if warp else (r, y)
            loop.append(bm.verts.new((rr * math.cos(th) * MM, rr * math.sin(th) * MM, yy * MM)))
        loops.append(loop)
    for a, b in zip(loops, loops[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            if len(a) == 1:
                f = (a[0], b[j], b[i])
            elif len(b) == 1:
                f = (a[i], a[j], b[0])
            else:
                f = (a[i], a[j], b[j], b[i])
            bm.faces.new(f if outward else f[::-1])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return finish(name, me, 50)


def finish(name, me, sharp_deg):
    # A named placeholder for the .blend only: the GLB exports no materials (the app's own).
    mat_name = 'bench_tray' if name.startswith('tray') else 'bench_glass'
    me.materials.append(bpy.data.materials.get(mat_name) or bpy.data.materials.new(mat_name))
    for poly in me.polygons:
        poly.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(sharp_deg))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ---- the features (mm) --------------------------------------------------------

def thread(th, y, lo, hi, pitch, height):
    """A single-start helical ridge on a neck, faded in and out at the band ends."""
    fade = smooth((y - lo) / 1.2) * smooth((hi - y) / 1.2)
    phase = (y - lo) / pitch - th / (2 * math.pi)
    return height * fade * (0.5 + 0.5 * math.cos(2 * math.pi * phase)) ** 2


def groove(y, centre, half, depth):
    d = abs(y - centre) / half
    return depth * (0.5 + 0.5 * math.cos(math.pi * d)) if d < 1 else 0.0


CUP_FOOT = (0.9, 25.6)          # recess height; the moulded foot ring stands outside r
CUP_STACK = (6.0, 10.0, 0.45)   # stacking ledge: from y, to y, step out
BOTTLE_RIBS = (96.0, 106.0, 116.0, 126.0)  # grip grooves (centres)
BOTTLE_RIB = (5.0, 0.8)         # half width (neighbours touch: a wavy grip panel), depth
                                # (0.8 mm stays inside the liquid's 1.05 mm gap to the skin)
BOTTLE_THREAD = (193.0, 202.5, 3.2, 1.25)  # band from, to, pitch, height
JAR_THREAD = (81.0, 88.0, 3.0, 1.0)
PETALS, PETAL_LIFT, PETAL_PULL = 5, 1.1, 1.8  # lift stays under the 1.6 mm base


def cup_outer(p, q):
    r_heel = p['outer'][1][0]  # end of the flat base, before the heel corner
    base = [(0, CUP_FOOT[0]), (CUP_FOOT[1] - 1.2, CUP_FOOT[0]), (CUP_FOOT[1], 0.25), (CUP_FOOT[1] + 0.6, 0)]
    side = [tuple(q) for q in p['outer'] if q[1] > 0 or q[0] >= r_heel]
    lo, hi, out = CUP_STACK
    side = refine(side, lo - 1, hi + 1, q['stack'] - 1)

    def bulge(r, y):
        return r + out * smooth(y - lo) * smooth(hi - y)
    return base + [(bulge(r, y), y) for r, y in side if r > CUP_FOOT[1] + 0.6]


def bottle_warp(th, r, y):
    lo, hi, pitch, h = BOTTLE_THREAD
    if lo <= y <= hi:
        r += thread(th, y, lo, hi, pitch, h)
    for c in BOTTLE_RIBS:
        r -= groove(y, c, *BOTTLE_RIB)
    if y < 12:  # petaloid: five feet, valleys lifted and pulled in towards the axis
        v = (0.5 + 0.5 * math.cos(PETALS * th)) ** 2
        s = smooth((r - 6) / 14)
        lift = PETAL_LIFT * ((1 - s) + s * v) if y < 1.6 else 0.0
        pull = v * (PETAL_PULL if y < 1.6 else 0.5 * smooth((12 - y) / 10))
        return r - pull * smooth((r - 18) / 8), y + lift
    return r, y


def bottle_outer(p, q):
    disk = [(r, 0.0) for r in (0, 12, 22)]
    side = [tuple(q) for q in p['outer'] if q[1] > 0 or q[0] > 26]
    side = refine(side, 0, 12, q['petal'])
    for c in BOTTLE_RIBS:
        side = refine(side, c - BOTTLE_RIB[0], c + BOTTLE_RIB[0], q['rib'])
    lo, hi, pitch = BOTTLE_THREAD[:3]
    return disk + refine(side, lo, hi, round((hi - lo) / pitch * q['per_pitch']))


def jar_warp(th, r, y):
    lo, hi, pitch, h = JAR_THREAD
    if lo <= y <= hi:
        r += thread(th, y, lo, hi, pitch, h)
    return r, y


def jar_outer(p, q):
    lo, hi, pitch = JAR_THREAD[:3]
    o = [tuple(q) for q in p['outer'] if not (lo < q[1] < hi)]
    o[-1] = (29.0, o[-1][1])  # the catalog's zig-zag thread becomes a helix on a 29 mm neck
    # A slightly punted glass base: the centre lifts 1.2 mm inside a 26 mm foot ring.
    base = [(0, 1.2), (14, 1.0), (24, 0.3), (26, 0)]
    side = [q for q in o if q[1] > 0 or q[0] > 26]
    return base + refine(side, lo, hi, round((hi - lo) / pitch * q['per_pitch']))


def inner_rings(p, q):
    """From where the rim bead ends, down the inside to the floor centre."""
    inside = [tuple(q) for q in reversed(p['inner'])]
    return [bead(p, q['bead'])[-1]] + inside + [(0, p['base'])]


def build_item(item, lod):
    p, q = PROFILES['items'][item], LODS[lod]
    suffix = '' if lod == 'high' else '_mid'
    outer, warp = {
        'cup': (cup_outer, None), 'bottle': (bottle_outer, bottle_warp), 'jar': (jar_outer, jar_warp),
    }[item]
    # The skin carries the rim bead so the front shine draws the rim (the cup reads as open).
    ob_out = lathe(f'{item}{suffix}_outer', outer(p, q) + bead(p, q['bead']), q['segs'], warp, outward=True)
    ob_in = lathe(f'{item}{suffix}_inner', inner_rings(p, q), q['segs'], None, outward=False)
    return [ob_out, ob_in]


# ---- the tray ----------------------------------------------------------------

# Cross-section of the moulded edge: (inset from the outer edge, height) in mm, from the
# underside of the skirt, up over the raised rim and down onto the flat floor at `top`.
TRAY_EDGE = ((3.0, -16.5), (0.9, -15.6), (0.0, -13.5), (0.0, 2.5), (0.6, 4.6), (2.4, 5.8),
             (4.4, 5.6), (5.8, 4.0), (6.8, 1.6), (8.4, 0.2), (10.5, None))


def rounded_loop(w, d, rc, inset, per_corner):
    """A rounded rectangle on the origin, counter-clockwise from above, inset by `inset` mm."""
    pts = []
    r = max(0.5, rc - inset)
    hw, hd = w / 2 - inset, d / 2 - inset
    for cx, cy, a0 in ((hw - r, hd - r, 0), (-hw + r, hd - r, 90), (-hw + r, -hd + r, 180), (hw - r, -hd + r, 270)):
        for k in range(per_corner + 1):
            a = math.radians(a0 + 90 * k / per_corner)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def build_tray(lod):
    t = PROFILES['tray']
    # Blender Y becomes glTF −Z, so the tray's depth (z on the bench) runs along Blender Y.
    w, d = t['width'] + 12, t['depth'] + 12  # the 6 mm bevel of the procedural tray
    per_corner = LODS[lod]['corner']
    bm = bmesh.new()
    loops = [[bm.verts.new((x * MM, y * MM, (t['top'] if h is None else h) * MM))
              for x, y in rounded_loop(w, d, t['corner'], inset, per_corner)]
             for inset, h in TRAY_EDGE]
    n = len(loops[0])
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(loops[-1])          # the floor, facing up
    bm.faces.new(loops[0][::-1])     # the underside, facing down
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.normal_update()
    me = bpy.data.meshes.new('tray')
    bm.to_mesh(me)
    bm.free()
    return [finish('tray' + ('' if lod == 'high' else '_mid') + '_outer', me, 35)]


# ---- checks and output ---------------------------------------------------------

def orient(objs):
    """Vessel skins face away from the axis, insides towards it; the tray faces out and up."""
    for ob in objs:
        me = ob.data
        me.update()
        if ob.name.startswith('tray'):
            up = sum(p.normal.z * p.area for p in me.polygons if abs(p.center.z - PROFILES['tray']['top'] * MM) < 1e-6)
            if up < 0:
                me.flip_normals()
            continue
        score = sum(p.normal.x * p.center.x + p.normal.y * p.center.y for p in me.polygons)
        if (score > 0) != ob.name.endswith('_outer'):
            me.flip_normals()


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def export(objs, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    res = bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True,
        export_animations=False, export_texcoords=False, export_materials='NONE',
        export_apply=True,
    )
    assert res == {'FINISHED'}, res


def main():
    bpy.context.preferences.filepaths.save_version = 0  # no .blend1 backups next to the outputs
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    report = {}
    for item in ('cup', 'bottle', 'jar', 'tray'):
        for lod in LODS:
            objs = build_tray(lod) if item == 'tray' else build_item(item, lod)
            orient(objs)
            name = item if lod == 'high' else f'{item}-mid'
            path = os.path.join(OUT_GLB, name + '.glb')
            export(objs, path)
            co = [v.co for o in objs for v in o.data.vertices]
            report[name] = {
                'tris': sum(tris(o) for o in objs),
                'bytes': os.path.getsize(path),
                'dims_mm': [round((max(c[k] for c in co) - min(c[k] for c in co)) / MM, 2) for k in range(3)],
                'min_z_mm': round(min(c.z for c in co) / MM, 3),
                'centre_xy_mm': [round((max(c[k] for c in co) + min(c[k] for c in co)) / 2 / MM, 3) for k in range(2)],
                'objects': [o.name for o in objs],
            }
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_BLEND, item + '.blend'), copy=True)
        for ob in list(bpy.data.objects):
            me = ob.data
            bpy.data.objects.remove(ob)
            bpy.data.meshes.remove(me)
    print('@@JSON@@' + json.dumps(report))


try:
    main()
except Exception:
    import traceback
    traceback.print_exc()
    sys.exit(1)
