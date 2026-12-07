#!/usr/bin/env python3
"""Pull restaurants and cafes from OpenStreetMap (Overpass) into app/restaurants.json.

Run:  python3 importer/restaurants.py
Data (c) OpenStreetMap contributors, ODbL. The app shows that credit.
"""
import json, sys, time, urllib.parse, urllib.request, pathlib

AREAS = {  # id: (label, OSM city names)
    'durham': ('Durham', ['Durham']),
    'chapel-hill': ('Chapel Hill & Carrboro', ['Chapel Hill', 'Carrboro']),
    'raleigh': ('Raleigh', ['Raleigh']),
}
KEEP = ['cuisine', 'website', 'opening_hours', 'phone', 'diet:vegan', 'diet:vegetarian', 'diet:gluten_free', 'diet:halal', 'diet:kosher']
UA = 'RecipeBuilder-class-project/1.0 (personal, non-commercial)'

def query(city):
    q = f'[out:json][timeout:120];area["name"="{city}"]["admin_level"="8"]["boundary"="administrative"]->.a;' \
        '(nwr["amenity"~"^(restaurant|cafe)$"]["name"](area.a););out center tags;'
    req = urllib.request.Request('https://overpass-api.de/api/interpreter',
        data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r)['elements']

def addr(t):
    street = ' '.join(x for x in [t.get('addr:housenumber'), t.get('addr:street')] if x)
    return ', '.join(x for x in [street, t.get('addr:city')] if x)

out = {'source': 'OpenStreetMap contributors (ODbL)', 'fetched': time.strftime('%Y-%m-%d'), 'areas': []}
for aid, (label, cities) in AREAS.items():
    seen, places = set(), []
    for city in cities:
        for e in query(city):
            t = e.get('tags', {})
            if any(k.startswith(('disused:', 'was:', 'abandoned:')) for k in t) or e['id'] in seen:
                continue
            seen.add(e['id'])
            lat = e.get('lat') or e.get('center', {}).get('lat')
            lon = e.get('lon') or e.get('center', {}).get('lon')
            if lat is None:
                continue
            p = {'id': e['type'][0] + str(e['id']), 'name': t['name'], 'kind': t['amenity'], 'lat': round(lat, 5), 'lon': round(lon, 5), 'addr': addr(t)}
            for k in KEEP:
                if k in t:
                    p[k.replace('diet:', 'diet_')] = t[k]
            places.append(p)
        time.sleep(2)
    places.sort(key=lambda p: p['name'].lower())
    out['areas'].append({'id': aid, 'label': label, 'places': places})
    print(aid, len(places), file=sys.stderr)

dest = pathlib.Path(__file__).resolve().parent.parent / 'app' / 'restaurants.json'
dest.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('wrote', dest, dest.stat().st_size, 'bytes', file=sys.stderr)
