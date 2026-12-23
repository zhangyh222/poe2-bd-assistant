'use strict';

// PoE2 1.0 (Conquerors of Wraeclast / PoB2 v0.26.0) compatibility tests across
// slots, base class lookup, EN/ZH item parsing, trade mapping, affix inference,
// and Traditional Chinese game data dictionaries.
const test = require('node:test');
const assert = require('node:assert/strict');

const { slotForClass, isTwoHanded } = require('../src/core/slots');
const { BASES, newWeaponClass } = require('../src/core/poe2bases');
const { itemClassFor, convertItem } = require('../src/core/pob');
const { parseItem } = require('../src/core/parser');
const { toEnglish } = require('../src/core/localize');
const { categoryFor, localFor } = require('../src/core/trade');
const { infer } = require('../src/core/affixes');
const { translate } = require('../src/ui/gamedata');
const zhDict = require('../src/data/zh-tw.json');
const keystonesDict = require('../src/data/keystones-zh-tw.json');

test('slots handle PoE2 1.0 weapon and offhand classes', () => {
  assert.equal(slotForClass('Traps'), 'Weapon');
  assert.equal(isTwoHanded('Traps'), true);

  assert.equal(slotForClass('Daggers'), 'Weapon');
  assert.equal(isTwoHanded('Daggers'), false);

  assert.equal(slotForClass('One Hand Swords'), 'Weapon');
  assert.equal(isTwoHanded('One Hand Swords'), false);

  assert.equal(slotForClass('Two Hand Swords'), 'Weapon');
  assert.equal(isTwoHanded('Two Hand Swords'), true);

  assert.equal(slotForClass('Bucklers'), 'Offhand');
  assert.equal(isTwoHanded('Bucklers'), false);

  assert.equal(slotForClass('Talismans'), 'Weapon');
  assert.equal(isTwoHanded('Talismans'), true);

  assert.equal(slotForClass('Fishing Rods'), 'Weapon');
  assert.equal(isTwoHanded('Fishing Rods'), true);
});

test('poe2bases and pob.itemClassFor recognize 1.0 weapon bases', () => {
  assert.ok(BASES.Daggers.length > 5);
  assert.ok(BASES['One Hand Swords'].length > 5);
  assert.ok(BASES['Two Hand Swords'].length > 5);
  assert.ok(BASES.Traps.length > 5);

  assert.equal(newWeaponClass('Clamping Trap'), 'Traps');
  assert.equal(newWeaponClass('Cinquedea'), 'Daggers');
  assert.equal(newWeaponClass('Montante'), 'Two Hand Swords');
  assert.equal(newWeaponClass('Commander Sword'), 'One Hand Swords');

  assert.equal(itemClassFor('Weapon 1', 'Clamping Trap'), 'Traps');
  assert.equal(itemClassFor('Weapon 1', 'Cinquedea'), 'Daggers');
  assert.equal(itemClassFor('Weapon 1', 'Montante'), 'Two Hand Swords');
  assert.equal(itemClassFor('Weapon 1', 'Commander Sword'), 'One Hand Swords');
});

test('parser handles English 1.0 Trap with bare weapon type line and infers affixes', () => {
  const raw = `Item Class: Traps
Rarity: Rare
Night Snare
Clamping Trap
--------
Trap
Physical Damage: 88-160 (augmented)
Critical Hit Chance: 10.00%
Attacks per Second: 1.70
--------
Requirements:
Level: 65
Dex: 80
Int: 80
--------
Item Level: 75
--------
Grants Skill: Shrapnel Trap (implicit)
Physical Damage is Pinning (implicit)
--------
120% increased Physical Damage
Adds 15 to 28 Physical Damage
62% increased Critical Hit Chance
+30% to Cold Resistance
`;
  const item = infer(parseItem(raw));
  assert.ok(item);
  assert.equal(item.itemClass, 'Traps');
  assert.equal(item.baseType, 'Clamping Trap');
  assert.equal(item.slot, 'Weapon');
  assert.equal(item.twoHanded, true);

  const bareType = item.lines.find((l) => l.text === 'Trap');
  assert.ok(bareType && bareType.tag === 'prop');
  assert.ok(item.stats['[Weapon] Total DPS'] > 0);
  assert.ok(item.stats['[Weapon] Physical DPS'] > 0);
  assert.ok(item.affixes && item.affixes.known);
  assert.ok(item.affixes.prefixes >= 2);
  assert.ok(item.affixes.suffixes >= 1);
});

test('parser + localize handle Chinese 1.0 Trap, Dagger, 1H Sword, 2H Sword and new flags/tags', () => {
  const trapZh = `物品種類: 陷阱
稀有度: 稀有
夜幕機械
猛夾陷阱
--------
陷阱
物理傷害: 88-160 (已強化)
暴擊機率: 10.00%
每秒攻擊次數: 1.70
--------
需求:
等級: 65
敏捷: 80
智慧: 80
--------
物品等級: 75
--------
增加120%物理傷害 (內建)
--------
增加62%暴擊率
+30%冰冷抗性
--------
已聖化
`;
  const enTrap = toEnglish(trapZh);
  assert.ok(enTrap, 'Chinese Trap should translate to English');
  assert.match(enTrap, /^Item Class: Traps/m);
  assert.match(enTrap, /^Physical Damage: 88-160 \(augmented\)$/m);
  assert.match(enTrap, /^Sanctified$/m);
  const parsedTrap = infer(parseItem(enTrap));
  assert.equal(parsedTrap.itemClass, 'Traps');
  assert.equal(parsedTrap.slot, 'Weapon');
  assert.equal(parsedTrap.twoHanded, true);
  assert.ok(parsedTrap.stats['[Weapon] Total DPS'] > 0);
  assert.ok(parsedTrap.lines.some((l) => l.tag === 'implicit' && /increased Physical Damage/i.test(l.text)));
  assert.ok(parsedTrap.lines.some((l) => l.tag === 'flag' && l.text === 'Sanctified'));
  assert.ok(parsedTrap.lines.some((l) => l.tag === 'explicit' && /Cold Resistance/i.test(l.text)));

  const daggerZh = `物品種類: 匕首
稀有度: 稀有
幽影利刃
五指短劍
--------
匕首
物理傷害: 40-80 (已強化)
暴擊機率: 12.00%
每秒攻擊次數: 1.60
--------
物品等級: 78
--------
增加50%暴擊率 (符文)
--------
增加120%物理傷害
+25%冰冷抗性 (工藝)
`;
  const enDagger = toEnglish(daggerZh);
  const parsedDagger = infer(parseItem(enDagger));
  assert.equal(parsedDagger.itemClass, 'Daggers');
  assert.equal(parsedDagger.twoHanded, false);
  assert.ok(parsedDagger.lines.some((l) => l.tag === 'rune' && /Critical/i.test(l.text)));
  assert.ok(parsedDagger.lines.some((l) => l.tag === 'crafted' && /Cold Resistance/i.test(l.text)));

  const sword1h = parseItem(toEnglish(`物品種類: 單手劍
稀有度: 稀有
鋼鐵長劍
指揮官劍
--------
單手劍
物理傷害: 60-110
暴擊機率: 5.00%
每秒攻擊次數: 1.50
--------
物品等級: 70
--------
+80 to Accuracy Rating
`));
  assert.equal(sword1h.itemClass, 'One Hand Swords');
  assert.equal(sword1h.slot, 'Weapon');
  assert.equal(sword1h.twoHanded, false);

  const sword2h = parseItem(toEnglish(`物品種類: 雙手劍
稀有度: 稀有
破曉巨劍
蒙坦特大劍
--------
雙手劍
物理傷害: 120-220
暴擊機率: 5.00%
每秒攻擊次數: 1.30
--------
物品等級: 80
--------
二次汙染
`));
  assert.equal(sword2h.itemClass, 'Two Hand Swords');
  assert.equal(sword2h.slot, 'Weapon');
  assert.equal(sword2h.twoHanded, true);
  assert.ok(sword2h.lines.some((l) => l.tag === 'flag' && l.text === 'Twice Corrupted'));
});

test('trade categoryFor and localFor support 1.0 weapon classes and Bucklers', () => {
  assert.equal(categoryFor('Traps'), 'weapon.trap');
  assert.equal(categoryFor('Daggers'), 'weapon.dagger');
  assert.equal(categoryFor('One Hand Swords'), 'weapon.onesword');
  assert.equal(categoryFor('Two Hand Swords'), 'weapon.twosword');
  assert.equal(categoryFor('Bucklers'), 'armour.buckler');

  assert.equal(localFor('#% increased Critical Hit Chance', 'Traps', true), true);
  assert.equal(localFor('#% increased Physical Damage', 'Daggers', true), true);
  assert.equal(localFor('#% increased Physical Damage', 'Two Hand Swords', true), true);
  assert.equal(localFor('#% increased Evasion Rating', 'Bucklers', true), true);
  assert.equal(localFor('#% increased Block Chance', 'Bucklers', true), true);
  assert.equal(localFor('#% increased Evasion Rating', 'Rings', true), false);
});

test('affixes.infer assigns real tiers for 1.0 bases (Trap, Dagger, 1H Sword, Buckler)', () => {
  const dagger = infer(parseItem(`Item Class: Daggers
Rarity: Rare
Test Dirk
Cinquedea
--------
Dagger
Physical Damage: 42-90
--------
Item Level: 80
--------
120% increased Physical Damage
50% increased Critical Hit Chance
`));
  assert.equal(dagger.affixes.known, true);
  assert.equal(dagger.affixes.prefixes, 1);
  assert.equal(dagger.affixes.suffixes, 1);

  const sword = infer(parseItem(`Item Class: One Hand Swords
Rarity: Rare
Test Blade
Commander Sword
--------
One Handed Sword
Physical Damage: 55-100
--------
Item Level: 80
--------
120% increased Physical Damage
50% increased Critical Hit Chance
`));
  assert.equal(sword.affixes.known, true);
  assert.equal(sword.affixes.prefixes, 1);
  assert.equal(sword.affixes.suffixes, 1);

  const buckler = infer(parseItem(`Item Class: Bucklers
Rarity: Rare
Test Buckler
Ornate Buckler
--------
Evasion Rating: 240
Block Chance: 25%
--------
Item Level: 80
--------
+80 to maximum Life
+40% to Fire Resistance
`));
  assert.equal(buckler.affixes.known, true);
  assert.equal(buckler.affixes.prefixes, 1);
  assert.equal(buckler.affixes.suffixes, 1);
});

test('zh-tw dictionaries contain PoE2 1.0 classes, bases, skills, uniques and Nightguard keystones', () => {
  const expected = [
    'Shadow', 'Duelist', 'Infiltrator', 'Master at Arms', 'Knight',
    'Herald of Chayula', 'Concussive Trap', 'Montante',
    'Arcane Archery', 'Trarthan Ingenuity', 'Withering Disintegration',
    'Benevolence', "Belmund's Bane", "Pale Sovereign's Demand",
    'Embrace the Night', 'Clamping Trap', 'Cinquedea',
  ];
  for (const term of expected) {
    const zh = translate(zhDict, term);
    assert.notEqual(zh, term, `expected Traditional Chinese translation for "${term}"`);
    assert.match(zh, /[\u4e00-\u9fff]/);
  }
  // Preserve existing Monk class wording expected elsewhere
  assert.equal(translate(zhDict, 'Martial Artist'), '武術家');

  const nightguardLines = Object.keys(keystonesDict.lines).filter((k) => k.includes('nightguard'));
  assert.ok(nightguardLines.length >= 4, 'expected Nightguard keystone lines including exact tree.lua reserve wording');
  assert.ok(keystonesDict.lines['if you would lose energy shield or life from taking damage reserve that much nightguard instead if able']);
  for (const k of nightguardLines) {
    assert.match(keystonesDict.lines[k], /夜衛/);
  }
});

test('convertItem handles Rune-prefixed items, {enchant}{rune}, Runeforged defenses, and 1.0 TW terms', () => {
  const quiverRaw = [
    'Rarity: RARE',
    'Rune Quill',
    'Visceral Quiver',
    'Unique ID: ce9496cb000000000000000000000000',
    'Item Level: 82',
    'LevelReq: 64',
    'Implicits: 1',
    '30% increased Critical Hit Chance for Attacks',
    'Adds 6 to 10 Physical Damage to Attacks',
    'Adds 1 to 23 Lightning damage to Attacks',
    '+379 to Accuracy Rating',
    '35% increased Critical Hit Chance for Attacks',
    '+21 to Dexterity',
    '{desecrated}28% increased Critical Damage Bonus for Attack Damage',
  ].join('\n');
  const quiverConv = convertItem(quiverRaw, 'Offhand 2');
  const quiver = infer(parseItem(quiverConv.text));
  assert.equal(quiver.name, 'Rune Quill');
  assert.equal(quiver.baseType, 'Visceral Quiver');
  assert.equal(quiver.itemClass, 'Quivers');
  assert.equal(quiver.slot, 'Offhand');
  assert.equal(quiver.affixes.known, true);

  const helmRaw = [
    'Rarity: RARE',
    'Rune Horn',
    'Ancestral Tiara',
    'Energy Shield: 432',
    'Unique ID: 79491c00000000000000000000000000',
    'Item Level: 80',
    'Quality: 20',
    'Sockets: S',
    'Rune: Rune of Reach',
    'LevelReq: 80',
    'Implicits: 2',
    '{enchant}{rune}Remnants you create have 15% increased effect',
    '{enchant}{rune}Bonded: Recover 3% of Maximum Mana when you collect a Remnant',
    '98% increased Energy Shield',
    '33% increased Rarity of Items found',
    '+30% to Lightning Resistance',
    '{desecrated}+73 to maximum Energy Shield',
    '{crafted}+33% to Cold Resistance',
  ].join('\n');
  const helmConv = convertItem(helmRaw, 'Helmet');
  const helm = infer(parseItem(helmConv.text));
  assert.equal(helm.name, 'Rune Horn');
  assert.equal(helm.baseType, 'Ancestral Tiara');
  assert.equal(helm.lines.find((l) => l.text.includes('Remnants you create'))?.tag, 'rune');

  const glovesRaw = [
    'Rarity: RARE',
    'Dragon Fingers',
    'Runeforged Elegant Wraps',
    'Evasion: 94',
    'Energy Shield: 28',
    'Runic Ward: 76',
    'Unique ID: a1b20000000000000000000000000000',
    'Item Level: 81',
    'LevelReq: 65',
    'Implicits: 0',
    '+25 to maximum Life',
  ].join('\n');
  const glovesConv = convertItem(glovesRaw, 'Gloves');
  const gloves = infer(parseItem(glovesConv.text));
  assert.equal(glovesConv.hasBase, true);
  assert.equal(gloves.stats['[Base] Evasion Rating'], 94);
  assert.equal(gloves.stats['[Base] Energy Shield'], 28);
  assert.equal(gloves.stats['[Base] Runic Ward'], 76);

  assert.equal(translate(zhDict, 'Engulf in Darkness'), '沒於影中');
  assert.equal(translate(zhDict, 'Grasp of Darkness'), '黑暗抓握');
  assert.equal(translate(zhDict, 'Weaving Fire'), '編織火焰');
});

test('zh-tw dictionary translates Pale Sovereign\'s Demand Affinity modifiers', () => {
  assert.equal(translate(zhDict, "Pale Sovereign's Demand"), '蒼白君主的號令');
  assert.equal(translate(zhDict, 'Grants Lesser Molten Affinity'), '賦予低階熔火親和');
  assert.equal(translate(zhDict, 'Grants Moderate Infernal Affinity'), '賦予中階煉獄親和');
  assert.equal(translate(zhDict, 'Grants Greater Defiance Affinity'), '賦予高階抗爭親和');
  assert.equal(translate(zhDict, 'Lesser Molten Affinity'), '低階熔火親和');
  assert.equal(translate(zhDict, 'Grants a random Lesser Affinity'), '賦予一個隨機低階親和');
  assert.equal(translate(zhDict, 'Grants a random Moderate Affinity'), '賦予一個隨機中階親和');
  assert.equal(translate(zhDict, 'Grants (0-1) random Greater Affinity'), '賦予 (0-1) 個隨機高階親和');
  assert.equal(zhDict.names['Martial Artist'], '武術家');

  const fs = require('node:fs');
  const path = require('node:path');
  const jewelPath = path.join(__dirname, '..', 'vendor', 'pob', 'src', 'Data', 'Uniques', 'jewel.lua');
  if (fs.existsSync(jewelPath)) {
    const src = fs.readFileSync(jewelPath, 'utf8');
    const lines = [...new Set([...src.matchAll(/Grants (?:Lesser|Moderate|Greater) [^"'\r\n]+ Affinity/g)].map((m) => m[0]))];
    assert.equal(lines.length, 97);
    const missing = lines.filter((line) => translate(zhDict, line) === line);
    assert.deepEqual(missing, [], `untranslated Affinity lines: ${missing.join(', ')}`);
  }

  const affPath = path.join(__dirname, '..', 'vendor', 'pob', 'src', 'Data', 'Affinities.lua');
  if (fs.existsSync(affPath)) {
    const src = fs.readFileSync(affPath, 'utf8');
    const tierLines = [...new Set([...src.matchAll(/^\t\t"([^"]+)",$/gm)].map((m) => m[1]).filter(Boolean))];
    assert.ok(tierLines.length >= 400);
    const missingTiers = tierLines.filter((line) => translate(zhDict, line) === line);
    assert.deepEqual(missingTiers, [], `untranslated Affinity tier lines: ${missingTiers.join(', ')}`);
  }
});
