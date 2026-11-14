"""Builds src/components/map/nuit-tunis.json, the "Tunis by night" MapLibre style.

Base: the OpenFreeMap "dark" style (MIT, https://github.com/hyperknot/openfreemap-styles),
recoloured to the app tokens, with 3D buildings and glowing main roads (Pinterest smart-city refs).
Run:  python scripts/build-map-style.py path/to/openfreemap-styles/styles/dark/style.json
"""
import copy, json, sys, pathlib

src = json.load(open(sys.argv[1]))
OUT = pathlib.Path(__file__).resolve().parent.parent / "src/components/map/nuit-tunis.json"

INK, WATER, LAND, PARK = "#060a13", "#0a1a2f", "#0a101c", "#0b1a1a"
ROAD_MINOR, ROAD_MAJOR, ROAD_GLOW = "#152036", "#24385a", "#3fd8ff"
LABEL, HALO = "#7d93b5", "#060a13"
BUILD_LOW, BUILD_HIGH = "#13213a", "#2c5590"

DROP = {"landcover_ice_shelf", "landcover_glacier", "landcover_wood", "road_oneway", "road_oneway_opposite",
        "aeroway-taxiway", "railway_transit_dashline", "railway_minor_dashline", "railway_dashline",
        "water_name", "place_country_other", "place_country_minor", "place_country_major", "place_state",
        "boundary_country_z0-4"}

layers = []
for l in src["layers"]:
    if l["id"] in DROP:
        continue
    l = copy.deepcopy(l)
    lay, p = l.setdefault("layout", {}), l.setdefault("paint", {})
    for k in ("icon-image", "icon-size", "icon-allow-overlap", "icon-rotate", "icon-padding"):
        lay.pop(k, None)
    p.pop("icon-opacity", None)
    i = l["id"]
    if i == "background": p["background-color"] = INK
    elif i in ("water", "waterway"): p[("fill-color" if l["type"] == "fill" else "line-color")] = WATER
    elif i == "landuse_residential": p.update({"fill-color": LAND, "fill-opacity": 0.9})
    elif i == "landuse_park": p["fill-color"] = PARK
    elif i == "building":
        l["maxzoom"] = 14.5
        p.update({"fill-color": BUILD_LOW, "fill-outline-color": "#1c2c48"})
    elif i.startswith("aeroway") or i.startswith("road_"):
        for k in list(p):
            if k.endswith("-color"): p[k] = "#0d1626"
    elif i in ("highway_path", "highway_minor", "highway_motorway_subtle"): p["line-color"] = ROAD_MINOR
    elif i in ("highway_major_casing", "highway_motorway_casing"): p["line-color"] = "#0b1424"
    elif i in ("highway_major_inner", "highway_major_subtle"): p["line-color"] = ROAD_MAJOR
    elif i == "highway_motorway_inner": p["line-color"] = "#2d4a78"
    elif i.startswith("railway"): p["line-color"] = "#1b2a44"
    elif i.startswith("boundary"): p["line-color"] = "#24324d"
    if l["type"] == "symbol":
        p.update({"text-color": LABEL, "text-halo-color": HALO, "text-halo-width": 1.2, "text-halo-blur": 0.5})
        lay["text-font"] = ["Noto Sans Regular"]
    layers.append(l)

# Glow under motorways and primary roads: a wide blurred line, then the thin core.
road_filter = ["all", ["match", ["geometry-type"], ["LineString", "MultiLineString"], True, False],
               ["match", ["get", "class"], ["motorway", "trunk", "primary"], True, False]]
idx = next(n for n, l in enumerate(layers) if l["id"] == "highway_motorway_inner") + 1
layers[idx:idx] = [
    {"id": "road_glow", "type": "line", "source": "openmaptiles", "source-layer": "transportation", "minzoom": 9,
     "filter": road_filter, "layout": {"line-cap": "round", "line-join": "round"},
     "paint": {"line-color": ROAD_GLOW, "line-opacity": 0.18, "line-blur": 6,
               "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 9, 3, 16, 18]}},
    {"id": "road_core", "type": "line", "source": "openmaptiles", "source-layer": "transportation", "minzoom": 9,
     "filter": road_filter, "layout": {"line-cap": "round", "line-join": "round"},
     "paint": {"line-color": ROAD_GLOW, "line-opacity": 0.55,
               "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 9, 0.6, 16, 2.2]}},
]
# 3D buildings: colour by height (low = ink blue, towers = brighter blue), like the Pinterest refs.
idx = next(n for n, l in enumerate(layers) if l["type"] == "symbol")
layers.insert(idx, {
    "id": "building-3d", "type": "fill-extrusion", "source": "openmaptiles", "source-layer": "building",
    "minzoom": 14, "filter": ["!", ["has", "hide_3d"]],
    "paint": {
        "fill-extrusion-base": ["get", "render_min_height"],
        "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14, 0, 14.6, ["get", "render_height"]],
        "fill-extrusion-color": ["interpolate", ["linear"], ["get", "render_height"], 0, BUILD_LOW, 12, "#1b3358", 40, BUILD_HIGH],
        "fill-extrusion-opacity": 0.88,
        "fill-extrusion-vertical-gradient": True,
    }})

style = {
    "version": 8, "name": "Nuit Tunis",
    "metadata": {"source": "Derived from OpenFreeMap dark (MIT). Data (c) OpenStreetMap contributors, OpenMapTiles."},
    "sources": {"openmaptiles": {"type": "vector", "url": "https://tiles.openfreemap.org/planet"}},
    "glyphs": "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    "layers": layers,
}
OUT.write_text(json.dumps(style, separators=(",", ":")))
print(OUT, len(layers), "layers", OUT.stat().st_size, "bytes")
