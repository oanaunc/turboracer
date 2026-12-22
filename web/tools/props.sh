#!/bin/bash
# Build every prop in parallel batches: slug name objects triangles
cd "$(dirname "$0")/.."; set -f
P(){ tools/bl.sh --python tools/props.py -- "$@" 2>&1 | grep -E '^(PROP|Error|Traceback|[A-Za-z]+Error)' | cut -c1-300; }
i=0
while read -r a b c d; do [ -n "$a" ] && P "$a" "$b" "$c" "$d" & i=$((i+1)); [ $((i%8)) = 0 ] && wait; done <<'L'
boulder_01 boulder .* 1800
namaqualand_boulder_02 boulderB .*LOD0 1800
namaqualand_cliff_02 cliff .*LOD0 5000
rock_face_01 rockface .* 3500
rock_face_02 rockfaceB .* 3500
coast_land_rocks_02 coast .*LOD2 5000
street_lamp_01 lampA .* 3500
street_lamp_02 lampB .* 3500
utility_box_02 cabinet .* 1500
exterior_aircon_unit aircon .* 1400
concrete_road_barrier_02 barrier .* 900
covered_car coveredcar .* 5000
fire_hydrant hydrant .* 1800
modular_electricity_poles pole preset_01_.* 5000
modular_electricity_poles poleB preset_02_.* 5000
quiver_tree_01 quiver .*LOD0 6000
L
wait
