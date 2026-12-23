#!/usr/bin/env node
'use strict';

// Real PoB2 v0.27.0 engine verification against Path of Exile 2 1.0 content:
//   - Shadow / Infiltrator (Concussive Trap + Multitrap, Clamping Trap, treeVersion 1_0)
//   - Duelist / Master at Arms (Commander Sword / Montante, weapon set 1 <-> 2 swap)
//   - Monk / Acolyte of Chayula (Herald of Chayula, Blade Vortex, Whirling Blades, Cinquedea, Embrace the Night / Nightguard)
//   - passivetree (>4000 nodes & edges, zero OnlyImage), searchNodes, nodePath
//   - v0.27.0 Bloodmarked affix tiers and Pale Sovereign's Demand Affinity resistance calculation
//   - evalItems with both English and Traditional Chinese 1.0 items (via localize.toEnglish)
//   - savexml round-trip on a 1.0 build
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEngine } = require('../src/pobengine');
const { toEnglish } = require('../src/core/localize');
const { parseItem } = require('../src/core/parser');

const eng = createEngine({
  log: (m) => console.log(m),
  appPath: path.join(__dirname, '..'),
  packaged: false,
});

const SHADOW_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="85" targetVersion="0_1" className="Shadow" ascendClassName="Infiltrator" mainSocketGroup="1"/>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" classInternalId="4" ascendancyInternalId="Shadow2" nodes="44683"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Body Armour" mainActiveSkill="1" set1="true" set2="true">
        <Gem gemId="Metadata/Items/Gems/SkillGemConcussiveTrap" skillId="ConcussiveTrapThrowPlayer" nameSpec="Concussive Trap" level="20" quality="20" enabled="true" count="1"/>
        <Gem gemId="Metadata/Items/Gems/SkillGemMultiTrapSupport" skillId="SupportMultiTrapPlayer" nameSpec="Multitrap" level="1" quality="0" enabled="true" count="1"/>
      </Skill>
    </SkillSet>
  </Skills>
</PathOfBuilding2>`;

const DUELIST_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="85" targetVersion="0_1" className="Duelist" ascendClassName="Master at Arms" mainSocketGroup="1"/>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist1" nodes="50986"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Body Armour" mainActiveSkill="1" set1="true" set2="true">
        <Gem gemId="Metadata/Items/Gems/SkillGemBladeConduit" skillId="BladeConduitPlayer" nameSpec="Blade Conduit" level="20" quality="20" enabled="true" count="1"/>
      </Skill>
    </SkillSet>
  </Skills>
</PathOfBuilding2>`;

const CHAYULA_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="85" targetVersion="0_1" className="Monk" ascendClassName="Acolyte of Chayula" mainSocketGroup="1"/>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" classInternalId="10" ascendancyInternalId="Monk3" nodes="44683,10364,55342,17248,53960,8975,61196,56045,11604,17088,16387,51741,57821,31765,14793,74,32771,34817"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Body Armour" mainActiveSkill="1" set1="true" set2="true">
        <Gem gemId="Metadata/Items/Gems/SkillGemWhirlingBlades" skillId="WhirlingBladesPlayer" nameSpec="Whirling Blades" level="20" quality="20" enabled="true" count="1"/>
      </Skill>
      <Skill enabled="true" mainActiveSkill="1" set1="true" set2="true">
        <Gem gemId="Metadata/Items/Gems/SkillGemBladeVortex" skillId="BladeVortexPlayer" nameSpec="Blade Vortex" level="20" quality="20" enabled="true" count="1"/>
      </Skill>
    </SkillSet>
  </Skills>
</PathOfBuilding2>`;

const TRAP_EN = `Item Class: Traps
Rarity: Rare
Night Snare
Clamping Trap
--------
Trap
Physical Damage: 88-160 (augmented)
Critical Hit Chance: 10.00%
Attacks per Second: 1.70
--------
Item Level: 80
--------
120% increased Physical Damage
Adds 15 to 28 Physical Damage
`;

const TRAP_ZH = `物品種類: 陷阱
稀有度: 稀有
暗影機械
猛夾陷阱
--------
陷阱
物理傷害: 110-200 (已強化)
暴擊機率: 10.00%
每秒攻擊次數: 1.70
--------
物品等級: 82
--------
增加140%物理傷害
附加30至50物理傷害
+35%冰冷抗性
`;

const SWORD_1H_EN = `Item Class: One Hand Swords
Rarity: Rare
Honour Edge
Commander Sword
--------
One Handed Sword
Physical Damage: 60-115
Critical Hit Chance: 5.00%
Attacks per Second: 1.50
--------
Item Level: 80
--------
100% increased Physical Damage
+30% to Fire Resistance
`;

const SWORD_2H_ZH = `物品種類: 雙手劍
稀有度: 稀有
破曉巨劍
蒙坦特大劍
--------
雙手劍
物理傷害: 140-260
暴擊機率: 5.00%
每秒攻擊次數: 1.30
--------
物品等級: 82
--------
增加130%物理傷害
+45%冰冷抗性
`;

const DAGGER_EN = `Item Class: Daggers
Rarity: Rare
Night Fang
Cinquedea
--------
Dagger
Physical Damage: 45-95
Critical Hit Chance: 12.00%
Attacks per Second: 1.60
--------
Item Level: 80
--------
100% increased Physical Damage
+25% to Chaos Resistance
`;

const DAGGER_ZH = `物品種類: 匕首
稀有度: 稀有
暗夜毒牙
五指短劍
--------
匕首
物理傷害: 65-130 (已強化)
暴擊機率: 12.00%
每秒攻擊次數: 1.60
--------
物品等級: 82
--------
增加130%物理傷害
+32%閃電抗性
`;

(async () => {
  if (!eng.available()) throw new Error('engine files missing (run node tools/get-pob.js first)');

  // 1) Shadow / Infiltrator + Trap + passivetree + searchNodes + nodePath + EN/ZH trap evalItems
  await eng.loadBuild(SHADOW_XML, [{ slot: 'Weapon 1', text: TRAP_EN }]);
  const shadow = await eng.sheet();
  assert.equal(shadow.treeVersion, '1_0');
  assert.equal(shadow.className, 'Shadow');
  assert.equal(shadow.ascendancy, 'Infiltrator');
  assert.ok((shadow.stats.TotalDPS || shadow.stats.CombinedDPS || 0) > 0, 'Shadow Concussive Trap DPS should be > 0');
  assert.ok(shadow.skills.some((s) => /Concussive Trap/i.test(s.label)));

  const tree = await eng.send({ cmd: 'passivetree' }, 120000);
  assert.ok(tree.ok, 'passivetree should succeed');
  assert.ok(Array.isArray(tree.nodes) && tree.nodes.length > 4000, `expected >4000 nodes, got ${tree.nodes && tree.nodes.length}`);
  assert.ok(Array.isArray(tree.edges) && tree.edges.length > 4000, `expected >4000 edges, got ${tree.edges && tree.edges.length}`);
  assert.ok(tree.nodes.every((n) => typeof n[3] === 'string' && Number.isFinite(n[1]) && Number.isFinite(n[2])));

  const arcaneSearch = await eng.searchNodes('Arcane Archery', 10);
  assert.ok(arcaneSearch.ok && arcaneSearch.nodes.length >= 1, 'searchNodes should find Arcane Archery on 1_0 tree');
  assert.ok(arcaneSearch.nodes.some((r) => r.name === 'Arcane Archery'));

  const embraceSearch = await eng.searchNodes('Embrace the Night', 10);
  assert.ok(embraceSearch.ok && embraceSearch.nodes.some((r) => r.name === 'Embrace the Night'));

  const notableSearch = await eng.searchNodes('Shadewalk', 10);
  const notable = notableSearch.ok && notableSearch.nodes.find((r) => r.name === 'Shadewalk');
  assert.ok(notable && notable.cost > 0, 'searchNodes should compute path cost to Shadewalk from Shadow start');

  const pathRes = await eng.nodePath(notable.id);
  assert.ok(pathRes.ok && pathRes.cost > 0 && Array.isArray(pathRes.path) && pathRes.path.length > 0, 'nodePath should find route from Shadow start on 1_0 tree');

  const trapZhEn = toEnglish(TRAP_ZH);
  assert.ok(trapZhEn && parseItem(trapZhEn).itemClass === 'Traps');
  const [evalTrap] = await eng.evalItems([{ slot: 'Weapon 1', text: trapZhEn }]);
  assert.ok(evalTrap.ok, 'evalItems should accept translated Chinese Trap');
  assert.equal(evalTrap.after.ColdResistTotal - evalTrap.before.ColdResistTotal, 35);
  assert.ok((evalTrap.after.TotalDPS || evalTrap.after.CombinedDPS) > (evalTrap.before.TotalDPS || evalTrap.before.CombinedDPS));

  // 2) Duelist / Master at Arms + 1H/2H Sword + weapon set swap + ZH 2H sword evalItems
  const sword2hEn = toEnglish(SWORD_2H_ZH);
  await eng.loadBuild(DUELIST_XML, [
    { slot: 'Weapon 1', text: SWORD_1H_EN },
    { slot: 'Weapon 1 Swap', text: sword2hEn },
  ]);
  const duelist1 = await eng.sheet();
  assert.equal(duelist1.treeVersion, '1_0');
  assert.equal(duelist1.className, 'Duelist');
  assert.equal(duelist1.ascendancy, 'Master at Arms');
  assert.equal(duelist1.activeWeaponSet, 1);
  assert.equal(duelist1.weaponSwap, false);
  assert.ok((duelist1.stats.TotalDPS || duelist1.stats.CombinedDPS || 0) > 0, 'Duelist Blade Conduit DPS should be > 0');

  await eng.setWeaponSet(2);
  const duelist2 = await eng.sheet();
  assert.equal(duelist2.activeWeaponSet, 2);
  assert.equal(duelist2.weaponSwap, true);
  assert.equal(duelist2.stats.ColdResistTotal - duelist1.stats.ColdResistTotal, 45);
  assert.equal(duelist1.stats.FireResistTotal - duelist2.stats.FireResistTotal, 30);

  await eng.setWeaponSet(1);
  const duelistBack = await eng.sheet();
  assert.equal(duelistBack.activeWeaponSet, 1);
  assert.equal(duelistBack.weaponSwap, false);
  assert.equal(duelistBack.stats.ColdResistTotal, duelist1.stats.ColdResistTotal);

  const [evalSword] = await eng.evalItems([{ slot: 'Weapon 1', text: sword2hEn }]);
  assert.ok(evalSword.ok && evalSword.after.ColdResistTotal - evalSword.before.ColdResistTotal === 45);

  // 3) Monk / Acolyte of Chayula + Embrace the Night (Nightguard) + Daggers + savexml round-trip
  await eng.loadBuild(CHAYULA_XML, [{ slot: 'Weapon 1', text: DAGGER_EN }]);
  const chayula = await eng.sheet();
  assert.equal(chayula.treeVersion, '1_0');
  assert.equal(chayula.className, 'Monk');
  assert.equal(chayula.ascendancy, 'Acolyte of Chayula');
  assert.ok(chayula.tree.keystones.includes('Embrace the Night'));
  assert.ok(chayula.player.Nightguard > 0, `expected Nightguard > 0, got ${chayula.player.Nightguard}`);
  assert.ok(chayula.skills.some((s) => /Whirling Blades/i.test(s.label)));
  assert.ok(chayula.skills.some((s) => /Blade Vortex/i.test(s.label)));
  assert.ok(chayula.skills.some((s) => /Herald of Chayula/i.test(s.label)));

  const daggerZhEn = toEnglish(DAGGER_ZH);
  const [evalDagger] = await eng.evalItems([{ slot: 'Weapon 1', text: daggerZhEn }]);
  assert.ok(evalDagger.ok, 'evalItems should accept translated Chinese Dagger');
  assert.equal(evalDagger.after.LightningResistTotal - evalDagger.before.LightningResistTotal, 32);

  const saved = await eng.send({ cmd: 'savexml' }, 60000);
  assert.ok(saved.ok && typeof saved.xml === 'string' && saved.xml.includes('treeVersion="1_0"'));
  await eng.loadBuild(saved.xml, []);
  const roundTrip = await eng.sheet();
  assert.equal(roundTrip.treeVersion, '1_0');
  assert.equal(roundTrip.className, 'Monk');
  assert.equal(roundTrip.ascendancy, 'Acolyte of Chayula');
  assert.equal(roundTrip.player.Nightguard, chayula.player.Nightguard);

  // 4) v0.27.0 features: Bloodmarked affix tiers & Pale Sovereign's Demand Affinity calculation
  const bloodmarked = await eng.affixTiers('Bloodmarked');
  assert.ok(bloodmarked.ok && bloodmarked.count > 0, `expected Bloodmarked affix groups > 0, got ${bloodmarked && bloodmarked.count}`);

  const AFFINITY_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="85" targetVersion="0_1" className="Shadow" ascendClassName="Infiltrator" mainSocketGroup="1"/>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" classInternalId="4" ascendancyInternalId="Shadow2" nodes="44683,10364,55342,17248,53960,8975,61196,56045,11604,29408,31888,34300,32671,30762">
      <Overrides>
        <VariantOverride nodeId="30762" effectId="24890"/>
      </Overrides>
    </Spec>
  </Tree>
</PathOfBuilding2>`;
  const RES_HELM = `Item Class: Helmets
Rarity: Rare
Storm Crest
Iron Crown
--------
Item Level: 80
--------
{tags:elemental,fire,resistance}+20% to Fire Resistance
`;
  const PALE_JEWEL = `Item Class: Jewels
Rarity: Unique
Pale Sovereign's Demand
Diamond
--------
Grants Greater Defiance Affinity
`;
  await eng.loadBuild(AFFINITY_XML, [{ slot: 'Helmet', text: RES_HELM }]);
  const affSheet = await eng.sheet();
  assert.equal(affSheet.tree.points, 12, `expected 12 points to jewel socket 32671 (30762 isFreeAllocate), got ${affSheet.tree.points}`);
  assert.equal(
    affSheet.stats.LightningResistTotal - affSheet.stats.ColdResistTotal,
    5,
    'expected +5% Lightning Resistance from Quest VariantOverride node 30762'
  );
  const affTree = await eng.send({ cmd: 'passivetree' }, 120000);
  const questNode = affTree.ok && affTree.nodes.find((n) => n[0] === 30762);
  assert.ok(questNode && questNode[3] === 'Lightning Tattoo of Tawhoa', `expected node 30762 to be Lightning Tattoo of Tawhoa, got ${JSON.stringify(questNode)}`);
  assert.ok(Array.isArray(questNode[6]) && questNode[6].includes('+5% to Lightning Resistance'), `expected node 30762 stats to include +5% to Lightning Resistance, got ${JSON.stringify(questNode[6])}`);
  const questSearch = await eng.searchNodes('Lightning Tattoo of Tawhoa', 5);
  assert.ok(
    questSearch.ok && questSearch.nodes.some((n) => n.id === 30762 && n.allocated === true),
    'searchNodes should find allocated Quest VariantOverride node 30762'
  );

  const [evalPale] = await eng.evalItems([{ slot: 'Jewel', text: PALE_JEWEL }]);
  assert.ok(evalPale.ok && Array.isArray(evalPale.multi) && evalPale.multi.length > 0, 'evalItems should fit Pale Sovereign\'s Demand in allocated socket');
  const paleDelta = evalPale.multi[0].after.FireResistTotal - evalPale.before.FireResistTotal;
  assert.equal(paleDelta, 12, `expected +12% FireResistTotal from Greater Defiance Affinity (1 resistance-tagged item), got ${paleDelta}`);
  assert.equal(evalPale.multi[0].after.ColdResistTotal - evalPale.before.ColdResistTotal, 12);
  assert.equal(evalPale.multi[0].after.LightningResistTotal - evalPale.before.LightningResistTotal, 12);

  await eng.send({ cmd: 'equip', items: [{ slot: evalPale.multi[0].slot, text: PALE_JEWEL }] });
  const paleSheet = await eng.sheet();
  const sock = paleSheet.sockets.find((s) => s.nodeId === 32671);
  assert.ok(sock && Array.isArray(sock.affinities) && sock.affinities.length === 1, 'sheet().sockets should include Affinity breakdown');
  assert.equal(sock.affinities[0].tag, 'resistance');
  assert.equal(sock.affinities[0].count, 1);
  assert.equal(sock.affinities[0].max, 7);
  assert.equal(sock.affinities[0].tiers[0].active, true);
  assert.equal(sock.affinities[0].tiers[1].active, false);

  const paleTree = await eng.send({ cmd: 'passivetree' }, 120000);
  const tj = paleTree.jewels.find((j) => j.nodeId === 32671);
  assert.ok(tj && Array.isArray(tj.affinities) && tj.affinities[0].count === 1 && tj.affinities[0].max === 7, 'passivetree().jewels should include Affinity breakdown');

  console.log(
    `PoE2 1.0 check OK (PoB ${eng.version()}): ` +
    `Shadow/Infiltrator DPS=${Math.round(shadow.stats.TotalDPS || shadow.stats.CombinedDPS)}, ` +
    `Duelist/MasterAtArms swap=${duelist1.stats.ColdResistTotal}->${duelist2.stats.ColdResistTotal}, ` +
    `Chayula Nightguard=${chayula.player.Nightguard}, ` +
    `Bloodmarked=${bloodmarked.count} groups, ` +
    `QuestNode=30762(+5%L,pts=${affSheet.tree.points}), ` +
    `Affinity=+${paleDelta}% all ele (${tj.affinities[0].count}/${tj.affinities[0].max}), ` +
    `tree=${tree.nodes.length} nodes/${tree.edges.length} edges`
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
}).finally(() => eng.kill());
