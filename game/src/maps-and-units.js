// Ashen Banner — every class, terrain kind and battlefield, as plain data.
// The rules engine reads this; nothing here knows about the DOM.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move cost to enter, defence bonus, hit penalty for attackers shooting in,
// whether it blocks sight, and how the board draws it.
export const TERRAIN = {
  '.': { name: 'Ashen field', icon: '', cost: 1, def: 0, cover: 0, blocksSight: false, css: 't-plain', tag: '' },
  'r': { name: 'Old road', icon: '', cost: 1, def: 0, cover: 0, blocksSight: false, css: 't-road', tag: 'road' },
  'F': { name: 'Cinderwood', icon: '🌲', cost: 2, def: 2, cover: 20, blocksSight: false, css: 't-forest', tag: 'cover' },
  'H': { name: 'High ground', icon: '⛰', cost: 2, def: 1, cover: 0, blocksSight: false, css: 't-hill', tag: 'high' },
  'W': { name: 'Blackwater', icon: '≈', cost: Infinity, def: 0, cover: 0, blocksSight: false, css: 't-water', tag: 'deep' },
  'B': { name: 'Plank bridge', icon: '', cost: 1, def: 0, cover: 0, blocksSight: false, css: 't-bridge', tag: 'bridge' },
  '#': { name: 'Ruined wall', icon: '🧱', cost: Infinity, def: 0, cover: 0, blocksSight: true, css: 't-wall', tag: 'wall' },
  'S': { name: 'Dawn shrine', icon: '✦', cost: 1, def: 1, cover: 0, blocksSight: false, css: 't-shrine', tag: 'shrine' },
  'E': { name: 'Ember vent', icon: '🔥', cost: 1, def: 0, cover: 0, blocksSight: false, css: 't-ember', tag: 'burns' },
};

// Unit classes. range is [min, max] in tiles (Manhattan). ability is the signature
// move each class brings; cooldown is in that unit's own activations.
export const CLASSES = {
  knight: {
    title: 'Banner Knight', glyph: '♞', silhouette: 'sil-knight', hp: 30, move: 4,
    range: [1, 1], atk: 11, def: 4, spd: 5, hit: 88,
    ability: { id: 'shieldwall', name: 'Shield Wall', icon: '🛡', cooldown: 3, kind: 'self',
      text: 'Shield yourself and adjacent allies for 7. A shield eats damage before HP.' },
    blurb: 'Armoured anchor. Holds the bridge, shields the line.',
  },
  archer: {
    title: 'Ash Archer', glyph: '➶', silhouette: 'sil-archer', hp: 20, move: 4,
    range: [2, 3], atk: 10, def: 1, spd: 7, hit: 84,
    ability: { id: 'piercing', name: 'Piercing Shot', icon: '🎯', cooldown: 3, kind: 'enemy',
      text: 'A shot that ignores cover and armour, +3 damage. Range 2–4.' },
    blurb: 'Longbow from the hills. Deadly, but cannot shoot point-blank.',
  },
  mage: {
    title: 'Ember Mage', glyph: '✹', silhouette: 'sil-mage', hp: 18, move: 3,
    range: [1, 2], atk: 9, def: 0, spd: 6, hit: 82,
    ability: { id: 'nova', name: 'Ember Nova', icon: '☄', cooldown: 3, kind: 'tile',
      text: 'Blast a 3×3 area within 3 tiles: 8 damage and Burning. Friendly fire is real.' },
    blurb: 'Area fire that punishes anything standing shoulder to shoulder.',
  },
  cleric: {
    title: 'Dawn Cleric', glyph: '✚', silhouette: 'sil-cleric', hp: 21, move: 4,
    range: [1, 2], atk: 7, def: 2, spd: 6, hit: 85,
    ability: { id: 'mend', name: 'Radiant Mend', icon: '💛', cooldown: 2, kind: 'ally',
      text: 'Heal an ally within 3 tiles for 12 and cleanse Burning and Marked.' },
    blurb: 'Keeps the banner standing; her smite still stings the Hollow.',
  },
  scout: {
    title: 'Vale Scout', glyph: '◆', silhouette: 'sil-scout', hp: 22, move: 6,
    range: [1, 1], atk: 9, def: 2, spd: 9, hit: 90,
    ability: { id: 'shadowstep', name: 'Shadowstep', icon: '🌫', cooldown: 2, kind: 'tile',
      text: 'Slip to any open tile within 4, ignoring terrain. Then strike from the flank.' },
    blurb: 'Fastest blade in the Vale. Flanking hits harder and truer.',
  },
  husk: {
    title: 'Hollow Husk', glyph: '♟', silhouette: 'sil-knight', hp: 22, move: 4,
    range: [1, 1], atk: 9, def: 2, spd: 4, hit: 82,
    ability: null, blurb: 'An emptied soldier of the Hollow Court. It remembers marching.',
  },
  spitter: {
    title: 'Cinder Spitter', glyph: '☠', silhouette: 'sil-mage', hp: 17, move: 3,
    range: [2, 3], atk: 8, def: 0, spd: 6, hit: 80,
    ability: null, blurb: 'Lobs burning bile; its hits leave you Burning.',
  },
  brute: {
    title: 'Grave Brute', glyph: '♜', silhouette: 'sil-brute', hp: 38, move: 3,
    range: [1, 1], atk: 14, def: 3, spd: 3, hit: 78,
    ability: null, blurb: 'Slow, vast, and very hard to argue with.',
  },
  wraith: {
    title: 'Pale Wraith', glyph: '♝', silhouette: 'sil-wraith', hp: 18, move: 6,
    range: [1, 1], atk: 10, def: 1, spd: 9, hit: 88,
    ability: null, blurb: 'Drifts over water and through woods; hard to hit in cover.',
  },
  warlock: {
    title: 'Ash Warlock', glyph: '♛', silhouette: 'sil-mage', hp: 34, move: 3,
    range: [1, 3], atk: 11, def: 2, spd: 7, hit: 85,
    ability: { id: 'nova', name: 'Ember Nova', icon: '☄', cooldown: 3, kind: 'tile',
      text: 'Blast a 3×3 area: 8 damage and Burning.' },
    blurb: 'Voice of the Hollow Court. Do not stand together in front of him.',
  },
};

// The Dawn Wardens the player commands in every battle.
export const SQUAD = [
  { cls: 'knight', name: 'Ser Branna' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage', name: 'Old Caspian' },
  { cls: 'cleric', name: 'Sister Lio' },
  { cls: 'scout', name: 'Fenn' },
];

// Three battles, one campaign. Terrain rows are 12 wide, 9 tall.
// player/enemy lists are [class-or-squad-index, x, y].
export const BATTLES = [
  {
    name: 'Battle I — The Ford of Ashes',
    objective: 'Defeat the Hollow raiders holding the ford.',
    intro: 'Raiders of the Hollow Court hold the far bank. Cross the bridge, '
      + 'use the cinderwood for cover, and put the archer on high ground.',
    rows: [
      '....F....F..',
      '..F....HH...',
      '.....WW..F..',
      '.F...WW.....',
      '.....BB..#..',
      '..H..WW.....',
      '.....WW..F..',
      '.S...WW.....',
      '....F....H..',
    ],
    player: [[0, 1, 4], [1, 0, 6], [2, 1, 6], [3, 0, 4], [4, 2, 3]],
    enemy: [
      ['husk', 8, 3], ['husk', 9, 5], ['spitter', 10, 2],
      ['husk', 7, 6], ['wraith', 10, 7], ['spitter', 9, 7],
    ],
  },
  {
    name: 'Battle II — Ruins of the Ninth Bell',
    objective: 'Break the Hollow garrison in the ruined chapel.',
    intro: 'Walls break lines of sight and the shrine mends whoever holds it. '
      + 'Ember vents burn anyone who ends a turn standing in them — including brutes.',
    rows: [
      '.F...##...F.',
      '....#..#....',
      '..H.#.S.#.H.',
      '....#...#...',
      '.F......E.F.',
      '....##.##...',
      '..E.......E.',
      '.F...HH...F.',
      '....F....F..',
    ],
    player: [[0, 5, 8], [1, 3, 8], [2, 7, 8], [3, 6, 7], [4, 4, 7]],
    enemy: [
      ['husk', 4, 3], ['husk', 7, 3], ['brute', 5, 1], ['spitter', 2, 1],
      ['spitter', 9, 1], ['wraith', 9, 4], ['husk', 5, 0],
    ],
  },
  {
    name: 'Battle III — The Ash Warlock',
    objective: 'Defeat the Ash Warlock and his court guard.',
    intro: 'The Warlock blasts clusters with Ember Nova, exactly as Caspian does. '
      + 'Spread out, flank him, and do not let the wraiths reach Sister Lio.',
    rows: [
      'F....E....F.',
      '..##.....##.',
      '..#..HHH..#.',
      '.F...HSH...F',
      '.....HHH....',
      '.E.........E',
      '..F..###..F.',
      '....F...F...',
      '.S........S.',
    ],
    player: [[0, 5, 8], [1, 2, 8], [2, 9, 8], [3, 6, 8], [4, 4, 7]],
    enemy: [
      ['warlock', 5, 2], ['brute', 6, 3], ['wraith', 2, 2], ['wraith', 9, 2],
      ['spitter', 1, 0], ['spitter', 10, 0], ['husk', 4, 4], ['husk', 7, 4],
    ],
  },
];

// Offered between battles; each one bends the rest of the campaign.
export const UPGRADES = [
  { id: 'vigor', icon: '❤', name: 'Vigour of the Vale', text: 'Every Warden gains +6 max HP and heals 6.' },
  { id: 'edge', icon: '⚔', name: 'Ember-forged Edge', text: 'Every Warden gains +2 attack for the rest of the campaign.' },
  { id: 'boots', icon: '👢', name: 'Pilgrim Boots', text: 'Every Warden gains +1 movement for the rest of the campaign.' },
];

export const DIFFICULTIES = {
  story: { name: 'Story', enemyHp: 0.8, enemyAtk: -2, text: 'A gentler Hollow Court.' },
  standard: { name: 'Standard', enemyHp: 1, enemyAtk: 0, text: 'The battle as designed.' },
  hard: { name: 'Hard', enemyHp: 1.25, enemyAtk: 2, text: 'The Court comes angry.' },
};
