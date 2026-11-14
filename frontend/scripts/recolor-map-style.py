"""Builds src/components/map/porcelaine.json, the light "Porcelaine" MapLibre style used since v4.

Input: the dark "Nuit Tunis" style made by build-map-style.py (same layers, same 3D buildings and road glow).
Each colour is swapped for its light counterpart, so the two styles stay in step.
Run:  python scripts/recolor-map-style.py
"""
import json, pathlib

HERE = pathlib.Path(__file__).resolve().parent.parent / "src/components/map"
SWAP = {
    "#060a13": "#eef0f9",  # background, label halo
    "#0a101c": "#f4f5fb",  # residential land
    "#0a1a2f": "#cddcfb",  # water (the lake)
    "#0b1424": "#dfe2f2",  # road casing
    "#0b1a1a": "#dcefe3",  # parks
    "#0d1626": "#e7e9f5",  # aeroway, minor road fills
    "#13213a": "#f8f8fd",  # low buildings
    "#152036": "#ffffff",  # minor roads
    "#1b2a44": "#c9cee6",  # railways
    "#1b3358": "#e8e4ff",  # mid-height buildings
    "#1c2c48": "#d8dcef",  # building outline
    "#24324d": "#c4c9e0",  # boundaries
    "#24385a": "#ffffff",  # major roads
    "#2c5590": "#b9afff",  # towers (violet)
    "#2d4a78": "#ffffff",  # motorways
    "#3fd8ff": "#6d5efc",  # road glow -> violet
    "#7d93b5": "#6b7394",  # labels
}
text = (HERE / "nuit-tunis.json").read_text()
for dark, light in SWAP.items():
    text = text.replace(f'"{dark}"', f'"{light}"')
style = json.loads(text)
style["name"] = "Porcelaine Tunis"
for layer in style["layers"]:
    if layer["id"] == "road_glow": layer["paint"]["line-opacity"] = 0.16
    if layer["id"] == "road_core": layer["paint"]["line-opacity"] = 0.45
    if layer["id"] == "building-3d": layer["paint"]["fill-extrusion-opacity"] = 0.92
(HERE / "porcelaine.json").write_text(json.dumps(style, separators=(",", ":")))
print("porcelaine.json", len(style["layers"]), "layers")
