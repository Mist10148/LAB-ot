"""Create LAB-ot's original, catalog-sized PET props in Blender 5.2.
Run: blender -b --factory-startup --python scripts/build-bench-assets.py
"""
import bpy, math, os
from mathutils import Vector
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
mat = bpy.data.materials.new('Clear_PET')
mat.diffuse_color = (0.75, 0.88, 0.94, 0.25)
mat.use_nodes = True
bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Base Color'].default_value = (0.75, 0.88, 0.94, 1)
bsdf.inputs['Roughness'].default_value = 0.14
bsdf.inputs['Alpha'].default_value = 0.25
mat.surface_render_method = 'BLENDED'

def lathe(name, profile):
    n = 48
    verts = [(r*math.cos(2*math.pi*i/n)/1000, r*math.sin(2*math.pi*i/n)/1000, z/1000) for r,z in profile for i in range(n)]
    faces = []
    for j in range(len(profile)-1):
        for i in range(n):
            k=(i+1)%n
            faces.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple((len(profile)-1)*n+i for i in range(n)))
    mesh=bpy.data.meshes.new(name+'_Mesh'); mesh.from_pydata(verts, [], faces); mesh.update()
    ob=bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    for p in mesh.polygons: p.use_smooth = len(p.vertices)==4
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project()
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.select_set(False)
    return ob

# Profiles travel from the underside, up the outer wall and over the rolled rim,
# then down the inside to the interior floor. The origin is the centre of the base.
cup = lathe('Cup', [(27.4,0),(28.3,0.35),(28.6,1.2),(47.2,72.1),(47.8,72.3),(48.1,72.9),(47.8,73.0),(46.8,72.1),(28.2,1.6),(27.4,1.2)])
shoulder=[]
for i in range(1,9):
    t=i/8; shoulder.append((32.5+(13.6-32.5)*(t*t*(3-2*t)),148+38*t))
bottle_outer=[(27.5,0),(30.5,0.7),(32,2.5),(32.5,5),(32.5,60),(31.2,66),(32.5,72),(32.5,148)]+shoulder+[(13.6,189),(16.5,189.6),(16.5,191.4),(13.6,192),(13.6,203.5),(14.1,203.8),(14.4,204.2),(13.9,204.3),(13.15,203.5)]
inner=[(r-0.45,z) for r,z in reversed(bottle_outer[1:-5]) if z>2]
bottle=lathe('Bottle',bottle_outer+inner+[(27.5,1.6)])
for ob, name in [(cup,'cup'),(bottle,'bottle')]:
    ob.select_set(True); bpy.context.view_layer.objects.active=ob
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'assets','blender',name+'.blend'), copy=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'apps','web','public','bench',name+'.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
    ob.select_set(False)
