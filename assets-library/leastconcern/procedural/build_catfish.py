"""Original Least Concern catfish game model. Visual art, no external assets."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw

OUT=Path(__file__).resolve().parent
W=H=512
rng=np.random.default_rng(151)
BH=372
xx,yy=np.meshgrid(np.arange(W),np.arange(BH));u=xx/(W-1);v=yy/(BH-1);vertical=np.cos(v*math.tau)
top=np.array([69,68,60]);flank=np.array([133,128,112]);belly=np.array([203,194,173]);stripe=np.array([116,112,98]);
dorsal=np.clip((vertical-.10)/.90,0,1)**.7; belly_mix=np.clip((-vertical-.16)/.84,0,1)
rgb=flank+(top-flank)*dorsal[...,None]+(belly-flank)*belly_mix[...,None]
stripe_amt=np.exp(-((vertical+.02)/.19)**2)*.04
rgb=rgb*(1-stripe_amt[...,None])+stripe*stripe_amt[...,None]
# A restrained optical scale pattern. Slight stagger so the body reads as fish skin, not tiles.
scales=np.zeros_like(xx,dtype=float)
grain=rng.normal(0,1.5,(BH,W));rgb+=(scales+grain)[...,None]
rgb+=np.sin(u*19+v*13)[...,None]*2.2
atlas=Image.new('RGB',(W,H),(91,105,75));atlas.paste(Image.fromarray(np.clip(rgb,0,255).astype('uint8')),(0,0));d=ImageDraw.Draw(atlas)
# Subtle mottling across the smooth skin, no scale pattern.
for i in range(45):
    x=float(rng.uniform(18,425));y=float(rng.uniform(0,BH-1));ycos=math.cos(y/(BH-1)*math.tau)
    if ycos<-.14:continue
    r=float(rng.uniform(.5,1.8)); d.ellipse((x-r,y-r,x+r,y+r),fill=(89,85,77))
# Bilateral gill and mouth markings on the front flank.
for side in [1,-1]:
    def p(x,y):return (x,int((.25+side*y if side==1 else .75+side*y)*BH))
    # Gill cover has a gently bowed edge; not a heavy outlined cartoon stroke.
    d.line([p(383,-.13),p(370,-.075),p(375,.005),p(390,.08),p(405,.12)],fill=(83,80,72),width=2)
    d.line([p(507,.055),p(483,.079),p(462,.093),p(437,.084)],fill=(53,50,47),width=3)
    d.line([p(503,.066),p(480,.087),p(460,.104),p(440,.092)],fill=(164,154,131),width=1)

# Fin atlas: green-brown translucent-looking color with fine structural rays and spots.
for y in range(382,483):
    t=(y-382)/101;c=tuple(int(a*(1-t)+b*t) for a,b in zip((121,115,99),(68,65,57)));d.line((0,y,511,y),fill=c)
for i in range(24):
    x=8+i*21;d.line((256,382,x,481),fill=(94,88,77),width=1)
for i in range(12):
    x=int(rng.integers(0,W));y=int(rng.integers(395,477));r=int(rng.integers(1,3));d.ellipse((x-r,y-r,x+r,y+r),fill=(66,62,55))
# Eye swatches: bronze iris, deep black pupil, and eye-edge highlight.
d.rectangle((0,488,169,511),fill=(154,124,65));d.rectangle((170,488,339,511),fill=(18,22,20));d.rectangle((340,488,511,511),fill=(198,192,160))
atlas=atlas.quantize(colors=160)
P=[];N=[];UV=[];I=[]

def add(p,n,uv):P.append(np.asarray(p,float));N.append(np.asarray(n,float));UV.append(uv);return len(P)-1
def tri(a,b,c,normal=None):
    p,q,r=[P[i] for i in (a,b,c)];ref=np.mean([N[a],N[b],N[c]],axis=0) if normal is None else normal
    if np.dot(np.cross(q-p,r-p),ref)<0:b,c=c,b
    I.extend((a,b,c))

# The existing fishing renderer expects head +X / tail -X, centered vertically at runtime.
xs=np.array([-.224,-.202,-.17,-.12,-.06,.02,.09,.145,.195,.229,.258,.281,.293,.300]);rys=np.array([.012,.017,.024,.033,.043,.052,.053,.049,.041,.033,.028,.024,.019,.006]);rzs=np.array([.008,.011,.015,.022,.031,.042,.049,.052,.052,.050,.045,.037,.023,.005]);ys=np.array([.001,.001,.002,.002,0,-.003,-.004,-.007,-.009,-.011,-.014,-.016,-.018,-.020])
def body_point(x,a):return np.array([x,float(np.interp(x,xs,ys))+float(np.interp(x,xs,rys))*math.cos(a),float(np.interp(x,xs,rzs))*math.sin(a)])
ns=24;xvalues=np.sort(np.r_[xs,(xs[:-1]+xs[1:])/2]);nr=len(xvalues)
for k,x in enumerate(xvalues):
    for j in range(ns+1):
        a=math.tau*j/ns;p=body_point(x,a);t=body_point(min(x+.0005,xs[-1]),a)-body_point(max(x-.0005,xs[0]),a);cross=body_point(x,a+.001)-body_point(x,a-.001);n=np.cross(t,cross);n/=max(np.linalg.norm(n),1e-10)
        radial=np.array([0,p[1]-np.interp(x,xs,ys),p[2]])
        if n@radial<0:n=-n
        add(p,n,(.003+.991*(x-xs[0])/(xs[-1]-xs[0]),.003+.719*j/ns))
for k in range(nr-1):
    for j in range(ns):
        a=k*(ns+1)+j;b=a+ns+1;tri(a,b,a+1);tri(a+1,b,b+1)
for k,sign in [(0,-1),(nr-1,1)]:
    c=add([xvalues[k],np.interp(xvalues[k],xs,ys),0],[sign,0,0],(.01 if k==0 else .99,.3));a=k*(ns+1)
    for j in range(ns):tri(c,a+j,a+j+1,np.array([sign,0,0]))

# Thin, shaped fins with both sides visible. Each fan uses the shared fin atlas.
def fin(poly,root,tip):
    poly=[np.asarray(x,float) for x in poly];center=np.mean(poly,axis=0);axis=np.asarray(tip)-np.asarray(root);length=np.linalg.norm(axis);axis/=length;normal=np.cross(poly[1]-poly[0],poly[2]-poly[0]);normal/=np.linalg.norm(normal);perp=np.cross(normal,axis)
    def uv(p):return (float(np.clip(.5+np.dot(p-center,perp)/(length*1.6),.01,.99)),float(np.clip(.752+.185*np.dot(p-np.asarray(root),axis)/length,.752,.94)))
    ci=add(center,normal,uv(center));idx=[add(p,normal,uv(p)) for p in poly]
    for j in range(len(idx)):tri(ci,idx[j],idx[(j+1)%len(idx)],normal)

fin([(-.224,.012,0),(-.265,.045,0),(-.300,.057,0),(-.289,.028,0),(-.265,.0,0),(-.289,-.028,0),(-.300,-.051,0),(-.267,-.038,0),(-.224,-.012,0)],[-.224,0,0],[-.3,0,0])
# Single triangular dorsal fin and tiny fleshy adipose fin, with long anal fin behind.
fin([(.115,.047,0),(.092,.092,0),(.070,.072,0),(.038,.046,0),(.010,.043,0)],[.105,.045,0],[.092,.092,0])
fin([(-.098,.034,0),(-.116,.052,0),(-.139,.049,0),(-.156,.032,0),(-.170,.026,0)],[-.103,.034,0],[-.126,.052,0])
fin([(-.020,-.043,0),(-.065,-.060,0),(-.110,-.056,0),(-.155,-.043,0),(-.192,-.023,0)],[-.035,-.04,0],[-.091,-.06,0])
for side in [-1,1]:
    fin([(.167,-.022,.040*side),(.121,-.052,.067*side),(.081,-.061,.079*side),(.071,-.046,.060*side),(.128,-.026,.042*side)],[.167,-.022,.040*side],[.081,-.061,.079*side])
    fin([(.01,-.046,.022*side),(-.025,-.070,.040*side),(-.055,-.062,.043*side),(-.045,-.041,.023*side)],[.01,-.046,.022*side],[-.025,-.07,.040*side])

# Convex eye disks on both sides; ring and pupil share the same texture atlas.
def eye(side):
    cx=.228;cy=.009;cz=.040*side;seg=16;radii=[.006,.0047,.0026];depths=[0,.0016,.0023];rings=[]
    for k,r in enumerate(radii):
        rings.append([add([cx+r*math.cos(math.tau*j/seg),cy+r*math.sin(math.tau*j/seg),cz+side*depths[k]],[0,0,side],(.1 if k<2 else .46,.977)) for j in range(seg)])
    for k in range(len(rings)-1):
        for j in range(seg):a=rings[k][j];b=rings[k][(j+1)%seg];c=rings[k+1][(j+1)%seg];d=rings[k+1][j];tri(a,b,c);tri(a,c,d)
    center=add([cx,cy,cz+side*.0026],[0,0,side],(.46,.977))
    for j in range(seg):tri(center,rings[-1][j],rings[-1][(j+1)%seg])
for side in [-1,1]:eye(side)

# Individual curved barbels: tapered geometry, visible from side and three-quarter views.
def barbel(points,r0=.0021):
    pts=np.asarray(points,float);start=len(P);segments=len(pts);sides=5
    for k,p in enumerate(pts):
        t=pts[min(k+1,segments-1)]-pts[max(k-1,0)];t/=np.linalg.norm(t);axis=np.cross(t,[0,1,0]);axis/=np.linalg.norm(axis);other=np.cross(t,axis);radius=r0*(1-.88*k/(segments-1))
        for j in range(sides):
            a=math.tau*j/sides;n=axis*math.cos(a)+other*math.sin(a);add(p+radius*n,n,(.4,.87))
    for k in range(segments-1):
        for j in range(sides):
            a=start+k*sides+j;b=start+k*sides+(j+1)%sides;c=b+sides;d=a+sides;tri(a,b,c);tri(a,c,d)

for side in [-1,1]:
    barbel([(.271,-.025,.039*side),(.248,-.038,.061*side),(.190,-.056,.080*side),(.124,-.073,.087*side),(.073,-.089,.083*side)],.0022)
    barbel([(.277,-.033,.026*side),(.266,-.050,.043*side),(.237,-.073,.050*side),(.200,-.089,.049*side)],.0016)
    barbel([(.291,-.027,.010*side),(.295,-.047,.023*side),(.284,-.065,.030*side),(.260,-.079,.032*side)],.0013)



pos=np.asarray(P,dtype='<f4');pos[:,0]-=(pos[:,0].min()+pos[:,0].max())/2;pos[:,2]-=(pos[:,2].min()+pos[:,2].max())/2;pos[:,1]-=pos[:,1].min()
norm=np.asarray(N,dtype='<f4');uv=np.asarray(UV,dtype='<f4');idx=np.asarray(I,dtype='<u2')
img=io.BytesIO();atlas.save(img,format='PNG',optimize=True)
parts=[];views=[]
def append(data,target=None):
    start=sum(len(b) for b in parts);raw=bytes(data);parts.append(raw+b'\0'*(-len(raw)%4));v={'buffer':0,'byteOffset':start,'byteLength':len(raw)}
    if target:v['target']=target
    views.append(v)
for a,t in [(pos,34962),(norm,34962),(uv,34962),(idx,34963)]:append(a.tobytes(),t)
append(img.getvalue());blob=b''.join(parts)
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Catfish'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'doubleSided':True,'name':'Catfish scales and fins','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':.06,'roughnessFactor':.48}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-fish-catfish.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Render the actual mesh with texture sampling, depth test and smooth normals.
CW,CH=850,620;direction=np.array([.15,.23,1.0]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]-=(screen[:,:2].min(0)+screen[:,:2].max(0))/2;screen[:,:2]*=1090;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas.convert('RGB'));light=np.array([-.35,.52,1.0]);light/=np.linalg.norm(light);half=light+direction;half/=np.linalg.norm(half)
for tri in idx.reshape(-1,3):
    s=screen[tri];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];normal=wa[...,None]*norm[tri[0]]+wb[...,None]*norm[tri[1]]+wc[...,None]*norm[tri[2]];normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8);normal=np.where((normal@direction)[...,None]<0,-normal,normal);color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.35+.65*np.maximum(0,normal@light);shine=np.maximum(0,normal@half)**22*20;depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade[mask,None]+shine[mask,None],0,255)
Image.fromarray(render).save(OUT/'lc-fish-catfish-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 512x512 atlas')






