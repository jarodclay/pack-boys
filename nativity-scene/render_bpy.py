"""
render_bpy.py - Cycles preview renders of the sculpted meshes (Blender as a
Python module, `pip install bpy`).

Meshes are passed in as numpy arrays, so no intermediate files are needed.
The material is a neutral matte "ivory PLA", lit like a clay render so the
sculpted detail reads clearly.
"""
import math

import bpy
import numpy as np

IVORY = (0.80, 0.72, 0.60, 1.0)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.film_transparent = False
    world = bpy.data.worlds.new('world')
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.62, 0.66, 0.72, 1.0)
    bg.inputs[1].default_value = 0.22
    return sc


def material(name='ivory', color=IVORY, rough=0.55):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    p = mat.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = color
    p.inputs['Roughness'].default_value = rough
    return mat


def add_mesh(name, verts, faces, loc=(0, 0, 0), rot_z=0.0, mat=None, smooth_angle=50):
    me = bpy.data.meshes.new(name)
    v = np.asarray(verts, np.float32)
    f = np.asarray(faces, np.int32)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (0, 0, math.radians(rot_z))
    ob.data.materials.append(mat or material())
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
    ob.select_set(False)
    return ob


def add_ground(size=2000, color=(0.86, 0.84, 0.80, 1.0), z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    g = bpy.context.active_object
    g.data.materials.append(material('ground', color, 0.8))
    return g


def area_light(name, loc, target, energy, size, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    look_at(ob, target)
    return ob


def look_at(ob, target):
    d = np.asarray(target, float) - np.asarray(ob.location, float)
    from mathutils import Vector
    ob.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()


def camera(loc, target, lens=50, ortho=None):
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.clip_end = 10000
    if ortho:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    ob = bpy.data.objects.new('cam', cd)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    look_at(ob, target)
    bpy.context.scene.camera = ob
    return ob


def studio_lights(center, scale, key_dir=(-0.9, -1.25, 1.35)):
    c = np.asarray(center, float)
    s = scale
    e = (s / 300) ** 2
    area_light('key', c + np.asarray(key_dir) * s, c, 3.2e6 * e, 0.35 * s, (1.0, 0.94, 0.86))
    area_light('fill', c + (1.5 * s, -0.7 * s, 0.35 * s), c, 0.45e6 * e, 1.0 * s, (0.82, 0.88, 1.0))
    area_light('rim', c + (0.6 * s, 1.5 * s, 1.1 * s), c, 1.6e6 * e, 0.4 * s)


def render(path, res=(1600, 1000), samples=64):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.cycles.samples = samples
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    return path
