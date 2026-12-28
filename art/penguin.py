# Models the penguin chick, saves art/penguin.blend and exports assets/penguin.glb.
#
#   /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python art/penguin.py
#
# Add  -- preview.png  to also render a picture.
# Running this REPLACES penguin.blend. If you edit the .blend by hand, export it
# yourself instead (File > Export > glTF, "Apply Modifiers" on) and keep the object
# names: the game moves Body, Head, EyeL/R, WingL/R, FootL/R by name, and tints the
# material called Scarf.

import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, rgb, rough=.8, vertex=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = rough
    if vertex:
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], bsdf.inputs['Base Color'])
    return m


FLUFF = material('Fluff', (1, 1, 1), .95, vertex=True)
WHITE = material('White', (.93, .95, .98), .85)
EYE = material('Eye', (.012, .014, .022), .08)
SHINE = material('Shine', (1, 1, 1), .2)
BEAK = material('Beak', (.95, .42, .05), .45)
FOOT = material('Foot', (.93, .40, .08), .6)
SCARF = material('Scarf', (.04, .60, .48), .9)
BLUSH = material('Blush', (.95, .55, .52), .9)


def obj(name, bm, mat, parent=None, at=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = at
    return o


def ball(r, seg=24, rings=16, shape=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]))
        if shape:
            v.co = shape(v.co)
    return bm


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def fluffy(name, bm, colour, tufts, length, parent=None, at=(0, 0, 0), skip=None):
    """A solid shape covered in small downy tufts that lie down along it."""
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    base = [(v.co.copy(), v.normal.copy()) for v in bm.verts]
    normals = {tuple(co): n for co, n in base}
    tris = []
    for f in bm.faces:
        vs = [v.co.copy() for v in f.verts]
        ns = [v.normal.copy() for v in f.verts]
        for k in range(1, len(vs) - 1):
            area = (vs[k] - vs[0]).cross(vs[k + 1] - vs[0]).length
            tris.append((area, (vs[0], vs[k], vs[k + 1]), (ns[0], ns[k], ns[k + 1])))
    weights = [t[0] for t in tris]
    col = bm.loops.layers.float_color.new('Col')
    for f in bm.faces:
        for l in f.loops:
            l[col] = (*colour(l.vert.co, 0), 1)
    want = [v.normal.copy() for v in bm.verts]
    for _, (a, b, c), (na, nb, nc) in random.choices(tris, weights, k=tufts):
        u, v = random.random(), random.random()
        if u + v > 1:
            u, v = 1 - u, 1 - v
        p = a + (b - a) * u + (c - a) * v
        n = (na + (nb - na) * u + (nc - na) * v).normalized()
        if skip and skip(p):
            continue
        down = Vector((0, 0, -1)) - n * n.dot(Vector((0, 0, -1)))
        if down.length < .05:
            down = Vector((random.uniform(-1, 1), random.uniform(-1, 1), 0))
        down.normalize()
        side = n.cross(down).normalized()
        down = (down + side * random.uniform(-.45, .45)).normalized()
        side = n.cross(down).normalized()
        L = length * random.uniform(.7, 1.3)
        w = L * .34
        root = p - n * .006
        tip = p + down * L * .92 + n * L * .24
        ring = [root + side * w, root + n * w * .7 + down * L * .2, root - side * w]
        vs = [bm.verts.new(q) for q in ring] + [bm.verts.new(tip)]
        want += [(n + side * .35).normalized(), n, (n - side * .35).normalized(), (n + down * .25).normalized()]
        for tri in ((0, 1, 3), (1, 2, 3)):
            f = bm.faces.new([vs[i] for i in tri])
            for l in f.loops:
                l[col] = (*colour(p, 1 if l.vert is vs[3] else .25), 1)
    bm.verts.index_update()
    o = obj(name, bm, FLUFF, parent, at)
    o.data.normals_split_custom_set_from_vertices([tuple(n) for n in want])
    return o


GREY, PALE, DARK = (.40, .47, .56), (.86, .90, .95), (.022, .026, .04)

# ---- body: a pear, heavier at the bottom ------------------------------------
root = bpy.data.objects.new('Penguin', None)
scene.collection.objects.link(root)


def pear(co):
    t = max(0, (co.z + .46) / .92)               # 0 at the feet, 1 at the neck
    k = 1.10 - .36 * t ** 1.6
    return Vector((co.x * k, co.y * k - .02 * math.sin(t * math.pi), co.z))


def body_col(co, tip):
    # A pale tummy that fades into grey down.
    d = math.hypot(co.x / .27, (co.z + .06) / .36)
    front = 1 - min(1, max(0, (co.y + .10) / .10))
    c = mix(GREY, PALE, front * (1.25 - d) * 2.2)
    c = mix(c, tuple(x * .72 for x in c), max(0, -co.z - .22) * 1.6)
    return mix(c, (.92, .95, 1), tip * .30)


body = fluffy('Body', ball((.39, .35, .46), 28, 20, pear), body_col, 2300, .078, root, (0, 0, .52))
tail = fluffy('Tail', ball((.10, .16, .05), 12, 8), lambda c, t: mix(GREY, PALE, t * .3), 90, .06, body, (0, .36, -.28))
tail.rotation_euler = (math.radians(28), 0, 0)

# ---- head -------------------------------------------------------------------
# The neck is the pivot, so nodding looks right.
head = fluffy('Head', ball((.315, .295, .29), 28, 20, lambda c: c + Vector((0, 0, .20))),
              lambda c, t: mix(DARK, (.13, .15, .21), t * .8), 900, .05, body, (0, -.01, .40),
              skip=lambda p: p.y < -.05 and abs(p.x) < .27 and p.z < .34)

for s, n in ((-1, 'L'), (1, 'R')):
    # White cheeks, set into the head like two pebbles.
    ck = obj('Cheek' + n, ball((.150, .095, .165), 24, 16), WHITE, head, (s * .118, -.215, .185))
    ck.rotation_euler = (0, math.radians(s * 10), math.radians(s * 24))
    eye = obj('Eye' + n, ball((.043, .026, .055), 18, 12), EYE, head, (s * .118, -.303, .225))
    eye.rotation_euler = (math.radians(-6), 0, math.radians(s * 20))
    obj('Shine' + n, ball((.014, .010, .016), 10, 8), SHINE, eye, (.014, -.023, .021))
    bl = obj('Blush' + n, ball((.036, .012, .024), 14, 8), BLUSH, head, (s * .178, -.283, .128))
    bl.rotation_euler = (0, 0, math.radians(s * 34))


def beak(co):
    k = 1 - .55 * max(0, -co.y / .12)            # narrows towards the tip
    return Vector((co.x * k, co.y, co.z * k - .10 * max(0, -co.y) ** 1.2))


obj('Beak', ball((.068, .115, .042), 20, 12, beak), BEAK, head, (0, -.290, .150))
obj('BeakLow', ball((.050, .085, .026), 16, 10, beak), BEAK, head, (0, -.285, .118))

# ---- scarf ------------------------------------------------------------------
bm = bmesh.new()
N, M = 40, 12
grid = []
for i in range(N):
    a = i / N * math.tau
    ring = []
    for j in range(M):
        b = j / M * math.tau
        r = .262 + .062 * math.cos(b) + .006 * math.sin(a * 9)
        ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a) * .94, .068 * math.sin(b) + .018 * math.sin(a * 2 + 1))))
    grid.append(ring)
for i in range(N):
    for j in range(M):
        bm.faces.new((grid[i][j], grid[(i + 1) % N][j], grid[(i + 1) % N][(j + 1) % M], grid[i][(j + 1) % M]))
obj('Scarf', bm, SCARF, body, (0, -.01, .395))


def hang(co):
    t = (co.z + .15) / .30
    return Vector((co.x * (1.25 - .45 * t), co.y - .035 * (1 - t), co.z))


end = obj('ScarfEnd', ball((.062, .028, .15), 16, 12, hang), SCARF, body, (.125, -.300, .27))
end.rotation_euler = (math.radians(-10), math.radians(-14), math.radians(16))
obj('ScarfKnot', ball((.062, .048, .058), 16, 12), SCARF, body, (.100, -.292, .385))

# ---- wings and feet ---------------------------------------------------------


def flipper(co):
    t = -co.z / .42                              # 0 at the shoulder, 1 at the tip
    w = .62 + .55 * math.sin(max(0, min(1, t)) * math.pi * .62)
    return Vector((co.x, co.y * w, co.z))


for s, n in ((-1, 'L'), (1, 'R')):
    w = fluffy('Wing' + n, ball((.045, .125, .225), 16, 14, lambda c: flipper(c + Vector((0, 0, -.20)))),
               lambda c, t: mix((.27, .32, .40), (.60, .66, .75), t * .35 + max(0, -c.z - .3) * 1.2),
               330, .055, body, (s * .275, -.02, .285))
    w.rotation_euler = (0, math.radians(-s * 40), 0)

    bm = ball((.105, .13, .038), 18, 10)
    for k in (-1, 0, 1):
        toe = ball((.036, .085, .030), 12, 8)
        me = bpy.data.meshes.new('t')
        toe.to_mesh(me)
        toe.free()
        me.transform(Matrix.Translation((k * .062, -.115 + abs(k) * .02, 0)) @ Matrix.Rotation(math.radians(k * 16), 4, 'Z'))
        bm.from_mesh(me)
    obj('Foot' + n, bm, FOOT, root, (s * .155, -.10, .038))

# ---- save and export --------------------------------------------------------
os.makedirs(os.path.join(ROOT, 'assets'), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'penguin.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'penguin.glb'), export_format='GLB',
                          export_apply=True, export_yup=True, export_animations=False, export_texcoords=False)
tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == 'MESH' for p in o.data.polygons)
print('TRIANGLES', tris, 'BYTES', os.path.getsize(os.path.join(ROOT, 'assets', 'penguin.glb')))

if '--' in sys.argv:
    out = sys.argv[sys.argv.index('--') + 1]
    world = bpy.data.worlds.new('W')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.45, .5, .75, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .7
    scene.world = world
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = 3
    sun.data.color = (1, .82, .66)
    sun.rotation_euler = (math.radians(48), 0, math.radians(38))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    cam.location = (1.7, -3.6, 1.7)
    cam.rotation_euler = (Vector((0, 0, .66)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 70
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.view_settings.view_transform = 'Standard'
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
