"""Bake both free-globe surfaces and pack their neutral transforms into glTF."""
from __future__ import annotations

import argparse
import base64
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

from glb.bake import isolated_game

ROOT = Path(__file__).resolve().parents[1]


def capture():
    shader = (ROOT / 'tools/glb/eyes.js').read_text(encoding='utf-8')
    with isolated_game() as page:
        return page.evaluate('()=>{' + shader + '\nreturn eyeAssets()}')


def pack(parts, path):
    if [p['key'] for p in parts] != ['rightEye','leftEye']:
        raise ValueError('Unexpected globe identifiers')
    doc = dict(asset={'version':'2.0', 'generator':'Undying R16 / makeEyes'},
               scene=0, scenes=[dict(name='Yayoi / eyes', nodes=[0,1])],
               materials=[], nodes=[], meshes=[], accessors=[], bufferViews=[],
               images=[], textures=[], samplers=[dict(magFilter=9729, minFilter=9987,
                                                      wrapS=33071, wrapT=33071)])
    body = bytearray()

    def view(data, target=None):
        block = dict(buffer=0, byteOffset=len(body), byteLength=len(data))
        if target:
            block['target'] = target
        body.extend(data)
        body.extend(b'\0' * (-len(body) % 4))
        doc['bufferViews'].append(block)
        return len(doc['bufferViews']) - 1

    def accessor(array):
        scalar = array.ndim == 1
        data = np.asarray(array, dtype='<u2' if scalar else '<f4')
        assert np.isfinite(data).all() and (not scalar or array.max() < 65535)
        acc = dict(bufferView=view(data.tobytes(),34963 if scalar else 34962),
                   componentType=5123 if scalar else 5126, count=len(data),
                   type='SCALAR' if scalar else 'VEC'+str(array.shape[1]))
        values = data.reshape(len(data),-1)
        acc.update(min=values.min(0).tolist(), max=values.max(0).tolist())
        doc['accessors'].append(acc)
        return len(doc['accessors']) - 1

    def texture(rgb, title):
        out = BytesIO()
        Image.fromarray(rgb).save(out,format='PNG')
        i = len(doc['images'])
        doc['images'].append(dict(name=title, mimeType='image/png', bufferView=view(out.getvalue())))
        doc['textures'].append(dict(source=i, sampler=0))
        return dict(index=i)

    for i,part in enumerate(parts):
        key = part['key']
        pixels = [np.asarray(Image.open(BytesIO(base64.b64decode(part[k]))))
                  for k in ('albedo','orm')]
        mask = pixels[0][:,:,3] == 0
        assert .25 < mask.mean() < .35
        # Extend both polar charts into their gutter before mip filtering.
        row,col = distance_transform_edt(mask, return_distances=False, return_indices=True)
        maps = [texture(raw[row,col,:3],key+name)
                for raw,name in zip(pixels,('_pigment','_roughness'))]
        doc['materials'].append(dict(name=part['side']+' / cornea',
            pbrMetallicRoughness=dict(baseColorTexture=maps[0], metallicFactor=0,
                                      roughnessFactor=1, metallicRoughnessTexture=maps[1])))
        pos,normal,uv = [np.asarray(part[k]).reshape(-1,n)
                         for k,n in (('position',3),('normal',3),('map',2))]
        ids = np.asarray(part['faces'])
        assert len(pos) == len(normal) == len(uv) and ids.max() < len(pos)
        assert np.max(np.abs(np.linalg.norm(normal,axis=1)-1)) < 1e-5
        assert 0 < uv.min() < uv.max() < 1
        triangles = ids.reshape(-1,3)
        a,b,c = pos[triangles].transpose(1,0,2)
        assert np.all((np.cross(b-a,c-a)*normal[triangles].sum(1)).sum(1)>0)
        assert len(triangles)==9440
        fields = dict(POSITION=accessor(pos), NORMAL=accessor(normal), TEXCOORD_0=accessor(uv))
        primitive = dict(attributes=fields, indices=accessor(ids), material=i)
        doc['meshes'].append(dict(name=part['side'], primitives=[primitive]))
        doc['nodes'].append(dict(name=key, translation=part['translation'], mesh=i))
        print(key,len(pos),'vertices,',len(triangles),'triangles, diameter (m)',np.ptp(pos,axis=0))

    doc['buffers'] = [dict(byteLength=len(body))]
    header = json.dumps(doc,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
    header += b' ' * (-len(header) % 4)
    result = struct.pack('<4s4I', b'glTF', 2, 28+len(header)+len(body), len(header), 0x4e4f534a)
    result += header + struct.pack('<I4s',len(body),b'BIN\0') + body
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(result)
    print(path, len(result),'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', type=Path, default=ROOT/'dist'/'Undying-eyes-r16.glb')
    args = parser.parse_args()
    pack(capture(), args.output)
