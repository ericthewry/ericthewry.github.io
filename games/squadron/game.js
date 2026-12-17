'use strict';
// =============================================================
//  WAVE INVADER - Mark 1
//  A tiny 8-bit "squad runner" wave shooter.
// =============================================================

// ---------- constants ----------
const W = 240, H = 360;          // internal (pixel) resolution
const SCROLL = 28;               // px/s that walls & pickups fall
const SQUAD_Y = H - 14;          // y of the squad's back row
const SPACING_X = 9;             // px between soldiers in formation (sideways)
const SPACING_Y = 8;             // ... and front-to-back (rows overlap a little, like a crowd)
const MAX_SOLDIERS = 150;
const MAX_ENEMIES = 180;
const SOLDIER_HP = 3;
const WAVE_LEN = 40;             // seconds per wave: every per-wave ramp (enemies, gate values) stretches with it
const BULLET_SPEED = 260;
const COMMANDER_AURA = 55;
const CLOSE_AIM_RANGE = 26;
const WALL_THICK = 8;            // thickness of the brick box around a walled-in upgrade     // soldiers aim at enemies this close instead of firing straight up

// global tuning knobs (1 = baseline)
const FIRE_RATE_MULT   = 0.9;    // soldier shots per second
const SPAWN_RATE_MULT  = 1.1;    // how often enemy packs / the grunt trickle spawn
const ENEMY_SPEED_MULT = 1.1;    // enemy movement speed
// Walled-in upgrades must be gettable with perfect play plus a little slack: wall HP is the
// most damage your squad could deal to it before it crushes you, minus this margin.
const WALL_SLACK       = 0.24;   // was 0.2; walls 5% easier
// Commanders & brutes are weaker the first waves they appear (HP multiplier by wave)
const ELITE_HP_RAMP    = { 2: 0.6, 3: 0.8 };
const BUFF_DMG_WAVE    = 4;      // commander's +1 damage buff kicks in from this wave
// Shooting gates (the raising logic is kept, these switch it on/off):
const GATE_SHOOT_POSITIVE  = false;  // can +N gates be shot to raise them further?
const GATE_SHOOT_PAST_ZERO = false;  // can -N gates be shot past 0 into positives?
// Weapon upgrades: at most one per wave, always walled in, and expensive to take
const WEAPON_GATE_CHANCE = 0.25;  // chance a gate event is the wave's weapon box (until one has shown up)
const WEAPON_WALL_SLACK  = 0.145; // weapon boxes need ~85% of the perfect-play window on the wall (was 0.1)
const WEAPON_WAVE_MULT   = 1.5;   // ...and come with a bigger (elite-led from wave 2) wave on the other side
// Wave end: no new gates in the last GATE_CUTOFF seconds; after WAVE_LEN no new enemies either,
// and once the field is clear the shop opens.
const GATE_CUTOFF  = 10;
const CLEAR_MAX    = 30;           // safety: open the shop anyway after this long clearing up
// Wave intro: the squad stands in base camp, the barrier lifts, and they march out.
// Wave outro: they double-time to a waystation, halt, turn round and shout HOO-AHH.
const INTRO_GATE_AT  = 0.4;        // barrier starts lifting
const INTRO_MARCH_AT = 1.0;        // squad steps off
const INTRO_SPEED    = 90;         // px/s the camp scrolls away while they march out
const OUTRO_SPEED    = 150;        // px/s the waystation approaches
const OUTRO_TURN_AT  = 0.25;       // after arriving: start turning round (front rank first)
const OUTRO_SHOUT_AT = 0.9;        // ...the shout
const OUTRO_SHOP_AT  = 2.7;        // ...then the shop opens

// ---------- shop upgrades ----------
// Bought between waves with coins. Killed monsters drop coins that spin and fall down the
// screen; a soldier has to touch one to bank it. `max` = level cap (0 = consumable, buy as
// often as you like). Price = cost * grow^(times bought this run).
const COIN_DROPS  = { grunt: 0.25, commander: 3, brute: 5 };   // average coins dropped per kill
const COIN_FALL   = 40;            // px/s a coin falls once its pop-up arc is over
const SHOP_OFFERS = 4;             // upgrades on offer each visit
const REROLL_COST = 2;             // first reroll each visit; +2 per reroll after that
const UPGRADES = [
  { id: 'reinforce', name: 'REINFORCE', color: '#3fd16a', max: 0, cost: 6, grow: 1.5,
    desc: () => '+' + (2 + wave) + ' SOLDIERS NOW' },
  // the next weapon, priced by tier: SMG 20, RIFLE 35, SHOTGUN 61, LASER 107
  { id: 'weapon',    name: 'WEAPON UP', color: '#f5d442', max: 0, cost: 20, grow: 1.75,
    desc: () => 'SWAP TO THE ' + WEAPONS[Math.min(weaponLvl + 1, WEAPONS.length - 1)].name,
    maxed: () => weaponLvl >= WEAPONS.length - 1,
    lvText: () => 'TIER ' + (weaponLvl + 1) + '/' + WEAPONS.length },
  { id: 'heal',      name: 'FIELD AID', color: '#ff8fa3', max: 0, cost: 2, grow: 1.3,
    desc: () => 'HEAL EVERY SOLDIER TO FULL' },
  { id: 'armor',     name: 'ARMOR',     color: '#9fb4c7', max: 3, cost: 12, grow: 2.0,
    desc: () => '+1 HP FOR EVERY SOLDIER' },
  { id: 'trigger',   name: 'HAIR TRIGGER', color: '#f5d442', max: 5, cost: 8, grow: 1.6,
    desc: () => '+15% FIRE RATE' },
  { id: 'ap',        name: 'AP ROUNDS', color: '#ff7a3d', max: 5, cost: 10, grow: 1.6,
    desc: () => '+25% BULLET DAMAGE' },
  { id: 'sapper',    name: 'SAPPER',    color: '#c9733c', max: 4, cost: 6, grow: 1.6,
    desc: () => '+50% DAMAGE TO BRICK WALLS' },
  { id: 'pierce',    name: 'PIERCING',  color: '#7fe0ff', max: 2, cost: 18, grow: 2.0,
    desc: () => 'BULLETS GO THROUGH +1 ENEMY' },
  { id: 'medic',     name: 'MEDIC',     color: '#ff5a7a', max: 3, cost: 10, grow: 1.8,
    desc: () => 'WOUNDED HEAL 1 HP EVERY ' + MEDIC_EVERY[Math.min(3, up.medic + 1)] + 'S' },
  { id: 'sprint',    name: 'SPRINT',    color: '#b0ff6a', max: 3, cost: 4, grow: 1.6,
    desc: () => '+20% SQUAD MOVE SPEED' },
  { id: 'recruiter', name: 'RECRUITER', color: '#5fa8ff', max: 3, cost: 9, grow: 1.8,
    desc: () => '+1 BLUE RECRUIT AT EVERY GATE' },
  { id: 'lucky',     name: 'LUCKY',     color: '#ffd700', max: 3, cost: 7, grow: 1.7,
    desc: () => '+25% MORE COIN DROPS' },
];
const MEDIC_EVERY = [0, 10, 6, 4];   // seconds between heals by MEDIC level

const PAL = {
  k: '#1a1a1a', w: '#ffffff', d: '#2e5b2a', h: '#5f8f3f', s: '#f2c28a', S: '#c99363',
  g: '#4caf50', G: '#2e7d32', n: '#7a5434', N: '#4a3220', m: '#a8a8a8', M: '#5a5a5a',
  r: '#d0453a', R: '#8e2a22', e: '#ffe14d', E: '#ff3b2f', y: '#f5d442', Y: '#b8961e',
  p: '#8e44ad', P: '#5b2c6f', b: '#8d6e4f', B: '#5d4632', l: '#efe6cf', c: '#6b4423',
  C: '#3e2714',
  // recruits: the soldier's greens swapped for blues
  u: '#1f3f7a', v: '#4f7fd0', i: '#4f8ff0', j: '#2a5bb0',
  // upgrade icons: steel, cyan, lime
  z: '#c4d2de', Z: '#56687a', a: '#7fe0ff', A: '#2a8fb0', f: '#b0ff6a',
};
const RECRUIT_COL = '#5fa8ff';

// Look & feel per weapon: speed (x BULLET_SPEED), len = tracer length in px, head = colour of
// the leading pixel, glow = halo colour, jitter = random aim wobble (rad), flash = muzzle-flash
// particles, casing = ejects brass, spark = impact sparks, kick = screen recoil.
const WEAPONS = [
  { name: 'PISTOL',  dmg: 1, interval: 0.60, shots: [0], color: '#ffe08a',
    speed: 1.0, len: 3, flash: 2, spark: 1 },
  { name: 'SMG',     dmg: 1, interval: 0.28, shots: [0], color: '#ffd040',
    speed: 1.15, len: 2, jitter: 0.06, flash: 1, casing: true, spark: 1 },
  { name: 'RIFLE',   dmg: 2, interval: 0.32, shots: [0], color: '#ff9f40',
    speed: 1.6, len: 7, head: '#ffffff', flash: 3, casing: true, spark: 4 },
  // shotgun: a slow, heavy volley of pellets at random angles & speeds (no fixed pattern)
  { name: 'SHOTGUN', dmg: 2, interval: 1.00, pellets: 12, spread: 0.22, color: '#ff7040',
    speedMin: 0.75, speedMax: 1.05, len: 2, flash: 4, spark: 1, kick: 1.5 },
  { name: 'LASER',   dmg: 3, interval: 0.22, shots: [-0.07, 0.07], color: '#60e0ff',
    speed: 1.8, len: 9, head: '#e8ffff', glow: 'rgba(96,224,255,0.3)', flash: 2, flashColor: '#a0f0ff', spark: 2 },
];

const ENEMY_DEFS = {
  grunt:     { r: 5, hp: 1,  hpPerWave: 0,  speed: 32, dmg: 1, cd: 0.8, score: 1 },
  commander: { r: 7, hp: 16, hpPerWave: 3,  speed: 22, dmg: 2, cd: 1.0, score: 15 },
  brute:     { r: 10, hp: 100, hpPerWave: 18, speed: 14, dmg: 3, cd: 1.8, score: 50,
               aoe: 28, windup: 0.6 },
};

// ---------- sprites (one char per pixel, '.' = transparent) ----------
const SPRITE_SRC = {
  soldier: [
    '......M..',
    '......m..',
    '..ddd.m..',
    '.dhhhdm..',
    '.dhhddm..',
    '..dddSm..',
    '.GgnnnsG.',
    'GggnNnggG',
    'GggnnnggG',
    '.GgkykgG.',
    '..GG.GG..',
    '..nn.nn..',
  ],
  grunt: [
    'R.........R',
    '.R.rrrrr.R.',
    '..rrrrrrr..',
    '.rrkerekrr.',
    '.rrrrrrrrr.',
    '..rwRwRwr..',
    '...rrrrr...',
    '.RrrrrrrrR.',
    'R.RrrrrrR.R',
    '...RR.RR...',
    '..RR...RR..',
  ],
  commander: [
    '....y..y..y....',
    '....yYyyyYy....',
    '....yyyryyy....',
    '...PpppppppP...',
    '...pkepppekp...',
    '...ppppppppp...',
    '...ppRwRwRpp...',
    '....ppppppp....',
    '..PPppyyyppPP..',
    '.PppppyYyppppP.',
    'PpPppppYppppPpP',
    'PpPpppppppppPpP',
    'yy.PpppppppP.yy',
    '...PPpppppPP...',
    '...PP.....PP...',
    '..kkk.....kkk..',
  ],
  brute: [
    '......BBBBBBB......',
    '.....BbbbbbbbB.....',
    '....BbbbbbbbbbB....',
    '....BbBEbbbEBbB....',
    '....BbbbbBbbbbB....',
    '....BblbbbbbblB....',
    '....BblkkkkklbB....',
    '.....BbbbbbbbB.....',
    '..BBBbbbbbbbbbBBB..',
    '.BbbbbbbbbbbbbbbbB.',
    'BbbbbBbbbbbbbBbbbbB',
    'BbbbBBbbbbbbbBBbbbB',
    'BbbB.BbbbbbbbB.BbbB',
    'BbbB.BnnNnNnnB.BbbB',
    '.BB..BbnnnnnbB..BB.',
    '.....BbbbBbbbB.....',
    '.....BbbB.BbbB.....',
    '.....BbbB.BbbB.....',
    '....kkkkk.kkkkk....',
  ],
  club: [
    '..c..',
    '..c..',
    '..C..',
    '..c..',
    '..c..',
    '.cCc.',
    '.cCc.',
    'cCcCc',
    'lCcCl',
    'cCcCc',
    '.cCc.',
  ],
};
// the brute's club raised overhead is the same club flipped upside down
SPRITE_SRC.club_up = [...SPRITE_SRC.club].reverse();
// spinning coin: face-on, turning, edge-on
SPRITE_SRC.coin0 = ['..YYY..', '.YeeeY.', 'YewyyeY', 'YeyYyeY', 'YeyYyeY', 'YeyYyeY', 'YeyyyeY', '.YeeeY.', '..YYY..'];
SPRITE_SRC.coin1 = ['.YYY.', 'YeeeY', 'YwyeY', 'YyYeY', 'YyYeY', 'YyYeY', 'YyyeY', 'YeeeY', '.YYY.'];
SPRITE_SRC.coin2 = ['.Y.', 'YeY', 'YwY', 'YeY', 'YeY', 'YeY', 'YeY', 'YeY', '.Y.'];
SPRITE_SRC.coin3 = ['Y', 'e', 'w', 'e', 'e', 'e', 'e', 'e', 'Y'];
const COIN_SPIN = [0, 1, 2, 3, 2, 1];
// ---------- upgrade icons (11x11) ----------
const ICON_SRC = {
  armor: [          // steel shield with a cross
    '.ZZZZZZZZZ.', 'ZwwzzZzzzzZ', 'ZwzzzZzzzzZ', 'ZzzzzZzzzzZ', 'ZZZZZZZZZZZ', 'ZzzzzZzzzzZ',
    '.ZzzzZzzzZ.', '.ZzzzZzzzZ.', '..ZzzZzzZ..', '...ZzZzZ...', '....ZZZ....'],
  trigger: [        // lightning bolt
    '.....YYYY..', '....YeeY...', '...YeeY....', '..YeeY.....', '.YeeeYYYY..', '.YYYYeeeY..',
    '....YeeY...', '...YeeY....', '..YeeY.....', '..YeY......', '..YY.......'],
  ap: [             // steel-tipped round
    '.....m.....', '....mwm....', '....mmm....', '...MmmmM...', '...YeeyY...', '...YeyyY...',
    '...YeyyY...', '...YeyyY...', '...YeyyY...', '..YYYYYYY..', '...YYYYY...'],
  sapper: [         // lit stick of dynamite
    '.......e...', '......eye..', '.......e...', '......k....', '.....k.....', '.RRRRRRRRR.',
    'RrrrrrrrrrR', 'RrrkkkkkrrR', 'RrrrrrrrrrR', '.RRRRRRRRR.', '...........'],
  pierce: [         // arrow straight through a target
    '.....a.....', '....aaa....', '...aaaaa...', '.....a.....', '..RRRaRRR..', '.RrrrarrrR.',
    '..RRRaRRR..', '.....a.....', '.....a.....', '....AaA....', '...A.A.A...'],
  medic: [          // red cross
    '.mmmmmmmmm.', 'mwwwwwwwwwm', 'mwwwEEEwwwm', 'mwwwEEEwwwm', 'mwEEEEEEEwm', 'mwEEEEEEEwm',
    'mwEEEEEEEwm', 'mwwwEEEwwwm', 'mwwwEEEwwwm', 'mwwwwwwwwwm', '.mmmmmmmmm.'],
  sprint: [         // boot with speed lines
    '...........', '.....NNNN..', '.....NnnN..', 'ff...NnnN..', '.....NnnNN.', 'fff..NnnnnN',
    '.....NnnnnN', 'ff..NNNNNNN', '....kkkkkkk', '...........', '...........'],
  recruiter: [      // blue recruit with a green plus
    '........g..', '.......ggg.', '..uuu...g..', '.uvvvu.....', '.uvvuu.....', '..uuus.....',
    '.jiiiij....', 'jiiiiiij...', 'jiiiiiij...', '.jj..jj....', '.nn..nn....'],
  lucky: [          // golden horseshoe
    '..YYY.YYY..', '.YeeY.YeeY.', 'YeeY...YeeY', 'YeY.....YeY', 'YkY.....YkY', 'YeY.....YeY',
    'YeeY...YeeY', '.YeeYYYeeY.', '..YeeeeeY..', '...YYYYY...', '...........'],
};
for (const id in ICON_SRC) SPRITE_SRC['icon_' + id] = ICON_SRC[id];
// card frame colour by level: bronze, silver, gold, diamond, legendary
const TIER_COLORS = ['#b87333', '#c8d0d8', '#ffd700', '#7fe0ff', '#ff6aff'];

// ---------- walk cycles ----------
// Each walker has 4 frames, built from its base sprite by swapping a few rows.
// Cycle: [left foot up, both feet down, right foot up, both feet down].
const withRows = (base, rows) => base.map((r, i) => rows[i] ?? r);
const shiftRow = (row, d) => d > 0 ? '.'.repeat(d) + row.slice(0, -d) : d < 0 ? row.slice(-d) + '.'.repeat(-d) : row;
{
  const S = SPRITE_SRC.soldier;   // seen from behind: the lifted boot shows its sole one row up
  const sL = withRows(S, { 10: '..nn.GG..', 11: '.....nn..' });
  const sR = withRows(S, { 10: '..GG.nn..', 11: '..nn.....' });
  [sL, S, sR, S].forEach((f, i) => (SPRITE_SRC['soldier_' + i] = f));

  const G = SPRITE_SRC.grunt;     // facing us: feet alternate, claws swing opposite
  const gL = withRows(G, { 7: 'RRrrrrrrrR.', 8: '..RrrrrrR.R', 9: '..RRR.RR...', 10: '.......RR..' });
  const gR = withRows(G, { 7: '.RrrrrrrrRR', 8: 'R.RrrrrrR..', 9: '...RR.RRR..', 10: '..RR.......' });
  [gL, G, gR, G].forEach((f, i) => (SPRITE_SRC['grunt_' + i] = f));

  const B = SPRITE_SRC.brute;     // heavy stomp: one boot lifted clear of the ground
  const bL = withRows(B, { 17: '....kkkkk.BbbB.....', 18: '..........kkkkk....' });
  const bR = withRows(B, { 17: '.....BbbB.kkkkk....', 18: '....kkkkk..........' });
  [bL, B, bR, B].forEach((f, i) => (SPRITE_SRC['brute_' + i] = f));

  // commander: upright waddle-and-jiggle. Head & crown lean toward the planted foot, and on
  // each footfall the whole body squashes down a pixel while the belly bulges out.
  const C = SPRITE_SRC.commander.map(r => '.' + r + '.');   // 1px margin for the lean / bulge
  const cmd = (lean, lift) => {
    let rows = C.map((r, i) => (i <= 7 ? shiftRow(r, lean) : r));
    if (lift === 'L') rows = withRows(rows, { 14: '...kkk.....PP....', 15: '...........kkk...' });
    if (lift === 'R') rows = withRows(rows, { 14: '....PP.....kkk...', 15: '...kkk...........' });
    return rows;
  };
  const squash = () => {
    const rows = C.filter((_, i) => i !== 7);              // lose the neck row: body drops 1px
    rows.unshift('.'.repeat(C[0].length));
    return rows.map((r, i) => {                             // belly bulge on the rows 8-11
      if (i < 8 || i > 11) return r;
      const a = r.search(/[^.]/), b = r.length - 1 - [...r].reverse().join('').search(/[^.]/);
      return r.slice(0, a - 1) + r[a] + r.slice(a, b + 1) + r[b] + r.slice(b + 2);
    });
  };
  [cmd(-1, 'R'), squash(), cmd(1, 'L'), squash()].forEach((f, i) => (SPRITE_SRC['commander_' + i] = f));
}
// how far a walker travels per animation frame (px), and its body bob per frame
const STRIDE = { grunt: 4, commander: 5, brute: 6 };
const WALK_BOB = [0, 1, 0, 1];
const MARCH_FPS = 6;   // soldiers march in lockstep at this many frames per second

// facing the camera (after turning round at a waystation): rifle across the chest, and the
// "HOO-AHH" pose with the rifle thrust overhead and mouth open
SPRITE_SRC.soldier_front = [
  '.........', '...ddd...', '..dhhhd..', '..sksks..', '..sssss..', '.GGsSsGG.',
  '.GggggmG.', 'GgsggmgsG', 'GgggmgggG', '.GgkykgG.', '..GG.GG..', '..nn.nn..'];
SPRITE_SRC.soldier_cheer = [
  '.sMmmmms.', '.G.ddd.G.', '.GdhhhdG.', '.GsksksG.', '.GsskssG.', '.GGsssGG.',
  '.GgggggG.', '.GgggggG.', '.GgggggG.', '.GgkykgG.', '..GG.GG..', '..nn.nn..'];

// recruits: the soldier's greens swapped for blues (every frame)
const toRecruit = rows => rows.map(row => row.replace(/[dhgG]/g, ch => ({ d: 'u', h: 'v', g: 'i', G: 'j' })[ch]));
SPRITE_SRC.recruit = toRecruit(SPRITE_SRC.soldier);
for (let i = 0; i < 4; i++) SPRITE_SRC['recruit_' + i] = toRecruit(SPRITE_SRC['soldier_' + i]);
SPRITE_SRC.recruit_front = toRecruit(SPRITE_SRC.soldier_front);
SPRITE_SRC.recruit_cheer = toRecruit(SPRITE_SRC.soldier_cheer);

function makeSprite(rows, flash) {
  const c = document.createElement('canvas');
  c.width = rows[0].length; c.height = rows.length;
  const g = c.getContext('2d');
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      g.fillStyle = flash ? '#ffffff' : PAL[ch];
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// ---------- text ----------
// Every pixel in the game is the same size, text included. Small text (scale 1) uses a
// hand-made 3x5 pixel font. Bigger text is NOT that font blown up: it is drawn from a real
// font at the game's own resolution and snapped to hard on/off pixels, so larger text gets
// more pixels per letter (more detail) instead of chunkier blocks. Sizes are in game pixels:
// capitals are about 5 * scale px tall.
const FONT = {
  '0':['111','101','101','101','111'], '1':['010','110','010','010','111'],
  '2':['111','001','111','100','111'], '3':['111','001','111','001','111'],
  '4':['101','101','111','001','001'], '5':['111','100','111','001','111'],
  '6':['111','100','111','101','111'], '7':['111','001','001','010','010'],
  '8':['111','101','111','101','111'], '9':['111','101','111','001','111'],
  'A':['010','101','111','101','101'], 'B':['110','101','110','101','110'],
  'C':['011','100','100','100','011'], 'D':['110','101','101','101','110'],
  'E':['111','100','110','100','111'], 'F':['111','100','110','100','100'],
  'G':['011','100','101','101','011'], 'H':['101','101','111','101','101'],
  'I':['111','010','010','010','111'], 'J':['001','001','001','101','010'],
  'K':['101','101','110','101','101'], 'L':['100','100','100','100','111'],
  'M':['101','111','111','101','101'], 'N':['110','101','101','101','101'],
  'O':['010','101','101','101','010'], 'P':['110','101','110','100','100'],
  'Q':['010','101','101','110','011'], 'R':['110','101','110','101','101'],
  'S':['011','100','010','001','110'], 'T':['111','010','010','010','010'],
  'U':['101','101','101','101','111'], 'V':['101','101','101','101','010'],
  'W':['101','101','111','111','101'], 'X':['101','101','010','101','101'],
  'Y':['101','101','010','010','010'], 'Z':['111','001','010','100','111'],
  '+':['000','010','111','010','000'], '-':['000','000','111','000','000'],
  '!':['010','010','010','000','010'], ':':['000','010','000','010','000'],
  '.':['000','000','000','000','010'], '/':['001','001','010','100','100'],
  'x':['000','101','010','101','000'], ' ':['000','000','000','000','000'],
  '%':['101','001','010','100','101'], '>':['100','010','001','010','100'],
};
const FONT_FAMILY = '"Trebuchet MS", Verdana, "DejaVu Sans", sans-serif';
const PIXEL_FONT_MAX = 1.25;   // at or below this scale, use the 3x5 pixel font
const fontFor = scale => `bold ${Math.round(5 * scale / 0.72)}px ${FONT_FAMILY}`;
const measureCtx = document.createElement('canvas').getContext('2d');

function textWidth(str, scale = 1) {
  str = String(str);
  if (scale <= PIXEL_FONT_MAX) return str.length * 4 - 1;
  measureCtx.font = fontFor(scale);
  return Math.ceil(measureCtx.measureText(str).width);
}

// big text rendered once into a hard-edged pixel bitmap, then cached
const textCache = new Map();
function rasterText(str, scale, color) {
  const key = scale + '|' + color + '|' + str;
  let img = textCache.get(key);
  if (img) return img;
  if (textCache.size > 400) textCache.clear();
  const cap = Math.round(5 * scale), font = fontFor(scale);
  measureCtx.font = font;
  const w = Math.ceil(measureCtx.measureText(str).width) + 2, h = Math.ceil(cap * 1.5) + 2;
  img = document.createElement('canvas');
  img.width = w; img.height = h;
  const g = img.getContext('2d');
  g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  g.fillText(str, 1, 1 + cap);                       // capitals start at y = 1
  const data = g.getImageData(0, 0, w, h);
  for (let i = 3; i < data.data.length; i += 4) data.data[i] = data.data[i] >= 110 ? 255 : 0;
  g.putImageData(data, 0, 0);
  g.globalCompositeOperation = 'source-in';            // recolour the kept pixels
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  textCache.set(key, img);
  return img;
}

// (x, y) = left / centre / right edge (per `align`) and top of the capitals
function drawText(str, x, y, color, scale = 1, align = 'left', shadow = true) {
  str = String(str);
  const tw = textWidth(str, scale);
  if (align === 'center') x -= tw / 2;
  else if (align === 'right') x -= tw;
  x = Math.round(x); y = Math.round(y);
  if (scale <= PIXEL_FONT_MAX) {
    if (shadow) drawTextRaw(str, x + 1, y + 1, '#000');
    drawTextRaw(str, x, y, color);
    return;
  }
  const o = Math.max(1, Math.round(scale / 2));       // shadow offset, in whole pixels
  if (shadow) ctx.drawImage(rasterText(str, scale, '#000'), x - 1 + o, y - 1 + o);
  ctx.drawImage(rasterText(str, scale, color), x - 1, y - 1);
}

function drawTextRaw(str, x, y, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < str.length; i++) {
    const glyph = FONT[str[i]] || FONT[str[i].toUpperCase()] || FONT[' '];
    for (let gy = 0; gy < 5; gy++)
      for (let gx = 0; gx < 3; gx++)
        if (glyph[gy][gx] === '1') ctx.fillRect(x + i * 4 + gx, y + gy, 1, 1);
  }
}

// ---------- canvas setup ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const SPR = {}, SPR_FLASH = {};
for (const k in SPRITE_SRC) {
  SPR[k] = makeSprite(SPRITE_SRC[k], false);
  SPR_FLASH[k] = makeSprite(SPRITE_SRC[k], true);
}

// scrolling ground tile
const GROUND = (() => {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#1e2e1c'; g.fillRect(0, 0, 32, 32);
  const dots = [[3,4,'#26391f'],[17,9,'#2a3f23'],[9,20,'#26391f'],[25,26,'#2a3f23'],
                [28,14,'#182616'],[12,30,'#182616'],[5,13,'#2a3f23'],[21,19,'#182616']];
  for (const [x, y, col] of dots) { g.fillStyle = col; g.fillRect(x, y, 1, 2); g.fillRect(x + 1, y + 1, 1, 1); }
  return c;
})();

function resize() {
  const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / W, window.innerHeight / H)));
  canvas.style.width = W * scale + 'px';
  canvas.style.height = H * scale + 'px';
}
window.addEventListener('resize', resize);
resize();

// ---------- audio (tiny square-wave blips) ----------
let actx = null, muted = false;
const lastSfx = {};
function beep(freq, dur, { type = 'square', vol = 0.04, slide = 0, key = null, gap = 0 } = {}) {
  if (muted) return;
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  const now = actx.currentTime;
  if (key) { if (key in lastSfx && now - lastSfx[key] < gap) return; lastSfx[key] = now; }
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, now);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(actx.destination);
  o.start(now); o.stop(now + dur);
  return true;
}

// 8-bit noise channel: stepped white noise (each value held for a few samples, for that
// crunchy retro-console texture) through a low-pass filter that can sweep down.
let noiseBuf = null;
function noise(dur, { vol = 0.05, freq = 3000, slide = 0, at = null } = {}) {
  if (muted || !actx) return;
  if (!noiseBuf) {
    noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.5), actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0, v = 0; i < d.length; i++) { if (i % 4 === 0) v = Math.random() * 2 - 1; d[i] = v; }
  }
  const now = at ?? actx.currentTime;
  const src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, now);
  if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(80, freq + slide), now + dur);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(f); f.connect(g); g.connect(actx.destination);
  src.start(now, Math.random() * 0.2); src.stop(now + dur);
}

// rate limiter shared by sounds that can fire many times a frame (a big squad shooting):
// at most one per `gap` seconds per key
function sfxGate(key, gap) {
  if (muted) return false;
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return false; } }
  const now = actx.currentTime;
  if (key in lastSfx && now - lastSfx[key] < gap) return false;
  lastSfx[key] = now;
  return true;
}
const detune = () => 0.94 + Math.random() * 0.12;   // slight pitch variation per shot

// one firing sound per weapon (indexed like WEAPONS), each with its own character
let smgFlip = false;
const WEAPON_SFX = [
  // PISTOL: a dull, dry "pop"
  () => { if (!sfxGate('fire', 0.1)) return; const k = detune();
          noise(0.035, { vol: 0.05, freq: 1800 * k, slide: -1200 });
          beep(480 * k, 0.05, { vol: 0.02, slide: -280 }); },
  // SMG: tiny bright ticks, alternating pitch so a burst chatters "tik-tak-tik"
  () => { if (!sfxGate('fire', 0.05)) return; const k = detune() * ((smgFlip = !smgFlip) ? 1 : 0.85);
          noise(0.018, { vol: 0.045, freq: 6000 * k });
          beep(1500 * k, 0.015, { vol: 0.008 }); },
  // RIFLE: a hard, bright CRACK and low thump, then a short echo off the hills
  () => { if (!sfxGate('fire', 0.15)) return; const k = detune();
          noise(0.05, { vol: 0.08, freq: 5000 * k, slide: -3500 });
          beep(160 * k, 0.1, { type: 'triangle', vol: 0.06, slide: -90 });
          setTimeout(() => noise(0.14, { vol: 0.022, freq: 900, slide: -600 }), 70); },
  // SHOTGUN: a deep BOOM, and every so often the "chk-chk" of the pump
  () => { if (!sfxGate('fire', 0.12)) return; const k = detune();
          noise(0.26, { vol: 0.11, freq: 1400 * k, slide: -1250 });
          beep(95 * k, 0.22, { type: 'triangle', vol: 0.1, slide: -55 });
          beep(60 * k, 0.14, { type: 'square', vol: 0.022, slide: -25 });
          if (sfxGate('pump', 0.9)) setTimeout(() => {
            noise(0.03, { vol: 0.05, freq: 2600 }); beep(330, 0.03, { vol: 0.018 });
            setTimeout(() => { noise(0.04, { vol: 0.06, freq: 2000 }); beep(250, 0.04, { vol: 0.018 }); }, 110);
          }, 380); },
  // LASER: no gunpowder at all: a pure falling "pew" in two voices with a glassy shimmer
  () => { if (!sfxGate('fire', 0.08)) return; const k = detune();
          beep(2200 * k, 0.12, { vol: 0.018, slide: -1900 });
          beep(1100 * k, 0.12, { type: 'triangle', vol: 0.025, slide: -900 });
          beep(3300 * k, 0.04, { type: 'sine', vol: 0.008 }); },
];

// A few men shouting one vowel: detuned sawtooth "voices" (each a little early or late)
// through band-pass filters at the vowel's formant frequencies, with a breathy "h" onset.
const VOWELS = { u: [[320, 1], [800, 0.45], [2300, 0.12]], a: [[760, 1], [1150, 0.7], [2500, 0.22]] };
function shoutVowel(vowel, at, dur, f0a, f0b, vol) {
  const out = actx.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(vol, at + 0.04);
  out.gain.setValueAtTime(vol, at + dur * 0.55);
  out.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  out.connect(actx.destination);
  const filters = VOWELS[vowel].map(([freq, gain]) => {
    const bp = actx.createBiquadFilter(), g = actx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 6; g.gain.value = gain;
    bp.connect(g); g.connect(out);
    return bp;
  });
  for (let v = 0; v < 6; v++) {
    const o = actx.createOscillator(), start = at + Math.random() * 0.045;
    const k = 0.82 + v * 0.07 + Math.random() * 0.03;   // different men, different pitches
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0a * k, start);
    o.frequency.linearRampToValueAtTime(f0b * k, start + dur);
    for (const bp of filters) o.connect(bp);
    o.start(start); o.stop(at + dur + 0.06);
  }
  noise(0.07, { vol: 0.05, freq: 2200, at });   // the "h"
}

const sfx = {
  kill:   () => beep(660, 0.05, { slide: -300, key: 'kill', gap: 0.05, vol: 0.025 }),
  hurt:   () => beep(140, 0.12, { type: 'sawtooth', slide: -80, key: 'hurt', gap: 0.08 }),
  good:   () => beep(440, 0.25, { slide: 440 }),
  bad:    () => beep(300, 0.3, { slide: -220, type: 'sawtooth' }),
  smash:  () => beep(90, 0.3, { type: 'triangle', vol: 0.12, slide: -50 }),
  wall:   () => beep(180, 0.15, { type: 'triangle', vol: 0.08, slide: -100 }),
  wave:   () => { beep(523, 0.12); setTimeout(() => beep(784, 0.2), 120); },
  over:   () => beep(220, 0.8, { type: 'sawtooth', slide: -180, vol: 0.06 }),
  // the squad's "HOO-AHH!": a short rising "hoo", then a big falling "AHH"
  hooah:  () => {
    if (!sfxGate('hooah', 1)) return;
    const now = actx.currentTime + 0.01;
    shoutVowel('u', now, 0.28, 130, 150, 0.09);
    shoutVowel('a', now + 0.36, 0.65, 175, 135, 0.11);
  },
  // barrier arm creaking up
  gate:   () => { beep(260, 0.35, { type: 'triangle', vol: 0.04, slide: 120 }); noise(0.3, { vol: 0.015, freq: 900 }); },
  // coin pickup: quick two-note "ba-ding"
  coin:   () => { if (beep(988, 0.06, { key: 'coin', gap: 0.07, vol: 0.035 })) setTimeout(() => beep(1319, 0.16, { vol: 0.035 }), 60); },
  // recruits joining: a bright rising major arpeggio with a little sparkle on top
  recruit: () => {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.1, { vol: 0.05 }), i * 65));
    setTimeout(() => beep(1319, 0.12, { vol: 0.04, type: 'triangle' }), 260);
    setTimeout(() => beep(1568, 0.3, { vol: 0.04, type: 'triangle', slide: 300 }), 330);
  },
};

// ---------- input ----------
const keys = {};
let pointerX = null;
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') pointerX = null;
  if (e.code === 'KeyM') muted = !muted;
  if ((e.code === 'KeyP' || e.code === 'Escape') && state === 'play') paused = !paused;
  if (state === 'shop') {
    if (['ArrowUp', 'KeyW'].includes(e.code)) shop.sel = (shop.sel + SHOP_OFFERS + 1) % (SHOP_OFFERS + 2);
    if (['ArrowDown', 'KeyS'].includes(e.code)) shop.sel = (shop.sel + 1) % (SHOP_OFFERS + 2);
    if (['Enter', 'Space'].includes(e.code)) shopActivate(shop.sel);
    if (['ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    return;
  }
  if ((e.code === 'Enter' || e.code === 'Space') && (state === 'title' || state === 'over')) startGame();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function canvasX(e) {
  const rect = canvas.getBoundingClientRect();
  return (e.clientX - rect.left) / rect.width * W;
}
function canvasY(e) {
  const rect = canvas.getBoundingClientRect();
  return (e.clientY - rect.top) / rect.height * H;
}
canvas.addEventListener('pointerdown', e => {
  if (state === 'shop') {
    const row = shopRowAt(canvasX(e), canvasY(e));
    if (row !== null) { shop.sel = row; shopActivate(row); }
    return;
  }
  pointerX = canvasX(e);
  if (state === 'title' || state === 'over') startGame();
});
canvas.addEventListener('pointermove', e => {
  if (state === 'shop') {
    if (e.pointerType === 'mouse') { const row = shopRowAt(canvasX(e), canvasY(e)); if (row !== null) shop.sel = row; }
    return;
  }
  if (e.pointerType === 'mouse' || e.buttons) pointerX = canvasX(e);
});

// ---------- helpers ----------
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
function pick(weighted) {
  let total = 0;
  for (const [, w] of weighted) total += w;
  let r = Math.random() * total;
  for (const [v, w] of weighted) { if ((r -= w) <= 0) return v; }
  return weighted[weighted.length - 1][0];
}

// ---------- game state ----------
let state = 'title', paused = false;
let squad, enemies, bullets, pickups, walls, particles, floaters;
let t, wave, waveT, spawnT, trickleT, eventIdx, score, weaponLvl, weaponWave, shake, bannerT, groundOff;
let kit, kitFlash, lastKick = 0;   // owned upgrades in purchase order, and which to flash as new
let coins, coinDrops, up, bought, clearT, medicT, shop;
// wave phase: 'intro' (leaving base camp) -> 'fight' -> 'clear' (finish off what's left)
// -> 'outro' (march to the waystation, turn, shout) -> shop
let phase, phaseT, campTop, stationY, arrivedT, shouted;
let best = Number(localStorage.getItem('waveInvaderBest') || 0);

function startGame() {
  state = 'play'; paused = false;
  squad = { x: W / 2, soldiers: [], cols: 1 };
  enemies = []; bullets = []; pickups = []; walls = []; particles = []; floaters = [];
  t = 0; wave = 1; waveT = 0; spawnT = 1.0; trickleT = 9; eventIdx = 0; score = 0; weaponLvl = 0; weaponWave = 0;
  shake = 0; bannerT = 2; groundOff = 0;
  coins = 0; coinDrops = []; clearT = 0; medicT = 0; shop = null;
  up = {}; bought = {}; kit = []; kitFlash = {};
  for (const u of UPGRADES) { up[u.id] = 0; bought[u.id] = 0; }
  addSoldiers(1);
  startIntro();
}

// squad geometry used by the camp / waystation scenery
function squadRows() { return Math.max(1, Math.ceil(squad.soldiers.length / squad.cols)); }
const squadFrontY = () => SQUAD_Y - (squadRows() - 1) * SPACING_Y;   // y of the front rank
const squadMidY = () => SQUAD_Y - (squadRows() - 1) * SPACING_Y / 2;

function startIntro() {
  phase = 'intro'; phaseT = 0; bannerT = 2.6;
  squad.x = W / 2;
  for (const s of squad.soldiers) { s.x = squad.x + s.ox; s.y = SQUAD_Y + s.oy; }
  campTop = squadFrontY() - 16;   // the camp's front wall, just ahead of the squad
  sfx.wave();
}

function startFight() {
  phase = 'fight'; phaseT = 0;
  if (wave === 1 && eventIdx === 0) {
    // first gate (+1, no wave) starts partway down so the lone soldier gets a partner quickly
    spawnEvent();
    for (const p of pickups) p.y += 170;
    spawnT = 5.5;   // first wave only after the opening gate has landed
  }
}

function startOutro() {
  phase = 'outro'; phaseT = 0; arrivedT = 0; shouted = false; bannerT = 0;
  enemies = []; walls = []; pickups = []; coinDrops = []; bullets = [];   // (only matters on timeout)
  stationY = -stationSize().h / 2 - 12;
  sfx.wave();
}

// ---------- squad ----------
function layout() {
  const list = squad.soldiers, n = list.length;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.3)));
  squad.cols = Math.min(cols, n);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    list[i].ox = (c - (inRow - 1) / 2) * SPACING_X;
    list[i].oy = -r * SPACING_Y;
  }
}
// The most damage the squad (as it is right now) could put into a wall of width wallW
// centred at wallX, with perfect play: parked in the best spot under it from the moment
// bullets can reach it (its bottom edge on screen) until it would crush the front row.
// Only shots that actually land on the wall count (wide squads overhang it, spread misses).
function maxWallDamage(wallX, wallW) {
  const w = WEAPONS[weaponLvl];
  const half = squadHalfWidth();
  const sqX = clamp(wallX - 2, half, W - half);          // muzzle is 2px right of centre
  let frontY = SQUAD_Y, hitsPerVolley = 0;
  for (const s of squad.soldiers) frontY = Math.min(frontY, SQUAD_Y + s.oy);
  const midDist = frontY / 2;                              // typical bullet travel distance
  // pellet weapons: random angles, so count evenly spaced angles across the spread (the average)
  // (aim wobble is averaged the same way: each shot counts as 5 evenly spread angles, 1/5 each)
  let angles = w.pellets
    ? Array.from({ length: w.pellets }, (_, k) => -w.spread + (k + 0.5) / w.pellets * 2 * w.spread)
    : w.shots;
  let weight = 1;
  if (w.jitter) { angles = angles.flatMap(a => [-1, -0.5, 0, 0.5, 1].map(k => a + k * w.jitter)); weight = 1 / 5; }
  for (const s of squad.soldiers) {
    const bx = sqX + s.ox + 2 - wallX;
    for (const a of angles) if (Math.abs(bx + Math.tan(a) * midDist) < wallW / 2) hitsPerVolley += weight;
  }
  const dps = hitsPerVolley * w.dmg * dmgMult() * wallMult() * fireMult() / w.interval;
  // hittable once its bottom edge passes y=-10; crushes once within 5px of the front row
  const windowSecs = (frontY + 5) / SCROLL;
  const flightSecs = (frontY + 4) / (BULLET_SPEED * (w.pellets ? w.speedMin : w.speed));   // first shots' time in the air
  return dps * Math.max(0, windowSecs - flightSecs);
}
function squadHalfWidth() { return (squad.cols - 1) / 2 * SPACING_X + 5; }

// stats after shop upgrades
const soldierMaxHp = () => SOLDIER_HP + up.armor;
const fireMult     = () => FIRE_RATE_MULT * (1 + 0.15 * up.trigger);
const dmgMult      = () => 1 + 0.25 * up.ap;
const wallMult     = () => 1 + 0.5 * up.sapper;
const moveMult     = () => 1 + 0.2 * up.sprint;
const coinMult     = () => 1 + 0.25 * up.lucky;

function addSoldiers(n, recruit = false) {
  const room = MAX_SOLDIERS - squad.soldiers.length;
  n = Math.min(n, room);
  for (let i = 0; i < n; i++) {
    squad.soldiers.push({ x: squad.x + rand(-6, 6), y: SQUAD_Y + 6, ox: 0, oy: 0,
                          hp: soldierMaxHp(), cd: rand(0, 0.5), flash: 0, dead: false, recruit });
  }
  layout();
}

function removeSoldiers(n) {
  for (let i = 0; i < n && squad.soldiers.length; i++) {
    const s = squad.soldiers.pop();
    burst(s.x, s.y, s.recruit ? RECRUIT_COL : PAL.g, 5);
  }
  layout();
}

function hurtSoldier(s, dmg) {
  if (s.dead) return;
  s.hp -= dmg; s.flash = 0.12;
  sfx.hurt();
  if (s.hp <= 0) {
    s.dead = true;
    burst(s.x, s.y, PAL.r, 6);
    burst(s.x, s.y, PAL.g, 3);
  }
}

function nearestEnemy(x, y, range) {
  let best = null, bd = range * range;
  for (const e of enemies) {
    if (e.dead || e.y < 0) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function updateSoldiers(dt) {
  const wpn = WEAPONS[weaponLvl];
  const k = Math.min(1, dt * 12);
  for (const s of squad.soldiers) {
    s.x += (squad.x + s.ox - s.x) * k;
    s.y += (SQUAD_Y + s.oy - s.y) * k;
    if (s.flash > 0) s.flash -= dt;
    s.cd -= dt;
    if (s.cd <= 0 && (phase === 'fight' || phase === 'clear')) {
      s.cd = wpn.interval / fireMult() * rand(0.9, 1.1);
      // close-range defence: aim at an enemy that is right on top of this soldier
      // (e.g. flanking from the side); otherwise fire straight up the lane
      const bx = s.x + 2, by = s.y - 6;   // rifle muzzle
      const close = nearestEnemy(bx, by, CLOSE_AIM_RANGE);
      const base = close ? Math.atan2(close.x - bx, -(close.y - by)) : 0;
      const fire = (a, speed) => bullets.push({ x: bx, y: by, vx: Math.sin(base + a) * speed,
        vy: -Math.cos(base + a) * speed, dmg: wpn.dmg * dmgMult(), color: wpn.color,
        len: wpn.len, head: wpn.head, glow: wpn.glow, spark: wpn.spark,
        pierce: up.pierce, hitSet: up.pierce ? new Set() : null });
      if (wpn.pellets) {
        for (let k = 0; k < wpn.pellets; k++)
          fire(rand(-wpn.spread, wpn.spread), BULLET_SPEED * rand(wpn.speedMin, wpn.speedMax));
      } else {
        for (const a of wpn.shots) fire(a + (wpn.jitter ? rand(-wpn.jitter, wpn.jitter) : 0), BULLET_SPEED * wpn.speed);
      }
      if (particles.length < 800) {
        for (let k = 0; k < wpn.flash; k++)        // muzzle flash
          particles.push({ x: bx, y: by - 2, vx: rand(-25, 25), vy: rand(-60, -20), life: 0.07,
                           color: wpn.flashColor || '#fff2a0' });
        if (wpn.casing)                            // brass flicked out to the right
          particles.push({ x: bx + 1, y: by + 4, vx: rand(25, 50), vy: rand(-35, -10), life: 0.25, color: '#c9a227' });
      }
      if (wpn.kick && t - lastKick > 0.35) { shake = Math.max(shake, wpn.kick); lastKick = t; }
      WEAPON_SFX[weaponLvl]();
    }
  }
}

// ---------- spawning ----------
function spawnEnemy(type, x, y) {
  if (enemies.length >= MAX_ENEMIES) return;
  const d = ENEMY_DEFS[type];
  const hp = Math.round((d.hp + d.hpPerWave * (wave - 1)) * (type === 'grunt' ? 1 : ELITE_HP_RAMP[wave] ?? 1));
  enemies.push({ type, x, y, r: d.r, hp, maxHp: hp, speed: d.speed * ENEMY_SPEED_MULT * rand(0.9, 1.1),
                 dmg: d.dmg, cd: d.cd, atkT: 0, windup: 0, buffed: false, flash: 0, dead: false,
                 walk: rand(0, 4), moving: true, lastX: x, lastY: y });
}

function spawnCountPickup(x, y, n, w = 56, maxUp = 8) {
  if (n > 0 && !GATE_SHOOT_POSITIVE) maxUp = 0;
  if (n < 0 && !GATE_SHOOT_PAST_ZERO) maxUp = Math.min(maxUp, -n);   // can only be cleared to 0
  // r = RECRUITER bonus: blue recruits that join on top of the gate's +N / -N
  pickups.push({ kind: 'count', x, y, w, h: 18, n, n0: n, prog: 0, maxUp, r: up.recruiter });
}

// ---------- enemy waves ----------
// Grunt packs stay as common as ever; commander / brute packs get more common each wave.
// Early-game ramp: scales enemy volume (pack sizes, escorts, grunt trickle) so difficulty
// climbs steadily instead of jumping from the wave-1 warm-up to full strength.
const EARLY_RAMP = { 2: 0.25, 3: 0.5, 4: 0.75 };   // waves 5+ are full strength
const ramp = () => EARLY_RAMP[wave] ?? 1;

function pickWaveKind() {
  const options = [['grunts', 3]];
  if (wave >= 2) options.push(['commander', 1 + 0.4 * (wave - 2)]);
  if (wave >= 3) options.push(['brute', 0.8 + 0.4 * (wave - 3)]);
  return pick(options);
}
const randomElite = () => (Math.random() < 0.5 ? 'commander' : 'brute');

// spawn a wave centred on cx; `spread` is how far it fans out sideways
// `mult` scales the number of grunts in the pack
function spawnWave(kind, cx, spread, mult = 1) {
  const size = squad.soldiers.length;   // bigger squads draw bigger hordes
  const sx = () => clamp(cx + rand(-spread, spread), 8, W - 8);
  if (kind === 'grunts') {
    // wave 1 is a gentle warm-up (gates are only +1 there)
    const n = Math.round((wave === 1 ? randInt(3, 5) : (4 + wave * 4 + Math.floor(size / 4)) * ramp()) * mult);
    for (let i = 0; i < n; i++) spawnEnemy('grunt', sx(), -10 - rand(0, 30 + n * 2));
  } else if (kind === 'commander') {
    spawnEnemy('commander', cx, -40);
    const n = Math.round((8 + wave * 3 + Math.floor(size / 6)) * ramp() * mult);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 4, rr = i % 2 ? 16 : 28;   // two rings of escorts
      spawnEnemy('grunt', clamp(cx + Math.cos(a) * rr * 1.3, 8, W - 8), -40 + Math.sin(a) * rr * 1.3);
    }
  } else {
    spawnEnemy('brute', cx, -20);
    if (wave >= 6) spawnEnemy('brute', clamp(cx + (cx < W / 2 ? 34 : -34), 12, W - 12), -50);
    for (let i = 0; i < Math.round((5 + wave * 2 + Math.floor(size / 8)) * ramp() * mult); i++) spawnEnemy('grunt', sx(), -35 - rand(0, 40));
  }
  if (kind === 'commander' && wave >= 7) spawnEnemy('commander', sx(), -60);   // second commander
  // from wave 4 every pack also brings extra commanders / brutes at its rear: 1 at wave 4, +1 every 2 waves
  for (let i = 0; i < Math.floor((wave - 2) / 2); i++) spawnEnemy(randomElite(), sx(), -60 - rand(0, 40));
}

// Average +N of an open gate (boxed ones are 2.5x): grows like sqrt(wave) through wave 5
// (1, 2.8, 3.5, 4, 4.5), then linearly. Wave-1 open gates are a flat +1 regardless.
function gateMean() {
  return wave <= 5 ? 2 * Math.sqrt(wave) : 2 * Math.sqrt(5) + 0.6 * (wave - 5);
}

// Gate event: a gate drops in one lane while a wave marches down the other lane, and
// both arrive together. Your squad only shoots straight up, so standing under the gate
// (to grab it, or to shoot its number up) means NOT shooting the wave, which then
// reaches your height and hits you in the flank.
function spawnGateEvent(first) {
  const gateLeft = Math.random() < 0.5;
  const gx = gateLeft ? W * 0.25 : W * 0.75;
  const wx = gateLeft ? W * 0.75 : W * 0.25;
  if (first) {                        // opening gate for the lone soldier, no wave attached
    spawnCountPickup(gx, -22, 1, 56, 0);
    return;
  }
  const boxW = 40 + 2 * WALL_THICK;
  const box = (prize, slack) => {     // brick box fully enclosing a prize: locked until destroyed,
    const hp = Math.max(5, Math.floor(maxWallDamage(gx, boxW) * (1 - slack)));   // and it crushes soldiers
    prize.locked = true;
    walls.push({ x: gx, y: -30, w: boxW, h: 18 + 2 * WALL_THICK, hp, maxHp: hp, flash: 0, prize });
  };
  // the wave's one weapon upgrade: always boxed, a tighter wall, and a heavier wave opposite
  if (weaponLvl < WEAPONS.length - 1 && weaponWave !== wave && Math.random() < WEAPON_GATE_CHANCE) {
    weaponWave = wave;
    const prize = { kind: 'weapon', x: gx, y: -30, w: 40, h: 18 };
    pickups.push(prize);
    box(prize, WEAPON_WALL_SLACK);
    spawnWave(wave >= 2 ? (wave >= 3 && Math.random() < 0.5 ? 'brute' : 'commander') : 'grunts', wx, 28, WEAPON_WAVE_MULT);
    return;
  }
  const m = gateMean();
  const r = Math.random();
  if (r < 0.3) {
    spawnCountPickup(gx, -30, randInt(Math.round(2.5 * m * 0.8), Math.round(2.5 * m * 1.2)), 40);
    box(pickups[pickups.length - 1], WALL_SLACK);
  } else if (wave === 1) {
    spawnCountPickup(gx, -22, 1, 56, 0);   // wave 1: open gates are a flat +1 (walls are the real prize)
  } else if (r < 0.45) {
    spawnCountPickup(gx, -22, -randInt(2, 2 + wave));   // bad gate: shoot it to 0 or fight the wave
  } else {
    spawnCountPickup(gx, -22, randInt(Math.round(m * 0.7), Math.round(m * 1.3)));
  }
  spawnWave(pickWaveKind(), wx, 28);
}

function spawnEvent() {
  const isGateEvent = eventIdx % 3 === 0;
  const isFirst = eventIdx === 0;
  eventIdx++;
  if (isGateEvent && (isFirst || waveT < WAVE_LEN - GATE_CUTOFF)) spawnGateEvent(isFirst);
  else spawnWave(pickWaveKind(), rand(30, W - 30), 45);
}

// ---------- bullets ----------
function damageEnemy(e, dmg) {
  e.hp -= e.buffed ? dmg * 0.5 : dmg;
  e.flash = 0.06;
  if (e.hp <= 0 && !e.dead) {
    e.dead = true;
    const v = ENEMY_DEFS[e.type].score;
    score += v;
    dropCoins(e.x, e.y, COIN_DROPS[e.type] * coinMult());
    burst(e.x, e.y, e.type === 'grunt' ? PAL.r : e.type === 'commander' ? PAL.p : PAL.b, e.r * 2 + 2);
    sfx.kill();
    if (e.type !== 'grunt') { shake = Math.max(shake, 3); floatText(e.x, e.y, '+' + Math.floor(v), PAL.y); }
  }
}

// ---------- coins ----------
// `avg` coins on average: the whole part always drops, the fraction is a chance of one more
function dropCoins(x, y, avg) {
  const n = Math.floor(avg) + (Math.random() < avg % 1 ? 1 : 0);
  for (let i = 0; i < n && coinDrops.length < 250; i++)
    coinDrops.push({ x, y, vx: rand(-25, 25) + (n > 1 ? (i - (n - 1) / 2) * 12 : 0), vy: rand(-80, -50), spin: rand(0, 1) });
}

function updateCoins(dt) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity;
  for (const s of squad.soldiers) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); }
  for (const c of coinDrops) {
    c.vy = Math.min(COIN_FALL, c.vy + 200 * dt);           // pop up, then fall at a steady pace
    c.x = clamp(c.x + c.vx * dt, 4, W - 4); c.vx *= Math.pow(0.1, dt);
    c.y += c.vy * dt;
    c.spin += dt;
    if (c.y > minY - 12 && c.x > minX - 8 && c.x < maxX + 8 &&
        squad.soldiers.some(s => Math.abs(s.x - c.x) < 6 && Math.abs(s.y - c.y) < 8)) {
      c.dead = true; coins++;
      sfx.coin();
      for (let i = 0; i < 4; i++) particles.push({ x: c.x, y: c.y, vx: rand(-20, 20), vy: rand(-40, -10), life: 0.25, color: PAL.e });
    }
  }
  coinDrops = coinDrops.filter(c => !c.dead && c.y < H + 10);
}

function rectHit(x, y, o) {
  return x > o.x - o.w / 2 && x < o.x + o.w / 2 && y > o.y - o.h / 2 && y < o.y + o.h / 2;
}

function updateBullets(dt) {
  for (const b of bullets) {
    // fast rounds move in steps of at most 5px so they can't skip over a grunt in one frame
    const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 5));
    for (let i = 0; i < steps && !b.dead; i++) bulletStep(b, dt / steps);
  }
  bullets = bullets.filter(b => !b.dead);
  walls = walls.filter(w => !w.dead);
}

function impactSparks(b) {
  if (particles.length > 800) return;
  for (let i = 0; i < b.spark; i++)
    particles.push({ x: b.x, y: b.y, vx: rand(-50, 50) - b.vx * 0.1, vy: rand(-50, 50) - b.vy * 0.1,
                     life: rand(0.08, 0.18), color: i === 0 && b.head ? b.head : b.color });
}

function bulletStep(b, dt) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y < -10 || b.y > H + 10 || b.x < -5 || b.x > W + 5) { b.dead = true; return; }
    let hit = false;
    for (const wl of walls) {
      if (rectHit(b.x, b.y, wl)) {
        wl.hp -= b.dmg * wallMult(); wl.flash = 0.05; hit = true; impactSparks(b);
        if (wl.hp <= 0 && !wl.dead) {
          wl.dead = true; sfx.wall(); shake = Math.max(shake, 2);
          if (wl.prize) wl.prize.locked = false;
          for (let i = 0; i < 4; i++) burst(wl.x + rand(-wl.w / 2, wl.w / 2), wl.y, '#a5532e', 5);
        }
        break;
      }
    }
    if (!hit) for (const p of pickups) {
      // shooting a gate raises its number (up to +maxUp); after that bullets pass through
      if (p.kind === 'count' && p.n < p.n0 + p.maxUp && rectHit(b.x, b.y, p)) {
        hit = true;
        p.prog += b.dmg;
        while (p.prog >= 6) { p.prog -= 6; p.n++; }
        break;
      }
    }
    if (!hit) for (const e of enemies) {
      if (!e.dead && dist2(b.x, b.y, e.x, e.y) < (e.r + 1) ** 2) {
        if (b.hitSet) {                       // piercing round: skip enemies it already went through
          if (b.hitSet.has(e)) continue;
          b.hitSet.add(e);
          damageEnemy(e, b.dmg); impactSparks(b);
          if (b.pierce-- > 0) continue;
        } else { damageEnemy(e, b.dmg); impactSparks(b); }
        hit = true; break;
      }
    }
    if (hit) b.dead = true;
}

// ---------- enemies ----------
function nearestSoldier(x, y) {
  let best = null, bd = Infinity;
  for (const s of squad.soldiers) {
    if (s.dead) continue;
    const d = dist2(x, y, s.x, s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return [best, Math.sqrt(bd)];
}

function updateEnemies(dt) {
  // commander aura
  for (const e of enemies) e.buffed = false;
  for (const c of enemies) {
    if (c.type !== 'commander' || c.dead) continue;
    for (const e of enemies)
      if (e.type !== 'commander' && dist2(c.x, c.y, e.x, e.y) < COMMANDER_AURA ** 2) e.buffed = true;   // commanders don't buff each other
  }

  let frontY = SQUAD_Y;
  for (const s of squad.soldiers) frontY = Math.min(frontY, s.y);

  for (const e of enemies) {
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    e.atkT = Math.max(0, e.atkT - dt);
    const dmg = e.dmg + (e.buffed && wave >= BUFF_DMG_WAVE ? 1 : 0);

    // brute mid-swing: stands still, then smashes the telegraphed area
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        const sx = e.x, sy = e.y + 14, aoe = ENEMY_DEFS.brute.aoe;
        for (const s of squad.soldiers) if (dist2(sx, sy, s.x, s.y) < aoe * aoe) hurtSoldier(s, dmg);
        for (let i = 0; i < 16; i++) {
          const a = i / 16 * Math.PI * 2;
          particles.push({ x: sx + Math.cos(a) * aoe, y: sy + Math.sin(a) * aoe, vx: 0, vy: -10, life: 0.3, color: '#c9a27a' });
        }
        shake = Math.max(shake, 5); sfx.smash();
        e.atkT = e.cd;
      }
      continue;
    }

    const [target, d] = nearestSoldier(e.x, e.y);
    const speed = e.speed * (e.buffed ? 1.25 : 1);
    if (!target || e.y < 0) { e.y += Math.max(speed, 30) * dt; continue; }

    const reach = e.r + (e.type === 'brute' ? 10 : 5);
    if (d > reach) {
      if (e.y < frontY - e.r - 3) {
        // march: constant downward speed with only a slight sideways drift, so a wave
        // stays in its lane unless you go and meet it
        e.y += speed * dt;
        const maxDx = speed * 0.15 * dt;
        e.x += clamp(target.x - e.x, -maxDx, maxDx);
      } else {
        // level with the squad's front: stop descending and close in from the flank
        e.x += (target.x - e.x) / d * speed * dt;
        e.y += Math.max(0, (target.y - e.y) / d) * speed * dt;
      }
    } else if (e.atkT <= 0) {
      if (e.type === 'brute') e.windup = ENEMY_DEFS.brute.windup;
      else { hurtSoldier(target, dmg); e.atkT = e.cd; }
    }
  }

  // keep enemies from stacking on top of each other
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      const min = a.r + b.r, d2 = dist2(a.x, a.y, b.x, b.y);
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2), push = (min - d) / 2;
        const nx = (a.x - b.x) / d, ny = (a.y - b.y) / d;
        const wa = a.windup > 0 ? 0 : 1, wb = b.windup > 0 ? 0 : 1; // swinging brutes are planted
        // shove sideways (or forward) only: crowding never pushes an enemy backward
        a.x += nx * push * wa; a.y += Math.max(0, ny * push) * wa;
        b.x -= nx * push * wb; b.y += Math.max(0, -ny * push) * wb;
      }
    }
  }
  // walk cycle advances with distance actually travelled; standing still shows both feet down
  for (const e of enemies) {
    const moved = Math.hypot(e.x - e.lastX, e.y - e.lastY);
    e.moving = moved > 4 * dt;
    if (e.moving) e.walk = (e.walk + moved / STRIDE[e.type]) % 4;
    e.lastX = e.x; e.lastY = e.y;
  }
  enemies = enemies.filter(e => !e.dead && e.y < H + 20);
}

// ---------- walls & pickups ----------
function soldierInRect(s, o) {
  return Math.abs(s.x - o.x) < o.w / 2 + 3 && Math.abs(s.y - o.y) < o.h / 2 + 5;
}

function updateObjects(dt) {
  for (const wl of walls) {
    wl.y += SCROLL * dt;
    if (wl.flash > 0) wl.flash -= dt;
    let crushed = false;
    for (const s of squad.soldiers) if (!s.dead && soldierInRect(s, wl)) { hurtSoldier(s, 99); crushed = true; }
    if (crushed) shake = Math.max(shake, 2);
  }
  walls = walls.filter(w => w.y < H + 20);

  for (const p of pickups) {
    p.y += SCROLL * dt;
    if (!p.dead && !p.locked && squad.soldiers.some(s => !s.dead && soldierInRect(s, p))) {
      p.dead = true;
      if (p.kind === 'weapon') {
        if (weaponLvl < WEAPONS.length - 1) {
          weaponLvl++;
          floatText(p.x, p.y, WEAPONS[weaponLvl].name + '!', PAL.y);
        } else {
          addSoldiers(5); floatText(p.x, p.y, '+5', PAL.g);
        }
        sfx.good();
      } else {
        if (p.n >= 0) { addSoldiers(p.n); floatText(p.x, p.y, '+' + p.n, PAL.g); if (!p.r) sfx.good(); }
        else { removeSoldiers(-p.n); floatText(p.x, p.y, String(p.n), PAL.r); sfx.bad(); }
        if (p.r) {   // RECRUITER: blue recruits join after the gate's own +N / -N
          addSoldiers(p.r, true);
          floatText(p.x, p.y - 9, '+' + p.r + (p.r > 1 ? ' RECRUITS' : ' RECRUIT'), RECRUIT_COL);
          if (p.n < 0) setTimeout(sfx.recruit, 220); else sfx.recruit();
        }
      }
    }
  }
  pickups = pickups.filter(p => !p.dead && p.y < H + 20);
}

// ---------- particles / floating text ----------
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), sp = rand(20, 70);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.5), color });
  }
}
function floatText(x, y, text, color) { floaters.push({ x, y, text, color, life: 1.2 }); }

function updateParticles(dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
  particles = particles.filter(p => p.life > 0);
  for (const f of floaters) { f.y -= 20 * dt; f.life -= dt; }
  floaters = floaters.filter(f => f.life > 0);
}

// ---------- main update ----------
function update(dt) {
  if (state === 'shop' && shop.msgT > 0) shop.msgT -= dt;
  if (state !== 'play') { if (particles) updateParticles(dt); return; }
  if (paused) return;
  t += dt;
  phaseT += dt;
  // how fast the world scrolls past: standing still in camp / at the waystation, quick march
  // out of camp and up to the waystation, normal pace while fighting
  let scroll = SCROLL;
  if (phase === 'intro') scroll = phaseT < INTRO_MARCH_AT ? 0 : INTRO_SPEED;
  if (phase === 'outro') scroll = arrivedT > 0 ? 0 : OUTRO_SPEED;
  groundOff = (groundOff + scroll * dt) % 32;
  if (bannerT > 0) bannerT -= dt;
  for (const id in kitFlash) if (kitFlash[id] > 0 && phase === 'fight') kitFlash[id] -= dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 20);

  // movement (during the intro / outro the squad keeps to the middle of the road)
  const dir = ((keys.ArrowRight || keys.KeyD) ? 1 : 0) - ((keys.ArrowLeft || keys.KeyA) ? 1 : 0);
  if (phase === 'intro' || phase === 'outro') squad.x += clamp(W / 2 - squad.x, -100 * dt, 100 * dt);
  else if (dir) squad.x += dir * 140 * moveMult() * dt;
  else if (pointerX !== null) {
    const m = 200 * moveMult() * dt;
    squad.x += clamp(pointerX - squad.x, -m, m);
  }
  const half = squadHalfWidth();
  squad.x = clamp(squad.x, half, W - half);

  // wave phases
  if (phase === 'intro') {
    if (phaseT >= INTRO_GATE_AT && phaseT - dt < INTRO_GATE_AT) sfx.gate();
    campTop += scroll * dt;
    if (campTop > H + 150) startFight();               // camp is out of sight behind them
  } else if (phase === 'fight') {
    waveT += dt;
    if (waveT >= WAVE_LEN) { waveT = WAVE_LEN; phase = 'clear'; clearT = 0; }
  } else if (phase === 'clear') {
    // wave over: nothing new spawns; once the field is empty they head for the waystation
    clearT += dt;
    const empty = enemies.length === 0 && walls.length === 0 && pickups.length === 0 && coinDrops.length === 0;
    if (empty || clearT > CLEAR_MAX) startOutro();
  } else if (phase === 'outro') {
    const target = squadMidY();
    if (arrivedT === 0 && stationY + scroll * dt < target) stationY += scroll * dt;
    else {
      stationY = target; arrivedT += dt;
      if (arrivedT >= OUTRO_SHOUT_AT && !shouted) { shouted = true; sfx.hooah(); }
      if (arrivedT >= OUTRO_SHOP_AT) { openShop(); return; }
    }
  }
  if (phase === 'fight') spawnT -= dt;
  if (spawnT <= 0) { spawnEvent(); spawnT = Math.max(1.4, 3.4 - wave * 0.18) / SPAWN_RATE_MULT; }
  // steady trickle of stray grunts between the big packs (starts after a short grace period)
  if (wave >= 2 && phase === 'fight') trickleT -= dt;   // no stray grunts during the wave-1 warm-up
  if (trickleT <= 0) {
    // from wave 4 some of the trickle is commanders / brutes (4% more per wave, up to 30%)
    const eliteChance = clamp(0.04 * (wave - 3), 0, 0.3);
    spawnEnemy(Math.random() < eliteChance ? randomElite() : 'grunt', rand(8, W - 8), -14);
    trickleT = 1 / ((0.5 + wave * 0.45 + squad.soldiers.length / 30) * SPAWN_RATE_MULT * ramp());
  }

  if (up.medic) {          // MEDIC: wounded soldiers patch up 1 HP at a time
    medicT += dt;
    if (medicT >= MEDIC_EVERY[up.medic]) {
      medicT = 0;
      for (const s of squad.soldiers) if (s.hp < soldierMaxHp()) s.hp++;
    }
  }

  updateSoldiers(dt);
  updateBullets(dt);
  updateEnemies(dt);
  updateObjects(dt);
  updateCoins(dt);
  updateParticles(dt);

  if (squad.soldiers.some(s => s.dead)) {
    squad.soldiers = squad.soldiers.filter(s => !s.dead);
    layout();
  }
  if (squad.soldiers.length === 0) {
    state = 'over'; sfx.over();
    if (Math.floor(score) > best) { best = Math.floor(score); localStorage.setItem('waveInvaderBest', String(best)); }
  }
}

// ---------- shop ----------
const upgradeById = id => UPGRADES.find(u => u.id === id);
const priceOf = u => Math.round(u.cost * u.grow ** (u.id === 'weapon' ? weaponLvl : bought[u.id]) *
                                (u.id === 'heal' ? 1 + 0.3 * (wave - 1) : 1));
const isMaxed = u => (u.maxed ? u.maxed() : u.max > 0 && up[u.id] >= u.max);

function rollOffers() {
  const pool = UPGRADES.filter(u => !isMaxed(u));
  for (let i = pool.length - 1; i > 0; i--) { const j = randInt(0, i); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, SHOP_OFFERS).map(u => ({ id: u.id, sold: false }));
}

function openShop() {
  state = 'shop';
  bullets = []; coinDrops = []; shake = 0;
  shop = { offers: rollOffers(), sel: 0, rerolls: 0, msgT: 0, msg: '' };
}

function shopMessage(msg) { shop.msg = msg; shop.msgT = 1.2; }

function buyUpgrade(u) {
  const price = priceOf(u);
  if (coins < price) { shopMessage('NOT ENOUGH COINS'); sfx.bad(); return false; }
  coins -= price;
  bought[u.id]++;
  if (u.max > 0) { if (!kit.includes(u.id)) kit.push(u.id); kitFlash[u.id] = 3; }
  switch (u.id) {
    case 'reinforce': addSoldiers(2 + wave); break;
    case 'heal':      for (const s of squad.soldiers) s.hp = soldierMaxHp(); break;
    case 'armor':     up.armor++; for (const s of squad.soldiers) s.hp++; break;
    case 'weapon':    weaponLvl = Math.min(weaponLvl + 1, WEAPONS.length - 1); break;
    default:          up[u.id]++;
  }
  sfx.good();
  return true;
}

// rows: 0..SHOP_OFFERS-1 = offers, SHOP_OFFERS = reroll, SHOP_OFFERS+1 = continue
function shopActivate(row) {
  if (row < SHOP_OFFERS) {
    const o = shop.offers[row];
    if (!o || o.sold) return;
    const u = upgradeById(o.id);
    if (isMaxed(u)) return;
    if (buyUpgrade(u) && u.id !== 'reinforce') o.sold = true;   // REINFORCE can be bought again
  } else if (row === SHOP_OFFERS) {
    const price = REROLL_COST * (shop.rerolls + 1);
    if (coins < price) { shopMessage('NOT ENOUGH COINS'); sfx.bad(); return; }
    coins -= price; shop.rerolls++;
    shop.offers = rollOffers();
    beep(520, 0.08); beep(700, 0.08);
  } else {
    leaveShop();
  }
}

function leaveShop() {
  state = 'play';
  wave++; waveT = 0;
  spawnT = 2; trickleT = Math.max(trickleT, 3);
  shop = null;
  startIntro();
}

// shop layout (shared by drawing and pointer hit-testing)
const SHOP_CARD_Y = 76, SHOP_CARD_H = 42, SHOP_CARD_GAP = 5, SHOP_X = 10, SHOP_W = W - 20;
function shopRowRect(row) {
  if (row < SHOP_OFFERS) return { x: SHOP_X, y: SHOP_CARD_Y + row * (SHOP_CARD_H + SHOP_CARD_GAP), w: SHOP_W, h: SHOP_CARD_H };
  const y0 = SHOP_CARD_Y + SHOP_OFFERS * (SHOP_CARD_H + SHOP_CARD_GAP) + 4;
  return { x: SHOP_X, y: y0 + (row - SHOP_OFFERS) * 20, w: SHOP_W, h: 16 };
}
function shopRowAt(x, y) {
  for (let row = 0; row < SHOP_OFFERS + 2; row++) {
    const r = shopRowRect(row);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return row;
  }
  return null;
}

// "12 (coin)" right-aligned at x
function drawCoinAmount(n, x, y, color, scale = 1) {
  const img = SPR.coin1;
  drawText(String(n), x - img.width - 3, y, color, scale, 'right');
  ctx.drawImage(img, Math.round(x - img.width), Math.round(y + (5 * scale - img.height) / 2));
}

function drawShop() {
  ctx.fillStyle = 'rgba(0,0,0,0.88)'; ctx.fillRect(0, 0, W, H);
  drawText('ARMORY', W / 2, 14, PAL.y, 3, 'center');
  drawText('WAVE ' + wave + ' CLEARED', W / 2, 36, '#ffffff', 1, 'center');
  drawText('COINS', 14, 54, PAL.y, 2);
  const coinX = 14 + textWidth('COINS', 2) + 8;   // spinning coin centred here, count after it
  const spin = SPR['coin' + COIN_SPIN[Math.floor(performance.now() / 100) % 6]];
  ctx.drawImage(spin, Math.round(coinX - spin.width / 2), 54);
  drawText(String(coins), coinX + 8, 54, '#ffffff', 2);
  drawText('SQUAD x' + squad.soldiers.length, W - 14, 54, PAL.g, 1, 'right');
  drawText(WEAPONS[weaponLvl].name, W - 14, 62, WEAPONS[weaponLvl].color, 1, 'right');

  for (let row = 0; row < SHOP_OFFERS + 2; row++) {
    const r = shopRowRect(row), selected = shop.sel === row;
    ctx.fillStyle = selected ? '#2a2a44' : '#16161f'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = selected ? '#ffffff' : '#44445a';
    ctx.fillRect(r.x, r.y, r.w, 1); ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
    ctx.fillRect(r.x, r.y, 1, r.h); ctx.fillRect(r.x + r.w - 1, r.y, 1, r.h);

    if (row < SHOP_OFFERS) {
      const o = shop.offers[row];
      if (!o) { drawText('- OUT OF STOCK -', W / 2, r.y + r.h / 2 - 2, '#555555', 1, 'center'); continue; }
      const u = upgradeById(o.id), price = priceOf(u);
      const dim = o.sold || isMaxed(u);
      ctx.fillStyle = dim ? '#444' : u.color; ctx.fillRect(r.x + 6, r.y + 6, 5, 10);
      drawText(u.name, r.x + 16, r.y + 6, dim ? '#666666' : u.color, 2);
      if (u.lvText) drawText(u.lvText(), r.x + r.w - 6, r.y + 6, '#888888', 1, 'right');
      else if (u.max > 0) drawText('LV ' + up[u.id] + '/' + u.max, r.x + r.w - 6, r.y + 6, '#888888', 1, 'right');
      drawText(u.desc(), r.x + 16, r.y + 21, dim ? '#555555' : '#cccccc', 1);
      if (o.sold) drawText('SOLD', r.x + r.w - 6, r.y + 31, '#888888', 1, 'right');
      else drawCoinAmount(price, r.x + r.w - 6, r.y + 31, coins >= price ? PAL.y : '#e0443a');
    } else if (row === SHOP_OFFERS) {
      const price = REROLL_COST * (shop.rerolls + 1);
      drawText('REROLL OFFERS', r.x + 8, r.y + 6, '#cccccc', 1);
      drawCoinAmount(price, r.x + r.w - 6, r.y + 6, coins >= price ? PAL.y : '#e0443a');
    } else {
      drawText('NEXT WAVE >', W / 2, r.y + 6, PAL.g, 1, 'center');
    }
  }
  const hintY = shopRowRect(SHOP_OFFERS + 1).y + 24;
  if (kit.length) drawKit(W / 2 + kit.length * (CARD_W + CARD_GAP) / 2, hintY + 12, 9, 1);
  if (shop.msgT > 0) drawText(shop.msg, W / 2, hintY, '#e0443a', 1, 'center');
  else drawText('UP/DOWN + ENTER  OR  CLICK', W / 2, hintY, '#777777', 1, 'center');
}

// ---------- drawing ----------
function drawSprite(name, x, y, flash) {
  const img = flash ? SPR_FLASH[name] : SPR[name];
  ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
}

function dotRing(cx, cy, r, color, n, phase = 0) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = phase + i / n * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
}

function drawGround() {
  for (let y = -32 + Math.floor(groundOff); y < H; y += 32)
    for (let x = 0; x < W; x += 32) ctx.drawImage(GROUND, x, y);
}

// a tracer streak trailing behind the bullet, with an optional bright head and soft glow
function drawBullet(b) {
  const sp = Math.hypot(b.vx, b.vy), ux = b.vx / sp, uy = b.vy / sp;
  if (b.glow) {
    ctx.fillStyle = b.glow;
    for (let k = 0; k < b.len; k++) ctx.fillRect(Math.round(b.x - ux * k) - 1, Math.round(b.y - uy * k), 3, 1);
  }
  ctx.fillStyle = b.color;
  for (let k = b.head ? 1 : 0; k < b.len; k++) ctx.fillRect(Math.round(b.x - ux * k), Math.round(b.y - uy * k), 1, 1);
  if (b.head) { ctx.fillStyle = b.head; ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 1); }
}

// ---------- scenery: base camp & waystation ----------
function drawSandbags(x, y, w) {             // two staggered rows of sandbags, clipped to [x, x+w)
  for (let row = 0; row < 2; row++)
    for (let bx = x - (row ? 3 : 0); bx < x + w; bx += 6) {
      const x0 = Math.max(bx, x), x1 = Math.min(bx + 6, x + w), by = Math.round(y + row * 3);
      if (x1 <= x0) continue;
      ctx.fillStyle = '#6e5a38'; ctx.fillRect(x0, by, x1 - x0, 4);
      ctx.fillStyle = '#b59a6a'; ctx.fillRect(x0, by, Math.max(0, Math.min(bx + 5, x1) - x0), 3);
      ctx.fillStyle = '#d6c08e'; if (bx + 1 >= x0 && bx + 4 <= x1) ctx.fillRect(bx + 1, by, 3, 1);
    }
}
function drawTent(cx, baseY, w = 34, h = 18) {
  cx = Math.round(cx); baseY = Math.round(baseY);
  for (let r = 0; r < h; r++) {
    const half = Math.max(1, Math.round((r + 1) * (w / 2) / h)), y = baseY - h + r;
    ctx.fillStyle = '#556b2f'; ctx.fillRect(cx - half, y, half, 1);   // lit side
    ctx.fillStyle = '#3d4f20'; ctx.fillRect(cx, y, half, 1);          // shaded side
    if (r > h * 0.45) {                                              // doorway
      const d = Math.round((r - h * 0.45) * 0.45);
      ctx.fillStyle = '#1b240e'; ctx.fillRect(cx - d, y, d * 2 + 1, 1);
    }
  }
  ctx.fillStyle = '#2a3616'; ctx.fillRect(cx - Math.round(w / 2), baseY, w + 1, 1);
}
function drawFlag(x, baseY, h = 26) {
  x = Math.round(x); baseY = Math.round(baseY);
  ctx.fillStyle = '#9a9a9a'; ctx.fillRect(x, baseY - h, 1, h + 1);
  ctx.fillStyle = '#f5d442'; ctx.fillRect(x, baseY - h - 1, 1, 1);
  for (let c = 0; c < 10; c++) {                                     // waving cloth
    const dy = Math.round(Math.sin(t * 7 - c * 0.8) * (c / 10) * 1.6);
    ctx.fillStyle = '#c0392b'; ctx.fillRect(x + 1 + c, baseY - h + dy, 1, 6);
    ctx.fillStyle = '#f5d442'; ctx.fillRect(x + 1 + c, baseY - h + 2 + dy, 1, 2);
  }
}
function drawCrate(x, y) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#4a3220'; ctx.fillRect(x, y, 7, 7);
  ctx.fillStyle = '#8a6440'; ctx.fillRect(x + 1, y + 1, 5, 5);
  ctx.fillStyle = '#4a3220'; for (let k = 1; k < 6; k++) { ctx.fillRect(x + k, y + k, 1, 1); ctx.fillRect(x + 6 - k, y + k, 1, 1); }
}
function drawDirt(x, y, w, h) {             // a packed-earth yard with a speckled edge
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#3a3224'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#463c2b';
  for (let i = 0; i < w * h / 60; i++) ctx.fillRect(x + ((i * 37) % w), y + ((i * 53) % h), 1, 1);
}
function drawSign(cx, y, text) {
  const w = textWidth(text) + 6;
  ctx.fillStyle = '#4a3220'; ctx.fillRect(Math.round(cx) - 1, Math.round(y) + 8, 2, 7);
  ctx.fillStyle = '#7a5434'; ctx.fillRect(Math.round(cx - w / 2), Math.round(y), w, 9);
  drawText(text, cx, y + 2, '#f2e2b0', 1, 'center', false);
}
function drawCampfire(x, y) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 4, y + 2, 9, 2);
  const f = Math.floor(t * 10) % 3;
  ctx.fillStyle = '#ff7a3d'; ctx.fillRect(x - 2, y - 2 + (f === 1 ? 1 : 0), 5, 4);
  ctx.fillStyle = '#ffd040'; ctx.fillRect(x - 1, y - 4 + (f === 2 ? 1 : 0), 3, 5);
  ctx.fillStyle = '#fff2a0'; ctx.fillRect(x, y - 1, 1, 2);
}

// Base camp: the squad starts inside it. Front sandbag wall with a gate (barrier arm lifts),
// tents either side, a flag, crates.
function drawBaseCamp() {
  const y0 = Math.round(campTop);
  if (y0 > H + 160) return;
  const gw = Math.max(34, squadHalfWidth() * 2 + 14), gL = Math.round(W / 2 - gw / 2), gR = Math.round(W / 2 + gw / 2);
  drawDirt(0, y0 + 4, W, 150);
  drawTent(30, y0 + 46); drawTent(W - 30, y0 + 50);
  drawTent(22, y0 + 98, 30, 16); drawTent(W - 24, y0 + 104, 30, 16);
  drawFlag(12, y0 + 70); drawCampfire(W - 14, y0 + 72);
  drawCrate(gL - 12, y0 + 10); drawCrate(gR + 6, y0 + 12); drawCrate(gR + 6, y0 + 20);
  drawSandbags(0, y0, gL); drawSandbags(gR, y0, W - gR);
  drawSign(gL / 2, y0 - 11, 'BASE CAMP');
  ctx.fillStyle = '#3e2714'; ctx.fillRect(gL - 2, y0 - 8, 3, 15); ctx.fillRect(gR - 1, y0 - 8, 3, 15);
  // barrier arm: across the gate, swinging up when they move out
  const lift = phase === 'intro' ? clamp((phaseT - INTRO_GATE_AT) / 0.5, 0, 1) : 1;
  const ang = lift * 1.4, len = gw - 2;
  for (let k = 0; k < len; k++) {
    ctx.fillStyle = Math.floor(k / 4) % 2 ? '#ffffff' : '#d0453a';
    ctx.fillRect(Math.round(gL + Math.cos(ang) * k), Math.round(y0 - 6 - Math.sin(ang) * k), 1, 2);
  }
}

// Waystation: a dirt clearing the squad halts in, sandbags along the back, tent, flag, fire.
function stationSize() {
  return { w: Math.max(64, squadHalfWidth() * 2 + 26), h: (squadRows() - 1) * SPACING_Y + 36 };
}
function drawWaystation() {
  const { w, h } = stationSize(), cx = W / 2, top = Math.round(stationY - h / 2);
  if (top > H || top + h < -30) return;
  drawDirt(cx - w / 2, top, w, h);
  drawSandbags(Math.round(cx - w / 2) - 4, top - 4, w + 8);
  drawTent(cx - w / 2 - 20, top + 24);
  drawFlag(cx + w / 2 + 6, top + 26);
  drawCampfire(cx + w / 2 + 14, top + h - 8);
  drawCrate(cx - w / 2 - 12, top + h - 12);
  drawSign(cx - w / 2 - 20, top - 14, 'WAYSTATION');
}

function drawWall(wl) {
  const x0 = Math.round(wl.x - wl.w / 2), y0 = Math.round(wl.y - wl.h / 2);
  ctx.fillStyle = wl.flash > 0 ? '#ffffff' : '#4a2414';
  ctx.fillRect(x0, y0, wl.w, wl.h);
  const dmgRatio = wl.hp / wl.maxHp;
  ctx.fillStyle = dmgRatio > 0.5 ? '#a5532e' : dmgRatio > 0.25 ? '#8a4426' : '#6e361e';
  for (let r = 0; r * 4 + 1 < wl.h - 1; r++) {
    const ry = r * 4 + 1, rh = Math.min(2, wl.h - 1 - ry);
    for (let bx = (r % 2 ? -4 : 0); bx < wl.w; bx += 8) {
      const sx = Math.max(bx + 1, 1), ex = Math.min(bx + 7, wl.w - 1);
      if (ex > sx) ctx.fillRect(x0 + sx, y0 + ry, ex - sx, rh);
    }
  }
  if (wl.prize) {
    // hollow interior where the locked prize sits
    ctx.fillStyle = '#140a06';
    ctx.fillRect(x0 + WALL_THICK, y0 + WALL_THICK, wl.w - 2 * WALL_THICK, wl.h - 2 * WALL_THICK);
    drawText(Math.ceil(wl.hp), wl.x, y0 + wl.h - WALL_THICK + 2, '#ffffff', 1, 'center');
  } else {
    drawText(Math.ceil(wl.hp), wl.x, wl.y - 2, '#ffffff', 1, 'center');
  }
}

function drawPickup(p) {
  const x0 = Math.round(p.x - p.w / 2), y0 = Math.round(p.y - p.h / 2);
  let col, label;
  if (p.kind === 'weapon') {
    col = PAL.y;
    label = weaponLvl < WEAPONS.length - 1 ? WEAPONS[weaponLvl + 1].name : '+5';
  } else {
    col = p.n >= 0 ? '#3fd16a' : '#e0443a';
    label = (p.n >= 0 ? '+' : '') + p.n;
  }
  ctx.globalAlpha = 0.35; ctx.fillStyle = col; ctx.fillRect(x0, y0, p.w, p.h); ctx.globalAlpha = 1;
  ctx.fillStyle = col;
  ctx.fillRect(x0, y0, p.w, 1); ctx.fillRect(x0, y0 + p.h - 1, p.w, 1);
  ctx.fillRect(x0, y0, 1, p.h); ctx.fillRect(x0 + p.w - 1, y0, 1, p.h);
  if (p.kind === 'weapon') {
    drawText(label, p.x, p.y - 2, '#ffffff', 1, 'center');
    if (Math.floor(t * 4) % 2) drawText('WPN', p.x, y0 - 7, PAL.y, 1, 'center');
  } else {
    // gate's own +N / -N (shrunk if needed to fit the gate), then the RECRUITER bonus in
    // blue: "+5 +2"
    const bonus = p.r ? '+' + p.r : '', w2 = p.r ? textWidth(bonus, 1) + 2 : 0;
    let sc = 2;
    while (sc > 1 && textWidth(label, sc) + w2 > p.w - 6) sc = sc > 1.5 ? sc - 0.25 : 1;
    const w1 = textWidth(label, sc);
    const x0 = p.x - (w1 + w2) / 2;
    drawText(label, x0, p.y - 2.5 * sc, '#ffffff', sc);
    if (p.r) drawText(bonus, x0 + w1 + 2, p.y - 1, '#a8d4ff', 1);
  }
}

function drawEnemy(e) {
  const frame = e.moving ? Math.floor(e.walk) : 1;
  const bob = e.type === 'commander' ? 0 : WALK_BOB[frame];
  if (e.type === 'commander')
    dotRing(e.x, e.y, COMMANDER_AURA, 'rgba(245,212,66,0.5)', 36, t * 0.8);
  if (e.type === 'brute') {
    const aoe = ENEMY_DEFS.brute.aoe;
    // club: hanging from the right fist, or raised overhead while winding up a smash
    if (e.windup > 0) {
      drawSprite('club_up', e.x + 9, e.y - 11 + bob, e.flash > 0);
      if (Math.floor(e.windup * 12) % 2 === 0) dotRing(e.x, e.y + 14, aoe, '#ff3030', 36);
    } else {
      drawSprite('club', e.x + 9, e.y + 9 + bob, e.flash > 0);
    }
  }
  drawSprite(e.type + '_' + frame, e.x, e.y + bob, e.flash > 0);
  const top = e.y - SPR[e.type].height / 2;
  if (e.buffed) { ctx.fillStyle = PAL.y; ctx.fillRect(Math.round(e.x) - 1, Math.round(top - 4), 3, 3); }
  if (e.type !== 'grunt') {
    const bw = e.r * 3, bx = Math.round(e.x - bw / 2), by = Math.round(top - (e.buffed ? 9 : 5));
    ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
    ctx.fillStyle = '#e0443a'; ctx.fillRect(bx, by, Math.max(0, Math.round(bw * e.hp / e.maxHp)), 2);
  }
}

function drawSquad() {
  let minY = SQUAD_Y;
  const n = squad.soldiers.length;
  // everyone in lockstep; standing at attention in camp and once they've reached the waystation
  const standing = (phase === 'intro' && phaseT < INTRO_MARCH_AT) || (phase === 'outro' && arrivedT > 0);
  const march = standing ? 1 : Math.floor(t * MARCH_FPS * (phase === 'outro' ? 1.6 : 1)) % 4;
  // the shout: "HOO" with rifles up, a beat, then "AHH" with rifles up and a hop
  const a = phase === 'outro' ? arrivedT - OUTRO_SHOUT_AT : -1;
  const cheer = (a >= 0 && a < 0.28) || (a >= 0.36 && a < 1.15);
  const hop = a >= 0.36 && a < 0.6 ? -2 : 0;
  // draw back-to-front: rows further up the screen first, so nearer rows overlap them
  for (let i = n - 1; i >= 0; i--) {
    const s = squad.soldiers[i];
    const turned = phase === 'outro' && arrivedT > OUTRO_TURN_AT + i * Math.min(0.02, 0.5 / n);
    const kind = s.recruit ? 'recruit_' : 'soldier_';
    const name = !turned ? kind + march : cheer ? kind + 'cheer' : kind + 'front';
    drawSprite(name, s.x, s.y + (turned ? (cheer ? hop : 0) : WALK_BOB[march]), s.flash > 0);
    if (s.hp < soldierMaxHp()) {   // little health pips under a wounded soldier
      ctx.fillStyle = '#000'; ctx.fillRect(Math.round(s.x) - 3, Math.round(s.y) + 6, soldierMaxHp() * 2 + 1, 2);
      ctx.fillStyle = PAL.E; ctx.fillRect(Math.round(s.x) - 2, Math.round(s.y) + 6, s.hp * 2, 1);
    }
    minY = Math.min(minY, s.y);
  }
  // squad size badge
  const label = String(squad.soldiers.length);
  const bw = textWidth(label) + 6, bx = Math.round(squad.x - bw / 2), by = Math.round(minY - 18);
  ctx.fillStyle = '#0d3b66'; ctx.fillRect(bx, by, bw, 9);
  ctx.fillStyle = '#5fa8ff'; ctx.fillRect(bx, by + 8, bw, 1);
  drawText(label, squad.x, by + 2, '#ffffff', 1, 'center', false);
}

// One card per owned upgrade (like a row of jokers): its icon in a frame whose metal shows
// the level, with pips underneath for level / max. Laid out right-to-left in rows.
const CARD_W = 15, CARD_H = 19, CARD_GAP = 2;
function drawKit(right, top, perRow, alpha = 0.92) {
  const n = kit.length;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, n - row * perRow), col = i % perRow;
    const x = right - (inRow - col) * (CARD_W + CARD_GAP) + CARD_GAP, y = top + row * (CARD_H + CARD_GAP);
    const id = kit[i], lvl = up[id], max = UPGRADES.find(u => u.id === id).max;
    const blink = kitFlash[id] > 0 && Math.floor(t * 8) % 2 === 0;
    ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, CARD_W + 2, CARD_H + 2);
    ctx.fillStyle = blink ? '#ffffff' : TIER_COLORS[Math.min(lvl, TIER_COLORS.length) - 1];
    ctx.fillRect(x, y, CARD_W, CARD_W);
    ctx.fillStyle = '#141420'; ctx.fillRect(x + 1, y + 1, CARD_W - 2, CARD_W - 2);
    if (lvl >= 3) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 2, 1); ctx.fillRect(x, y, 1, 2); }   // glint
    ctx.drawImage(SPR['icon_' + id], x + 2, y + 2);
    // pips: filled = levels owned, dim = levels left to buy
    const pw = 2, pipsW = max * pw + (max - 1), px = x + Math.floor((CARD_W - pipsW) / 2);
    for (let k = 0; k < max; k++) {
      ctx.fillStyle = k < lvl ? TIER_COLORS[Math.min(lvl, TIER_COLORS.length) - 1] : '#3a3a48';
      ctx.fillRect(px + k * (pw + 1), y + CARD_W + 1, pw, 2);
    }
  }
  ctx.globalAlpha = 1;
}

function drawHUD() {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, 17);
  drawText('WAVE ' + wave, 4, 3, PAL.y);
  drawCoinAmount(coins, W - 4, 3, PAL.y);
  drawText('SCORE ' + Math.floor(score), W / 2, 3, '#aaaaaa', 1, 'center');
  drawText(WEAPONS[weaponLvl].name, 4, 10, WEAPONS[weaponLvl].color);
  drawText('SQUAD x' + squad.soldiers.length, W - 4, 10, PAL.g, 1, 'right');
  // wave progress bar
  ctx.fillStyle = '#333'; ctx.fillRect(0, 17, W, 1);
  ctx.fillStyle = PAL.y; ctx.fillRect(0, 17, Math.round(W * waveT / WAVE_LEN), 1);
}

function drawTitle() {
  drawGround();
  drawText('THE', W / 2, 50, PAL.y, 3, 'center');
  drawText('SQUADRON', W / 2, 72, '#ffffff', 5, 'center');

  const now = performance.now() / 1000, f = fps => Math.floor(now * fps) % 4;
  drawSprite('grunt_' + f(7), 48, 150 + WALK_BOB[f(7)]); drawText('GRUNT', 48, 164, '#ffffff', 1, 'center');
  drawSprite('commander_' + f(4), 120, 148); drawText('COMMANDER', 120, 164, '#ffffff', 1, 'center');
  drawSprite('brute_' + f(2.5), 188, 147 + WALK_BOB[f(2.5)]); drawSprite('club', 197, 156 + WALK_BOB[f(2.5)]);
  drawText('BRUTE', 188, 164, '#ffffff', 1, 'center');
  drawSprite('soldier_' + f(MARCH_FPS), 30, 290 + WALK_BOB[f(MARCH_FPS)]);
  drawSprite('soldier_' + f(MARCH_FPS), 210, 290 + WALK_BOB[f(MARCH_FPS)]);
  drawText('BUFFS ALLIES', 120, 172, '#aaaaaa', 1, 'center');
  drawText('SMASHES AREA', 188, 172, '#aaaaaa', 1, 'center');

  const lines = ['YOUR SQUAD FIRES ON ITS OWN', 'MOVE: ARROWS / A D / MOUSE / DRAG',
                 'GATES COME WITH A WAVE ON THE OTHER SIDE', (GATE_SHOOT_POSITIVE ? 'SHOOT GATES TO RAISE THEIR VALUE' : 'SHOOT RED GATES TO CLEAR THEM'),
                 'BREAK WALLS TO REACH UPGRADES', 'GRAB COINS TO SPEND IN THE ARMORY',
                 'ESC / P: PAUSE   M: MUTE'];
  lines.forEach((l, i) => drawText(l, W / 2, 205 + i * 10, '#cccccc', 1, 'center'));
  if (Math.floor(performance.now() / 500) % 2) drawText('PRESS ENTER OR TAP', W / 2, 285, PAL.g, 2, 'center');
  if (best) drawText('BEST ' + best, W / 2, 320, PAL.y, 1, 'center');
}

function draw() {
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (state === 'title') { drawTitle(); ctx.restore(); return; }
  if (state === 'shop') { drawGround(); ctx.restore(); drawHUD(); drawShop(); return; }

  if (shake > 0) ctx.translate(Math.round(rand(-shake, shake)), Math.round(rand(-shake, shake)));
  drawGround();
  if (phase === 'intro') drawBaseCamp();
  if (phase === 'outro') drawWaystation();
  for (const wl of walls) drawWall(wl);
  for (const p of pickups) drawPickup(p);
  for (const e of enemies) if (e.type === 'commander') drawEnemy(e);
  for (const e of enemies) if (e.type !== 'commander') drawEnemy(e);
  for (const c of coinDrops) drawSprite('coin' + COIN_SPIN[Math.floor(c.spin * 10) % 6], c.x, c.y);
  for (const b of bullets) drawBullet(b);
  drawSquad();
  for (const p of particles) { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }
  for (const f of floaters) drawText(f.text, f.x, f.y, f.color, 1, 'center');
  ctx.restore();

  drawHUD();
  drawKit(W - 3, 21, 5);
  if (bannerT > 0 && state === 'play') drawText('WAVE ' + wave, W / 2, H / 2 - 40, PAL.y, 3, 'center');
  if (state === 'play' && phase === 'intro' && phaseT > INTRO_GATE_AT && phaseT < INTRO_MARCH_AT + 1)
    drawText('MOVE OUT!', W / 2, H / 2 - 12, '#ffffff', 2, 'center');
  if (state === 'play' && phase === 'clear' && Math.floor(t * 3) % 2)
    drawText('CLEAR THE FIELD', W / 2, 22, PAL.y, 1, 'center');
  if (state === 'play' && phase === 'outro') {
    if (arrivedT === 0) drawText('WAVE CLEAR', W / 2, H / 2 - 40, PAL.g, 3, 'center');
    const a = arrivedT - OUTRO_SHOUT_AT, sy = squadFrontY() - 66;   // above the badge & waystation sign
    if (a >= 0 && a < 0.36) drawText('HOO-', W / 2, sy, '#ffffff', 3, 'center');
    if (a >= 0.36 && a < 1.4) drawText('HOO-AHH!', W / 2 + rand(-1, 1), sy - (a < 0.5 ? 2 : 0), PAL.y, 4, 'center');
  }
  if (paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
    drawText('PAUSED', W / 2, H / 2 - 10, '#ffffff', 3, 'center');
    drawText('ESC OR P TO RESUME', W / 2, H / 2 + 12, '#cccccc', 1, 'center');
  }
  if (state === 'over') {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
    drawText('SQUAD LOST', W / 2, H / 2 - 50, PAL.r, 3, 'center');
    drawText('WAVE ' + wave + '   SCORE ' + Math.floor(score), W / 2, H / 2 - 20, '#ffffff', 1, 'center');
    drawText('BEST ' + best, W / 2, H / 2 - 8, PAL.y, 1, 'center');
    if (Math.floor(performance.now() / 500) % 2) drawText('PRESS ENTER OR TAP', W / 2, H / 2 + 20, PAL.g, 2, 'center');
  }
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
