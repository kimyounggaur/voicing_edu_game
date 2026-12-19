#!/usr/bin/env python3
"""Validate the local studio asset contract without Blender or network access."""
from pathlib import Path
from collections import Counter
import json, struct, sys
root=Path(__file__).resolve().parents[1]/"public/studio-assets"
m=json.loads((root/"manifest.json").read_text())
def png_dimensions(p):
    b=p.read_bytes()
    assert b[:8]==b'\x89PNG\r\n\x1a\n',p
    w,h,depth,kind=struct.unpack(">IIBB",b[16:26])
    assert depth==8 and kind==6,(p,depth,kind)
    return w,h
def read_glb(path):
    b=path.read_bytes()
    assert len(b)>=20,path
    magic,version,length,jlen,jtype=struct.unpack("<4sIIII",b[:20])
    assert (magic,version,length,jtype)==(b'glTF',2,len(b),0x4E4F534A),path
    g=json.loads(b[20:20+jlen])
    assert all("uri" not in x for x in g.get("buffers",[])+g.get("images",[])),path
    assert all(p.get("mode",4)==4 for mesh in g["meshes"] for p in mesh["primitives"]),path
    faces=sum(g["accessors"][p["indices"]]["count"]//3 for mesh in g["meshes"] for p in mesh["primitives"])
    nodes={n.get("name") for n in g["nodes"]}
    animations={a.get("name") for a in g.get("animations",[])}
    return faces,nodes,animations
ids=set()
for a in m["assets"]:
    i=a["id"]; assert i not in ids,i;ids.add(i)
    model=root/a["model"]; poster=root/a["poster"]
    tris,nodes,animation=read_glb(model)
    assert tris==a["triangles"] and a["bytes"]==model.stat().st_size and a["posterBytes"]==poster.stat().st_size,i
    assert set(a["parts"])<=nodes and set(a["animations"])==animation,i
    assert len(a["dimensionsMetres"])==3 and all(x>0 for x in a["dimensionsMetres"]),i
    expected=(2560,1440) if i=="studio_stage" else (1024,1024) if i=="record_sleeve" else (2048,2048)
    assert png_dimensions(poster)==expected,i
    assert png_dimensions(root/a["thumbnail"])==((256,144) if i=="studio_stage" else (256,256)),i
    if a["priority"]=="A":
        assert tris<=20_000 and a["bytes"]<=1_500_000,i
    if a.get("highThumbnail"):
        w=(root/a["highThumbnail"]).read_bytes()
        assert w[:4]==b'RIFF' and w[8:12]==b'WEBP',i
    assert a["license"] and a["credit"],i
cover_ids=set()
for c in m["covers"]:
    i=c["id"];assert i not in cover_ids,i;cover_ids.add(i)
    assert png_dimensions(root/c["poster"])==(1024,1024),i
    assert png_dimensions(root/c["thumbnail"])==(256,256),i
required=set("turntable_walnut vinyl_record piano_console key_white key_black record_sleeve".split())
assert required<=ids,required-ids
assert cover_ids=={f"cover_{k}" for k in "C F Bb Eb Ab Db Gb B E A D G".split()},cover_ids
print(f"PASS {len(ids)} GLB+PNG assets, {len(cover_ids)} cover pairs; priorities {dict(Counter(a['priority'] for a in m['assets']))}")
print(f"Total GLB {sum(a['bytes'] for a in m['assets']):,} B; total triangles {sum(a['triangles'] for a in m['assets']):,}")
if "--all" in sys.argv:
    assert set("grand_piano upright_bass jazz_drum_kit tube_amp vu_meter studio_stage studio_light".split())<=ids
