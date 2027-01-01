# 色卡的底：几层颜料像沙一样流过去，有颗粒和侧光。用法：python3 ore.py 名字 输出文件夹
import numpy as np, sys
from PIL import Image
from scipy.ndimage import gaussian_filter as G, map_coordinates as M
W,H=1200,1600
def fb(r,s,ax=1,ay=1,o=5):
  a=np.zeros((H,W))
  for i in range(o):
    k=s/2**i; n=G(r.standard_normal((H,W)),(k*ay,k*ax),mode='wrap'); a+=n/n.std()/1.75**i
  return a/a.std()
def hexs(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)])/255.
def make(name,seed,cols,ang):
  r=np.random.default_rng(seed); y,x=np.mgrid[0:H,0:W]/W
  t=np.deg2rad(ang); u=x*np.cos(t)+y*np.sin(t); v=-x*np.sin(t)+y*np.cos(t)
  warp=fb(r,240,o=1)*.05+fb(r,110,o=1)*.008
  # 沿着流向拉长的细纹
  st=fb(r,26,ax=1,ay=1,o=4); lx=fb(r,14,o=3)
  long_=np.zeros((H,W)); base=r.standard_normal((H,W))
  for k in range(-60,61,3): long_+=M(base,[(np.arange(H)[:,None]+k*np.sin(t))%H*np.ones((1,W)),(np.arange(W)[None]+k*np.cos(t))%W*np.ones((H,1))],order=1,mode='wrap')
  long_=G(long_,1.2); long_/=long_.std()
  f=v+warp+.055*np.sin(u*4.2+seed)+st*.0015
  f=(f-f.min())/(f.max()-f.min())
  cuts=[.40,.62]; e=.010+.012*np.clip(fb(r,120,o=2)+.6,0,2)
  rough=long_*.0045+lx*.0022
  im=np.ones((H,W,1))*hexs(cols[0])
  hgt=np.zeros((H,W))
  for c,cut,ee in zip(cols[1:],cuts,(e,e*1.4)):
    a=1/(1+np.exp(-(f+rough-cut)/ee*2.2)); im=im*(1-a[...,None])+hexs(c)*a[...,None]; hgt+=a*3.2
  # 每层里厚薄不匀
  thin=G(np.sin((f*46+st*.55+warp*30)),2)*.5+fb(r,60,o=3)*.18
  im=im*(1+.04*thin[...,None])
  g1=r.standard_normal((H,W)); grain=G(g1,.8)/G(g1,.8).std()*.55+G(g1,2.2)/G(g1,2.2).std()*.5+fb(r,9,o=3)*.7+long_*.55
  h=grain*.9+G(thin,3)*5+hgt*2+fb(r,40,o=2)*3
  gy,gx=np.gradient(h); L=(-gx*.75-gy*.95); L=np.tanh(L*.55)
  im=im*(1+.15*L[...,None])
  spk=(G(r.standard_normal((H,W)),.9)); spk=spk/spk.std(); im=im+((spk>3)*.10-(spk<-3)*.10)[...,None]
  vg=1-.10*(((x-.45)**2+(y-.6)**2)); im=im*vg[...,None]
  Image.fromarray((np.clip(im,0,1)*255).astype('uint8')).resize((960,1280),Image.LANCZOS).save(f'{sys.argv[2]}/{name}.webp',quality=82,method=6)
J={'zhusha':(3,['#8c4637','#b58a5c','#dccbb0'],-34),'shiqing':(8,['#384f66','#78918f','#dad0bc'],-30),'shilv':(21,['#66806f','#a8b09a','#d6c6a4'],-38),'zheshi':(5,['#7a5138','#a98f6e','#cdc7b0'],-28),'cihuang':(14,['#b08a48','#cdb27c','#dcd6c2'],-36),'qingjin':(27,['#3c4563','#b39a63','#c3c9b4'],-33),'ziying':(33,['#655563','#a98a88','#ded2c4'],-31),'xuanshi':(40,['#46494a','#85847c','#d3cabb'],-35),
 # 自然系
 'luanshi':(52,['#7b7d78','#a9a598','#d9d3c4'],-29),'wanxia':(61,['#96606c','#d0957c','#ead0b4'],-33),'yumao':(66,['#5f7480','#a39a8c','#e0d8ca'],-37),'taixian':(73,['#656b45','#9da377','#d8d3b4'],-31),'haiwu':(79,['#6d888e','#a9bcbb','#dcdfd6'],-27),'maisui':(88,['#b39561','#d3bd8e','#ece2c8'],-35)}
n=sys.argv[1]; make(n,*J[n])
