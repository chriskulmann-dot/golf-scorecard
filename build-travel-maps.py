#!/usr/bin/env python3
"""Generate Golfbag's simplified offline maps from Natural Earth 5.1.2 GeoJSON.
Usage: python build-travel-maps.py WORLD_INPUT.geojson STATES_INPUT.geojson > golf-travel-maps.js
See GOLF-TRAVEL-MAPS.md for source URLs and classification choices.
"""
import collections, json, math, sys
from pathlib import Path

CONTINENT={'RE':'Africa','TF':'Antarctica','IO':'Asia','CC':'Oceania','CX':'Oceania',
           'HM':'Antarctica','SH':'Africa','GS':'Antarctica','BV':'Antarctica','PN':'Oceania'}
MERGE={'KNX':'KR','KNZ':'KP','JQI':'UM','DQI':'UM','FQI':'UM','HQI':'UM','WQI':'UM',
       'MQI':'UM','BQI':'UM','LQI':'UM','KQI':'UM'}
# Region display names for units combined into a single country.
NAMES={
 'GB':('Vereinigtes Königreich','United Kingdom'),'AG':('Antigua und Barbuda','Antigua and Barbuda'),
 'BA':('Bosnien und Herzegowina','Bosnia and Herzegovina'),'BE':('Belgien','Belgium'),
 'DE':('Deutschland','Germany'),'PS':('Palästinensische Gebiete','Palestinian Territories'),
 'NL':('Niederlande','Netherlands'),'PG':('Papua-Neuguinea','Papua New Guinea'),
 'IQ':('Irak','Iraq'),'RS':('Serbien','Serbia'),'SO':('Somalia','Somalia'),
 'GA':('Gabun','Gabon'),'BQ':('Karibische Niederlande','Caribbean Netherlands'),
 'BR':('Brasilien','Brazil'),'PT':('Portugal','Portugal'),'GE':('Georgien','Georgia'),
 'US':('Vereinigte Staaten','United States'),
 'UM':('Kleinere Amerikanische Überseeinseln','United States Minor Outlying Islands'),
}
ALIASES={
 'GB':['Großbritannien','Grossbritannien','Great Britain','United Kingdom','UK','Vereinigtes Königreich',
       'Northern Ireland','Nordirland','Scotland','Schottland','Wales','England'],
 'US':['USA','Vereinigte Staaten von Amerika','United States of America','Vereinigte Staaten'],
 'AW':['Aruba'],'CW':['Curacao','Curaçao'],'BQ':['Bonaire','Saba','Sint Eustatius','Bonaire, Sint Eustatius and Saba'],
 'KN':['St. Kitts','St Kitts','Saint Kitts','St. Kitts & Nevis','St Kitts and Nevis','Nevis'],
 'LC':['St Lucia','St. Lucia','Saint Lucia'],'AG':['Antigua','Barbuda','Antigua & Barbuda'],
 'MF':['Saint Martin','St Martin','St. Martin','Saint-Martin (französischer Teil)'],
 'SX':['St Maarten','St. Maarten','Sint Maarten (Dutch part)','Sint Maarten (niederländischer Teil)'],
 'BL':['Saint-Barthélemy','St Barts','St Barths'],'BS':['The Bahamas'],
 'DO':['Dom. Rep.','Dominikanische Republik','Dominican Republic'],
 'VI':['US Virgin Islands','U.S. Virgin Islands','United States Virgin Islands','Amerikanische Jungferninseln'],
 'VG':['British Virgin Islands','Britische Jungferninseln','BVI'],'GD':['Grenada'],
 'AE':['VAE','UAE'],'CZ':['Tschechische Republik','Czech Republic'],
 'CV':['Kapverden','Cape Verde','Cabo Verde'],'IE':['Republic of Ireland','Republik Irland'],
 'TR':['Turkey','Türkiye','Türkei'],'CD':['DR Kongo','Democratic Republic of the Congo'],
 'CG':['Republic of the Congo','Republik Kongo'],'NZ':['Neuseeland','New Zealand'],
 'GP':['Guadeloupe'],'MQ':['Martinique'],'GF':['Französisch-Guayana','French Guiana'],
 'XK':['Kosovo'],'ES':['Spanien','Spain'],
}
STATE_NAMES={
 'DE-BB':('Brandenburg','Brandenburg'),'DE-BE':('Berlin','Berlin'),
 'DE-BW':('Baden-Württemberg','Baden-Württemberg'),'DE-BY':('Bayern','Bavaria'),
 'DE-HB':('Bremen','Bremen'),'DE-HE':('Hessen','Hesse'),'DE-HH':('Hamburg','Hamburg'),
 'DE-MV':('Mecklenburg-Vorpommern','Mecklenburg-Western Pomerania'),
 'DE-NI':('Niedersachsen','Lower Saxony'),'DE-NW':('Nordrhein-Westfalen','North Rhine-Westphalia'),
 'DE-RP':('Rheinland-Pfalz','Rhineland-Palatinate'),'DE-SH':('Schleswig-Holstein','Schleswig-Holstein'),
 'DE-SL':('Saarland','Saarland'),'DE-SN':('Sachsen','Saxony'),
 'DE-ST':('Sachsen-Anhalt','Saxony-Anhalt'),'DE-TH':('Thüringen','Thuringia'),
}
STATE_ALIASES={'DE-NW':['NRW','Nordrhein Westfalen'],'DE-TH':['Thueringen'],
 'DE-BW':['Baden Wuerttemberg'],'DE-RP':['Rheinland Pfalz'],'DE-MV':['Mecklenburg Western Pomerania'],
 'DE-BE':['Land Berlin'],'DE-HH':['Freie und Hansestadt Hamburg'],'DE-HB':['Freie Hansestadt Bremen']}

def get(props,key,default=''):
    return props.get(key,props.get(key.upper(),props.get(key.lower(),default)))

def polygons(geo):
    if not geo: return []
    if geo['type']=='Polygon': return [geo['coordinates']]
    if geo['type']=='MultiPolygon': return geo['coordinates']
    return []

def ring_area(points):
    return abs(sum(x*y2-x2*y for (x,y),(x2,y2) in zip(points,points[1:]+points[:1])))/2

def clip(points,xmin,ymin,xmax,ymax):
    for axis,value,sign in [(0,xmin,1),(0,xmax,-1),(1,ymin,1),(1,ymax,-1)]:
        if not points: break
        new=[]
        a=points[-1]
        for b in points:
            ia=(a[axis]-value)*sign>=0
            ib=(b[axis]-value)*sign>=0
            if ia != ib:
                t=(value-a[axis])/(b[axis]-a[axis])
                new.append((value,a[1]+(b[1]-a[1])*t) if axis==0 else (a[0]+(b[0]-a[0])*t,value))
            if ib: new.append(b)
            a=b
        points=new
    return points

def d2(p,a,b):
    dx=b[0]-a[0]; dy=b[1]-a[1]
    den=dx*dx+dy*dy
    t=min(1,max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)) if den else 0
    return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2

def simplify(points,eps,focus=()):
    if len(points)>1 and points[0]==points[-1]: points=points[:-1]
    if len(points)<4: return points
    # Opposite anchor avoids a closed ring's coincident endpoints.
    anchor=max(range(1,len(points)),key=lambda j:d2(points[j],points[0],points[0]))
    closed=points+points[:1]; keep={0,anchor,len(points)}
    tolerances=[min(eps,.008) if any(abs(p[0]-x)<2 and abs(p[1]-y)<2 for x,y in focus) else eps for p in closed]
    todo=[(0,anchor),(anchor,len(points))]
    while todo:
        a,b=todo.pop()
        best,j=max(((d2(closed[i],closed[a],closed[b])/tolerances[i]**2,i) for i in range(a+1,b)),default=(0,a))
        if best>1:
            keep.add(j); todo.extend(((a,j),(j,b)))
    out=[closed[i] for i in sorted(keep) if i<len(points)]
    if len(out)<3:
        j=max((j for j in range(1,len(points)) if j!=anchor),key=lambda j:d2(points[j],points[0],points[anchor]))
        out=[points[i] for i in sorted({0,anchor,j})]
    return out

def number(x):
    return f'{x:.1f}'.rstrip('0').rstrip('.').replace('-0','0') if abs(x)<0.05 else f'{x:.1f}'.rstrip('0').rstrip('.')

def ring_path(points,eps,precision=1,focus=()):
    ps=simplify(points,eps,focus)
    ps=list(dict.fromkeys((round(x,precision),round(y,precision)) for x,y in ps))
    if len(ps)<3 or not ring_area(ps): return ''
    return 'M'+' '.join((number(x) if precision==1 else str(x))+','+(number(y) if precision==1 else str(y)) for x,y in ps)+'Z'

def round_position(x): return round(x,1)
def build_shape(polys,bounds,width,height,eps,minarea,labels,precision=1,focus=()):
    xmin,ymin,xmax,ymax=bounds
    def xy(x,y): return ((x-xmin)/(xmax-xmin)*width,(ymax-y)/(ymax-ymin)*height)
    def ring(r):
        points=[tuple(c[:2]) for c in r]
        if points and points[0]==points[-1]: points.pop()
        return [xy(x,y) for x,y in clip(points,*bounds)]
    valid=[]
    for poly in polys:
        if not poly: continue
        outer=ring(poly[0])
        area=ring_area(outer) if len(outer)>=3 else 0
        if area>0: valid.append((area,outer,poly[1:]))
    valid.sort(reverse=True,key=lambda x:x[0])
    if not valid: return None
    maxarea,outer,_=valid[0]
    path=''
    projected=[xy(lon,lat) for lat,lon in focus if xmin<lon<xmax and ymin<lat<ymax]
    for i,(area,p,holes) in enumerate(valid):
        px,py=zip(*p)
        near=[(x,y) for x,y in projected if min(px)-2<x<max(px)+2 and min(py)-2<y<max(py)+2]
        if i and area<minarea and not near: continue
        high=max(precision,3) if near else precision
        path+=ring_path(p,eps if area>=10 else min(eps,0.12),high,near)
        for h in holes:
            inner=ring(h)
            if len(inner)>2 and ring_area(inner)>(.0001 if near else minarea):
                path+=ring_path(inner,eps,high,near)
    # A curated source label on land is preferred; otherwise SVG coordinates
    # come from the primary polygon's vertex mean (navigation hint, not a pin).
    points=[xy(x,y) for x,y in labels if xmin<x<xmax and ymin<y<ymax]
    x,y=points[0] if points else tuple(sum(p[k] for p in outer)/len(outer) for k in range(2))
    return dict(path=path,x=round_position(x),y=round_position(y),tiny=maxarea<115 or not path)

def title(props,key,the_default):
    n=get(props,key)
    return n if isinstance(n,str) and n not in ('','-99','#N/A') else the_default

def iso(p):
    gu=get(p,'GU_A3')
    if gu in MERGE: return MERGE[gu]
    code=get(p,'ISO_A2')
    if isinstance(code,str) and len(code)==2 and code.isalpha(): return code
    # Where a map unit is an official overseas territory this contains its own
    # 2-letter code, while states such as Scotland get the overall country's.
    code=get(p,'ISO_A2_EH')
    if isinstance(code,str) and len(code)==2 and code.isalpha() and gu not in {'CLP','CSI','ATC'}: return code
    return 'NE-'+gu

def world_groups(features):
    groups=collections.defaultdict(list)
    for f in features:
        if polygons(f['geometry']): groups[iso(f['properties'])].append(f)
    assert all(g not in {'','NE-'} for g in groups)
    return groups

def feature_score(f,id):
    p=f['properties']
    a=get(p,'ADM0_A3'); g=get(p,'GU_A3')
    # Duplicated multipart national subdivisions use their mainland/main unit.
    preferred={'BE':'BFR','GB':'ENG','AG':'ACA','SO':'SOX','RS':'SRS','BA':'BHF',
               'IQ':'IRR','GE':'GEG','PG':'PNX','PT':'PRX','NL':'NLX','BR':'BRA','TZ':'TZA'}
    if id in preferred and g==preferred[id]: return 2
    return int(a==g)

def world_map(groups,europe,focus):
    # Equirectangular views with different lateral scale and resolution.
    # Greenland and Antarctica are retained in world only.
    bounds,width,height,eps,minarea=((-31,31,55,82),980,760,.85,.55) if europe else ((-180,-89.999,180,90),1000,500,.65,.42)
    rs=[]
    for id,group in sorted(groups.items()):
        fs=sorted(group,key=lambda f:feature_score(f,id),reverse=True)
        ps=[f['properties'] for f in fs]; p=ps[0]
        continent=CONTINENT.get(id,get(p,'CONTINENT'))
        is_europe=continent=='Europe' or id in {'TR','CY'}
        if europe and not is_europe: continue
        if not continent or continent=='Seven seas (open ocean)': continent=None
        default=title(p,'GEOUNIT',title(p,'NAME',id))
        de,en=NAMES.get(id,(title(p,'NAME_DE',default),title(p,'NAME_EN',default)))
        skip_aliases={'NE-KNX','NE-KNZ'}
        aliases={v for q in ps if get(q,'GU_A3') not in {'KNX','KNZ'} for k in ('GEOUNIT','NAME','NAME_LONG','NAME_DE','NAME_EN','NAME_SORT','NAME_ALT','ISO_A3','ISO_A3_EH','GU_A3') for v in [get(q,k)] if isinstance(v,str) and v not in ('','-99','#N/A')}
        aliases.update(ALIASES.get(id,[]))
        if id=='DO':
            # Never map bare Dominican to the Commonwealth of Dominica.
            aliases.discard('Dominica')
        aliases.difference_update([de,en,id])
        labels=[(float(get(q,'LABEL_X')),float(get(q,'LABEL_Y'))) for q in ps if isinstance(get(q,'LABEL_X'),(float,int)) and isinstance(get(q,'LABEL_Y'),(float,int))]
        # Preserve the small islands of the Bahamas (including New Providence)
        # at deeper zoom rather than dropping them at overview scale.
        detail=not europe and id=='BS'
        shape=build_shape([poly for f in fs for poly in polygons(f['geometry'])],bounds,width,height,
                          .003 if detail else eps,.0001 if detail else minarea,labels,4 if detail else 1,focus.get(id,()))
        if shape: rs.append(dict(id=id,de=de,en=en,continent=continent,europe=is_europe,aliases=sorted(aliases),**shape))
    return dict(viewBox=f'0 0 {width} {height}',regions=rs)

def germany_map(features):
    bounds,width,height=(5.6,47.0,15.4,55.4),630,860
    rs=[]
    for f in features:
        p=f['properties']; id=get(p,'iso_3166_2')
        if id not in STATE_NAMES: continue
        de,en=STATE_NAMES[id]
        shape=build_shape(polygons(f['geometry']),bounds,width,height,.60,.4,[])
        assert shape
        rs.append(dict(id=id,de=de,en=en,continent='Europe',europe=True,aliases=STATE_ALIASES.get(id,[]),**shape))
    assert len(rs)==16 and {r['id'] for r in rs}==set(STATE_NAMES),[r['id'] for r in rs]
    return dict(viewBox=f'0 0 {width} {height}',regions=sorted(rs,key=lambda r:r['id']))

def main():
    world,states=[json.load(open(f,encoding='utf-8'))['features'] for f in sys.argv[1:]]
    grouped=world_groups(world)
    # Use only the reproducible public facility dataset; never personal visits.
    source=Path(__file__).with_name('golf-world-pins.js').read_text(encoding='utf-8')
    pins=json.loads(source.split('globalThis.GolfWorldPublicPins=',1)[1].strip().rstrip(';'))
    focus=collections.defaultdict(list)
    for p in pins: focus[p['country']].append(p['point'])
    data=dict(world=world_map(grouped,False,focus),europe=world_map(grouped,True,focus),germany=germany_map(states))
    ww={r['id']:r for r in data['world']['regions']}
    assert {'FR','GP','MQ','GF','RE','YT','MF','SX','BL','CW','AW','BQ','BB','LC','DM','GD','BS','KN','AG','VG','VI','MC','VA','SM','GB','US','UM','DO'}<=set(ww)
    assert ww['GP']['continent']==ww['MQ']['continent']=='North America'
    for map in data.values():
        assert all((r['path'].startswith('M') and r['path'].endswith('Z')) or r['tiny'] for r in map['regions'])
        assert len(map['regions'])==len({r['id'] for r in map['regions']})
    print('/* Generated from Natural Earth 5.1.2 (public domain). See GOLF-TRAVEL-MAPS.md. */')
    print('window.GolfTravelMaps='+json.dumps(data,separators=(',',':'),ensure_ascii=False)+';')
    print('Generated region counts: '+', '.join(f"{k}={len(v['regions'])}" for k,v in data.items()),file=sys.stderr)

if __name__=='__main__': main()
