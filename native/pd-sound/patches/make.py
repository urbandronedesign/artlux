# Writes wind.pd beside it. Own work, only what plain Pure Data has. python make.py
import math,os
HERE = os.path.dirname(os.path.abspath(__file__))
class P:
    def __init__(s): s.o=[]; s.w=[]
    def __call__(s,t,*frm,kind='obj',x=None,y=None):
        i=len(s.o); s.o.append((kind,t,x,y)); [s.w.append((a,b,i,c)) for a,b,c in frm]; return i
    def note(s,t): return s(t,kind='text')
    def save(s,n):
        L=['#N canvas 60 60 1250 900 12;']
        for i,(k,t,x,y) in enumerate(s.o): L.append(f'#X {k} {20+(i%8)*150} {20+(i//8)*34} {t};')
        L+=[f'#X connect {a} {b} {c} {d};' for a,b,c,d in s.w]
        open(os.path.join(HERE,'..','patches',n),'w',newline='\n').write('\n'.join(L)+'\n')
p=P()
def inp(name,start,ms=300):            # a number from outside, softened; it begins with its start value
    r=p('r '+name); lb=p('loadbang'); m=p(str(start),(lb,0,0),kind='msg'); g=p(rf'\$1 {ms}',(r,0,0),(m,0,0),kind='msg'); return p('line~',(g,0,0))
def mul(a,b): return p('*~',(a,0,0),(b,0,1))
def k(a,v): return p(f'*~ {v}',(a,0,0))
def add(*a): return p('+~',*[(x,0,0) for x in a])
def lop(a,*hz):
    for h in hz: a=p(f'lop~ {h}',(a,0,0))
    return a
def hip(a,*hz):
    for h in hz: a=p(f'hip~ {h}',(a,0,0))
    return a
def air(a,hz):                         # two poles that truly cut: lop~ does nothing any more above 7.6 kHz (its factor stops at 1). Right at 48 kHz, 8 % lower at 44.1
    w=2*math.pi*hz/48000; al=math.sin(w)/2/0.7071; c=math.cos(w); a0=1+al; f=lambda x: f'{x/a0:.6f}'
    return p('biquad~ '+' '.join(map(f,(2*c,-(1-al),(1-c)/2,1-c,(1-c)/2))),(a,0,0))
def noise(): return p('noise~')
def power(u,e): return p(f'pow~ {e}',(u,0,0))
strength=inp('strength',0.6); gust=inp('gust',0.5); leaves=inp('leaves',0.5); ropes=inp('ropes',0.15); ear=inp('ear',0.2); mm=inp('rope',8)
p.note('pin strength 0.6 0 1 From no wind at 0 to a storm at 1.')
p.note('pin gust 0.5 0 1 How much it comes and goes.')
p.note('pin leaves 0.5 0 1 How many leaves and how much grass it moves.')
p.note('pin ropes 0.15 0 1 How loud ropes and stays sing.')
p.note('pin ear 0.2 0 1 The rush of air at the ear itself.')
p.note('pin rope 8 2 30 How thick the ropes are \\, in mm. Thin ones sing higher.')
# --- one weather for all: slow gusts, steeper than the air itself, because many leaves share the quick ones
slow=k(lop(noise(),0.045,0.35),680)
p(r'delwrite~ \$0-air 3000',(slow,0,0))
def wind(late,own,own_hz):             # the wind at one place: the same gust a little later, and a little of its own
    d=p(rf'delread~ \$0-air {late}'); q=k(lop(noise(),own_hz,own_hz*4),own); e=p('exp~',(mul(add(d,q),gust),0,0)); return p('clip~ 0 1.6',(mul(e,strength),0,0))
def loose(amp):                        # each layer also goes its own way a little
    return p('+~ 1',(k(lop(noise(),0.25,0.8),amp),0,0))
L=wind(150,38,0.35); R=wind(520,38,0.35); la,lb=loose(75),loose(110)
one=noise()                            # shared by both ears
out=[]
for u in (L,R):
    a=noise(); b=noise(); parts=[]
    dull=lop(hip(add(k(one,0.92),k(a,0.38)),150),480,1900); parts.append(k(mul(air(dull,7000),power(u,1.2)),3.0))
    mid=lop(hip(add(k(one,0.3),k(a,0.95)),420),1200); mid=air(mid,6500); parts.append(k(mul(mul(mid,power(u,1.5)),la),0.72))
    hiss=air(air(hip(b,2200),9000),11000); parts.append(k(mul(mul(mul(hiss,power(u,2.5)),lb),leaves),0.75))
    rush=lop(noise(),140,260); puff=p('+~ 1',(k(lop(noise(),5,12),26),0,0)); parts.append(k(mul(mul(mul(rush,puff),power(u,2)),ear),3.2))
    out.append(parts)
# --- ropes and stays: 0.2 x speed / thickness, each in its own bit of wind
for late,fac,left,right in ((60,1,0.8,0.35),(330,0.71,0.35,0.8),(700,1.55,0.6,0.55)):
    u=wind(late,75,0.9); v=k(u,20*200*fac); fr=p('clip~ 25 6000',(p('/~',(v,0,0),(p('clip~ 1 60',(mm,0,0)),0,1)),0,0))
    t=p('vcf~ 16',(noise(),0,0),(fr,0,1)); t=mul(mul(t,power(u,3)),ropes)
    out[0].append(k(t,left*7)); out[1].append(k(t,right*7))
ends=[]                                 # twice as loud as measured, bent softly, never above 0.88
for parts in out:
    x=p('*~ 0.27',*[(q,0,0) for q in parts]); m=p('rsqrt~',(p('+~ 1',(mul(x,x),0,0)),0,0)); ends.append(k(mul(x,m),0.88))
p('dac~ 1 2',(ends[0],0,0),(ends[1],0,1)); p.save('wind.pd'); print(len(p.o),'objects')
