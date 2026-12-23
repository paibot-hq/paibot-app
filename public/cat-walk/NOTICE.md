# A cat walking around town: credits and how it is put together

`game.html` is a page of its own, opened from `/cat-walk` (`src/tools/cat-walk/`) with `?lang=ja|en|zh`. It is served as it is, with no
build step: plain ES modules in `js/` drawing with WebGL through three.js. Nothing here talks to another server, and the only thing kept
is where the cat is (localStorage, on the visitor's device).

## Adding something to play

For now the cat only walks. A way to play is a plug-in: put its code in `js/modes/<id>/` and list it in `js/modes.js`, whose notes say what
it has to provide. A button for it then appears on the first screen, and nothing of it is downloaded before that button is pressed.
The walking part does not need to change.

## Files

- `js/main.js` the loop, camera, controls and time of day; `cat.js` the cat; `world.js` what is solid; `town.js`, `river.js`, `life.js` the
  town, the river and grass, and the trains, birds and other cats; `shade.js`, `shadow.js`, `sky.js`, `post.js` how it is drawn;
  `text.js` the words in three languages; `audio.js` the sounds.
- `assets/` is made by scripts that are not in this repository (the town is modelled and its light worked out in Blender). `town.json` and
  `town.gz.bin` are the geometry, `lm*.webp` and `probe.gz.bin` the light of the sky and the lamps, `tex/` the surfaces, `prop/` the scans.
- `js/three.module.min.js` three.js r170: https://github.com/mrdoob/three.js, MIT,
  https://github.com/mrdoob/three.js/blob/r170/LICENSE

## Credits

The same list is shown in the game (`assets/credits.json`). CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ ,
CC BY 3.0: https://creativecommons.org/licenses/by/3.0/ , CC0: https://creativecommons.org/publicdomain/zero/1.0/ ,
SIL OFL 1.1: https://openfontlicense.org/

The town, its shops, signs, drinks machines, air conditioners and river are made for this game and copy no real place or company.

### The cat

- "3d modelling my cat: Fripouille" by guillaume bolis (Sketchfab, CC BY 4.0), modelled on the author's own cat. The build is changed a little, and the skeleton, fur, eyes and movement are made anew.
  https://sketchfab.com/3d-models/0ab14bf98e754f8d90fe1bf1c84ca66c

### 3D scans and models (Sketchfab, CC BY 4.0; simplified, and some parts cut off)

- "Japanese Mini Truck" by chirag.swamy.1993 (the small truck; its number plate is repainted with a made-up one)
  https://sketchfab.com/3d-models/d5d938791b30473498507ade5ad92066
- "Honda Super Cub C70 Moped (Photogrammetry)" by Bandit.545 (the moped)
  https://sketchfab.com/3d-models/33afed83974d4534bb2f4d43a593e530
- "Old Bicycle" by Tidominer (the bicycle)
  https://sketchfab.com/3d-models/17ab00cb733443a2b552a2b620a68087
- "Torii gate at Kinosaki, Japan" by HoangHiepVu (the shrine gate)
  https://sketchfab.com/3d-models/3ed35b9d45014164a25484043aadd8d1
- "Lion-dog (Komainu, from Yasui-konpiragu Kyoto)" by Yu (the stone guardian dogs)
  https://sketchfab.com/3d-models/3d4ec1ba7100490a9745036a371746d6
- "Statue of 2 kitsune at SAGA, KYOTO" by Yu (the fox statues)
  https://sketchfab.com/3d-models/2e6fb9a8f0ec48c1bc726c2e51b28b2e
- "Cats (Gaju&Annie)" by Yu (the cats asleep on a bench)
  https://sketchfab.com/3d-models/1646599e9b2845c7b2eddadc897edf37
- "Convex Mirror(CC0)" by WuYin (the traffic mirror)
  https://sketchfab.com/3d-models/799837188c694f12818bc8e071051b17

### Surface photographs (CC0)

- ambientCG, Poly Haven and cgbookcase (as collected in MatSynth)

### Sounds

- Cat Meow1.wav / steffcaffrey (Freesound #262312, CC0)
- cat meow II / tuberatanka (Freesound #110010, CC0)
- catmeow1 / Yoyodaman234 (Freesound #156643, CC0)
- Meow.wav / danloss (Freesound #264507, CC0)
- Cat purring / peridactyloptrix (Freesound #213346, CC0)
- paving_02c_socks_run.wav / sturmankin (Freesound #273101, CC0)
- Walking through leaves / markbolden (Freesound #421791, CC0)
- Footsteps, Solid Wood, Female Socks, Jumping.wav / SpliceSound (Freesound #148796, CC0)
- Birds_Outside_2_SR.wav / Cribbler (Freesound #427435, CC0)
- Birds_Outside_1_SR.wav / Cribbler (Freesound #427434, CC0)
- Crickets.wav / michaeljblake (Freesound #220281, CC0)
- CricketFallEveningNov2011.wav / kvgarlic (Freesound #134772, CC0)
- wind in bushes edited.wav / mricken1 (Freesound #380941, CC0)
- F8_wind leaves.mp3 / Iamgiorgio (Freesound #371719, CC0)
- Rustling leaves / Kinoton (Freesound #347557, CC0)
- sparrows.in.the.open.mp3 / dobroide (Freesound #4221, CC BY 3.0, cut and equalised)
- Corbeau 1.wav / trouxel (Freesound #250095, CC0)
- Corbeau 2.wav / trouxel (Freesound #250094, CC0)
- wings.wav / Godowan (Freesound #240476, CC0)
- express.aif / Heigh-hoo (Freesound #81207, CC0)
- Japan_Matsudo_Bicycle_Bell.wav / RutgerMuller (Freesound #364805, CC0)
- barking across street.wav / Yuval (Freesound #196127, CC0)
- open a sliding door.wav / ZoraGr (Freesound #347790, CC0)
- PassingMoped01.wav / Pingel (Freesound #3185, CC0)
- city_street.aif / Heigh-hoo (Freesound #67112, CC0)
- Freezer hum.wav / NHumphrey (Freesound #200978, CC0)
- The evening chime is the melody of the second movement of Dvořák's "From the New World", played by a synthesiser. The bell of the level crossing is synthesised too.

### Tools and lettering

- three.js (MIT), Blender, Noto Sans JP, Zen Antique, Yusei Magic, Dela Gothic One and Klee One (SIL OFL 1.1)
