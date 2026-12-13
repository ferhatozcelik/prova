import json
import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

kaynak, cikti = sys.argv[sys.argv.index('--') + 1:][:2]
govdeler = json.load(open(os.path.join(kaynak, 'drone_export.json')))
BASKI = {'Arm_FL': 3200, 'Arm_FR': 3200, 'Arm_RL': 3200, 'Arm_RR': 3200, 'Downplate': 6000, 'Midplate': 4500}
YOGUNLUK = {'Arm': 1.070, 'Downplate': 0.7775, 'Midplate': None}
MERKEZ = np.array([-0.006518, -2.62534, 31.298958])
KUTLE = 572.588
ATALET = np.array([0.0040910266, 0.0037796796, 0.0058983754])
MOTOR = [(94.351, -75.135), (94.303, 80.443), (-94.337, -75.118), (-94.367, 80.360)]
RENK = {
    'cerceve': ((0.018, 0.019, 0.021), 0.0, 0.62), 'kirmizi': ((0.50, 0.022, 0.020), 0.0, 0.5), 'celik': ((0.55, 0.56, 0.58), 0.9, 0.32),
    'can': ((0.022, 0.022, 0.025), 0.75, 0.34), 'siyah': ((0.012, 0.012, 0.013), 0.0, 0.5), 'kart': ((0.030, 0.034, 0.060), 0.1, 0.45),
    'alici': ((0.060, 0.065, 0.070), 0.0, 0.5), 'batarya': ((0.105, 0.125, 0.150), 0.05, 0.38), 'kayis': ((0.028, 0.030, 0.034), 0.0, 0.85),
    'fis': ((0.62, 0.42, 0.03), 0.0, 0.45), 'anten': ((0.6, 0.6, 0.6), 0.0, 0.5), 'pervane_arka': ((0.020, 0.021, 0.023), 0.0, 0.3), 'pervane_on': ((0.56, 0.030, 0.022), 0.0, 0.3)
}

bpy.ops.wm.read_factory_settings(use_empty=True)
malzeme = {}
for ad, (renk, metal, puruz) in RENK.items():
    m = bpy.data.materials.new(ad)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*renk, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = puruz
    malzeme[ad] = m


def ag(ad, nokta, ucgen, hedef=None):
    me = bpy.data.meshes.new(ad)
    me.from_pydata([tuple(p) for p in nokta], [], [tuple(int(i) for i in t) for t in ucgen])
    me.validate()
    o = bpy.data.objects.new(ad, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    w = o.modifiers.new('kaynak', 'WELD')
    w.merge_threshold = 0.00002
    if hedef and len(ucgen) > hedef:
        d = o.modifiers.new('sade', 'DECIMATE')
        d.ratio = hedef / len(ucgen)
    dg = bpy.context.evaluated_depsgraph_get()
    yeni = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = yeni
    return o


def stl(yol):
    b = open(yol, 'rb').read()
    n = int.from_bytes(b[80:84], 'little')
    t = np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')])
    v = np.frombuffer(b, t, n, 84)['v'].astype(float).reshape(-1, 3)
    u, ters = np.unique(np.round(v, 4), axis=0, return_inverse=True)
    return u, ters.reshape(-1, 3)


def hacim(p, t):
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6000)


def oturt(ad, p, hedef):
    agac = KDTree(len(hedef))
    for i, h in enumerate(hedef):
        agac.insert(Vector(h), i)
    agac.balance()
    orta = (hedef.min(0) + hedef.max(0)) / 2
    q0 = p - (p.min(0) + p.max(0)) / 2
    en = None
    for isim, isaret in {'duz': (1, 1, 1), 'x180': (1, -1, -1), 'z180': (-1, -1, 1), 'y180': (-1, 1, -1)}.items():
        q = q0 * np.array(isaret) + orta
        ornek = q[np.linspace(0, len(q) - 1, 1500).astype(int)]
        u = np.array([agac.find(Vector(x))[2] for x in ornek])
        hata = float(np.sqrt((np.minimum(u, 4) ** 2).mean()))
        if en is None or hata < en[0]:
            en = (hata, isim, q)
    print(f'{ad}: yon {en[1]}, sapma {en[0]:.3f} mm')
    return en[2]


def tur(b):
    o, g, m = b['occ'], b['body'], b['mat']
    if o.startswith('Frame'):
        return 'cerceve'
    if o.startswith('Motors'):
        if 'CARCAZA' in o:
            return 'can'
        if 'EJE' in o or 'BALINERA' in o:
            return 'celik'
        if 'SOPORTE' in o or 'kablo' in o:
            return 'siyah'
        return 'kirmizi'
    if o.startswith('Propellers'):
        return 'celik' if 'Nut' in o else 'pervane'
    if o.startswith('Battery'):
        if 'Strap' in o:
            return 'kayis'
        if 'XT60' in g:
            return 'fis'
        if '+' in g:
            return 'kirmizi'
        return 'siyah' if 'Lead' in g else 'batarya'
    if 'SPEEDYBEE' in o:
        return 'kart'
    if 'FlySky' in o:
        return 'alici'
    if 'Antenna' in o:
        return 'anten'
    if 'XT60' in g:
        return 'fis'
    if 'POS' in g or '5V' in g:
        return 'kirmizi'
    if o.startswith('Electronics'):
        return 'siyah'
    return 'kirmizi' if re.search(r'ASA|ABS', m) else 'celik'


gruplar = {}
fark = np.zeros(3)
ek_kutle = 0.0
for b in govdeler:
    p = np.array(b['nodes'], float).reshape(-1, 3)
    t = np.array(b['tris'], int).reshape(-1, 3)
    if not len(t):
        continue
    ad = re.sub(r'^.*\+|:\d+$', '', b['occ'])
    if ad in BASKI:
        q, t2 = stl(os.path.join(kaynak, ad + '.stl'))
        v0, v1 = b['vol_cm3'], hacim(q, t2)
        yeni = b['mass_g'] * v1 / v0
        d = (np.array(b['com_mm']) - MERKEZ) / 1000
        ek_kutle += yeni - b['mass_g']
        k = (yeni - b['mass_g']) / 1000
        ATALET += k * np.array([d[0] ** 2 + d[2] ** 2, d[1] ** 2 + d[2] ** 2, d[0] ** 2 + d[1] ** 2])
        print(f"{ad}: {b['mass_g']:.2f} g -> {yeni:.2f} g")
        p, t = oturt(ad, q, p), t2
        hedef = BASKI[ad]
    else:
        hedef = {'can': 1800, 'kart': 2000, 'alici': 1200}.get(tur(b), 500)
        if b['occ'].startswith('Hardware'):
            hedef = 110
        if 'pervane' == tur(b):
            hedef = 1900
    cins, rotor = tur(b), None
    c = (p.min(0) + p.max(0)) / 2
    if b['occ'].startswith('Propellers') or 'CARCAZA' in b['occ'] or '+EJE' in b['occ']:
        rotor = min(range(4), key=lambda i: math.dist(MOTOR[i], np.array(b['com_mm'])[:2]))
        if cins == 'pervane':
            cins = 'pervane_on' if MOTOR[rotor][1] > 0 else 'pervane_arka'
    sifir = np.array([*MOTOR[rotor], MERKEZ[2]]) if rotor is not None else MERKEZ
    o = ag(ad, (p - sifir) / 1000, t, hedef)
    o.data.materials.clear()
    o.data.materials.append(malzeme[cins])
    gruplar.setdefault(f'rotor_{rotor}' if rotor is not None else 'govde', []).append(o)

for ad, l in gruplar.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in l:
        o.select_set(True)
    bpy.context.view_layer.objects.active = l[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = ad
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
    if ad.startswith('rotor'):
        x, y = MOTOR[int(ad[-1])]
        o.location = ((x - MERKEZ[0]) / 1000, (y - MERKEZ[1]) / 1000, 0)
    print(ad, len(o.data.polygons), 'yuzey')

bpy.ops.export_scene.gltf(filepath=cikti, export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_texcoords=False)
print('KUTLE', round(KUTLE + ek_kutle, 2), 'ATALET x(ileri) y(sol) z', [round(float(a), 7) for a in ATALET], 'boyut', os.path.getsize(cikti))
