"""Original Least Concern rainbow-trout game model. Visual art, no external assets."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw

OUT=Path(__file__).resolve().parent
W=H=512
rng=np.random.default_rng(151)
BH=372
xx,yy=np.meshgrid(np.arange(W),np.arange(BH));u=xx/(W-1);v=yy/(BH-1);vertical=np.cos(v*math.tau)
top=np.array([70,94,68]);flank=np.array([173,181,164]);belly=np.array([219,213,190]);stripe=np.array([180,100,116]);
dorsal=np.clip((vertical-.10)/.90,0,1)**.7; belly_mix=np.clip((-vertical-.16)/.84,0,1)
rgb=flank+(top-flank)*dorsal[...,None]+(belly-flank)*belly_mix[...,None]
stripe_amt=np.exp(-((vertical+.04)/.22)**2)*.78*np.clip((.98-u)*12,0,1)*np.clip(u*18,0,1)
rgb=rgb*(1-stripe_amt[...,None])+stripe*stripe_amt[...,None]
# A restrained optical scale pattern. Slight stagger so the body reads as fish skin, not tiles.
scales=(np.cos(xx*.82+np.floor(yy/8)*math.pi)+np.cos(yy*1.14))*.85
grain=rng.normal(0,2,(BH,W));rgb+=(scales+grain)[...,None]
rgb+=np.sin(u*19+v*13)[...,None]*2.2
atlas=Image.new('RGB',(W,H),(91,105,75));atlas.paste(Image.fromarray(np.clip(rgb,0,255).astype('uint8')),(0,0));d=ImageDraw.Draw(atlas)
# Dark freckles are embedded in the texture and appear on both flanks and the back.
for i in range(330):
    x=float(rng.uniform(14,446));y=float(rng.uniform(0,BH-1));ycos=math.cos(y/(BH-1)*math.tau)
    if ycos<-.12 or rng.random()>np.clip((ycos+.2)*.87,.12,.95):continue
    r=float(rng.uniform(.6,2.2)); c=tuple(int(k) for k in rng.integers(32,64,3));d.ellipse((x-r,y-r,x+r,y+r),fill=c)
# Bilateral gill and mouth markings on the front flank.
for side in [1,-1]:
    def p(x,y):return (x,int((.25+side*y if side==1 else .75+side*y)*BH))
    # Gill cover has a gently bowed edge; not a heavy outlined cartoon stroke.
    d.line([p(413,-.13),p(402,-.085),p(405,-.015),p(416,.055),p(430,.1)],fill=(91,106,88),width=2)
    d.line([p(473,.012),p(491,.035),p(507,.016)],fill=(84,82,67),width=2)

# Fin atlas: green-brown translucent-looking color with fine structural rays and spots.
for y in range(382,483):
    t=(y-382)/101;c=tuple(int(a*(1-t)+b*t) for a,b in zip((125,131,104),(70,82,62)));d.line((0,y,511,y),fill=c)
for i in range(24):
    x=8+i*21;d.line((256,382,x,481),fill=(101,113,83),width=1)
for i in range(40):
    x=int(rng.integers(0,W));y=int(rng.integers(395,477));r=int(rng.integers(1,3));d.ellipse((x-r,y-r,x+r,y+r),fill=(54,65,47))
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
xs=np.array([-.166,-.148,-.12,-.08,-.04,.02,.07,.11,.15,.177,.20,.218,.224]);rys=np.array([.010,.014,.025,.039,.048,.051,.048,.043,.034,.025,.019,.014,.009]);rzs=np.array([.007,.009,.013,.019,.025,.028,.027,.024,.021,.017,.013,.009,.005]);ys=np.array([.001,.002,.002,0,0,0,0,-.002,-.004,-.007,-.009,-.011,-.011])
def body_point(x,a):return np.array([x,float(np.interp(x,xs,ys))+float(np.interp(x,xs,rys))*math.cos(a),float(np.interp(x,xs,rzs))*math.sin(a)])
nr=26;ns=24;xvalues=np.linspace(xs[0],xs[-1],nr)
for k,x in enumerate(xvalues):
    for j in range(ns+1):
        a=math.tau*j/ns;p=body_point(x,a);t=body_point(min(x+.0005,xs[-1]),a)-body_point(max(x-.0005,xs[0]),a);cross=body_point(x,a+.001)-body_point(x,a-.001);n=np.cross(t,cross);n/=max(np.linalg.norm(n),1e-10)
        radial=np.array([0,p[1]-np.interp(x,xs,ys),p[2]])
        if n@radial<0:n=-n
        add(p,n,(.003+.991*k/(nr-1),.003+.719*j/ns))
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

fin([(-.161,.010,0),(-.191,.035,0),(-.214,.049,0),(-.225,.050,0),(-.221,.035,0),(-.211,.018,0),(-.205,0,0),(-.211,-.018,0),(-.221,-.037,0),(-.225,-.044,0),(-.212,-.043,0),(-.194,-.028,0),(-.162,-.010,0)],[-.161,0,0],[-.225,0,0])
fin([(.062,.046,0),(.043,.068,0),(.024,.080,0),(.009,.082,0),(-.006,.078,0),(-.025,.062,0),(-.045,.049,0),(-.06,.042,0)],[.035,.048,0],[.006,.08,0])
fin([(-.080,.034,0),(-.104,.049,0),(-.122,.039,0),(-.126,.024,0)],[-.09,.03,0],[-.104,.049,0])
fin([(-.06,-.035,0),(-.086,-.059,0),(-.110,-.055,0),(-.139,-.021,0)],[-.07,-.033,0],[-.096,-.059,0])
for side in [-1,1]:
    fin([(.105,-.013,.019*side),(.082,-.036,.031*side),(.045,-.049,.042*side),(.025,-.038,.031*side),(.067,-.018,.022*side)],[.105,-.013,.019*side],[.045,-.049,.042*side])
    fin([(-.018,-.039,.015*side),(-.044,-.061,.022*side),(-.074,-.054,.028*side),(-.066,-.038,.015*side)],[-.018,-.039,.015*side],[-.056,-.06,.024*side])

# Convex eye disks on both sides; ring and pupil share the same texture atlas.
def eye(side):
    cx=.171;cy=.007;cz=.0185*side;seg=16;radii=[.0067,.0053,.0028];depths=[0,.0016,.0026];rings=[]
    for k,r in enumerate(radii):
        rings.append([add([cx+r*math.cos(math.tau*j/seg),cy+r*math.sin(math.tau*j/seg),cz+side*depths[k]],[0,0,side],(.1 if k<2 else .46,.977)) for j in range(seg)])
    for k in range(len(rings)-1):
        for j in range(seg):a=rings[k][j];b=rings[k][(j+1)%seg];c=rings[k+1][(j+1)%seg];d=rings[k+1][j];tri(a,b,c);tri(a,c,d)
    center=add([cx,cy,cz+side*.0029],[0,0,side],(.46,.977))
    for j in range(seg):tri(center,rings[-1][j],rings[-1][(j+1)%seg])
for side in [-1,1]:eye(side)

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
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Rainbow trout'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'doubleSided':True,'name':'Rainbow trout scales and fins','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':.06,'roughnessFactor':.48}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-fish-rainbow-trout.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Render the actual mesh with texture sampling, depth test and smooth normals.
CW,CH=850,620;direction=np.array([.10,.19,1.0]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]-=(screen[:,:2].min(0)+screen[:,:2].max(0))/2;screen[:,:2]*=1500;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas.convert('RGB'));light=np.array([-.35,.52,1.0]);light/=np.linalg.norm(light);half=light+direction;half/=np.linalg.norm(half)
for tri in idx.reshape(-1,3):
    s=screen[tri];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];normal=wa[...,None]*norm[tri[0]]+wb[...,None]*norm[tri[1]]+wc[...,None]*norm[tri[2]];normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8);normal=np.where((normal@direction)[...,None]<0,-normal,normal);color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.35+.65*np.maximum(0,normal@light);shine=np.maximum(0,normal@half)**22*20;depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade[mask,None]+shine[mask,None],0,255)
Image.fromarray(render).save(OUT/'lc-fish-rainbow-trout-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 512x512 atlas')


