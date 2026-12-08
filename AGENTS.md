# もふもふ大戦 〜ローグライト合戦記〜 (Mofumofu Wars)

Single-player PC real-time tactics roguelite. Cute original monsters, up to 5 vs 5.
Inspired by arcade card-war games in *genre* only (board on the left, auto camera battlefield on the right,
morale / special moves / tactics on the bottom). All monsters, names and art are original.

## Core
- Verb: drag your monster tokens on the left board; they move, fight automatically on contact.
- Unit types: 歩兵 infantry, 槍 spear (stationary → 槍撃 / 迎撃 cavalry), 騎馬 cavalry (keep running → charge aura, charge hit),
  射撃 archer (shoots while standing still), 巨獣 giant (tramples, heavy).
- かわせ！ (Dodge): right-click a token, or D for the selection → 2.2 s invincible + dash, 14 s cooldown.
  AoE skills are telegraphed (red circle on board + 3D) so dodging matters.
- Win: break the enemy castle, or have more castle % when the 90 s timer ends. Retreated units return after 9 s.
- Run: 10 battles (5 = mid-boss golem, 10 = boss bear). After each win pick 1 of 3 rewards:
  new monster, new skill, new attack method (trait), stat up, new tactic, morale.

## Code map
- `src/data.js` species / skills / tactics / traits / stages / reward generation
- `src/sim.js` deterministic-ish 2D battle sim (field 100 x 130, player castle at y = 130) + enemy AI
- `src/board.js` left tactical board (canvas 2D, drag, box select, right-click dodge)
- `src/monsters.js` procedural toy monster models (merged by part, animated in code)
- `src/world3d.js` three.js battlefield, biomes, castles, effects, auto camera, portraits
- `src/nature.js` dense tiled-LOD GPU grass (shadows, wind gusts, units part it, blasts char it), layered pines, leaf-card trees, bushes
- `src/castle.js` stone castles: crenellated walls, gatehouse towers with flared shingle roofs, arched gate + portcullis, keep, banners, night-lit windows, braziers
- `src/explosion.js` volumetric fireball/smoke puffs, tumbling debris, scorch decals, shock rings (`world.boom(x, z, { r, palette })`; palettes fire / ice / poison / arcane / holy / earth)
- `src/audio.js` Web Audio synth music sequencer + SFX
- `src/i18n.js` ja / en dictionaries (palcade.i18n)
- `src/main.js` screens, run flow, HUD, SDK

## Art direction
- Style line: chunky stylized 3D like a hand-made toy diorama, soft rounded shapes, matte clay-like materials, warm sunlight, soft shadows, saturated fresh greens and sky blue
- Key art: `assets/key-art.png` (the creator's pick); `assets/title-bg.jpg` is its battlefield crop
- Palette: #7cc657 meadow, #4f9e3f foliage, #6fb7ff sky, #fff6e6 cream UI, #2e8c8a teal, #f2b134 gold, #3b82f6 player blue, #e0504a enemy red, #3a2a20 ink
- Camera: low dynamic auto camera behind the player's side, focusing on the fights; close-up cut-in on special moves
- Light and mood: warm sun, soft shadows, light fog; biomes meadow → forest → autumn highlands → moonlit boss grove at night
- Type: "Mochiy Pop One" titles, "M PLUS Rounded 1c" body (Google Fonts)
- UI: rounded cream panels with teal / gold accents (as in the key art)
- Sound: cheerful adventure; title 96 BPM marimba, battle 136 BPM taiko + bass, boss 148 BPM minor; soft wooden SFX

## Assets
- Generation credits were 0 when this was built: monsters, environment, icons, music and SFX are made in code
  following the style line. If credits return, generated models / music can replace them (keep the same ids).
