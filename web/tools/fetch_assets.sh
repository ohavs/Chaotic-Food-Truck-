#!/usr/bin/env bash
# Builds web/public/assets from free CC0 packs, fetched from GitHub mirrors
# (asset websites are blocked from the cloud sandbox, GitHub is not).
#   KayKit Restaurant Bits  github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0   (CC0)
#   Kenney Food Kit         github.com/ETdoFresh/kenney.nl  foodKit_v1.2                (CC0)
#   Quaternius characters   github.com/TheFlameFoundation/MagicWorlds (raw files)       (CC0)
#   Kenney newer kits       github.com/shorepine/kenney                                 (CC0)
# Usage: cd web && bash tools/fetch_assets.sh      (idempotent; output is committed)
set -euo pipefail
WEB=$(cd "$(dirname "$0")/.." && pwd)
OUT="$WEB/public/assets"
CACHE=${PACKS_CACHE:-$WEB/.cache/packs}
GT="$WEB/node_modules/.bin/gltf-transform"
mkdir -p "$OUT" "$CACHE"

pack() { # pack <git url> <dir> <sparse paths>...
  local url=$1 dir=$2; shift 2
  [ -d "$CACHE/$dir/.git" ] || git clone -q --filter=blob:none --no-checkout --depth 1 "$url" "$CACHE/$dir"
  (cd "$CACHE/$dir" && git config gc.auto 0 && git sparse-checkout set --no-cone "$@" && git checkout -q)
}
glb() { # glb <src .gltf/.glb> <dest .glb> [maxTex] — pack to GLB, shrink textures, WebP
  local src=$1 dst=$2 tex=${3:-512}
  [ -f "$dst" ] && return 0
  mkdir -p "$(dirname "$dst")"
  "$GT" copy "$src" "$dst" >/dev/null
  if "$GT" inspect "$dst" 2>/dev/null | grep -q "image/"; then
    "$GT" resize "$dst" "$dst" --width "$tex" --height "$tex" >/dev/null
    "$GT" webp "$dst" "$dst" >/dev/null
  fi
}
grab() { # grab <dest subdir> <src dir> <tex> names...
  local d=$1 s=$2 t=$3; shift 3
  for n in "$@"; do
    if [ -f "$s/$n.glb" ]; then glb "$s/$n.glb" "$OUT/$d/$n.glb" "$t"; else glb "$s/$n.gltf" "$OUT/$d/$n.glb" "$t"; fi
  done
}

# ------------------------------------------------ KayKit Restaurant Bits (CC0)
pack https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0 kk-restaurant '/addons/kaykit_restaurant_bits/Assets/gltf/' '/LICENSE*'
KR="$CACHE/kk-restaurant/addons/kaykit_restaurant_bits/Assets/gltf"
grab kaykit "$KR" 1024 \
  food_ingredient_bun_bottom food_ingredient_bun_top food_ingredient_burger_uncooked food_ingredient_burger_cooked \
  food_ingredient_burger_trash food_ingredient_cheese_slice food_ingredient_lettuce_slice food_ingredient_tomato_slice \
  food_ingredient_onion_rings food_burger ketchup mustard crate crate_buns crate_cheese crate_lettuce crate_tomatoes \
  crate_onions crate_potatoes crate_steak crate_lid fridge_A fridge_B stove_single_countertop stove_multi_countertop \
  kitchencounter_straight_A kitchencounter_straight_B kitchencounter_sink extractorhood cuttingboard \
  shelf_papertowel_decorated papertowel menu plate pan_A jar_A_medium jar_B_medium chair_A table_round_A table_round_A_small

# ------------------------------------------------ Kenney Food Kit (CC0)
pack https://github.com/ETdoFresh/kenney.nl kenney '/foodKit_v1.2/Models/GLTF format/' '/foodKit_v1.2/License.txt'
KF="$CACHE/kenney/foodKit_v1.2/Models/GLTF format"
[ -d "$KF" ] || KF=$(dirname "$(find "$CACHE/kenney/foodKit_v1.2" -name 'fries.glb' | head -1)")
grab kenney "$KF" 512 fries friesEmpty soda sodaGlass sodaCan cup iceCream iceCreamCone iceCreamCup burger burgerCheese \
  burgerDouble burgerCheeseDouble bag bagFlat bottleKetchup bottleMusterd hotDog shakerSalt bacon baconRaw cookingSpatula \
  knifeBlock pepperMill bottleOil

# ------------------------------------------------ Quaternius Ultimate Animated Character Pack (CC0)
# Original glTF exports (with the 17 shared animations), mirrored in a public repo; packed by tools/pack_chars.mjs
CH="$CACHE/quaternius-chars"; mkdir -p "$CH"
QB="https://raw.githubusercontent.com/TheFlameFoundation/MagicWorlds/HEAD/worlds/robot-world/glTF_Character"
for n in Chef_Male Chef_Female Casual_Male Casual_Female Casual2_Male Casual2_Female Casual3_Male Casual3_Female Casual_Bald \
  Suit_Male Suit_Female Worker_Male Worker_Female OldClassy_Male OldClassy_Female Doctor_Male_Old Kimono_Female Cowboy_Male \
  Pirate_Male Viking_Male Ninja_Male Wizard; do
  [ -s "$CH/$n.gltf" ] || curl -sfL -o "$CH/$n.gltf" "$QB/$n.gltf"
done
[ -f "$OUT/chars/people/anims.glb" ] || node "$WEB/tools/pack_chars.mjs" "$CH" "$OUT/chars/people"

# ------------------------------------------------ Quaternius Ultimate Modular Men + Women (CC0): the customizable crew
# GLBs mirrored in github.com/LuanDucate/Ducz.CharacterCreator (public/models); packed by tools/pack_modular.mjs
pack https://github.com/LuanDucate/Ducz.CharacterCreator ducz '/public/models/'
[ -f "$OUT/chars/modular/anims_m.glb" ] || node "$WEB/tools/pack_modular.mjs" "$CACHE/ducz/public/models" "$OUT/chars/modular"

# ------------------------------------------------ Kenney (newer kits, organised mirror) (CC0)
#   github.com/shorepine/kenney — Nature Kit (palms, bushes, rocks), Furniture Kit, Game Icons, Input Prompts
pack https://github.com/shorepine/kenney shorepine '/3d/nature/tree_palm*' '/3d/nature/plant_bush*' \
  '/3d/nature/flower_*' '/3d/nature/rock_large*' '/3d/nature/rock_small*' '/3d/furniture/bench.glb' '/3d/furniture/trashcan.glb' \
  '/3d/furniture/lampRoundFloor.glb' '/3d/furniture/tableCross.glb' '/3d/furniture/toaster.glb' '/3d/furniture/kitchen*' '/icons/Game Icons/White/2x/' \
  '/icons/Input Prompts/Keyboard & Mouse/Double/keyboard_*' '/icons/Input Prompts/Keyboard & Mouse/Double/mouse*' '/LICENSE.txt'
KS="$CACHE/shorepine"
mkdir -p "$OUT/icons"
grab nature "$KS/3d/nature" 256 tree_palmDetailedTall tree_palmDetailedShort tree_palmBend tree_palmTall plant_bushLarge plant_bush \
  plant_bushDetailed flower_redA flower_yellowA flower_purpleA rock_largeA rock_largeC rock_smallA rock_smallC
grab furniture "$KS/3d/furniture" 256 bench trashcan lampRoundFloor tableCross toaster kitchenCoffeeMachine kitchenBlender kitchenMicrowave
cpi() { [ -f "$2" ] || cp "$1" "$2"; }
for i in star trophy wrench shoppingCart tablet medal1 locked checkmark cross gear question home multiplayer singleplayer \
  exclamation trashcanOpen information warning; do cpi "$KS/icons/Game Icons/White/2x/$i.png" "$OUT/icons/$i.png"; done
for k in e r h v w a s d shift space escape tab; do cpi "$KS/icons/Input Prompts/Keyboard & Mouse/Double/keyboard_$k.png" "$OUT/icons/key_$k.png"; done
cpi "$KS/icons/Input Prompts/Keyboard & Mouse/Double/mouse.png" "$OUT/icons/mouse.png"
for m in mouse_left mouse_right; do cpi "$KS/icons/Input Prompts/Keyboard & Mouse/Double/$m.png" "$OUT/icons/$m.png"; done

echo "assets ready: $(find "$OUT" -name '*.glb' | wc -l) models, $(du -sh "$OUT" | cut -f1)"
