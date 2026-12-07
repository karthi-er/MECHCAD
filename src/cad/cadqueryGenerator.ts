import { MATERIALS, type MaterialId, type ParamMap, type PresetId } from './types';

export function generateCadQueryScript(
  presetId: PresetId,
  params: ParamMap,
  materialId: MaterialId
): string {
  const mat = MATERIALS[materialId];

  if (presetId === 'custom_stl') {
    return `import cadquery as cq
from stl import mesh
import numpy as np

# Load external STL mesh for inspection & mass properties
stl_mesh = mesh.Mesh.from_file("imported_part.stl")
volume_mm3, cog, inertia = stl_mesh.get_mass_properties()

density_g_cm3 = ${mat.densityGPerCm3.toFixed(2)}  # ${mat.name}
mass_g = (volume_mm3 / 1000.0) * density_g_cm3
print(f"Volume: {volume_mm3 / 1000.0:.2f} cm^3 | Mass: {mass_g:.2f} g")
`;
  }

  if (presetId === 'flanged_coupling') {
    const flangeDia = params.flangeDiameter ?? 76;
    const hubDia = params.hubDiameter ?? 38;
    const boreDia = params.boreDiameter ?? 16;
    const totalLen = params.totalLength ?? 40;
    const boltCount = params.boltCount ?? 6;
    const flangeThk = Math.max(8, Math.round(totalLen * 0.28));
    const boltCircleDia = Number(((flangeDia + hubDia) * 0.5).toFixed(1));

    return `import cadquery as cq

# Parametric Flanged Shaft Coupling (${mat.name})
flange_dia = ${flangeDia}
hub_dia = ${hubDia}
bore_dia = ${boreDia}
total_length = ${totalLen}
flange_thickness = ${flangeThk}
bolt_circle_dia = ${boltCircleDia}
bolt_count = ${boltCount}

coupling = (
    cq.Workplane("XY")
    .circle(flange_dia / 2.0)
    .extrude(flange_thickness)
    .faces(">Z")
    .workplane()
    .circle(hub_dia / 2.0)
    .extrude(total_length - flange_thickness)
    .faces(">Z")
    .workplane()
    .hole(bore_dia)
    .faces(">Z")
    .edges()
    .chamfer(1.2)
    .faces("<Z")
    .workplane()
    .polarArray(bolt_circle_dia / 2.0, 0, 360, bolt_count)
    .cboreHole(5.5, 9.5, 4.0)
)

cq.exporters.export(coupling, "flanged_shaft_coupling.stl", tolerance=0.05)
`;
  }

  if (presetId === 'spur_gear') {
    const teeth = params.teethCount ?? 22;
    const mod = params.moduleMm ?? 2.5;
    const faceWidth = params.faceWidth ?? 14;
    const boreDia = params.boreDiameter ?? 12;
    const hubProj = params.hubThickness ?? 8;
    const pitchDia = Number((teeth * mod).toFixed(2));
    const outerDia = Number(((teeth + 2) * mod).toFixed(2));

    return `import math
import cadquery as cq

# Parametric Involute Spur Gear (${mat.name})
teeth_count = ${teeth}
module_mm = ${mod}
face_width = ${faceWidth}
bore_dia = ${boreDia}
hub_projection = ${hubProj}

pitch_dia = teeth_count * module_mm  # ${pitchDia} mm
outer_dia = (teeth_count + 2) * module_mm  # ${outerDia} mm
root_dia = (teeth_count - 2.5) * module_mm

def gear_tooth_profile(n_teeth: int, m: float):
    pts = []
    r_root = (n_teeth - 2.5) * m / 2.0
    r_tip = (n_teeth + 2.0) * m / 2.0
    step_angle = 2.0 * math.pi / n_teeth
    for i in range(n_teeth):
        a0 = i * step_angle
        pts.append((r_root * math.cos(a0), r_root * math.sin(a0)))
        pts.append((r_tip * math.cos(a0 + step_angle * 0.22), r_tip * math.sin(a0 + step_angle * 0.22)))
        pts.append((r_tip * math.cos(a0 + step_angle * 0.48), r_tip * math.sin(a0 + step_angle * 0.48)))
        pts.append((r_root * math.cos(a0 + step_angle * 0.70), r_root * math.sin(a0 + step_angle * 0.70)))
    return pts

gear = (
    cq.Workplane("XY")
    .polyline(gear_tooth_profile(teeth_count, module_mm))
    .close()
    .extrude(face_width)
    .faces(">Z")
    .workplane()
    .circle(bore_dia * 1.15)
    .extrude(hub_projection)
    .faces(">Z")
    .workplane()
    .hole(bore_dia)
    .edges("|Z")
    .chamfer(0.4)
)

cq.exporters.export(gear, "involute_spur_gear.stl", tolerance=0.04)
`;
  }

  if (presetId === 'nema17_bracket') {
    const thk = params.plateThickness ?? 5;
    const baseLen = params.baseLength ?? 56;
    const width = params.faceWidth ?? 48;
    const gussetH = params.gussetHeight ?? 30;
    const slotLen = params.slotLength ?? 12;

    return `import cadquery as cq

# Parametric NEMA-17 Stepper Motor Mount (${mat.name})
wall_thk = ${thk}
base_length = ${baseLen}
bracket_width = ${width}
gusset_height = ${gussetH}
slot_length = ${slotLen}

base = (
    cq.Workplane("XY")
    .box(bracket_width, base_length, wall_thk, centered=(True, False, False))
)

faceplate = (
    cq.Workplane("XZ")
    .box(bracket_width, 46.0, wall_thk, centered=(True, False, False))
    .faces(">Y")
    .workplane()
    .center(0, 25.0)
    .hole(22.2)  # NEMA-17 pilot boss
    .pushPoints([(-15.5, 15.5), (15.5, 15.5), (-15.5, -15.5), (15.5, -15.5)])
    .hole(3.4)   # M3 mounting holes
)

bracket = (
    base.union(faceplate)
    .faces(">Z")
    .workplane()
    .pushPoints([(-bracket_width * 0.34, base_length * 0.65), (bracket_width * 0.34, base_length * 0.65)])
    .slot2D(slot_length, 4.5, angle=90)
    .cutThruAll()
)

cq.exporters.export(bracket, "nema17_stepper_mount.stl", tolerance=0.05)
`;
  }

  // pillow_block
  const bearingOD = params.bearingOD ?? 36;
  const shaftDia = params.shaftDiameter ?? 15;
  const housingW = params.housingWidth ?? 26;
  const centerH = params.centerHeight ?? 34;
  const boltSpan = params.boltSpacing ?? 86;

  return `import cadquery as cq

# Parametric Bearing Pillow Block (${mat.name})
bearing_od = ${bearingOD}
shaft_dia = ${shaftDia}
housing_depth = ${housingW}
center_height = ${centerH}
bolt_span = ${boltSpan}
base_length = bolt_span + 26.0

base = (
    cq.Workplane("XY")
    .box(base_length, housing_depth, 10.0, centered=(True, True, False))
)

arch = (
    cq.Workplane("XZ")
    .center(0, center_height)
    .circle(bearing_od * 0.72)
    .extrude(housing_depth / 2.0, both=True)
)

pillow_block = (
    base.union(arch)
    .faces(">Y")
    .workplane()
    .center(0, center_height)
    .hole(bearing_od, depth=housing_depth * 0.7)
    .hole(shaft_dia)
    .faces("<Z")
    .workplane()
    .pushPoints([(-bolt_span / 2.0, 0), (bolt_span / 2.0, 0)])
    .slot2D(12.0, 7.5, angle=0)
    .cutThruAll()
)

cq.exporters.export(pillow_block, "bearing_pillow_block.stl", tolerance=0.05)
`;
}

export function generateStreamlitAppScript(): string {
  return `import io
import tempfile
import cadquery as cq
import numpy as np
import plotly.graph_objects as go
import streamlit as st
from stl import mesh

st.set_page_config(page_title="MechCAD Workbench", layout="wide")
st.title("MechCAD — CadQuery + Plotly STL Inspector")

with st.sidebar:
    st.header("Parametric Flanged Coupling")
    flange_dia = st.slider("Flange Diameter (mm)", 48, 110, 76, 2)
    hub_dia = st.slider("Hub Diameter (mm)", 26, 56, 38, 2)
    bore_dia = st.slider("Shaft Bore (mm)", 8, 24, 16, 1)
    total_len = st.slider("Total Length (mm)", 24, 64, 40, 2)
    bolt_count = st.select_slider("Bolt Count", options=[4, 6, 8], value=6)
    density = st.number_input("Material Density (g/cm³)", value=2.70, step=0.1)

flange_thk = max(8, round(total_len * 0.28))
bolt_circle = (flange_dia + hub_dia) * 0.5

part = (
    cq.Workplane("XY")
    .circle(flange_dia / 2.0)
    .extrude(flange_thk)
    .faces(">Z").workplane().circle(hub_dia / 2.0).extrude(total_len - flange_thk)
    .faces(">Z").workplane().hole(bore_dia)
    .faces("<Z").workplane().polarArray(bolt_circle / 2.0, 0, 360, bolt_count).cboreHole(5.5, 9.5, 4.0)
)

with tempfile.NamedTemporaryFile(suffix=".stl", delete=False) as tmp:
    cq.exporters.export(part, tmp.name, tolerance=0.05)
    stl_mesh = mesh.Mesh.from_file(tmp.name)

volume_mm3, cog, _ = stl_mesh.get_mass_properties()
mass_g = (volume_mm3 / 1000.0) * density

vectors = stl_mesh.vectors.reshape(-1, 3)
i_idx = np.arange(0, len(vectors), 3)
j_idx = np.arange(1, len(vectors), 3)
k_idx = np.arange(2, len(vectors), 3)

fig = go.Figure(data=[
    go.Mesh3d(
        x=vectors[:, 0], y=vectors[:, 1], z=vectors[:, 2],
        i=i_idx, j=j_idx, k=k_idx,
        color="#94a3b8", flatshading=False,
        lighting=dict(ambient=0.45, diffuse=0.8, specular=0.6)
    )
])
fig.update_layout(scene_aspectmode="data", height=640, margin=dict(l=0, r=0, t=10, b=0))

c1, c2, c3 = st.columns(3)
c1.metric("Volume", f"{volume_mm3 / 1000.0:.2f} cm³")
c2.metric("Estimated Mass", f"{mass_g:.2f} g")
c3.metric("Triangles", f"{len(stl_mesh.vectors):,}")
st.plotly_chart(fig, use_container_width=True)
`;
}
