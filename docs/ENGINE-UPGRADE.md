# PoB 引擎升级：v0.23.1 → 原生逐技能武器组

2026-11-03，分支 `agent/build-service-20261103`。

## 版本选择

- 上游最新的 0.x 正式 tag 仍是 **v0.23.1**（`git ls-remote --tags` 核对过），原生逐技能 `set1`/`set2` **没有发布版**。
- 因此固定到团队此前审过的 dev 提交 **`bb52d6b368307457eb9c54bb13f1829993d390b1`**（2026-10-01），在 `tools/get-pob.js` 里作为 `POB_TAG` 默认值，可用 `POB_REF=...` 覆盖。
- 抓取方式改为 `git init` + `sparse-checkout` + `fetch --depth 1 <ref>` + `checkout FETCH_HEAD`：tag 和 commit 都能取，按 commit 取才是"我们测过的那个版本"，不会跟着分支漂。
- 已核对下载结果：`vendor/pob/.pob-version` = bb52d6b，`SkillsTab.lua` 有 `set1/set2`，`CalcSetup.lua:1074` 起有 `GetSocketGroupWeaponSet`。

## 代码改动

- `pob/server.lua`：`sheet()` 的每个技能组增加 `set1`/`set2`（**引擎没有这两个字段时保持 nil**，旧引擎行为不变）。
- `src/pobengine.js`：`version()` 变成 `0.23.1+bb52d6b`——dev 分支里 PoB 自己的版本号还写着 0.23.x，证据指纹必须带上固定提交。
- `src/main.js`：主技能对齐只在"恰好属于一组"时发生；`set1 && set2`（两组都用）不再把整页拉到某一组。切组也不再把手动标记写回 `skillWeaponSets`（构筑自己管）。
- `src/ui/character.js`：有原生字段时显示"武器组 1／2"标签，**不再显示手动下拉**；没有原生字段的旧构筑仍用下拉。

## 验证（全部实跑）

| 项目 | 结果 |
|---|---|
| `tools/pob-smoke.js` | 通过（引擎 0.23.1 分支构建，冷抗 -50 → -20） |
| `pob-regression.js` | 通过（基线、换组、缓存、零 DPS） |
| `pob-transactions.js` | 通过（独占租约、部分失败恢复、取消恢复、旧排队任务拒绝） |
| `pob-drafts.js` | 通过，版本显示 `0.23.1+bb52d6b` |
| `node --test test/*.test.js` | 128 项通过 |
| 真实构筑导入（`tesdbd.txt.txt`，游侠 Deadeye 100 级） | 22 件物品、149 天赋点；技能组读取到原生组别 |

真实构筑上的技能组别（界面实测）：

```text
主旋風          武器组 1  武器组 2
主長矛投擲      武器组 1
主長矛投擲      武器组 2      ← 同一个技能两组各一份
精閃電淨化      武器组 2
主冰鏃箭矢      武器组 1  武器组 2
…
手动下拉剩余：0    原生标签：31
```

## 回滚

代码对两个版本都兼容（旧引擎没有 `set1/set2` 时自动退回原逻辑）。要退回引擎：

```powershell
$env:POB_REF='v0.23.1'; node tools/get-pob.js --force
```

`vendor/pob-v0231-backup/` 是升级前的完整副本（含 runtime），需要立刻回滚时可直接改回 `.pob-version` 并替换目录。

## 导出与改技能组（2026-11-03 追加）

- `savexml`：用 PoB 自己的 `build:SaveDB()`（"另存为"走的就是它）导出整份构筑，包含 Build 段与各标签页。载荷字段不能叫 `id`——请求信封用 `id` 做应答关联，会被覆盖；`setskill` 的参数因此叫 `group`。
- `setskill {group, set1, set2}`：改某个技能组的原生武器组，然后返回新的构筑 XML。
  - **由武器槽决定的技能是锁定的**（`IsSocketGroupWeaponSetLocked`），改不了，服务端直接拒绝并说明原因；
  - 不允许两组都关（技能至少要能在一组里用）。
- `engine.editDocument(doc, edits)`：在一个事务里载入指定文档、应用编辑、导出 XML，然后把页面正在用的构筑**恢复原状**（与试算同一套恢复逻辑）。
- 真机验证（`tesdbd.txt.txt`，21 个技能组，5 个锁定）：把 "Called Shots, Sniper's Mark" 从 1+2 改成仅 1，导出→重载后仍是 `true/false`；锁定技能改被拒绝；编辑结束后当前构筑数值与编辑前一致。
- 回归工具：`POB_BUILD=<导出码文件> node tools/pob-savexml.js`（导出往返数值一致；不带变量时跳过）。

## 旧手动设置的一次性迁移（2026-11-04）

旧构筑把"每个技能属于哪一组"存在应用设置里（`skillWeaponSets`，键是 `角色|技能键`）。现在改由构筑自己携带 `set1`/`set2`，所以这些标记要搬进 XML 一次，然后忘掉。

- 触发：角色页加载时，若该角色还有旧标记，就在后台跑一次（每个会话只尝试一次）。
- 规则（`src/core/skill-set-migration.js`，有 6 项单测）：
  - `1` → `set1=true, set2=false`；`2` → 反之；`12` → 两个都 true；
  - **只迁移当前角色的标记**，别的角色的原样保留；
  - 技能键已经不存在（换过宝石）→ 记为 leftover，**不会**猜给别的技能；
  - **镶嵌在武器槽里的技能**（组别由那把武器决定）→ 视为「已由武器槽确定」，不写 XML，但旧标记一并清掉。
- 成功后写入 `skillSetsMigrated` 记录（时间 + 条数），只保留 leftover。

实测（caster，19 个技能组）：旧标记 `Elemental Storm=1` 让该技能从 `11` 变成 `10`；`Power Siphon=12` 属于武器槽技能，直接判定为已确定；`Does Not Exist=2` 留在 leftover 里。XML 里 `set1="true" set2="false"` 等属性由 19/19 条技能携带。

## 已知限制

- 固定的是 **dev 提交**，不是发布版：后续升级要重新跑上表全部回归，不能只看 smoke。
- PoB 版本字符串仍是 0.23.1，版本判断请用 `.pob-version`（引擎指纹已带上短提交）。
- `skillWeaponSets`（应用自己的手动设置）**保留但不再生效**（原生字段优先）；旧数据的一次性迁移已做（见下）。
- `weaponprobe` 死分派仍在（`server.lua` 分派了但函数不存在），未清理。
- 逐技能双组目前只是"读得到、显示对"；**让用户修改某个技能的组别并写回 XML** 还没做。

---

# PoB 引擎与 1.0 适配升级：dev 提交 → v0.26.0（PoE2 1.0 Conquerors of Wraeclast）

## 版本与依赖拉取

- `tools/get-pob.js`：`POB_TAG` 固定到官方 **`v0.26.0`** 发布提交 **`3d6df1a6600976d50131baa5698e606f31e51db5`**，并在 Windows sparse-checkout 中补齐 `/runtime/zlib1.dll`。
- 新增 `TreeData/1_0/tree.lua`、Shadow / Duelist（`Infiltrator`、`Master at Arms`、`Knight` 等）、Daggers / One Hand Swords / Two Hand Swords / Traps / Bucklers 及 1.0 技能、传奇与词缀数据。

## 引擎桥接与核心模块改动

- `pob/server.lua`：
  - 兼容 PoB2 1.0 的 `activeItemSet.weaponSet`（`1` / `2` / `3` 整数替代布尔 `useSecondWeaponSet`）与可选第三武器组 `set3` / `Weapon 1 Set 3` / `Weapon 2 Set 3`（通过 `activeWeaponSet`、`setActiveWeaponSet`、`weaponSlotName` 保持 `weaponSwap` 对上层兼容）。
  - `load` 兼容 `__mainObject__`，加载前 `wipeGlobalCache()` 并以 `convertBuild = true` 重置状态，清掉上一份试用构筑遗留的装备与旧弹窗。
  - 新增 `pinnedWeaponSet` + `wrapInitEnv()` 包装 `calcs.initEnv`：用户显式调用 `weaponset` 切换武器组时优先使用指定组别（绕开 PoB2 1.0 主技能锁定单组导致的 `GetSocketGroupWeaponSet()` 回弹），同时保留引擎内部跨组辅助/FullDPS 传入的显式 `override.weaponSet`。
  - 兼容 `TradeQueryGenerator` 新构造方式（`:TradeQueryGenerator`）。
  - `passivetree` / `searchNodes` / `nodePath` / `sheet`：过滤 `OnlyImage` 占位节点，使用 `n.dn or n.name`，支持 `allocMode == 3`（`+128` 标记），并以 `node.linkedId` 双向邻接边遍历天赋路线。
  - `evalItems` 增加 `Trap` 双手卸载副手处理；`PLAYER_KEYS` 补齐 `Guard` / `sharedGuardAbsorb` / `Nightguard` / `ReservedNightguard` / `UnreservedNightguard`；`TIER_KINDS` 补齐 `Prospero's Coin`。
- 核心解析、交易与词缀（`src/core/` & `src/i18n.js`）：
  - 新增 `src/core/poe2bases.js`（从 `Data/Bases/{dagger,sword,traptool}.lua` 提取 Daggers / One Hand Swords / Two Hand Swords / Traps 基底索引）。
  - `slots.js`（补齐 `Traps`、`Fishing Rods` 为双手武器及 `slotForClass`）、`pob.js`、`parser.js`（跳过 `Trap` / `Dagger` / `One Handed Sword` / `Two Handed Sword` / `Talisman` 等裸武器类型行）、`trade.js`（`traps` -> `weapon.trap`）、`affixes.js`（`VERSION = 4`，补充 Bucklers / Talismans / One & Two Hand Swords/Axes/Maces 标签）。
  - `localize.js` 与 `src/i18n.js`：补充繁简中文装备类型（`陷阱`、`匕首`、`單手劍/单手剑`、`雙手劍/双手剑`、`輕盾/轻盾`）、属性与词缀后缀标签（`已強化` -> `augmented`、`內建`、`符文`、`工藝` 等）、`已聖化`/`Sanctified`、`二次汙染`/`Twice Corrupted`、武器組 3 与 `Nightguard`（`夜衛`/`夜卫`）。
- 词缀与繁中词库生成工具（`tools/`）：
  - `tools/make-affix-data.js` 适配 1.0 以 `Metadata/Items/...` 为键的 `Data/Bases/*.lua`：按 `base.name` 聚合并优先非隐藏条目、合并标签，重新生成 `src/data/affixes.json`（1,842 个基底、1,674 条词缀、零 `Metadata/` 键）；`test/affixes.test.js` 同步将退役的 `+5% to Critical Hit Chance` 改为 1.0 武器后缀 `62% increased Critical Hit Chance`。
  - 新增 `tools/fetch-poe2db-1_0.js` 从 `poe2db.tw` 成对抓取 `/us/` 与 `/tw/` 页面至 `tools/cache/poe2db-1_0-zh-tw.json`，由 `tools/make-zh-tw-data.js` 严格增量补全 `src/data/zh-tw.json`（+1,046 条 1.0 名词，共 11,847 个名称、20,730 条词缀模板，未覆盖任何已有词条），并向 `src/data/keystones-zh-tw.json` 增量补入 17 条 1.0 关键天赋说明（含 `Embrace the Night` / `Nightguard`）。

## 1.0 验证（全部实跑通过）

| 项目 | 结果 |
|---|---|
| `npm test` | 15 个测试套件全部通过 |
| `node --test test/*.test.js` | 203 项全过（含新增 `test/poe2-1_0.test.js`） |
| `node tools/pob-smoke.js` | 通过（`PoB 0.26.0`，冷抗 -50 → -20） |
| `node tools/pob-regression.js` | 通过（基线、双武器组切换、缓存、`weaponSwap`、零 DPS） |
| `node tools/pob-transactions.js` | 通过（独占租约、部分失败恢复、取消恢复、过期队列拒绝） |
| `node tools/pob-drafts.js` | 通过（set1 -50、set2 -20、restored -50，`PoB 0.26.0+3d6df1a`） |
| `node tools/affix-tiers.js` | 通过（580 组、2,672 阶词缀） |
| `node tools/pob-1_0-check.js` | 通过（Shadow/Infiltrator 陷阱 DPS=77、Duelist/Master at Arms 武器组切换 -50→-5、Monk/Acolyte of Chayula `Nightguard`=950、`1_0` 天赋树 4,987 节点/5,696 边、中英文 `evalItems` 与 `savexml` 往返） |

---

# PoB 引擎升级：v0.26.0 → v0.27.0

## 版本与变更概要

- `tools/get-pob.js`：`POB_TAG` 固定到官方 **`v0.27.0`** 发布提交 **`fe64d19f40608af7595d4a737441c7651aa33e2f`**（2026-12-20 发布），并重新拉取 `vendor/pob` 与构建 Linux LuaJIT 运行时。
- 上游主要变更：`Pale Sovereign's Demand` Affinity 计算（`src/Data/Affinities.lua`）、`Inspiring Leader` 战旗元素抗性、天赋树任务奖励节点（`<VariantOverride>` / `isFreeAllocate`）、1.0 `Bloodmarked` 词缀池（`src/Data/ModBloodmarked.lua`）、默认终局抗性惩罚 `-50% → -60%`，以及多项 1.0 技能/传奇计算修复。

## 代码与校验脚本改动

- `pob/server.lua`：
  - `sheet()`：计点跳过 `node.isFreeAllocate`，与 `v0.27.0` 的 `PassiveSpec:CountAllocNodes()` 保持一致。
  - `passivetree()` 与 `searchNodes()`：优先读取构筑实例化节点 `spec.nodes` 的 `dn`、`sd`、`allocMode`（回退到模板节点），正确呈现和搜索任务奖励 `<VariantOverride>`、属性过路点及按职业切换的大点（如 Shadow 下的 `Step Like Mist` → `Shadewalk`）。
  - `TIER_KINDS`：新增 `Bloodmarked = true`。
- `tools/pob-regression.js`：改为在 `loadBuild` 后读取 `baseCold` 再校验武器组切换期望值（`baseCold+60` / `baseCold+30`），兼容 `v0.27.0` 默认 `-60%` 终局抗性惩罚。
- `tools/pob-1_0-check.js`：
  - `Step Like Mist` 搜索改为 Shadow 实例化名称 `Shadewalk`。
  - `CHAYULA_XML` 改为点出升华路径 `74,32771,34817`（`Herald of the Dreamer`）由天赋树原生授予 `Herald of Chayula`，移除手动 `<Skill>`。
  - 新增 `v0.27.0` 检查：`Bloodmarked` 词缀阶、`VariantOverride` 任务节点 `30762`（`Lightning Tattoo of Tawhoa`，`+5%` 闪电抗性、不计入普通天赋点），以及带 `{tags:elemental,fire,resistance}` 装备下 `Pale Sovereign's Demand`（`Greater Defiance Affinity`）`evalItems` 提升 `+12%` 全元素抗性。
- `node tools/make-affix-data.js`：重新生成校验 `src/data/affixes.json`（`1,842` 基底、`1,674` 词缀、`714 kB`，与 `v0.26.0` 无差异）。

## v0.27.0 验证（全部实跑通过）

| 项目 | 结果 |
|---|---|
| `npm test` && `node --test test/*.test.js` | 204/204 通过 |
| `node tools/pob-smoke.js` | 通过（`PoB 0.27.0`，冷抗 `-60 → -30`） |
| `node tools/pob-regression.js` | 通过（基线、武器组、缓存、零 DPS） |
| `node tools/pob-transactions.js` | 通过（独占租约、部分失败恢复、取消恢复、过期队列拒绝） |
| `node tools/pob-drafts.js` | 通过（`set1 -60, set2 -30, restored -60`，`PoB 0.27.0+fe64d19`） |
| `node tools/affix-tiers.js` | 通过（580 组、2,672 阶词缀） |
| `node tools/pob-1_0-check.js` | 通过（`PoB 0.27.0+fe64d19`：Shadow/Infiltrator DPS=77、Duelist/MasterAtArms swap=-60→-15、Chayula Nightguard=950、Bloodmarked=68 groups、QuestNode=30762(+5%L,pts=12)、Affinity=+12% all ele、`1_0` 天赋树 5,009 节点/5,702 边） |
