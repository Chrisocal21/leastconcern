"""Original Least Concern scrap-metal pickup. Python 3, NumPy, Pillow."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image

OUT=Path(__file__).resolve().parent
W=H=512
rng=np.random.default_rng(96)
xx,yy=np.meshgrid(np.arange(W),np.arange(H))
def field(n):
    return np.asarray(Image.fromarray(rng.integers(0,256,(n,n),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC),dtype=float)/255
cloud=field(12)*.6+field(35)*.28+field(130)*.12
rust=np.clip((cloud-.40)*4.5,0,1)
speck=rng.normal(0,8,(H,W));scratch=(np.sin(xx*.14+yy*.51)>.985)*field(35)*12
steel=np.array([116,119,115])[None,None,:]+(speck+scratch)[...,None]
oxide=np.array([129,76,45])[None,None,:]+(speck*.85+(cloud-.5)*58)[...,None]
rgb=steel*(1-rust[...,None])+oxide*rust[...,None]
# Lower strip has bright bare sheared steel edges, still scuffed.
rgb[450:,:,:]=np.array([127,124,115])+speck[450:,:,None]*.8
atlas=Image.fromarray(np.clip(rgb,0,255).astype('uint8')).quantize(colors=96)
P=[];N=[];UV=[];I=[]

def tri(pts,uvs):
    p,q,r=map(np.array,pts); n=np.cross(q-p,r-p);ln=np.linalg.norm(n)
    if ln<1e-10:return
    n/=ln;base=len(P);P.extend([p,q,r]);N.extend([n]*3);UV.extend(uvs);I.extend([base,base+1,base+2])
def quad(a,b,c,d,uvs):
    tri([a,b,c],[uvs[0],uvs[1],uvs[2]]);tri([a,c,d],[uvs[0],uvs[2],uvs[3]])
def transform(p,cx,cy,cz,rot,tilt):
    x,y,z=p; y,z=y*math.cos(tilt)-z*math.sin(tilt), y*math.sin(tilt)+z*math.cos(tilt)
    return np.array([cx+x*math.cos(rot)+z*math.sin(rot),cy+y,cz-x*math.sin(rot)+z*math.cos(rot)])
def piece_uvs(ps,shift):
    # Different offset for each offcut, so corrosion doesn't repeat identically.
    return [(float(np.clip(.5+p[0]*5+shift[0],.015,.985)),float(np.clip(.42+p[2]*5+shift[1],.015,.865))) for p in ps]

def plate(poly,center,rot=0,tilt=0,thick=.0025,shift=(0,0)):
    # Convex CCW polygon in local x/z. Top and bottom have correct winding.
    local=[(x,h,z) for x,z,h in poly];bottom=[(x,h-thick,z) for x,z,h in poly];top=[transform(p,*center,rot,tilt) for p in local];bot=[transform(p,*center,rot,tilt) for p in bottom];uvs=piece_uvs(local,shift)
    for i in range(1,len(poly)-1):
        tri([top[0],top[i+1],top[i]],[uvs[0],uvs[i+1],uvs[i]]);tri([bot[0],bot[i],bot[i+1]],[uvs[0],uvs[i],uvs[i+1]])
    for i in range(len(poly)):
        j=(i+1)%len(poly);quad(bot[i],top[i],top[j],bot[j],[(.1,.94),(.1,.89),(.8,.89),(.8,.94)])

# Jagged sheet offcut with a shallow folded corner. Surface weathering is in the atlas.
plate([(-.042,-.021,0),(.021,-.026,0),(.038,-.014,.003),(.029,.022,.006),(-.006,.025,0),(-.037,.012,0)],(-.022,.004,.013),-.22,.06,.0028,(-.13,.05))
# Crumpled, narrower flat strap, with irregular cut edges; placed across the first piece.
plate([(-.029,-.010,0),(.029,-.012,0),(.033,.009,.002),(.016,.012,.001),(-.028,.009,0)],(.025,.005,-.023),.52,-.11,.0032,(.14,-.05))
# Short true L-angle offcut: two thin connected steel plates, not a solid block.
plate([(-.027,-.012,0),(.027,-.012,0),(.024,.011,0),(-.027,.011,0)],(.034,.003,.031),-.38,0,.0027,(.09,.12))
# Upright flange of angle stock, with cut edge profile sloping slightly at one end.
center=(.034,.003,.031); rot=-.38
ap=[(-.027,0,-.012),(.027,0,-.012),(.026,.013,-.012),(-.027,.017,-.012)]
bp=[(x,y,z+.0027) for x,y,z in ap];a=[transform(p,*center,rot,0) for p in ap];b=[transform(p,*center,rot,0) for p in bp];u=[(.51,.23),(.85,.23),(.85,.36),(.51,.36)]
quad(a[0],a[3],a[2],a[1],u);quad(b[0],b[1],b[2],b[3],u)
for i in range(4):
    j=(i+1)%4;quad(a[i],a[j],b[j],b[i],[(.2,.90),(.8,.90),(.8,.97),(.2,.97)])

# Loose washer with a genuine open center.
cx,cy,cz=-.056,0,-.025
for i in range(24):
    t=math.tau*i/24;s=math.tau*(i+1)/24
    def ring(a,r,y):return np.array([cx+math.cos(a)*r,cy+y,cz+math.sin(a)*r])
    ao,bo=ring(t,.013,0),ring(s,.013,0);ai,bi=ring(t,.006,0),ring(s,.006,0);A,B=ao+[0,.003,0],bo+[0,.003,0];C,D=ai+[0,.003,0],bi+[0,.003,0]
    u=[(.25,.36),(.31,.36),(.31,.41),(.25,.41)]
    quad(A,C,D,B,u);quad(ao,bo,bi,ai,u);quad(ao,A,B,bo,u);quad(ai,bi,D,C,u)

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
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Weathered scrap metal offcuts'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'Corroded mixed steel atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':.25,'roughnessFactor':.82}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-scrap-metal.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Actual mesh preview, rendered with a depth test and the embedded texture.
CW,CH=850,620;direction=np.array([.53,1.0,.8]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]*=4700;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas.convert('RGB'));light=np.array([-.4,.9,.3]);light/=np.linalg.norm(light)
for indices in idx.reshape(-1,3):
    s=screen[indices];a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb;zz=wa*a[2]+wb*b[2]+wc*c[2];mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);
    if not np.any(mask):continue
    u=wa*uv[indices[0],0]+wb*uv[indices[1],0]+wc*uv[indices[2],0];v=wa*uv[indices[0],1]+wb*uv[indices[1],1]+wc*uv[indices[2],1];normal=norm[indices[0]];shade=.42+.58*max(0,float(normal@light));color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade,0,255)
Image.fromarray(render).save(OUT/'lc-scrap-metal-preview.png')
print(f'{len(idx)//3} triangles, bounds {pos.min(0)} to {pos.max(0)}, 1 material, 512x512 atlas')
