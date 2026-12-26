"""Original Least Concern salvage PCB. Run with Python, Pillow and NumPy."""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
W = H = 512
RNG = np.random.default_rng(71)
pixels = np.zeros((H,W,3),dtype=np.uint8)
pixels[:,:,:] = (31,68,48)
noise = RNG.normal(0, 3, (H,W,1))
pixels = np.clip(pixels.astype(float)+noise,0,255).astype(np.uint8)
atlas = Image.fromarray(pixels)
d = ImageDraw.Draw(atlas)
# Board top occupies x=8..407 / y=8..293, with real-world X/Z UVs.
def xy(x,z): return (int(8+(x+.07)/.14*399),int(8+(z+.05)/.10*285))
def rect(x,z,w,h,fill,outline=None):
    d.rectangle([xy(x-w/2,z-h/2),xy(x+w/2,z+h/2)],fill=fill,outline=outline)
def route(points,col,width): d.line([xy(*p) for p in points],fill=col,width=width,joint='curve')
def dot(x,z,r,col):
    a,b=xy(x,z); rr=int(r*2850); d.ellipse((a-rr,b-rr,a+rr,b+rr),fill=col)
rect(0,0,.139,.099,(38,82,54), (66,109,72))
for i in range(17):
    z=-.036+i*.0044
    end=-.037+float(RNG.uniform(-.007,.007))
    route([(-.063,z),(-.051,z),(-.044,z*.6),(end,z*.6)],(67,113,72),2)
    dot(-.063,z,.0012,(174,158,99))
for i in range(12):
    z=-.035+i*.006
    route([(.062,z),(.047,z),(.035,z*.66),(.012,z*.66)],(90,130,78),2)
    dot(.062,z,.0011,(176,163,113))
for i in range(9):
    x=-.042+i*.010
    route([(x,.044),(x,.034),(x*.8,.026),(x*.8,.013)],(66,112,74),2)
    dot(x,.044,.001,(165,152,95))
for x,z in [(-.058,-.038),(.058,-.038),(-.058,.038),(.058,.038)]:
    dot(x,z,.0037,(166,149,96));dot(x,z,.0023,(26,43,35))
for i in range(14):
    x=-.052+i*.0075; rect(x,-.047,.0045,.006,(163,135,65))
for x,z,w,h in [(-.024,-.003,.035,.035),(.027,.006,.027,.026),(.04,-.029,.024,.013),(-.035,.029,.024,.009)]:
    rect(x,z,w+.007,h+.007,None,(119,149,104))
for i in range(28):
    x=float(RNG.uniform(-.06,.06));z=float(RNG.uniform(-.04,.04)); dot(x,z,.0007,(118,143,99))
# Atlas swatches with subtle material grain. Each uses one shared base-color image.
swatches={'edge':((10,320,63,380),(102,122,66)), 'chip':((76,320,129,380),(37,38,35)), 'metal':((142,320,195,380),(156,151,132)), 'copper':((208,320,261,380),(166,111,58)), 'plastic':((274,320,327,380),(66,66,57)), 'ceramic':((340,320,393,380),(163,137,97)), 'dark':((406,320,459,380),(25,42,34))}
for _,(b,c) in swatches.items():
    x0,y0,x1,y1=b; arr=np.clip(np.array(c)+RNG.normal(0,3,(y1-y0+1,x1-x0+1,1)),0,255).astype('uint8');atlas.paste(Image.fromarray(arr),(x0,y0))

P=[];N=[];UV=[];I=[]
def face(points, normal, uv):
    base=len(P);P.extend(points);N.extend([normal]*4);UV.extend(uv);I.extend([base,base+1,base+2,base,base+2,base+3])
def swatch(name):
    x0,y0,x1,y1=swatches[name][0]; return [((x0+3)/W,(y0+3)/H),((x1-3)/W,(y0+3)/H),((x1-3)/W,(y1-3)/H),((x0+3)/W,(y1-3)/H)]
def box(x,y,z,w,h,l,mat,top_board=False):
    a,b=x-w/2,x+w/2;c,e=y,y+h;f,g=z-l/2,z+l/2
    faces=[([(a,c,f),(a,c,g),(b,c,g),(b,c,f)],(0,-1,0)), ([(a,e,g),(a,e,f),(b,e,f),(b,e,g)],(0,1,0)), ([(a,c,g),(a,e,g),(b,e,g),(b,c,g)],(0,0,1)), ([(b,c,f),(b,e,f),(a,e,f),(a,c,f)],(0,0,-1)), ([(a,c,f),(a,e,f),(a,e,g),(a,c,g)],(-1,0,0)), ([(b,c,g),(b,e,g),(b,e,f),(b,c,f)],(1,0,0))]
    for pts,n in faces:
        uv=swatch(mat)
        if top_board and n==(0,1,0): uv=[(xy(px,pz)[0]/W,xy(px,pz)[1]/H) for px,_,pz in pts]
        # Correct winding to align the triangle with its intended normal.
        if np.dot(np.cross(np.subtract(pts[1],pts[0]),np.subtract(pts[2],pts[0])),n)<0: pts=pts[::-1];uv=uv[::-1]
        face(pts,n,uv)

box(0,0,0,.14,.0032,.10,'edge',True)
for x,z,w,l,h in [(-.024,-.003,.028,.028,.006),(.027,.006,.021,.020,.005),(.04,-.029,.020,.009,.004)]:
    box(x,.0032,z,w,h,l,'chip')
    for j in range(6):
        dz=(j-2.5)*l/6.5
        for side in [-1,1]:box(x+side*(w/2+.0014),.0032,z+dz,.003,.0013,.0013,'metal')
for x,z in [(-.046,.023),(-.035,.029),(-.018,.032),(.012,-.032),(.018,.033),(.042,.029)]:
    box(x,.0032,z,.009,.0028,.0048,'ceramic')
    for side in [-1,1]:box(x+side*.004,.0032,z,.0018,.0029,.0049,'metal')
box(-.049,.0032,-.027,.012,.008,.013,'plastic')
box(.052,.0032,.012,.014,.009,.017,'plastic')
box(.054,.0102,.012,.009,.0016,.012,'metal')
for i in range(6):box(-.044+i*.005,.0032,.043,.003,.004,.004,'metal')
box(-.019,.0032,.026,.009,.004,.006,'dark')

pos=np.asarray(P,dtype='<f4');norm=np.asarray(N,dtype='<f4');uv=np.asarray(UV,dtype='<f4');idx=np.asarray(I,dtype='<u2')
img=io.BytesIO();atlas.save(img,format='PNG',optimize=True)
parts=[];views=[]
def append(data,target=None):
    start=sum(len(b) for b in parts); raw=bytes(data); parts.append(raw+b'\0'*(-len(raw)%4));v={'buffer':0,'byteOffset':start,'byteLength':len(raw)}
    if target:v['target']=target
    views.append(v);return len(views)-1
for a,t in [(pos,34962),(norm,34962),(uv,34962),(idx,34963)]:append(a.tobytes(),t)
append(img.getvalue()); blob=b''.join(parts)
gltf={'asset':{'version':'2.0','generator':'Probably Fine Studios procedural salvage assets'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'Salvaged circuit board'}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[{'name':'PCB atlas','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.76}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],'images':[{'bufferView':4,'mimeType':'image/png'}],'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[{'bufferView':0,'componentType':5126,'count':len(P),'type':'VEC3','min':pos.min(0).tolist(),'max':pos.max(0).tolist()},{'bufferView':1,'componentType':5126,'count':len(N),'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':len(UV),'type':'VEC2'},{'bufferView':3,'componentType':5123,'count':len(I),'type':'SCALAR'}]}
j=json.dumps(gltf,separators=(',',':')).encode();j+=b' '*(-len(j)%4);body=struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(OUT/'lc-circuit-board.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(body))+body)

# Actual textured orthographic software preview; no concept-image substitution.
CW,CH=850,620
direction=np.array([.65,.92,.79]);direction/=np.linalg.norm(direction);right=np.cross([0,1,0],direction);right/=np.linalg.norm(right);up=np.cross(direction,right)
screen=np.stack([pos@right,-pos@up,pos@direction],axis=1);screen[:,:2]*=4300;screen[:,:2]+=[CW/2,CH/2+10]
render=np.zeros((CH,CW,3),dtype=np.uint8);render[:]=(43,46,48);depth=np.full((CH,CW),-np.inf);tex=np.asarray(atlas);light=np.array([-.4,.9,.3]);light/=np.linalg.norm(light)
for tri in idx.reshape(-1,3):
    s=screen[tri]; normal=norm[tri[0]]
    if normal@direction<=0:continue
    x0,y0=np.maximum(np.floor(s[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(s[:,:2].max(0)).astype(int),[CW-1,CH-1]);xx,yy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); a,b,c=s;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
    if abs(den)<1e-8:continue
    wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den;wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb; zz=wa*a[2]+wb*b[2]+wc*c[2]; mask=(wa>=-1e-6)&(wb>=-1e-6)&(wc>=-1e-6)&(zz>depth[yy,xx]);u=wa*uv[tri[0],0]+wb*uv[tri[1],0]+wc*uv[tri[2],0];v=wa*uv[tri[0],1]+wb*uv[tri[1],1]+wc*uv[tri[2],1];color=tex[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)];shade=.56+.44*max(0,normal@light);depth[yy[mask],xx[mask]]=zz[mask];render[yy[mask],xx[mask]]=np.clip(color[mask]*shade,0,255)
Image.fromarray(render).save(OUT/'lc-circuit-board-preview.png')
print(f'{len(idx)//3} triangles; bounds {pos.min(0)} to {pos.max(0)}; single material; 512x512 atlas')
