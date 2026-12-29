# Writes turbine.pd beside it. Own work, only what plain Pure Data has. python make-turbine.py
import math,os,sys
HERE=os.path.dirname(os.path.abspath(__file__)); NAME=sys.argv[1] if len(sys.argv)>1 else 'turbine'
class P:
    def __init__(s): s.o=[]; s.w=[]
    def __call__(s,t,*frm,kind='obj'):
        i=len(s.o); s.o.append((kind,t)); [s.w.append((a,b,i,c)) for a,b,c in frm]; return i
    def note(s,t): return s(t,kind='text')
    def save(s,n):
        L=['#N canvas 60 60 1250 900 12;']+[f'#X {k} {20+(i%8)*150} {20+(i//8)*34} {t};' for i,(k,t) in enumerate(s.o)]+[f'#X connect {a} {b} {c} {d};' for a,b,c,d in s.w]
        open(os.path.join(HERE,'..','patches',n+'.pd'),'w',newline='\n').write('\n'.join(L)+'\n')
p=P()
def num(name,start): lb=p('loadbang'); m=p(str(start),(lb,0,0),kind='msg'); r=p('r '+name); return p('f',(r,0,0),(m,0,0))    # a number from outside; it begins with its start value
def soften(a,ms): return p('line~',(p(rf'\$1 {ms}',(a,0,0),kind='msg'),0,0))
def inp(name,start,ms=300): return soften(num(name,start),ms)
def mul(*a):
    q=a[0]
    for b in a[1:]: q=p('*~',(q,0,0),(b,0,1))
    return q
def k(a,v): return p(f'*~ {v:.6g}',(a,0,0))
def plus(a,v): return p(f'+~ {v:.6g}',(a,0,0))
def add(*a): return p('+~',*[(x,0,0) for x in a])
def clip(a,lo,hi): return p(f'clip~ {lo} {hi}',(a,0,0))
def lop(a,*hz):
    for h in hz: a=p(f'lop~ {h}',(a,0,0))
    return a
def hip(a,*hz):
    for h in hz: a=p(f'hip~ {h}',(a,0,0))
    return a
def air(a,hz):                         # two poles that truly cut: lop~ stops at 7.6 kHz. Right at 48 kHz, 8 % lower at 44.1
    w=2*math.pi*hz/48000; al=math.sin(w)/2/0.7071; c=math.cos(w); a0=1+al; f=lambda x: f'{x/a0:.6f}'
    return p('biquad~ '+' '.join(map(f,(2*c,-(1-al),(1-c)/2,1-c,(1-c)/2))),(a,0,0))
def noise(): return p('noise~')
def power(u,e): return p(f'pow~ {e}',(u,0,0))
def wander(hz,amp): return k(lop(noise(),hz,hz*3),amp/(1.0*math.sqrt(hz/24000*math.pi/2)*0.577*0.85))   # slow, about -amp to amp (one sd)
def exp(a): return p('exp~',(a,0,0))
for t in ('pin speed 10 0 40 Turns in a minute. A large one makes 5 to 12.','pin angle -1 -1 360 The angle of a rotor that turns already \\, in degrees. -1: nothing is wired \\, and Speed counts.','pin swish 0.5 0 1 How much each blade stands out. 0: an even rush.',
          'pin hum 0.3 0 1 How loud the machine is. Its tone rises with the speed.','pin tower 0.3 0 1 The soft thump when a blade passes the tower.','pin distance 200 0 20000 How far away it is \\, in metres. Farther is quieter and duller.'): p.note(t)
speed=inp('speed',10,400); swish=inp('swish',0.5); swish=mul(swish,plus(k(swish,-0.3),1.15)); hum=inp('hum',0.3); tower=inp('tower',0.3); metres=num('distance',200)
# --- where the rotor is, as cosine and sine: these two have no jump from 360 to 0, and a step of the picture becomes a short straight line
ang=num('angle',-1); rad=p('* 0.0174533',(p('moses 0',(ang,0,0)),1,0)); wired=soften(p('>= 0',(ang,0,0)),150)
ph=p('phasor~',(k(speed,1/60),0,0)); own=(p('cos~',(ph,0,0)),p('cos~',(plus(ph,-0.25),0,0)))
def rotor(f,mine): w=soften(p(f,(rad,0,0)),30); d=mul(p('-~',(w,0,0),(mine,0,1)),wired); return lop(add(d,mine),12)
C,S=rotor('cos',own[0]),rotor('sin',own[1])
# how fast it turns is read from these two, so that a wired rotor needs no speed: sin(turn in 0.1 s)
p(r'delwrite~ \$0-c 300',(C,0,0)); p(r'delwrite~ \$0-s 300',(S,0,0)); C0,S0=p(r'delread~ \$0-c 100'),p(r'delread~ \$0-s 100')
rpm=clip(lop(k(p('-~',(mul(S,C0),0,0),(mul(C,S0),0,1)),60/(2*math.pi*0.1)),1,1),-42,42)
way=clip(k(rpm,0.7),-1,1)              # which side goes down
u=clip(k(p('abs~',(rpm,0,0)),1/12),0,1.3); force=power(u,2.4)
gust=wander(0.12,0.16)                 # slow weather for all, in powers of e
sides=[[],[]]
def put(sig,a,b): sides[0].append(k(sig,a)); sides[1].append(k(sig,b))
# --- three blades: the same way of coming, each with its own noise, own mood in each turn and own colour
V=dict(kl=3.4,km=4.1,kh=4.0,gl=0.80,gm=0.75,gh=0.17,thump=2.2,bed=0.38)
lows=[]
for n,(hue,loud) in enumerate(((1,1),(0.93,1.09),(1.06,0.93))):
    a,b=math.cos(n*2*math.pi/3),math.sin(n*2*math.pi/3)
    up=p('-~',(k(C,a),0,0),(k(S,b),0,1)); right=add(k(S,a),k(C,b)); down=mul(right,way)
    mood=wander(0.22,0.21); e=noise()
    def layer(sig,deep,lean,g):        # e^(deep x swish x (down - 1 + a little)): loudest just before (lean > 0) or after it lies level
        m=add(k(down,math.cos(lean)),k(up,math.sin(lean))); h=mul(plus(m,-0.55),swish); h=add(k(h,deep),mood,wander(2.2,0.15),gust); return k(mul(sig,exp(h)),g*loud)
    low=layer(lop(hip(e,70,70),230,420),V['kl'],0.0,V['gl']*3)
    hz=clip(k(mul(plus(k(down,0.28),1),power(clip(u,0.2,1.3),0.6)),620*hue),60,5000)
    mid=layer(hip(p('vcf~ 0.9',(e,0,0),(hz,0,1)),180),V['km'],0.12,V['gm'])
    highs=[layer(air(hip(noise(),1500*hue,900),6500),V['kh'],0.25,V['gh']) for _ in (0,1)]      # high tones: another noise for each ear
    both=add(low,mid)
    # a plus angle turns against the clock, as in the picture: what goes down is on the left (r is the side where a blade is at 90 degrees)
    pan=k(right,0.32); l=p('sqrt~',(p('-~',(p('sig~ 0.5'),0,0),(pan,0,1)),0,0)); r=p('sqrt~',(plus(pan,0.5),0,0))
    sides[0].append(mul(add(both,highs[0]),force,r)); sides[1].append(mul(add(both,highs[1]),force,l))
    # the tower: a short, dull push as the blade hangs straight down in front of it
    t=exp(k(plus(k(up,-1),-1),16)); lows.append(mul(t,plus(k(mood,1.2),1)))
puff=mul(lop(hip(noise(),35,35),85,120),add(*lows)); put(mul(puff,tower,force),V['thump']*6,V['thump']*6)
# --- the air between the blades: never silent, each side its own
for s in (0,1): sides[s].append(k(mul(lop(hip(noise(),110),420,900),exp(gust),force),V['bed']*1.6))
# --- the machine: one slow phase, so that its tones stay in tune, near 400 times the pass of the blades (measured on a large one without gears)
base=k(plus(wander(0.3,0.004),1),20*0.5); f=clip(mul(lop(p('abs~',(rpm,0,0)),0.6),base),0,900); ph=p('phasor~',(f,0,0)); tones=[]
for h,g in ((1,0.55),(2,1.0),(3,0.28),(4,0.42),(6,0.12)):
    tones.append(k(mul(p('cos~',(k(ph,h),0,0)),exp(wander(0.35,0.35))),g))
beat=p('cos~',(p('phasor~',(k(f,2*1.0035),0,0)),0,0)); tones.append(k(beat,0.35))
runs=power(clip(k(p('abs~',(rpm,0,0)),1/8),0,1.4),1.5); put(mul(add(*tones),hum,runs),0.10,0.10)
# --- far away: one over the way to the hub (100 m high), and air that swallows the high tones
near=p('line~',(p(r'\$1 300',(metres,0,0),kind='msg'),0,0)); far=p('sqrt~',(plus(mul(near,near),14400),0,0)); fall=p('/~',(p('sig~ 170'),0,0),(far,0,1))
d=p('max 20',(p('line 200 20',(p(r'\$1 300',(metres,0,0),kind='msg'),0,0)),0,0)); w=p('swap 1000',(d,0,0))
inv=p('* 900',(p('pow 0.65',(p('/',(w,0,0),(w,1,1)),0,0)),0,0)); h1=p('min 7000',(inv,0,0)); h2=p('min 7400',(p('* 1.55',(inv,0,0)),0,0))
ends=[]
for q in sides:
    s=mul(add(*q),fall); s=p('lop~ 2500',(s,0,0),(h1,0,1)); s=p('lop~ 3900',(s,0,0),(h2,0,1)); s=k(s,0.60)
    m=p('rsqrt~',(plus(mul(s,s),1),0,0)); ends.append(k(mul(s,m),0.88))      # bends what is loud, never above 0.88
p('dac~ 1 2',(ends[0],0,0),(ends[1],0,1)); p.save(NAME); print(len(p.o),'objects')
