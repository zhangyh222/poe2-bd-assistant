'use strict';
// Fetches Traditional Chinese <-> English pairs from poe2db.tw for PoE2 1.0
// (new classes, ascendancies, skills, supports, base items, uniques, and keystones)
// and writes a single compact JSON cache: tools/cache/poe2db-1_0-zh-tw.json.
// Also strictly-additively supplements src/data/keystones-zh-tw.json with any missing
// PoE2 1.0 keystone descriptions (never overwriting existing entries).

const fs = require('fs');
const path = require('path');

const CACHE_OUT = path.join(__dirname, 'cache', 'poe2db-1_0-zh-tw.json');
const KEYSTONES_OUT = path.join(__dirname, '..', 'src', 'data', 'keystones-zh-tw.json');
const ZH_TW_OUT = path.join(__dirname, '..', 'src', 'data', 'zh-tw.json');
const TREE_LUA = path.join(__dirname, '..', 'vendor', 'pob', 'src', 'TreeData', '1_0', 'tree.lua');
const GEMS_LUA = path.join(__dirname, '..', 'vendor', 'pob', 'src', 'Data', 'Gems.lua');

const PAGES = [
  'Ascendancy_class',
  'Keystone',
  'Notable',
  'Skill_Gems',
  'Support_Gems',
  'Spirit_Gems',
  'Lineage_Supports',
  'Unique_item',
  'Daggers',
  'One_Hand_Swords',
  'Two_Hand_Swords',
  'Traps',
  'Shields',
  'Bucklers',
  'Foci',
  'Body_Armours',
  'Helmets',
  'Gloves',
  'Boots',
  'Amulets',
  'Rings',
  'Belts',
  'Bows',
  'Crossbows',
  'Quarterstaves',
  'Staves',
  'Wands',
  'Sceptres',
  'Spears',
  'Flails',
  'Talismans',
  'One_Hand_Maces',
  'Two_Hand_Maces',
  'One_Hand_Axes',
  'Two_Hand_Axes',
  'Claws',
  'Quivers',
  'Jewels',
  'Charms',
];

const SKIP_EN = new Set([
  'Home', 'Item', 'Items', 'Gem', 'Gems', 'Mod', 'Mods', 'Wiki', 'Trade', 'News',
  'About', 'Privacy', 'Terms', 'Donate', 'Sponsor', 'Contact', 'Login', 'Sign in',
  'Register', 'English', 'Korean', 'Russian', 'Japanese', 'French', 'German',
  'Spanish', 'Thai', 'Portuguese', 'Turkish', 'Simplified Chinese', 'Traditional Chinese',
  'Community Wiki', 'Reforging Bench', 'Skill Gems', 'Support Gems', 'Spirit Gems',
  'Lineage Supports', 'Unique item', 'Ascendancy', 'Ascendancy class', 'Keywords',
  'Craft', 'Crafting', 'Quest', 'Quests', 'Act', 'Waystone', 'Waystones',
  'Filter', 'Reset', 'Search', 'Menu',
]);

function decodeHtml(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

const stripText = (html) =>
  decodeHtml(String(html).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

const isValidEn = (s) =>
  typeof s === 'string' &&
  s.length >= 2 &&
  s.length <= 100 &&
  /[A-Za-z]/.test(s) &&
  !/[\u3000-\u9fff\uac00-\ud7af]/.test(s) &&
  !/[:<>{}[\]]/.test(s) &&
  !SKIP_EN.has(s);

const isValidZh = (zh, en) =>
  typeof zh === 'string' &&
  zh.length >= 1 &&
  zh.length <= 100 &&
  /[\u4e00-\u9fff]/.test(zh) &&
  !/[<>]|&amp;|&lt;|&gt;/.test(zh) &&
  zh !== en;

function clipBody(html) {
  const navEnd = html.indexOf('</nav>');
  const start = navEnd > 0 ? navEnd + 6 : 0;
  const foot = html.indexOf('<footer', start);
  const end = foot > start ? foot : html.length;
  return html.slice(start, end);
}

function parseLinks(html) {
  const map = new Map();
  const body = clipBody(html);
  const re = /<a\b[^>]*\bhref="(?:https?:\/\/poe2db\.tw)?(?:\/(?:us|tw)\/)?([^"#?\/:]+)"[^>]*>([\s\S]*?)<\/a>/g;
  for (const m of body.matchAll(re)) {
    const slug = m[1].trim();
    if (!slug) continue;
    const inner = m[2];
    const uName = inner.match(/<span class="uniqueName">([\s\S]*?)<\/span>/);
    const uType = inner.match(/<span class="uniqueTypeLine">([\s\S]*?)<\/span>/);
    if (uName) {
      const nText = stripText(uName[1]);
      if (nText && !map.has(slug)) map.set(slug, nText);
      if (uType) {
        const tText = stripText(uType[1]);
        if (tText && !map.has(`${slug}#type`)) map.set(`${slug}#type`, tText);
      }
      continue;
    }
    const text = stripText(inner);
    if (text && !map.has(slug)) map.set(slug, text);
  }
  return map;
}

const ksSlug = (name) => name.replace(/'/g, '').replace(/\s+/g, '_');
const ksNorm = (s) => String(s).toLowerCase().replace(/[^a-z0-9%]+/g, ' ').replace(/\s+/g, ' ').trim();
const ksClean = (s) =>
  decodeHtml(String(s))
    .replace(/^[•·]\s*/, '')
    .replace(/\[[^\]|]*\|([^\]]+)\]/g, '$1')
    .replace(/\[([^\]]+)\]/g, '$1')
    .trim();

function ogDescriptions(html) {
  const m = html.match(/<meta property="og:description" content="([^"]*)"/);
  if (!m) return [];
  return decodeHtml(m[1]).split('\n').map((s) => s.trim()).filter(Boolean);
}

function pageTitleName(html) {
  const m = html.match(/<title>([^<]*)<\/title>/);
  if (!m) return null;
  return decodeHtml(m[1]).split(' - ')[0].trim() || null;
}

function extractTreeKeystones(treePath) {
  if (!fs.existsSync(treePath)) return [];
  const src = fs.readFileSync(treePath, 'utf8');
  const found = new Map();
  // Match keystone node blocks bounded cleanly by isKeystone=true and name="..."
  const re = /isKeystone=true,[\s\S]{0,600}?\bname="([^"]+)"[\s\S]{0,800}?\bstats=\{([\s\S]*?)\}/g;
  for (const m of src.matchAll(re)) {
    const name = m[1];
    const lines = [];
    for (const sm of m[2].matchAll(/\[\d+\]="((?:[^"\\]|\\.)*)"/g)) {
      const raw = sm[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
      for (const line of raw.split('\n')) {
        const clean = line.trim();
        if (clean) lines.push(clean);
      }
    }
    found.set(name, lines);
  }
  return [...found.entries()].map(([name, lines]) => ({ name, lines }));
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.text();
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let idx = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const cur = idx++;
      out[cur] = await fn(items[cur], cur);
    }
  }));
  return out;
}

(async () => {
  const names = {};
  const keystoneLines = {};

  console.log(`Fetching ${PAGES.length} paired poe2db.tw pages (us/tw)...`);
  await mapLimit(PAGES, 6, async (page) => {
    const [usHtml, twHtml] = await Promise.all([
      fetchText(`https://poe2db.tw/us/${page}`),
      fetchText(`https://poe2db.tw/tw/${page}`),
    ]);
    if (!usHtml || !twHtml) {
      console.warn(`WARN: skipped ${page} (missing us or tw response)`);
      return;
    }
    const usLinks = parseLinks(usHtml);
    const twLinks = parseLinks(twHtml);
    for (const [slug, en] of usLinks) {
      const zh = twLinks.get(slug);
      if (!isValidEn(en) || !isValidZh(zh, en)) continue;
      if (!names[en]) names[en] = zh;
    }
  });

  // Ensure every 1.0 keystone name + stat line from PoB's 1_0 tree is covered
  const existingKs = fs.existsSync(KEYSTONES_OUT)
    ? JSON.parse(fs.readFileSync(KEYSTONES_OUT, 'utf8'))
    : { v: 1, source: 'poe2db.tw keystone pages', lines: {} };
  const treeKeystones = extractTreeKeystones(TREE_LUA);
  const needKeystones = treeKeystones.filter((ks) =>
    !names[ks.name] || ks.lines.some((line) => !existingKs.lines[ksNorm(line)])
  );

  if (needKeystones.length) {
    console.log(`Checking ${needKeystones.length} keystones from 1_0 tree on poe2db.tw...`);
    await mapLimit(needKeystones, 6, async (ks) => {
      const slug = ksSlug(ks.name);
      const [usHtml, twHtml] = await Promise.all([
        fetchText(`https://poe2db.tw/us/${slug}`),
        fetchText(`https://poe2db.tw/tw/${slug}`),
      ]);
      if (!usHtml || !twHtml) return;
      const twTitle = pageTitleName(twHtml);
      if (!names[ks.name] && isValidEn(ks.name) && isValidZh(twTitle, ks.name)) {
        names[ks.name] = twTitle;
      }
      const usDesc = ogDescriptions(usHtml);
      const twDesc = ogDescriptions(twHtml);
      if (usDesc.length && usDesc.length === twDesc.length) {
        usDesc.forEach((enLine, i) => {
          const k = ksNorm(enLine);
          const zh = ksClean(twDesc[i]);
          if (k && /[\u4e00-\u9fff]/.test(zh)) {
            if (!keystoneLines[k]) keystoneLines[k] = zh;
            if (k.includes('reserved that much nightguard')) {
              const treeKey = k.replace('reserved that much nightguard', 'reserve that much nightguard');
              if (!keystoneLines[treeKey]) keystoneLines[treeKey] = zh;
            }
          }
        });
      }
    });
  }

  const existingZh = fs.existsSync(ZH_TW_OUT) ? JSON.parse(fs.readFileSync(ZH_TW_OUT, 'utf8')) : { names: {} };
  const existingNames = existingZh.names || {};
  const candidateSet = new Set(['Grasp of Darkness']);
  if (fs.existsSync(GEMS_LUA)) {
    const gemsSrc = fs.readFileSync(GEMS_LUA, 'utf8');
    for (const m of gemsSrc.matchAll(/\bname\s*=\s*"([^"]+)"/g)) {
      candidateSet.add(m[1]);
    }
  }
  if (fs.existsSync(TREE_LUA)) {
    const treeSrc = fs.readFileSync(TREE_LUA, 'utf8');
    for (const m of treeSrc.matchAll(/ascendancyName="[^"]+"[\s\S]{0,400}?name="([^"]+)"/g)) {
      candidateSet.add(m[1]);
    }
    for (const m of treeSrc.matchAll(/\boptions=\{\n([\s\S]*?)\n\t\t\t\}/g)) {
      for (const om of m[1].matchAll(/name="([^"]+)"/g)) {
        candidateSet.add(om[1]);
      }
    }
  }
  const missingCandidates = [...candidateSet].filter(
    (n) => !existingNames[n] && !names[n] && isValidEn(n) && !/^(\[DNT\]|Default |\d)/.test(n)
  );
  if (missingCandidates.length) {
    await mapLimit(missingCandidates, 6, async (en) => {
      const twHtml = await fetchText(`https://poe2db.tw/tw/${ksSlug(en)}`);
      if (!twHtml) return;
      const twTitle = pageTitleName(twHtml);
      if (isValidZh(twTitle, en) && !names[en]) {
        names[en] = twTitle;
      }
    });
  }

  fs.mkdirSync(path.dirname(CACHE_OUT), { recursive: true });
  fs.writeFileSync(
    CACHE_OUT,
    JSON.stringify({ v: 1, source: 'poe2db.tw (us/tw paired)', names, keystoneLines }, null, 2) + '\n'
  );

  let ksAdded = 0;
  for (const [k, v] of Object.entries(keystoneLines)) {
    if (!existingKs.lines[k]) {
      existingKs.lines[k] = v;
      ksAdded++;
    }
  }
  if (ksAdded > 0) {
    fs.writeFileSync(KEYSTONES_OUT, JSON.stringify(existingKs) + '\n');
  }

  console.log(
    `poe2db 1.0 cache: ${Object.keys(names).length} names, ${Object.keys(keystoneLines).length} keystone lines -> ${path.relative(process.cwd(), CACHE_OUT)} (+${ksAdded} new keystone lines in src/data/keystones-zh-tw.json)`
  );
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
