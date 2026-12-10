"""Build the Leipzig championship pack from a public OSM map bbox XML export.
Usage: python3 build-leipzig-gps.py osm.xml > gps-golfpark-leipzig.json
The output is OpenStreetMap-derived data, © OpenStreetMap contributors, ODbL 1.0.
"""
import json, math, sys
import xml.etree.ElementTree as ET

PARS = (4,4,5,4,3,4,4,3,5,3,5,4,4,4,3,4,4,5)
SI = (9,13,1,3,15,5,11,17,7,16,2,18,12,10,14,6,8,4)
BASE = (51.41, 12.41)
LATSCALE = 111195
LONSCALE = LATSCALE * math.cos(math.radians(BASE[0]))

def xy(p): return ((p[1]-BASE[1])*LONSCALE, (p[0]-BASE[0])*LATSCALE)
def ll(p): return [round(BASE[0]+p[1]/LATSCALE,7), round(BASE[1]+p[0]/LONSCALE,7)]
def sub(a,b): return (a[0]-b[0],a[1]-b[1])
def dot(a,b): return a[0]*b[0]+a[1]*b[1]
def cross(a,b): return a[0]*b[1]-a[1]*b[0]
def edges(p): return zip(p,p[1:])
def inside(q,p):
    return sum((a[1]>q[1])!=(b[1]>q[1]) and q[0]<(b[0]-a[0])*(q[1]-a[1])/(b[1]-a[1])+a[0] for a,b in edges(p))%2!=0

def segment_distance(q,a,b):
    d=sub(b,a)
    if not dot(d,d):return math.dist(q,a)
    t=max(0,min(1,dot(sub(q,a),d)/dot(d,d)))
    return math.dist(q,(a[0]+t*d[0],a[1]+t*d[1]))

def route_distance(poly,line):
    if any(inside(q,poly) for q in line):return 0
    for a,b in edges(poly):
        for c,d in edges(line):
            u,v,w=sub(b,a),sub(d,c),sub(c,a)
            denom=cross(u,v)
            if abs(denom)>1e-10 and 0<=cross(w,v)/denom<=1 and 0<=cross(w,u)/denom<=1:return 0
    return min(min(segment_distance(q,a,b) for q in poly[:-1] for a,b in edges(line)),
               min(segment_distance(q,a,b) for q in line for a,b in edges(poly)))

def targets(line,green):
    end=line[-1]
    approach=next(v for v in reversed(line[:-1]) if math.dist(end,v)>1)
    d=sub(end,approach)
    norm=math.hypot(*d)
    d=(d[0]/norm,d[1]/norm)
    cuts=[]
    for a,b in edges(green):
        e=sub(b,a); denom=cross(d,e)
        if abs(denom)<1e-10:continue
        w=sub(a,end); u=cross(w,d)/denom
        if 0<=u<=1:cuts.append(cross(w,e)/denom)
    front=max(t for t in cuts if t < 0)
    back=min(t for t in cuts if t > 0)
    assert 2 < back-front < 110
    return dict(zip(('front','middle','back'),
      (ll((end[0]+d[0]*t,end[1]+d[1]*t)) for t in (front,(front+back)/2,back))))

def build(xml):
    root=ET.parse(xml).getroot()
    nodes={x.get('id'):(float(x.get('lat')),float(x.get('lon'))) for x in root.findall('node')}
    features=[]
    for x in root.findall('way'):
        tags={t.get('k'):t.get('v') for t in x.findall('tag')}
        if not (tags.get('golf') or x.get('id')=='28417623'):continue
        coords=[nodes.get(t.get('ref')) for t in x.findall('nd')]
        if not coords or not all(coords):continue
        features.append((int(x.get('id')),tags,coords,list(map(xy,coords))))
    area,= [x for x in features if x[0]==28417623 and x[1].get('name')=='GolfPark Leipzig']
    holes=[x for x in features if x[1].get('golf')=='hole' and len(x[2])>=2 and inside(x[3][-1],area[3])]
    def polys(*g):
        return [x for x in features if x[1].get('golf') in g and len(x[2])>=4 and x[2][0]==x[2][-1]]
    gs,ts,bs,ws=polys('green'),polys('tee'),polys('bunker'),polys('water_hazard','lateral_water_hazard')
    variants=dict()
    for n in range(1,19):
        h,=[x for x in holes if x[1].get('ref')==str(n) and x[1].get('par')==str(PARS[n-1]) and x[1].get('handicap')==str(SI[n-1])]
        g,=[x for x in gs if inside(h[3][-1],x[3])]
        tees=[]
        for x in ts:
            if x[1].get('ref')!=str(n):continue
            center=tuple(sum(p[i] for p in x[3][:-1])/(len(x[3])-1) for i in (0,1))
            starts=[y for y in holes if y[1].get('ref')==str(n)]
            if min(starts,key=lambda y:(math.dist(center,y[3][0]),y[0]))[0]==h[0] and math.dist(center,h[3][0])<=100:tees.append(x)
        assert any(inside(h[3][0],x[3]) for x in tees)
        bunkers=[x for x in bs if route_distance(x[3],h[3])<=40]
        waters=[x for x in ws if route_distance(x[3],h[3])<=55]
        variants[str(n)]={**targets(h[3],g[3]),'line':h[2],
          'greens':[g[2]],'tees':[x[2] for x in tees],'bunkers':[x[2] for x in bunkers],'waters':[x[2] for x in waters],
          'sourceWays':{'hole':h[0],'green':g[0],'tees':[{ 'id':x[0],'colour':x[1].get('tee')} for x in tees],
            'bunkers':[x[0] for x in bunkers],'water':[x[0] for x in waters]},'par':PARS[n-1],'strokeIndex':SI[n-1]}
    return {'schema':1,'key':'golfpark-leipzig','name':'GolfPark Leipzig','layout':'Championship','country':'DE',
      'attribution':'© OpenStreetMap contributors','license':'https://opendatacommons.org/licenses/odbl/1-0/',
      'source':'https://www.openstreetmap.org/way/28417623','areas':[],'holes':variants}

if __name__=='__main__':print(json.dumps(build(sys.argv[1]),separators=(',',':'),ensure_ascii=False))
