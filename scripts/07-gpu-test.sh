#!/usr/bin/env bash
# 07-gpu-test.sh — Phase 6 acceptance test. No sudo needed. Run AFTER 05 (+reboot) and 06.
# Builds a small Cycles test scene, renders it on CPU, CUDA and OPTIX, and records
# elapsed time, peak VRAM, peak GPU temperature/utilisation and peak system memory.
# Usage: bash 07-gpu-test.sh
set -uo pipefail
B=/snap/bin/blender
T=/srv/personal-server/render/cloud-render/test
STAMP=$(date +%Y%m%d-%H%M%S)
RES=/srv/personal-server/logs/setup/gpu-test-$STAMP.txt
mkdir -p "$T"
exec > >(tee -a "$RES") 2>&1
echo "== GPU test $STAMP"

echo "== nvidia-smi"
nvidia-smi --query-gpu=name,driver_version,memory.total,temperature.gpu,pstate --format=csv || { echo "FAIL: nvidia-smi"; exit 1; }
"$B" --version | head -1

echo "== building test scene"
"$B" -b --factory-startup --python-expr '
import bpy, math
s = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.mesh.primitive_plane_add(size=40)
for i in range(5):
    for j in range(5):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.8, location=(i*2-4, j*2-4, 0.8), segments=64, ring_count=32)
        m = bpy.data.materials.new(f"m{i}{j}"); m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (i/4, j/4, 0.6, 1)
        b.inputs["Roughness"].default_value = 0.15 + 0.15*((i+j) % 4)
        bpy.context.object.data.materials.append(m)
bpy.ops.object.light_add(type="AREA", location=(0, -6, 10)); bpy.context.object.data.energy = 3000; bpy.context.object.data.size = 6
bpy.ops.object.camera_add(location=(0, -16, 9), rotation=(math.radians(60), 0, 0)); s.camera = bpy.context.object
s.render.engine = "CYCLES"; s.cycles.samples = 256; s.cycles.use_denoising = False
s.render.resolution_x = 1280; s.render.resolution_y = 720
bpy.ops.wm.save_as_mainfile(filepath="'"$T"'/gpu-test.blend")
' >/dev/null && echo "scene: $T/gpu-test.blend"

run() {  # $1 = device
  local dev=$1 out="$T/out-$1-" smi="$T/smi-$1.csv"
  nvidia-smi --query-gpu=utilization.gpu,memory.used,temperature.gpu --format=csv,noheader,nounits -lms 500 > "$smi" &
  local mon=$!
  local t0=$(date +%s.%N)
  /usr/bin/time -f "%M" -o "$T/rss-$dev.txt" "$B" -b "$T/gpu-test.blend" -o "$out####" -F PNG -f 1 -- --cycles-device "$dev" > "$T/log-$dev.txt" 2>&1
  local rc=$?
  local t1=$(date +%s.%N)
  kill $mon 2>/dev/null; wait $mon 2>/dev/null
  local secs=$(echo "$t1 - $t0" | bc)
  local peak=$(awk -F', ' 'BEGIN{u=0;m=0;t=0}{if($1>u)u=$1;if($2>m)m=$2;if($3>t)t=$3}END{print u"% util, "m" MiB VRAM, "t" C"}' "$smi")
  local rss=$(( $(cat "$T/rss-$dev.txt" | tail -1) / 1024 ))
  printf "%-6s rc=%s  time=%6.1fs  peak: %s  peak RAM(blender)=%s MiB\n" "$dev" "$rc" "$secs" "$peak" "$rss"
  grep -iE 'error|cuda|optix' "$T/log-$dev.txt" | grep -vi 'Fra:' | head -3
}

echo "== renders (1280x720, 256 samples, 1 frame)"
run CUDA
run OPTIX
run CPU
echo "== outputs in $T"
echo "== DONE. Results: $RES"
