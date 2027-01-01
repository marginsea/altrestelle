import numpy as np,sys
from PIL import Image,ImageFilter,ImageDraw
from scipy import ndimage as N
SRC=sys.argv[1] # 《猫和线团》整幅的图，772×1423；框按这个大小量的
S=sys.argv[2].rstrip('/')+'/'
im=Image.open(SRC).convert('RGB')
# 名字: 框, 要挖掉的多边形, 转多少度, 出图宽(2x)
P={'point':((218,424,458,512),[[(270,494),(385,502),(405,506),(405,512),(270,512)]],-42,128),
 'hand':((480,384,722,540),[[(690,524),(722,518),(722,540),(690,540)]],-14,122),
 'press':((250,622,456,762),[[(412,692),(456,692),(456,762),(400,762)]],-16,116),
 'grab':((50,600,220,778),[[(184,670),(220,670),(220,778),(180,778)]],0,104),
 'held':((508,598,692,724),[[(640,680),(692,680),(692,724),(636,724)]],0,110),
 'play1':((74,842,212,1000),[],0,96),'play2':((296,816,472,972),[[(452,955),(472,950),(472,972),(452,972)]],0,108),
 'play3':((500,818,670,950),[[(655,895),(670,890),(670,950),(655,950)]],0,108),'play4':((88,1044,262,1186),[[(130,1166),(228,1166),(228,1186),(130,1186)]],0,108),
 'play5':((332,1020,456,1168),[[(436,1144),(456,1136),(456,1168),(436,1168)]],0,92),'play6':((604,1044,744,1160),[[(722,1090),(744,1080),(744,1126),(722,1126)]],0,88)}
out={}
for n,(b,cut,rot,w) in P.items():
  c=im.crop(b);k=6;C=c.resize((c.width*k//2,c.height*k//2),Image.LANCZOS);g=np.asarray(C.convert('L')).astype(float)
  M=Image.new('L',c.size,255);d=ImageDraw.Draw(M)
  for q in cut:d.polygon([(x-b[0],y-b[1]) for x,y in q],fill=0)
  M=np.asarray(M.resize(C.size))>128
  paper=np.percentile(g,92);ink=np.clip((paper-6-g)/(paper-52),0,1)*M
  m=ink>.22;m=N.binary_closing(np.pad(m,20),iterations=5)[20:-20,20:-20];m=N.binary_fill_holes(m)
  l,k2=N.label(m);m=l==1+np.argmax(N.sum(m,l,range(1,k2+1)))
  ink=ink*N.binary_dilation(m,iterations=4)
  pad=14;m=np.pad(m,pad);ink=np.pad(ink,pad)
  rim=N.gaussian_filter(N.binary_dilation(m,iterations=5).astype(float),1.6);rim=np.clip((rim-.3)/.4,0,1)
  ink=np.clip(ink**.72*1.12,0,1)[...,None]
  rgb=np.array([250,246,236])*(1-ink)+np.array([33,29,32])*ink
  A=Image.fromarray(np.dstack([rgb,rim*255]).astype('uint8'),'RGBA')
  A=A.transpose(Image.FLIP_LEFT_RIGHT).convert('RGBa').rotate(rot,Image.BICUBIC,expand=True)
  A=A.crop(A.split()[3].getbbox());A=A.resize((w,round(A.height*w/A.width)),Image.LANCZOS).convert('RGBA');out[n]=A;A.save(S+f'cat-{n}.png');print(n,A.size)
W=Image.new('RGB',(1290,960))
d=ImageDraw.Draw(W);d.rectangle((0,0,1290,480),fill='#fcfbfa');d.rectangle((0,480,1290,960),fill='#1c1a21')
for r in(0,480):
  x=y=10
  for n,A in out.items():
    B=A.resize((A.width*3//2,A.height*3//2));
    if x+B.width>1280:x=10;y+=220
    W.paste(B,(x,y+r),B);x+=B.width+16
W.save(S+'cats.png')
