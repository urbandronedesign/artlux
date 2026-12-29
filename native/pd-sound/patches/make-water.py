# Writes water.pd beside it: the water around a small boat. Own work, plain Pd vanilla, no part of anybody else's patch. python make-water.py
import math,os
HERE=os.path.dirname(os.path.abspath(__file__)); D='\\$'; C=' \\, '
class P:
    def __init__(s): s.o=[]; s.w=[]
    def __call__(s,t,*frm,kind='obj'):
        i=len(s.o); s.o.append((kind,t)); [s.w.append((a,b,i,c)) for a,b,c in frm]; return i
    def wire(s,a,b,c,d): s.w.append((a,b,c,d))
    def save(s,n):
        L=['#N canvas 60 60 1250 900 12;']+[f'#X {k} {20+(i%8)*150} {20+(i//8)*34} {t};' for i,(k,t) in enumerate(s.o)]+[f'#X connect {a} {b} {c} {d};' for a,b,c,d in s.w]
        open(os.path.join(HERE,'..','patches',n),'w',newline='\n').write('\n'.join(L)+'\n')
p=P(); msg=lambda t,*f: p(t,*f,kind='msg'); note=lambda t: p(t,kind='text')
note('pin sea 0.4 0 1 How high the waves are: 0 is a pond \\, 1 a storm.')
note('pin lapping 0.5 0 1 How much the water slaps and gurgles at the hull.')
note('pin rush 0 0 1 How fast the boat goes: 0 it lies still \\, 1 it goes fast.')
note('pin hull 0.5 0 1 How hollow the hull answers: 0 is stone \\, 1 an empty wooden boat.')
note('pin distance 0.4 0 1 How far away the waves break: 0 beside one \\, 1 far out.')
note('pin rise -1 -1 1 The height of the water at the boat \\, from the picture. Then the slaps follow it. Exactly -1: not wired.')
note('event wave One wave now \\, that breaks beside the boat.')
boot=p('loadbang')
def ctl(name,start): r=p('r '+name); f=p(f'f {start}',(r,0,0)); p.wire(boot,0,f,0); return f
def sig(f,ms=300): return p('line~',(msg(f'{D}1 {ms}',(f,0,0)),0,0))
def mul(a,*b):
    for x in b: a=p('*~',(a,0,0),(x,0,1))
    return a
def k(a,v): return p(f'*~ {v}',(a,0,0))
def plus(a,v): return p(f'+~ {v}',(a,0,0))
def add(*a): return p('+~',*[(x,0,0) for x in a])
def lop(a,*h):
    for x in h: a=p(f'lop~ {x}',(a,0,0))
    return a
def hip(a,*h):
    for x in h: a=p(f'hip~ {x}',(a,0,0))
    return a
def air(a,hz):                         # a true low-pass for the high end: lop~ stops working above 7.6 kHz. Right at 48 kHz
    w=2*math.pi*hz/48000; al=math.sin(w)/2/0.7071; c=math.cos(w); a0=1+al; f=lambda x: f'{x/a0:.6f}'
    return p('biquad~ '+' '.join(map(f,(2*c,-(1-al),(1-c)/2,1-c,(1-c)/2))),(a,0,0))
def noise(): return p('noise~')
def power(u,e): return p(f'pow~ {e}',(u,0,0))
def inv(a): return p('+~ 1',(k(a,-1),0,0))
def rnd(bang,lo,hi,e=1):               # a number by chance; e > 1: small ones are more common
    a=p('/ 1000',(p('random 1000',bang),0,0))
    if e!=1: a=p(f'pow {e}',(a,0,0))
    return p(f'+ {lo}',(p(f'* {hi-lo}',(a,0,0)),0,0))

# what was set against the recordings
PICT,SWELL,GROUP,SWAY,LICK,RUSHM=8,220,430,110,105,45
BED=(3.2,1.1,0.32); WAVE=(3.2,1.3,0.5,0.7); GAP=(3200,9500); SLAPS=(0.09,0.5); SLAP=(4.0,3.6,0.8,5.5,0.2,3.0); RUSH=(3.0,0.6,0.35); GAIN=0.3
fsea,flap,frush,fhull,fdist,frise=ctl('sea',0.4),ctl('lapping',0.5),ctl('rush',0),ctl('hull',0.5),ctl('distance',0.4),ctl('rise',-1)
sea,lapp,rush,hull,dist=[sig(f) for f in (fsea,flap,frush,fhull,fdist)]
near=inv(dist); out=([],[]); rootsea=p('sqrt',(fsea,0,0)); rootlap=p('sqrt',(flap,0,0))
def to(a,o,b,i): p.wire(a,o,b,i)
def turn(src,n):                       # hands each number to the next of n voices
    t=p('t f b',(src,0,0)); a=p('f',(t,1,0)); to(p(f'mod {n}',(p('+ 1',(a,0,0)),0,0)),0,a,1); o=p('swap',(t,0,0)); to(a,0,o,1); q=p('pack f f',(o,0,0)); to(o,1,q,1); return p('route '+' '.join(map(str,range(n))),(q,0,0))
def line(shape,*n):                    # numbers of a voice, sent together when the first comes
    q=p('pack '+'f '*len(n)); [to(x,0,q,i) for i,x in enumerate(n)]; return p('vline~',(msg(shape,(q,0,0)),0,0))
def sides(pan,ms=5):
    a=p('line~',(msg(f'{D}1 {ms}',(pan,0,0)),0,0)); return p('sqrt~',(inv(a),0,0)),p('sqrt~',(a,0,0))

# --- the swell: from the picture, or made here. What counts for the hull is how fast the water goes up or down
ws=sig(p('> -0.999',(frise,0,0)),500); rs=lop(p('line~',(msg(f'{D}1 40',(frise,0,0)),0,0)),3)
seen=mul(k(p('-~',(rs,0,0),(lop(rs,0.5),0,1)),PICT),ws); own=mul(k(hip(lop(noise(),0.35,0.35),0.12),SWELL),plus(k(sea,0.8),0.35),inv(ws))
vel=add(seen,own); heave=p('clip~ 0 1',(add(p('max~ 0',(vel,0,0)),k(p('max~ 0',(k(vel,-1),0,0)),0.5)),0,0))   # rising water strikes harder than falling water
group=p('clip~ 0.35 2.2',(p('exp~',(k(lop(noise(),0.03,0.2),GROUP),0,0)),0,0))    # waves come in groups

# --- fizz: single tiny clicks by chance, each into a narrow filter: fine bubbles
def fizz(freqs,d,q): return add(*[k(p(f'bp~ {f} {q}',(k(p('max~ 0',(p(f'-~ {1-d}',(noise(),0,0)),0,0)),1/d),0,0)),6) for f in freqs])
fz=(fizz((900,1700,2600,4300,6100),0.0016,9),fizz((1100,1950,3100,3700,5300),0.0016,9))

# --- the open sea around: many far waves at once, so it is nearly even. Low waves are bright, high ones deep
b1=noise(); amp=mul(power(sea,1.4),group); deepg=mul(amp,plus(k(sea,1.1),0.25)); midg=mul(amp,inv(k(sea,0.45))); topg=mul(amp,plus(k(near,0.75),0.25))
for q,ss in ((0,0.23),(1,0.19)):
    a=noise(); way=p('exp~',(k(lop(noise(),ss,0.6),SWAY),0,0))
    low=mul(lop(hip(add(k(b1,0.85),k(a,0.55)),90),330,900),deepg); mid=mul(air(lop(hip(add(k(b1,0.7),k(a,0.7)),380),1100),5200),midg); top=mul(air(air(hip(noise(),1800),6500),9500),topg)
    out[q].append(mul(add(k(low,BED[0]),k(mid,BED[1]),k(top,BED[2])),way))

# --- single waves: rise, break, run out in foam. Four voices in turn
start=p('t b b b b'); to(p('del 1500',(boot,0,0)),0,start,0); again=p('del',(start,0,0)); to(again,0,start,0); to(rnd((start,3,0),GAP[0],GAP[1],1.3),0,again,1)
loud=p('*',(rnd((start,1,0),0.3,1,1.3),0,0)); to(p('snapshot~',(group,0,0),(start,2,0)),0,loud,1); loud=p('*',(loud,0,0),(rootsea,0,1))
go=p('f',(loud,0,0),(msg('1.1',(p('t b',(p('r wave'),0,0)),0,0)),0,0)); route=turn(go,4); soft=inv(k(dist,0.85)); here=plus(k(near,0.8),0.2)
for v in range(4):
    t=p('t b b b f b b b b',(route,v,0)); L=p('f',(t,3,1))
    foamT=rnd((t,7,0),1600,4200); fall=rnd((t,6,0),500,1300); rise=rnd((t,5,0),700,1900); br=p('* 0.72',(rise,0,0)); S=sides(rnd((t,4,0),0.25,0.75),30)
    f=[p('f',(t,i,0),(t,3,1)) for i in range(3)]
    er=line(f'{D}1 {D}2{C}0 {D}3 {D}2',f[2],rise,fall); ec=line(f'{D}1 480 {D}2{C}0 {D}3 {D}4',f[1],br,fall,p('+ 480',(br,0,0))); ef=line(f'{D}1 700 {D}2{C}0 {D}3 {D}4',f[0],br,foamT,p('+ 700',(br,0,0)))
    er,ec,ef=mul(er,er),mul(mul(ec,ec),soft),mul(mul(ef,ef),soft)
    for q in (0,1):
        n1=noise(); body=mul(lop(hip(n1,110),420,1500),er); cr=mul(air(lop(hip(n1,420),1500),6000),ec); fo=mul(air(air(hip(noise(),1500),6500),9000),ef)
        out[q].append(mul(add(k(body,WAVE[0]),k(cr,WAVE[1]),k(fo,WAVE[2]),k(mul(fz[q],ef),WAVE[3])),S[q],here))

# --- slaps at the hull: by chance, much likelier while the water moves
tick=p('metro 30'); to(msg('1',(boot,0,0)),0,tick,0); tb=p('t b b',(tick,0,0)); hs=p('snapshot~',(heave,0,0),(tb,1,0))
wl=p('* 1',(p(f'+ {SLAPS[0]}',(p(f'* {SLAPS[1]}',(hs,0,0)),0,0)),0,0)); to(flap,0,wl,1); chance=p('-',(rnd((tb,0,0),0,1),0,0)); to(wl,0,chance,1); hb=p('t b b',(p('moses 0',(chance,0,0)),0,0))
force=p('*',(rnd((hb,0,0),0.08,1,2.4),0,0)); to(p('+ 0.35',(p('* 1.2',(hs,0,0)),0,0)),0,force,1); force=p('min 1',(p('*',(force,0,0),(rootlap,0,1)),0,0)); rs4=turn(force,4); hum=[[],[]]
for v in range(4):
    t=p('t b f b b b',(rs4,v,0)); f=p('f',(t,0,0),(t,1,1)); dec=rnd((t,4,0),35,140,1.5); hz=rnd((t,3,0),260,900,1.5); S=sides(rnd((t,2,0),0.15,0.85))
    e=line(f'{D}1 6{C}0 {D}2 6',f,dec); e=mul(e,e); fr=p('line~',(msg(f'{D}1 5',(hz,0,0)),0,0))
    s=add(k(mul(p('vcf~ 1.4',(noise(),0,0),(fr,0,1)),e),SLAP[0]),k(mul(air(hip(noise(),900),4000),mul(e,e)),SLAP[1]))
    for q in (0,1): x=mul(s,S[q]); out[q].append(x); hum[q].append(x)
# gurgles: air shut in under the hull. Tones that climb a little and die at once, a few after each slap
gb=p('t b b b b',(hb,1,0)); gt=p('t b')
for i,(lo,hi) in enumerate(((10,120),(60,260),(120,420),(200,700))):
    t=p('t b b',(gb,i,0)); d=p('del',(t,0,0)); to(rnd((t,1,0),lo,hi),0,d,1); to(p('moses 0.8',(rnd((d,0,0),0,1),0,0)),0,gt,0)
rg=turn(p('*',(rnd((gt,0,0),0.12,1,2),0,0),(rootlap,0,1)),6)
for v in range(6):
    t=p('t b b f b b b b',(rg,v,0)); f=p('f',(t,0,0),(t,2,1)); climb=rnd((t,6,0),1.05,1.55); hz=rnd((t,5,0),230,1250,1.9); S=sides(rnd((t,3,0),0.1,0.9)); up=p('*',(p('f',(t,4,0),(hz,0,1)),0,0),(climb,0,1)); ln=p('+ 25',(p('/',(msg('26000',(t,4,0)),0,0),(hz,0,1)),0,0))
    w=line(f'{D}1{C}{D}2 {D}3',p('f',(t,1,0),(hz,0,1)),up,ln); e=line(f'{D}1 3{C}0 {D}2 3',f,ln); e=mul(e,e); s=add(k(mul(p('osc~',(w,0,0)),e),SLAP[2]),k(mul(air(hip(noise(),1100),5000),mul(e,e)),SLAP[5]))
    for q in (0,1): x=mul(s,S[q]); out[q].append(x); hum[q].append(k(x,0.5))
# the body of the hull: a few damped tones that the slaps strike. Hollow: louder
for q in (0,1):
    x=add(*hum[q]); out[q].append(k(mul(add(*[k(p(f'bp~ {f*(1.03 if q else 1):.0f} {qq}',(x,0,0)),g) for f,qq,g in ((118,7,1),(187,8,0.8),(296,9,0.6),(455,8,0.35))]),power(hull,1.3)),SLAP[3]))
# small water that licks at the hull all the time
for q in (0,1):
    m=p('exp~',(k(lop(noise(),1.4,4),LICK),0,0)); out[q].append(k(mul(add(mul(lop(hip(noise(),200),700),m),k(fz[q],0.25)),lapp,plus(heave,0.25)),SLAP[4]))

# --- the rush along the boat: grows with the speed, breathes with the swell
uu=power(p('max~ 0.0001',(rush,0,0)),1.5); b=noise(); breath=plus(k(vel,0.35),1)
for q in (0,1):
    own2=plus(k(lop(noise(),1.6,5),RUSHM),1); lo=mul(lop(hip(add(k(b,0.75),k(noise(),0.66)),140),500),plus(k(rush,0.5),0.5)); hi=mul(air(lop(hip(noise(),600),1500,4500),7000),plus(k(rush,0.8),0.2))
    out[q].append(mul(add(k(lo,RUSH[0]),k(hi,RUSH[1]),k(fz[q],RUSH[2])),own2,breath,uu))

# --- out: bent softly, never above 0.88
ends=[]
for q in (0,1):
    x=hip(p(f'*~ {GAIN}',*[(o,0,0) for o in out[q]]),25); ends.append(k(mul(x,p('rsqrt~',(plus(mul(x,x),1),0,0))),0.88))
p('dac~ 1 2',(ends[0],0,0),(ends[1],0,1)); p.save('water.pd'); print(len(p.o),'objects')
