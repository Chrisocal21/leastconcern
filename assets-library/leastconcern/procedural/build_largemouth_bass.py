"""Original Least Concern largemouth-bass game model. Visual art, no external assets."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw

OUT=Path(__file__).resolve().parent
W=H=512
rng=np.random.default_rng(151)
BH=372
xx,yy=np.meshgrid(np.arange(W),np.arange(BH));u=xx/(W-1);v=yy/(BH-1);vertical=np.cos(v*math.tau)
top=np.array([55,75,40]);flank=np.array([143,151,93]);belly=np.array([221,216,175]);stripe=np.array([55,65,35]);
dorsal=np.clip((vertical-.10)/.90,0,1)**.7; belly_mix=np.clip((-vertical-.16)/.84,0,1)
rgb=flank+(top-flank)*dorsal[...,None]+(belly-flank)*belly_mix[...,None]
stripe_amt=np.exp(-((vertical+.02+.045*np.sin(u*32))/.19)**2)*(.62+.21*np.cos(u*91)+.07*np.sin(u*173))*np.clip((.89-u)*17,0,1)*np.clip(u*16,0,1)
rgb=rgb*(1-stripe_amt[...,None])+stripe*stripe_amt[...,None]
# A restrained optical scale pattern. Slight stagger so the body reads as fish skin, not tiles.
scales=(np.cos(xx*.82+np.floor(yy/8)*math.pi)+np.cos(yy*1.14))*.85
grain=rng.normal(0,2,(BH,W));rgb+=(scales+grain)[...,None]
rgb+=np.sin(u*19+v*13)[...,None]*2.2
atlas=Image.new('RGB',(W,H),(91,105,75));atlas.paste(Image.fromarray(np.clip(rgb,0,255).astype('uint8')),(0,0));d=ImageDraw.Draw(atlas)
# Fine olive mottling, plus broken irregular marks along the lateral band.
for i in range(65):
    x=float(rng.uniform(18,425));y=float(rng.uniform(0,BH-1));ycos=math.cos(y/(BH-1)*math.tau)
    if ycos<-.14:continue
    r=float(rng.uniform(.5,1.8)); d.ellipse((x-r,y-r,x+r,y+r),fill=(76,87,48))
# Bilateral gill and mouth markings on the front flank.
for side in [1,-1]:
    def p(x,y):return (x,int((.25+side*y if side==1 else .75+side*y)*BH))
    # Gill cover has a gently bowed edge; not a heavy outlined cartoon stroke.
    d.line([p(382,-.13),p(369,-.075),p(372,.005),p(388,.08),p(403,.12)],fill=(74,85,55),width=2)
    d.line([p(507,.023),p(481,.045),p(450,.068),p(421,.060)],fill=(55,62,43),width=3)
    d.line([p(503,.033),p(480,.054),p(450,.077),p(423,.068)],fill=(161,159,102),width=1)

# Fin atlas: green-brown translucent-looking color with fine structural rays and spots.
for y in range(382,483):
    t=(y-382)/101;c=tuple(int(a*(1-t)+b*t) for a,b in zip((124,132,77),(62,76,40)));d.line((0,y,511,y),fill=c)
for i in range(24):
    x=8+i*21;d.line((256,382,x,481),fill=(94,106,56),width=1)
for i in range(12):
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
xs=np.array([-.166,-.148,-.12,-.08,-.04,.02,.07,.11,.15,.177,.20,.218,.224,.228]);rys=np.array([.013,.017,.032,.047,.060,.067,.065,.057,.046,.034,.028,.023,.012,.003]);rzs=np.array([.008,.011,.018,.025,.032,.037,.037,.034,.029,.024,.020,.015,.008,.002]);ys=np.array([.002,.003,.003,.001,0,0,-.001,-.003,-.005,-.009,-.013,-.015,-.017,-.019])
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

fin([(-.161,.013,0),(-.190,.036,0),(-.214,.048,0),(-.225,.047,0),(-.225,.028,0),(-.217,.012,0),(-.216,0,0),(-.217,-.012,0),(-.225,-.03,0),(-.225,-.045,0),(-.208,-.043,0),(-.19,-.029,0),(-.162,-.012,0)],[-.161,0,0],[-.225,0,0])
# Anterior spiny dorsal: successive spine tips, then the separate softer rear lobe.
fin([(.088,.059,0),(.074,.084,0),(.061,.079,0),(.045,.104,0),(.032,.088,0),(.018,.105,0),(.006,.086,0),(-.009,.098,0),(-.021,.077,0),(-.035,.084,0),(-.050,.058,0)],[.072,.061,0],[.025,.105,0])
fin([(-.043,.054,0),(-.050,.077,0),(-.064,.084,0),(-.083,.080,0),(-.106,.055,0),(-.127,.025,0)],[-.047,.054,0],[-.073,.084,0])
fin([(-.056,-.052,0),(-.086,-.077,0),(-.106,-.072,0),(-.133,-.022,0)],[-.07,-.045,0],[-.096,-.077,0])
for side in [-1,1]:
    fin([(.115,-.014,.031*side),(.089,-.043,.042*side),(.057,-.063,.050*side),(.025,-.048,.040*side),(.077,-.020,.031*side)],[.115,-.014,.031*side],[.057,-.063,.050*side])
    fin([(.025,-.055,.014*side),(.004,-.085,.023*side),(-.025,-.074,.030*side),(-.018,-.052,.018*side)],[.025,-.055,.014*side],[.004,-.085,.023*side])

# Convex eye disks on both sides; ring and pupil share the same texture atlas.
def eye(side):
    cx=.168;cy=.015;cz=.0218*side;seg=16;radii=[.008,.0064,.0034];depths=[0,.0023,.0032];rings=[]
    for k,r in enumerate(radii):
        rings.append([add([cx+r*math.cos(math.tau*j/seg),cy+r*math.sin(math.tau*j/seg),cz+side*depths[k]],[0,0,side],(.1 if k<2 else .46,.977)) for j in range(seg)])
    for k in range(len(rings)-1):
        for j in range(seg):a=rings[k][j];b=rings[k][(j+1)%seg];c=rings[k+1][(j+1)%seg];d=rings[k+1][j];tri(a,b,c);tri(a,c,d)
    center=add([cx,cy,cz+side*.0035],[0,0,side],(.46,.977))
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
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Largemouth bass'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'doubleSided':True,'name':'Largemouth bass scales and fins','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':.06,'roughnessFactor':.48}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-fish-largemouth-bass.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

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
Image.fromarray(render).save(OUT/'lc-fish-largemouth-bass-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 512x512 atlas')





