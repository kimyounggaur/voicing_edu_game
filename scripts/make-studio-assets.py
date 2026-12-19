"""Original procedural Voicing Combo studio props. Blender 4.3+.
Run from repository root: blender -b -t 8 -P scripts/make-studio-assets.py -- [ids...]
Meshes authored Z-up in metres; glTF exporter converts to Y-up, front +Z.
No textures, external artwork, fonts, or third-party models are used.
"""
import bpy, math, os, sys, json, struct, shutil, subprocess
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos

OUT = Path.cwd() / "public/studio-assets"
for folder in ("models", "posters", "covers", "thumbs"):
    (OUT / folder).mkdir(parents=True, exist_ok=True)
M={}
def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for d in bpy.data.materials: bpy.data.materials.remove(d)
    M.clear()
def mat(name, rgb, metallic=0., rough=.4):
    if name in M:return M[name]
    a=bpy.data.materials.new(name);a.diffuse_color=(*rgb,1.0);a.use_nodes=True
    p=a.node_tree.nodes.get('Principled BSDF');p.inputs["Base Color"].default_value=(*rgb,1);p.inputs["Metallic"].default_value=metallic;p.inputs["Roughness"].default_value=rough
    M[name]=a;return a
def palette():
    return {k:mat(k,c,m,r) for k,c,m,r in [
        ("Walnut",(.108,.039,.013),0,.3),("Endgrain",(.12,.04,.018),0,.47),("Wood satin",(.17,.067,.025),0,.37),("Wood highlight",(.22,.092,.032),0,.42),
        ("Black lacquer",(.025,.026,.025),.15,.2),("Rubber",(.013,.014,.016),0,.83),("Brass",(.69,.43,.15),.76,.28),("Brushed gold",(.34,.19,.048),.8,.43),
        ("Ivory",(.89,.845,.71),0,.27),("Felt",(.23,.026,.04),0,.94),("Vinyl",(.004,.005,.006),.07,.32),("Grooves",(.012,.016,.015),.16,.42),
        ("Paper",(.79,.71,.53),0,.86),("Teal",(.015,.19,.16),.12,.48),("Seafoam",(.21,.59,.5),.2,.4),("Maple",(.56,.245,.081),0,.22),
        ("Chrome",(.55,.57,.58),.9,.24),("Leather",(.055,.033,.021),0,.74),("Drum head",(.8,.75,.63),0,.62),("Grille",(.055,.063,.055),0,.91),
        ("Glass",(.52,.76,.68),.15,.26),("Tube orange",(.83,.23,.034),.32,.24),("Charcoal",(.04,.06,.065),0,.6),("Curtain",(.056,.155,.145),0,.83),
        ("Cream",(.89,.72,.4),0,.66),("Red",(.60,.10,.07),0,.55),("Midnight",(.025,.05,.06),0,.54),
    ]}
def assign(o,m):
    if m:o.data.materials.append(m)
    return o
def name(o,n):o.name=n;return o
def bevel(o,amount=.005,seg=3):
    if amount:
        v=o.modifiers.new('Rounded edge','BEVEL');v.width=amount;v.segments=seg;v.affect='EDGES'
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o
def cube(n, loc, dim, m, b=.005):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=name(bpy.context.object,n);o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    assign(o,m);return bevel(o,b)
def cyl(n,loc,r,depth,m,verts=48,b=.001,rot=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=depth,location=loc,rotation=rot or (0,0,0));o=name(bpy.context.object,n);assign(o,m)
    for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
    return bevel(o,b)
def sphere(n,loc,dim,m,segments=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=16,location=loc);o=name(bpy.context.object,n);o.scale=tuple(x/2 for x in dim);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);assign(o,m)
    for p in o.data.polygons:p.use_smooth=True
    return o
def torus(n, loc, R,r,m,rot=(0,0,0),major=64,minor=6):
    bpy.ops.mesh.primitive_torus_add(major_segments=major,minor_segments=minor,location=loc,rotation=rot,major_radius=R,minor_radius=r);o=name(bpy.context.object,n);assign(o,m)
    for p in o.data.polygons:p.use_smooth=True
    return o
def rod(n,a,b,r,m,verts=16):
    a,b=Vector(a),Vector(b);d=b-a
    o=cyl(n,(a+b)/2,r,d.length,m,verts,0)
    o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o
def group(n,pos,objs=()):
    o=bpy.data.objects.new(n,None);bpy.context.collection.objects.link(o);o.location=pos
    bpy.context.view_layer.update()
    for c in objs:
        w=c.matrix_world.copy();c.parent=o;c.matrix_world=w
    return o
def smooth_outline(points, steps=5):
    """Closed Catmull-Rom spline sampling for carved instrument silhouettes."""
    out=[]
    for i in range(len(points)):
        a,b,c,d=[Vector(points[(i+k)%len(points)]) for k in (-1,0,1,2)]
        for j in range(steps):
            t=j/steps;t2=t*t;t3=t2*t
            v=.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3)
            out.append(tuple(v))
    return out
def outline(n,xy,z,depth,m,b=.01):
    if sum(x*y2-x2*y for (x,y),(x2,y2) in zip(xy,xy[1:]+xy[:1]))<0:xy=list(reversed(xy))
    l=len(xy);v=[(x,y,z+s*depth/2) for s in (-1,1) for x,y in xy]
    f=[tuple(reversed(range(l))),tuple(range(l,2*l))]+[(i,(i+1)%l,(i+1)%l+l,i+l) for i in range(l)]
    mesh=bpy.data.meshes.new(n);mesh.from_pydata(v,[],f);mesh.update();o=bpy.data.objects.new(n,mesh);bpy.context.collection.objects.link(o);assign(o,m);return bevel(o,b,4)
def annulus(n,loc,outer,inner,depth,m,segments=96):
    x,y,z=loc;vs=[]
    for h,r in ((-depth/2,outer),(-depth/2,inner),(depth/2,outer),(depth/2,inner)):
        vs += [(x+r*cos(i*2*pi/segments),y+r*sin(i*2*pi/segments),z+h) for i in range(segments)]
    fs=[]
    for i in range(segments):
        j=(i+1)%segments;N=segments
        fs += [(j,i,i+N,j+N),(i+2*N,j+2*N,j+3*N,i+3*N),(i,j,j+2*N,i+2*N),(j+N,i+N,i+3*N,j+3*N)]
    mesh=bpy.data.meshes.new(n);mesh.from_pydata(vs,[],fs);mesh.update()
    o=bpy.data.objects.new(n,mesh);bpy.context.collection.objects.link(o);assign(o,m)
    return o
def disc(loc,m,n="Vinyl", radius=.151):
    x,y,z=loc;parts=[]
    parts+=[annulus(n,(x,y,z),radius,.00365,.0032,m["Vinyl"])]
    for i in range(11):
        parts+=[torus("Pressed groove",(x,y,z+.0017),radius*(.41+i*.052),.00014,m["Grooves"],major=64,minor=4)]
    parts+=[annulus("Replaceable center label",(x,y,z+.0021),radius*.34,.00365,.0012,m["Teal"],64),
            torus("Label gold ring",(x,y,z+.0028),radius*.28,.00043,m["Brass"],major=64,minor=4)]
    return parts
def grain(xlo,xhi,y,z,width,m,count=14):
    # lacquered inset decorative grain streaks; deterministic and lightweight.
    for i in range(count):
        rng=sin(i*33.24)
        x=xlo+(i%5)*.026
        a=(x,y,z+(i+.4)*width/count)
        b=(xhi-.03*(i%3),y,z+(i+.4)*width/count+.0005*rng)
        rod("Walnut grain",a,b,.00045,m,8)
def vinyl(m):
    group("Record",(0,0,0),disc((0,0,0),m))
def turntable(m):
    cube("Walnut base",(0,0,.042),(.46,.36,.07),m["Walnut"],.015)
    cube("Satin faceplate",(0,0,.080),(.427,.327,.011),m["Black lacquer"],.011)
    grain(-.21,.21,-.18,.018,.042,m["Wood satin"],12)
    for x in (-.183,.183):
        for y in (-.145,.145):
            cyl("Isolation foot",(x,y,.009),.028,.018,m["Rubber"],32,.004)
    parts=[cyl("Brass platter rim",(-.043,.0,.094),.158,.018,m["Brass"],96,.002),
           cyl("Anti-slip mat",(-.043,.0,.105),.152,.006,m["Rubber"],96,.001)]
    parts+=disc((-.043,0,.109),m)
    parts+=[cyl("Spindle",(-.043,0,.115),.003,.013,m["Chrome"],24,.001)]
    group("Platter",(-.043,0,.103),parts)
    x,y=.179,.115
    cyl("Tonearm mount",(x,y,.097),.029,.026,m["Brushed gold"],48,.004)
    arm=[cyl("Pivot", (x,y,.119),.023,.025,m["Chrome"],32,.004),
         rod("Counterweight neck",(x,y,.134),(x,.156,.134),.008,m["Chrome"]),
         rod("Counterweight",(x,.140,.134),(x,.173,.134),.014,m["Black lacquer"]),
         rod("S arm first",(x,.115,.133),(x-.015,-.015,.131),.005,m["Brass"]),
         rod("S arm second",(x-.015,-.015,.131),(.10,-.074,.131),.005,m["Brass"])]
    h=cube("Headshell",(.086,-.084,.128),(.038,.018,.008),m["Black lacquer"],.002);h.rotation_euler.z=.82;arm.append(h)
    needle=group("Needle",(.068,-.093,.118),[rod("Stylus",(.079,-.087,.124),(.068,-.093,.111),.00125,m["Chrome"],12)])
    arm.append(needle);group("Tonearm",(x,y,.125),arm)
    for x in (.15,.197):
        cyl("Control dial",(x,-.135,.092),.015,.012,m["Brass"],32,.002)
        cube("Index mark",(x,-.145,.0995),(.002,.010,.001),m["Black lacquer"],.0002)
def piano_console(m):
    # Keyboard aperture is intentionally free of input geometry.
    cube("Rear rail",(0,.124,.088),(1.29,.084,.145),m["Black lacquer"],.017)
    cube("Felt rail",(0,.075,.045),(1.18,.012,.022),m["Felt"],.002)
    cube("Brass rear trim",(0,.075,.068),(1.18,.004,.004),m["Brass"],.0005)
    for s in (-1,1):
        cube("Walnut cheek",(.636*s,-.037,.047),(.09,.32,.092),m["Walnut"],.017)
        grain(.60*s-.035,.60*s+.066,-.197,.018,.059,m["Wood satin"],9)
        cube("Metal cheek trim",(.591*s,-.04,.075),(.005,.271,.010),m["Brass"],.003)
    cube("Front lip",(0,-.213,.021),(1.30,.033,.035),m["Black lacquer"],.007)
    cube("Front brass trim",(0,-.229,.026),(1.265,.003,.004),m["Brass"],.0005)
def key_white(m):
    # Rear hinge at origin, rest of key extends toward viewer (-Y).
    group("WhiteKey", (0,0,0), [cube("Ivory keycap",(0,-.078,-.005),(.023,.156,.018),m["Ivory"],.0018),
                      cube("Lever",(0,-.073,-.016),(.021,.143,.008),m["Wood satin"],.001)])
def key_black(m):
    pts=[(-.0065,0),(.0065,0),(.0065,-.09),(.0049,-.098),(-.0049,-.098),(-.0065,-.09)]
    o=outline("Ebony keycap",pts,.010,.024,m["Black lacquer"],.002)
    group("BlackKey",(0,0,0),[o,cube("Key lever",(0,-.043,-.005),(.011,.09,.010),m["Wood satin"],.0008)])
def record_sleeve(m):
    # Vertical jacket, front = -Y; paper inner sleeve peeks from top.
    cube("Sleeve back",(0,.004,.165),(.325,.007,.32),m["Midnight"],.0017)
    cube("Paper inner",(0,-.0005,.174),(.296,.004,.316),m["Paper"],.0012)
    cube("Sleeve cover",(0,-.006,.165),(.325,.005,.32),m["Teal"],.001)
    cyl("Graphic disc",(0,-.0093,.165),.109,.001,m["Midnight"],64,0,rot=(pi/2,0,0))
    torus("Graphic ring",(0,-.010,.165),.091,.0025,m["Brass"],(pi/2,0,0),64,6)
    cyl("Graphic label", (0,-.0099,.165),.032,.002,m["Seafoam"],64,0,(pi/2,0,0))
    for i in range(7):
        cube("Keyboard graphic",(-.12+i*.04,-.010,.055),(.035,.001,.037),m["Paper"],.0006)
def grand_piano(m):
    pts=[(-.77,-.64),(.77,-.64),(.77,-.24),(.68,.13),(.49,.50),(.38,.77),(.49,1.10),(.48,1.36),(.24,1.62),(-.17,1.66),(-.48,1.50),(-.71,1.11),(-.77,.65)]
    pts=smooth_outline(pts,4)
    black=mat("Grand ebony lacquer",(.008,.009,.010),.08,.21)
    outline("Lacquer soundboard body",pts,.83,.19,black,.026)
    outline("Open-brass rim",[(x*.92,y*.94+.03) for x,y in pts],.94,.028,m["Brass"],.008)
    outline("Lid",[(x*.985,y*.98) for x,y in pts],.98,.034,black,.009)
    # Lid pivot represented as separate node; rest angle closed.
    lid=bpy.data.objects.get("Lid");hinge=group("LidHinge",(-.77,.3,.98),[lid]);hinge.rotation_euler.y=-.36
    rod("Lid prop",(.54,.12,.95),(.46,.12,1.43),.012,m["Brass"])
    cube("Ivory key bed",(0,-.715,.85),(1.39,.25,.10),m["Black lacquer"],.018)
    for i in range(36):
        cube("White key",(-.665+i*.038,-.719,.91),(.036,.239,.052),m["Ivory"],.002)
        if i%7 in (0,1,3,4,5) and i<35:
            cube("Black key",(-.646+i*.038,-.661,.95),(.022,.132,.037),m["Black lacquer"],.002)
    cube("Felt rail",(0,-.582,.928),(1.39,.012,.016),m["Felt"],.003)
    for x,y in [(-.65,-.46),(.65,-.46),(-.12,1.34)]:
        rod("Tapered leg",(x,y,.71),(x,y,.04),.047,m["Black lacquer"],24)
        cyl("Caster",(x,y,.023),.047,.046,m["Brass"],24,.003)
    cube("Pedal carriage",(0,-.06,.24),(.24,.06,.43),m["Black lacquer"],.015)
    for i in (-1,0,1):
        o=cube("Pedal",(.065*i,-.14,.047),(.041,.21,.031),m["Brass"],.008)
        group("PedalPivot"+str(i),(.065*i,-.05,.047),[o])
    cube("Bench top",(0,-1.09,.49),(.63,.33,.095),m["Leather"],.025)
    for x in (-.25,.25):
        for y in (-1.20,-.98):
            rod("Bench leg",(x,y,.44),(x,y,.025),.025,m["Black lacquer"],16)
def bass(m):
    # Smooth-shaped carved bass silhouette, standing in XY with neck upward (Z).
    left=[(0,.13),(-.22,.20),(-.35,.4),(-.38,.65),(-.27,.88),(-.19,1.0),(-.25,1.15),(-.27,1.32),(-.18,1.47),(0,1.53)]
    pts=left+[(abs(x),z) for x,z in reversed(left[1:-1])]
    o=outline("Maple body",smooth_outline(pts,5),0,.205,m["Maple"],.030);o.rotation_euler.x=pi/2
    # Outline coordinates from XY rotate into XZ, origin front contact.
    sh=outline("Ebony tailpiece",[(-.073,.30),(.073,.30),(.038,.73),(-.038,.73)],.12,.017,m["Black lacquer"],.004);sh.rotation_euler.x=pi/2
    rod("Endpin",(0,0,0),(0,0,.21),.009,m["Chrome"])
    rod("Neck",(0,0,1.30),(0,0,1.93),.056,m["Wood satin"])
    f=outline("Fingerboard",[(-.052,1.18),(.052,1.18),(.034,1.91),(-.034,1.91)],.109,.018,m["Black lacquer"],.006);f.rotation_euler.x=pi/2
    sphere("Scroll",(0,0,1.985),(.11,.12,.19),m["Maple"])
    for s in (-1,1):
        for z in (1.91,2.00):
            rod("Tuning peg",(s*.03,0,z),(s*.086,0,z),.012,m["Brass"])
            sphere("Peg handle",(s*.095,0,z),(.035,.028,.047),m["Brass"],16)
        fpts=[(s*.18,-.111,1.12),(s*.205,-.111,1.07),(s*.183,-.111,1.015),(s*.162,-.111,.965),(s*.18,-.111,.93)]
        for j in range(len(fpts)-1):rod("F hole",fpts[j],fpts[j+1],.009,m["Black lacquer"],12)
        sphere("F hole curl",fpts[0],(.031,.009,.032),m["Black lacquer"],16)
        sphere("F hole curl",fpts[-1],(.031,.009,.032),m["Black lacquer"],16)
    cube("Bridge",(0,-.126,.86),(.26,.04,.08),m["Wood satin"],.009)
    for i in range(4):
        x=(i-1.5)*.031
        string=[rod("String lower",(x*.6,-.126,.40),(x,-.159,.90),.0013,m["Chrome"],12),
                rod("String upper",(x,-.159,.90),(x*.4,-.139,1.93),.0013,m["Chrome"],12)]
        group("String"+str(i+1),(x,-.159,.90),string)
def drum_shell(n,loc,r,d,m,rot=(0,0,0)):
    # Assembly rotation via group object preserves relative parts.
    a=[cyl(n+" shell",(0,0,0),r,d,m["Wood satin"],48,.003),
       cyl(n+" upper head",(0,0,d/2+.004),r*.988,.008,m["Drum head"],48,.002),
       cyl(n+" lower head",(0,0,-d/2-.003),r*.99,.008,m["Drum head"],48,.002),
       torus(n+" chrome hoop",(0,0,d/2+.006),r,.008,m["Chrome"],major=48,minor=6),
       torus(n+" lower hoop",(0,0,-d/2-.004),r,.008,m["Chrome"],major=48,minor=6)]
    for i in range(6):
        t=i*2*pi/6; p=(r*cos(t),r*sin(t));a.append(rod("Tension lug",(*p,-d*.35),(*p,d*.35),.009,m["Chrome"],12))
    p=group(n,(0,0,0),a);p.location=loc;p.rotation_euler=rot
def cymbal(n,x,y,z,r,m):
    rod(n+" stand",(x,y,.045),(x,y,z),.011,m["Chrome"])
    for t in (0,2*pi/3,4*pi/3):
        rod(n+" tripod",(x,y,.25),(x+cos(t)*.21,y+sin(t)*.21,.02),.009,m["Chrome"],12)
    a=[sphere(n+" bell",(x,y,z+.013),(r*.34,r*.34,.05),m["Brass"],24),
       sphere(n+" disk",(x,y,z),(r*2,r*2,.025),m["Brass"],48),
       torus(n+" edge",(x,y,z),r,.002,m["Brushed gold"],major=64,minor=5)]
    group(n+"Pivot",(x,y,z),a)
def drums(m):
    drum_shell("Kick",(0,0,.34),.33,.31,m,(pi/2,0,0))
    for s in (-1,1):
        rod("Kick spur",(s*.26,-.06,.2),(s*.40,-.16,.025),.014,m["Chrome"])
    drum_shell("Snare",(-.48,.04,.64),.17,.11,m)
    rod("Snare stand",(-.48,.04,.05),(-.48,.04,.55),.016,m["Chrome"])
    drum_shell("Tom",(.09,.05,.82),.16,.17,m,(.13,0,0))
    drum_shell("Floor tom",(.49,.08,.44),.205,.35,m)
    for t in (0,2*pi/3,4*pi/3):
        rod("Floor tom leg",(.49+.19*cos(t),.08+.19*sin(t),.36),(.49+.19*cos(t),.08+.19*sin(t),.025),.013,m["Chrome"])
    cymbal("HiHat",-.79,.18,.94,.187,m)
    cyl("HiHat lower",(-.79,.18,.922),.187,.007,m["Brass"],64,.002)
    cymbal("Ride",.58,.34,1.15,.27,m)
    for i in (-1,1):
        group("Stick"+str(i),(i*.10,-.05,.92),[rod("Wood drumstick",(i*.10,-.05,.92),(i*.27,-.27,.94),.008,m["Wood highlight"])])
def amp(m):
    glass=m["Glass"].node_tree.nodes.get("Principled BSDF")
    glass.inputs["Transmission Weight"].default_value=.88
    glass.inputs["IOR"].default_value=1.45
    glass.inputs["Roughness"].default_value=.15
    glass.inputs["Metallic"].default_value=0
    glow=m["Tube orange"].node_tree.nodes.get("Principled BSDF")
    glow.inputs["Emission Color"].default_value=(.75,.22,.025,1)
    glow.inputs["Emission Strength"].default_value=.35
    cube("Walnut amp housing",(0,0,.205),(.47,.28,.4),m["Walnut"],.023)
    cube("Woven speaker grille",(0,-.145,.175),(.414,.012,.268),m["Grille"],.01)
    for i in range(20):
        cube("Grille rib",(-.191+i*.02,-.153,.175),(.0025,.0015,.24),m["Charcoal"],.0005)
    cube("Brass control panel",(0,-.145,.345),(.417,.015,.077),m["Brass"],.006)
    for i in range(5):
        x=-.13+i*.065
        o=cyl("Knob",(x,-.16,.345),.02,.016,m["Black lacquer"],32,.002,(pi/2,0,0))
        group("Dial"+str(i),(x,-.15,.345),[o, cube("Pointer",(x,-.170,.357),(.002,.002,.011),m["Ivory"],0)])
    for x in (-.12,0,.12):
        cyl("Glass tube",(x,.06,.437),.025,.071,m["Glass"],32,.003)
        cyl("Tube amber core",(x,.06,.458),.009,.035,m["Tube orange"],24,.001)
    for x in (-.18,.18):
        for y in (-.09,.09):cyl("Rubber foot",(x,y,.008),.022,.016,m["Rubber"],24,.002)
def vu(m):
    cube("VU housing",(0,0,.082),(.23,.067,.163),m["Walnut"],.012)
    cube("Bezel",(0,-.036,.082),(.202,.012,.133),m["Brass"],.01)
    cube("Warm dial face",(0,-.043,.082),(.177,.004,.111),m["Cream"],.007)
    for i in range(11):
        a=math.radians(34+11.2*i)
        x=.075*cos(a);z=.035+.075*sin(a)
        rod("Tick",(x,-.046,z),(.066*cos(a),-.046,.035+.066*sin(a)),.0012,m["Red"] if i<3 else m["Midnight"],8)
    a=math.radians(121)
    group("Needle",(0,-.047,.035),[rod("Needle pointer",(0,-.047,.035),(.069*cos(a),-.047,.035+.069*sin(a)),.0014,m["Red"],12),sphere("Needle hub",(0,-.047,.035),(.012,.003,.012),m["Midnight"],16)])
def light(m):
    cyl("Floor base",(0,0,.018),.19,.035,m["Black lacquer"],48,.005)
    rod("Stand",(0,0,.035),(0,0,1.40),.018,m["Brass"],24)
    rod("Crossbar",(0,0,1.40),(.24,0,1.40),.012,m["Brass"])
    # Shade as hollow cone with separate bulb and opaque reflector.
    parts=[]
    bpy.ops.mesh.primitive_cone_add(vertices=64,radius1=.14,radius2=.056,depth=.19,location=(.24,0,1.32));o=name(bpy.context.object,"Brass reflector");assign(o,m["Brass"]);bevel(o,.003,3);parts.append(o)
    parts+=[cyl("Diffuser",(.24,0,1.224),.127,.01,m["Ivory"],48,.003),sphere("Lamp socket",(.24,0,1.425),(.11,.11,.11),m["Black lacquer"],24)]
    group("LampHead",(.24,0,1.40),parts)
def stage(m):
    cube("Studio stage floor",(0,0,.045),(4.5,3.2,.09),m["Walnut"],.03)
    for i in range(15):
        cube("Floor seam",(-2.09+i*.3,0,.093),(.005,3.0,.0015),m["Endgrain"],0)
    cube("Rear wall",(0,1.48,1.35),(4.5,.14,2.65),m["Charcoal"],.025)
    for s in (-1,1):
        for i in range(12):
            cube("Acoustic absorption slat",(s*(1.03+i*.095),1.372,1.45),(.047,.063,2.3),m["Wood satin"],.003)
    # Curtain with repeated sculptural vertical folds.
    for i in range(25):
        x=-.97+i*.081
        cyl("Curtain fold",(x,1.31+.025*sin(i),1.42),.055,2.34,m["Curtain"],16,.002)
    rod("Curtain track",(-1.02,1.28,2.63),(1.02,1.28,2.63),.022,m["Brass"],24)
    for s in (-1,1):
        cube("Warm footlight",(s*1.82,1.28,.13),(.5,.064,.06),m["Cream"],.01)
    cube("Stage brass edge",(0,-1.60,.070),(4.35,.008,.018),m["Brass"],.002)

ASSETS={
 "turntable_walnut":(turntable,"A",(.85,-1.15,.95),2048,["Platter","Tonearm","Needle"]),
 "vinyl_record":(vinyl,"A",(.0,-.6,1.8),2048,["Record"]),
 "piano_console":(piano_console,"A",(1,-1.6,1.2),2048,[]),
 "key_white":(key_white,"A",(.6,-1,.85),2048,["WhiteKey"]),
 "key_black":(key_black,"A",(.6,-1,.85),2048,["BlackKey"]),
 "record_sleeve":(record_sleeve,"A",(.4,-1.5,.35),1024,[]),
 "grand_piano":(grand_piano,"B",(1.0,-1.8,1.25),2048,["LidHinge","PedalPivot-1","PedalPivot0","PedalPivot1"]),
 "upright_bass":(bass,"B",(.45,-1.5,.40),2048,["String1","String2","String3","String4"]),
 "jazz_drum_kit":(drums,"B",(.9,-1.7,1.05),2048,["HiHatPivot","RidePivot","Stick-1","Stick1"]),
 "tube_amp":(amp,"B",(.65,-1.5,.8),2048,[f"Dial{i}" for i in range(5)]),
 "vu_meter":(vu,"B",(.2,-1.7,.45),2048,["Needle"]),
 "studio_stage":(stage,"C",(.08,-1.85,.85),2560,[]),
 "studio_light":(light,"C",(.7,-1.5,.45),2048,["LampHead"]),
}
def bounds():
    bpy.context.view_layer.update();pts=[]
    for o in bpy.context.scene.objects:
        if o.type=="MESH": pts+= [o.matrix_world@Vector(p) for p in o.bound_box]
    return Vector(tuple(min(p[i] for p in pts) for i in range(3))),Vector(tuple(max(p[i] for p in pts) for i in range(3)))
def camera_setup(direction,res,lo,hi,wide=False):
    sc=bpy.context.scene; center=(lo+hi)/2;span=max(hi-lo)
    d=Vector(direction).normalized();bpy.ops.object.camera_add(location=center+d*span*3.0);cam=bpy.context.object;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type="ORTHO";sc.camera=cam; bpy.context.view_layer.update()
    inv=cam.matrix_world.inverted()
    corners=[inv@Vector((x,y,z)) for x in (lo.x,hi.x) for y in (lo.y,hi.y) for z in (lo.z,hi.z)]
    width=max(p.x for p in corners)-min(p.x for p in corners);height=max(p.y for p in corners)-min(p.y for p in corners)
    sc.render.resolution_x=res;sc.render.resolution_y=1440 if wide else res;aspect=sc.render.resolution_x/sc.render.resolution_y
    cam.data.ortho_scale=max(width,height*aspect)*1.115
    # Studio lighting: broad softbox above/front, warm fill and cool rear rim.
    for n,offset,energy,color,size in [
        ("Key",(-1,-1,1.6),85,(1,.83,.64),1.5),
        ("Fill",(1,-.45,.9),38,(.68,.84,1),1.45),
        ("Rim",(.4,1.2,1.2),118,(.72,1,.9),.8)]:
        pos=center+Vector(offset)*span
        bpy.ops.object.light_add(type="AREA",location=pos);o=bpy.context.object;o.name=n;o.rotation_euler=(center-o.location).to_track_quat('-Z','Y').to_euler()
        o.data.energy=energy*span**2;o.data.color=color;o.data.shape="DISK";o.data.size=size*span
    sc.world.use_nodes=True;sc.world.node_tree.nodes["Background"].inputs[0].default_value=(.17,.22,.23,1);sc.world.node_tree.nodes["Background"].inputs[1].default_value=.24
    sc.render.engine="CYCLES";sc.cycles.samples=16;sc.cycles.adaptive_threshold=.15;sc.cycles.adaptive_min_samples=6;sc.cycles.use_denoising=False;sc.cycles.transparent_max_bounces=4;sc.cycles.max_bounces=5
    sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.image_settings.color_depth='8'
    sc.view_settings.view_transform="AgX";sc.view_settings.exposure=-.35;sc.render.resolution_percentage=100
def animate(id):
    # Rest frame 1 and named local-space clips. Clients opt in to playback.
    sc=bpy.context.scene;sc.render.fps=30
    clips=[]
    def local_rot(part,clip,axis,keys):
        o=bpy.data.objects.get(part)
        if not o:return
        r=o.rotation_euler.copy()
        for frame,a in keys:
            o.rotation_euler=r;o.rotation_euler[axis]+=a;o.keyframe_insert("rotation_euler",frame=frame)
        o.animation_data.action.name=clip
        # Ensure constant angular velocity for platter.
        if clip.endswith("Spin"):
            try:
                for fc in o.animation_data.action.fcurves:
                    for kp in fc.keyframe_points:kp.interpolation="LINEAR"
            except AttributeError:pass
        clips.append(clip)
    if id=="turntable_walnut":local_rot("Platter","PlatterSpin",2,[(1,0),(19,2*pi/3),(37,4*pi/3),(55,2*pi)])
    if id=="vinyl_record":local_rot("Record","RecordSpin",2,[(1,0),(19,2*pi/3),(37,4*pi/3),(55,2*pi)])
    if id=="key_white":local_rot("WhiteKey","WhiteKeyPress",0,[(1,0),(4,.025),(8,0)])
    if id=="key_black":local_rot("BlackKey","BlackKeyPress",0,[(1,0),(4,.035),(8,0)])
    sc.frame_set(1)
    return clips
def glb_info(path):
    with path.open("rb") as f:
        magic,ver,length=struct.unpack("<4sII",f.read(12));assert magic==b"glTF" and ver==2
        size,tag=struct.unpack("<II",f.read(8));assert tag==0x4e4f534a
        g=json.loads(f.read(size));assert not any(i.get("uri") for i in g.get("images",[]))
    triangles=0
    for mesh in g["meshes"]:
        for p in mesh["primitives"]:
            triangles+=g["accessors"][p["indices"]]["count"]//3
    return triangles,{n.get("name") for n in g["nodes"]},{a.get("name") for a in g.get("animations",[])}
def build(id, verbose=True):
    create,tier,direction,res,parts=ASSETS[id]
    clear();m=palette();create(m)
    clips=animate(id)
    lo,hi=bounds()
    model=OUT/"models"/f"{id}.glb";poster=OUT/"posters"/f"{id}.png"
    bpy.ops.export_scene.gltf(filepath=str(model),export_format='GLB',export_yup=True,export_apply=True,export_cameras=False,export_lights=False)
    tris,nodes,animations=glb_info(model);assert set(parts)<=nodes,(id,set(parts)-nodes)
    camera_setup(direction,res,lo,hi,id=="studio_stage")
    bpy.context.scene.render.filepath=str(poster);bpy.ops.render.render(write_still=True)
    # Rendered downsizing using Blender image operations; no external artwork.
    im=bpy.data.images.load(str(poster));im.scale(256,256 if id!="studio_stage" else 144)
    im.filepath_raw=str(OUT/"thumbs"/f"{id}.png");im.file_format="PNG";im.save();bpy.data.images.remove(im)
    entry=dict(id=id,version="1.0.0",priority=tier,model=f"models/{id}.glb",poster=f"posters/{id}.png",thumbnail=f"thumbs/{id}.png",parts=parts,animations=sorted(animations),bytes=model.stat().st_size,posterBytes=poster.stat().st_size,triangles=tris, dimensionsMetres=[round(float(v),5) for v in (hi.x-lo.x,hi.z-lo.z,hi.y-lo.y)],credit="Original procedural studio props for Voicing Combo",license="Project-original", axes="glTF Y up, front +Z", cameraDirectionBlender=list(direction))
    if id=="turntable_walnut" and shutil.which("convert"):
        hp=OUT/"thumbs"/"turntable_walnut_768.webp"
        subprocess.run(["convert",str(poster),"-resize","768x768","-quality","90","-define","webp:alpha-quality=95","-define","webp:method=6",str(hp)],check=True)
        entry["highThumbnail"]="thumbs/turntable_walnut_768.webp"
    print("STUDIO BUILT",id,entry,flush=True)
    return entry
def cover(id,i):
    clear();m=palette()
    colors=[(.02,.22,.18),(.28,.08,.055),(.12,.18,.29),(.25,.11,.30),(.08,.26,.25),(.23,.20,.07),(.07,.13,.22),(.31,.15,.055),(.1,.24,.13),(.23,.06,.095),(.09,.19,.29),(.16,.22,.12)]
    color=colors[i];base=mat("Edition color",tuple(c*.35 for c in color),0,.65)
    cube("Jacket print",(0,0,.007),(1,1,.012),base,.012)
    # Abstract artwork: offset vinyl record, gold pressed groove ring, three voice-leading stripes, piano motif.
    x=-.12+.05*(i%3);y=.10-.04*(i%4)
    cyl("Record icon",(x,y,.017),.313,.007,m["Midnight"],96,.001)
    for j in range(5):torus("Print circle",(x,y,.022),.13+j*.042,.0018,m["Wood highlight"],major=64,minor=5)
    cyl("Label",(x,y,.023),.108,.007,m["Cream"],64,.0005)
    cyl("Center",(x,y,.028),.017,.003,m["Midnight"],32,0)
    for j in range(9):
        cube("Printed piano white",(-.35+j*.086,-.354,.022),(.075,.15,.003),m["Paper"],.002)
        if j%7 in (0,1,3,4,5) and j<8:cube("Printed piano black",(-.306+j*.086,-.314,.027),(.042,.078,.005),m["Midnight"],.001)
    for j,col in enumerate(["Seafoam","Brass","Ivory"]):
        rod("Voice line",(.225,.25-j*.06,.021),(.43,.33-j*.09,.021),.007,m[col],12)
    lo,hi=bounds();camera_setup((0,0,1),1024,lo,hi)
    sc=bpy.context.scene
    # Flat print materials: not affected by studio softboxes, keep LP art legible at 80px.
    for material in M.values():
        nodes=material.node_tree.nodes;links=material.node_tree.links
        em=nodes.new("ShaderNodeEmission");em.inputs["Color"].default_value=material.diffuse_color;em.inputs["Strength"].default_value=1
        links.new(em.outputs[0],nodes.get("Material Output").inputs["Surface"])
    sc.cycles.samples=4;sc.view_settings.exposure=0.;sc.view_settings.view_transform="Standard";sc.render.film_transparent=True
    p=OUT/"covers"/f"cover_{id}.png";sc.render.filepath=str(p);bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(str(p));im.scale(256,256);im.filepath_raw=str(OUT/"thumbs"/f"cover_{id}.png");im.file_format="PNG";im.save();bpy.data.images.remove(im)
    print("STUDIO COVER",id,flush=True)

def main():
    wanted=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else list(ASSETS)+["covers"]
    manifest=Path(os.getenv("STUDIO_MANIFEST",str(OUT/"manifest.json")));state=json.loads(manifest.read_text()) if manifest.exists() else {"version":"1.0.0","assets":[],"covers":[]}
    for id in wanted:
        if id=="covers":
            ids=["C","F","Bb","Eb","Ab","Db","Gb","B","E","A","D","G"]
            for i,key in enumerate(ids):
                cover(key,i)
                state["covers"]=[x for x in state["covers"] if x["id"]!="cover_"+key]+[dict(id="cover_"+key,poster=f"covers/cover_{key}.png",thumbnail=f"thumbs/cover_{key}.png",license="Project-original",credit="Original procedural print artwork")]
                manifest.write_text(json.dumps(state,indent=2)+"\n")
            continue
        ent=build(id);state["assets"]=[a for a in state["assets"] if a["id"]!=id]+[ent];manifest.write_text(json.dumps(state,indent=2)+"\n")
if __name__=="__main__":main()
