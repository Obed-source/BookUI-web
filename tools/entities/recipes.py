"""
Writes src/entities.txt: the boxes of the game's entity models and, for each texture in textures/entity, the models drawn
with it. Run it again when a new version of Minecraft brings new mobs:

  javac -cp <client jar and libraries> Dump.java && java -cp ...  Dump       writes layers.txt
  python recipes.py layers.txt client.jar
"""
import pathlib, re, sys, zipfile

LAYERS, SIZE, k = {}, {}, None
for l in open(sys.argv[1], encoding='utf-8').read().split('\n'):
    if l.startswith('L '):
        k = l.split()[1]
        SIZE[k] = l.split()[2:4]
        LAYERS[k] = []
    elif l:
        LAYERS[k].append(re.sub(r'^(\S+/)?', '', l.split(' ')[0]) + ' ' + l.split(' ', 1)[1])
with zipfile.ZipFile(sys.argv[2]) as z:
    TEX = sorted({m[1] for n in z.namelist() if (m := re.fullmatch(r'assets/minecraft/textures/entity/(.+)\.png', n))})

# whole folders or single textures: pattern -> layers. "@" is the texture itself, "=x" another one, "*" its colour
B = '(_baby)?'
RULES = [
    (r'allay/allay', 'allay'), (r'armadillo/(armadillo(_baby)?)', '{1}'), (r'armorstand/.*', 'armor_stand'),
    (r'axolotl/.*?(_baby)?', 'axolotl{1}'), (r'bat/bat', 'bat'), (r'bear/polarbear(_baby)?', 'polar_bear{1}'),
    (r'bee/bee_stinger', 'bee_stinger'), (r'bee/.*?(_baby)?', 'bee{1}'), (r'bell/.*', '^bell'), (r'blaze/.*', 'blaze'),
    (r'boat/(.*)', 'boat/{1}'), (r'chest_boat/(.*)', 'chest_boat/{1}'),
    (r'breeze/breeze', 'breeze breeze#eyes=breeze/breeze_eyes'), (r'breeze/breeze_eyes', 'breeze#eyes'), (r'breeze/breeze_wind', 'breeze#wind'),
    (r'camel/camel_husk', 'camel'), (r'camel/camel(_baby)?', 'camel{1}'),
    (r'cat/cat_collar(_baby)?', 'cat{1}=cat/cat_tabby{1} cat{1}#collar*B02E26'), (r'cat/ocelot(_baby)?', 'ocelot{1}'), (r'cat/.*?(_baby)?', 'cat{1}'),
    (r'chest/.*_left', '^double_chest_left'), (r'chest/.*_right', '^double_chest_right'), (r'chest/.*', '^chest'),
    (r'chicken/chicken_cold', 'cold_chicken'), (r'chicken/.*?(_baby)?', 'chicken{1}'),
    (r'conduit/base', '^conduit#shell'), (r'conduit/cage', '^conduit#cage'), (r'conduit/.*_eye', '^conduit#eye'), (r'conduit/wind.*', '^conduit#wind'),
    (r'copper_golem/copper_golem_eyes(.*)', 'copper_golem=copper_golem/copper_golem{1} copper_golem#eyes'), (r'copper_golem/.*', 'copper_golem'),
    (r'cow/cow_(cold|warm)(_baby)?', '{1}_cow{2}'), (r'cow/cow_temperate(_baby)?', 'cow{1}'), (r'cow/mooshroom_.*?(_baby)?', 'mooshroom{1}'),
    (r'creaking/creaking', 'creaking'), (r'creaking/creaking_eyes', 'creaking=creaking/creaking creaking#eyes'),
    (r'creeper/creeper', 'creeper'), (r'creeper/creeper_armor', 'creeper#armor'), (r'cushion/.*', '^cushion'),
    (r'decorated_pot/decorated_pot_side', '^decorated_pot_base=decorated_pot/decorated_pot_base ^decorated_pot_sides'),
    (r'decorated_pot/decorated_pot_base', '^decorated_pot_base ^decorated_pot_sides=decorated_pot/decorated_pot_side'),
    (r'decorated_pot/.*', '^decorated_pot_base=decorated_pot/decorated_pot_base ^decorated_pot_sides'),
    (r'dolphin/.*?(_baby)?', 'dolphin{1}'), (r'enchantment/.*', 'book'), (r'end_crystal/end_crystal', '^end_crystal'),
    (r'enderdragon/dragon', 'ender_dragon'), (r'enderdragon/dragon_eyes', 'ender_dragon=enderdragon/dragon ender_dragon'),
    (r'enderman/enderman', 'enderman'), (r'enderman/enderman_eyes', 'enderman=enderman/enderman enderman'), (r'endermite/.*', 'endermite'),
    (r'equipment/(camel|camel_husk|donkey|horse|mule|nautilus|pig|skeleton_horse|strider|zombie_horse)_saddle/.*', '{1}#saddle'),
    (r'equipment/happy_ghast_body/.*', 'happy_ghast_harness'), (r'equipment/horse_body/leather', 'horse_armor*A06540'), (r'equipment/horse_body/.*', 'horse_armor'),
    (r'equipment/humanoid/leather', 'player#helmet*A06540 player#chestplate*A06540 player#boots*A06540'),
    (r'equipment/humanoid/.*', 'player#helmet player#chestplate player#boots'),
    (r'equipment/humanoid_baby/leather', 'zombie_baby#helmet*A06540 zombie_baby#chestplate*A06540 zombie_baby#leggings*A06540 zombie_baby#boots*A06540'),
    (r'equipment/humanoid_baby/.*', 'zombie_baby#helmet zombie_baby#chestplate zombie_baby#leggings zombie_baby#boots'),
    (r'equipment/humanoid_leggings/leather', 'player#leggings*A06540'), (r'equipment/humanoid_leggings/.*', 'player#leggings'),
    (r'equipment/llama_body/.*_baby', 'llama_baby#decor'), (r'equipment/llama_body/.*', 'llama#decor'), (r'equipment/nautilus_body/.*', 'nautilus_armor'),
    (r'equipment/wings/.*', 'elytra'), (r'equipment/wolf_body/.*_overlay', 'wolf_armor*A06540'), (r'equipment/wolf_body/.*', 'wolf_armor'),
    (r'fish/cod', 'cod'), (r'fish/salmon', 'salmon'), (r'fish/pufferfish', 'pufferfish_big'),
    (r'fish/tropical_a', 'tropical_fish_small*F9801D'), (r'fish/tropical_b', 'tropical_fish_large*F9801D'),
    (r'fish/tropical_a_.*', 'tropical_fish_small=fish/tropical_a*F9801D tropical_fish_small#pattern'),
    (r'fish/tropical_b_.*', 'tropical_fish_large=fish/tropical_b*F9801D tropical_fish_large#pattern'),
    (r'fox/.*?(_baby)?', 'fox{1}'), (r'frog/.*', 'frog'), (r'ghast/ghast.*', 'ghast'),
    (r'ghast/happy_ghast_ropes', 'happy_ghast_ropes'), (r'ghast/happy_ghast(_baby)?', 'happy_ghast{1}'), (r'goat/goat(_baby)?', 'goat{1}'),
    (r'guardian/guardian', 'guardian'), (r'guardian/guardian_elder', 'elder_guardian'), (r'hoglin/(hoglin|zoglin)(_baby)?', '{1}{2}'),
    (r'horse/(donkey|mule)(_baby)?', '{1}{2}'), (r'horse/horse_(skeleton|zombie)(_baby)?', '{1}_horse{2}'),
    (r'horse/horse_markings_.*?(_baby)?', 'horse{1}=horse/horse_brown{1} horse{1}'), (r'horse/.*?(_baby)?', 'horse{1}'),
    (r'illager/vex.*', 'vex'), (r'illager/(.*)', '{1}'),
    (r'iron_golem/iron_golem', 'iron_golem'), (r'iron_golem/.*', 'iron_golem=iron_golem/iron_golem iron_golem'),
    (r'lead_knot/.*', 'leash_knot'), (r'llama/llama_spit', 'llama_spit'), (r'llama/.*?(_baby)?', 'llama{1}'), (r'minecart/.*', 'minecart'),
    (r'nautilus/nautilus(_baby)?', 'nautilus{1}'), (r'nautilus/zombie_nautilus', 'zombie_nautilus'), (r'nautilus/zombie_nautilus_coral', 'zombie_nautilus_coral'),
    (r'panda/.*?(_baby)?', 'panda{1}'), (r'parrot/.*', 'parrot'), (r'phantom/phantom', 'phantom'), (r'phantom/phantom_eyes', 'phantom=phantom/phantom phantom'),
    (r'pig/pig_cold', 'cold_pig'), (r'pig/.*?(_baby)?', 'pig{1}'), (r'piglin/(.*)', '{1}'),
    (r'player/slim/.*', 'player_slim'), (r'player/wide/.*', 'player'), (r'projectiles/arrow.*', '^arrow'), (r'projectiles/wind_charge', '^wind_charge'),
    (r'rabbit/.*?(_baby)?', 'rabbit{1}'), (r'sheep/sheep(_baby)?', 'sheep{1}'), (r'sheep/sheep_wool(_baby)?', 'sheep{1}=sheep/sheep{1} sheep{1}#wool'),
    (r'sheep/sheep_wool_undercoat', 'sheep=sheep/sheep sheep#wool_undercoat'),
    (r'shield/shield_base.*', '%shield'), (r'shulker/spark', 'shulker_bullet'), (r'shulker/.*', 'shulker'), (r'silverfish/.*', 'silverfish'),
    (r'skeleton/(bogged|stray)_overlay', '{1}=skeleton/{1} {1}#outer'), (r'skeleton/(.*)', '{1}'),
    (r'slime/slime', 'slime slime#outer'), (r'slime/magmacube', 'magma_cube'), (r'sniffer/sniffer', 'sniffer'), (r'sniffer/snifflet', 'sniffer_baby'),
    (r'snow_golem/.*', 'snow_golem'), (r'spider/cave_spider', 'cave_spider'), (r'spider/spider', 'spider'), (r'spider/spider_eyes', 'spider=spider/spider spider'),
    (r'squid/(.*)', '{1}'), (r'strider/strider.*?(_baby)?', 'strider{1}'),
    (r'sulfur_cube/sulfur_cube_inner(_small)?', 'sulfur_cube{1}#inner'), (r'sulfur_cube/sulfur_cube_outer(_small)?', 'sulfur_cube{1}#inner=sulfur_cube/sulfur_cube_inner{1} sulfur_cube{1}'),
    (r'tadpole/.*', 'tadpole'), (r'trident/trident', 'trident'), (r'trident/trident_riptide', 'spin_attack'), (r'turtle/turtle(_baby)?', 'turtle{1}'),
    (r'villager/villager(_baby)?', 'villager{1}'), (r'villager/baby/.*', 'villager_baby=villager/villager_baby villager_baby'),
    (r'villager/type/.*', 'villager=villager/villager villager'), (r'villager/profession/.*', 'villager=villager/villager villager_no_hat=villager/type/plains villager'),
    (r'villager/profession_level/.*', 'villager=villager/villager villager=villager/type/plains villager'),
    (r'zombie_villager/zombie_villager(_baby)?', 'zombie_villager{1}'), (r'zombie_villager/baby/.*', 'zombie_villager_baby=zombie_villager/zombie_villager_baby zombie_villager_baby'),
    (r'zombie_villager/type/.*', 'zombie_villager=zombie_villager/zombie_villager zombie_villager'),
    (r'zombie_villager/profession/.*', 'zombie_villager=zombie_villager/zombie_villager zombie_villager_no_hat=zombie_villager/type/plains zombie_villager'),
    (r'zombie_villager/profession_level/.*', 'zombie_villager=zombie_villager/zombie_villager zombie_villager=zombie_villager/type/plains zombie_villager'),
    (r'wandering_trader/.*', 'wandering_trader'), (r'warden/warden', 'warden'), (r'warden/warden_heart', 'warden=warden/warden warden#heart'),
    (r'warden/warden_bioluminescent_layer', 'warden=warden/warden warden#bioluminescent'), (r'warden/warden_pulsating.*', 'warden=warden/warden warden#pulsating_spots'),
    (r'witch/.*', 'witch'), (r'wither/wither_armor', 'wither#armor'), (r'wither/.*', 'wither'),
    (r'wolf/wolf_collar(_baby)?', 'wolf{1}=wolf/wolf_tame{1} wolf{1}*B02E26'), (r'wolf/wolf_armor.*', 'wolf_armor=equipment/wolf_body/armadillo_scute wolf_armor'),
    (r'wolf/.*?(_baby)?', 'wolf{1}'), (r'zombie/(drowned|frostbite)_outer_layer(_baby)?', '{1}{2}=zombie/{1}{2} {1}{2}#outer'), (r'zombie/(.*)', '{1}'),
    (r'banner/banner_base', '%standing_banner %standing_banner#flag'),
    (r'banner/.*', '%standing_banner=banner/banner_base %standing_banner#flag=banner/banner_base %standing_banner#flag*1D1D21'),
    (r'shield/.*', '%shield=shield/shield_base %shield*1D1D21'),
]
out, used, flat = [], {}, []
for t in TEX:
    for pat, to in RULES:
        m = re.fullmatch(pat, t)
        if not m:
            continue
        parts = []
        for p in to.split():
            p = re.sub(r'\{(\d)\}', lambda g: m[int(g[1])] or '', p)
            g = re.fullmatch(r'([\^%]?)([^=*]+)(?:=([^*]+))?(?:\*(\w+))?', p)
            layer = g[2] if '#' in g[2] else g[2] + '#main'
            if layer not in LAYERS or g[3] and g[3] not in TEX:
                raise SystemExit(f'{t}: there is no {layer} or {g[3]}')
            used[layer] = 1
            parts.append(f'{g[1]}{layer}={g[3] or "@"}' + (f'*{g[4]}' if g[4] else ''))
        out.append(f'T {t} ' + ' '.join(parts))
        break
    else:
        flat.append(t)
text = '# Entity models: tools/entities/recipes.py writes this file.\n# L layer, size of its texture; box: corner, three edges, faces (four corners, two texture corners)\n'
for k in sorted(used):
    text += f'L {k} {" ".join(SIZE[k])}\n' + ''.join(l + '\n' for l in LAYERS[k])
text += '# T texture, layers: ^ stands upright, % is upside down, @ the texture itself, *colour\n' + '\n'.join(out) + '\n'
(pathlib.Path(__file__).resolve().parents[2] / 'src' / 'entities.txt').write_text(text, encoding='utf-8', newline='\n')
print(f'{len(out)} textures, {len(used)} models, {len(text) >> 10} KB. Without a model: {" ".join(flat)}')
