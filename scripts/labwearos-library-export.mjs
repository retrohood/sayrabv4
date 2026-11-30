#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libraryUrl = 'https://www.labwearos.com/library';
const defaultOutput = path.join(root, 'frontend/src/data/labwearos-full-library.json');
const defaultAssetDir = path.join(root, 'frontend/public/labwearos/library');
const materialsOutput = path.join(root, 'frontend/src/data/labwearos-materials.json');
const categoryOutput = path.join(root, 'frontend/src/data/labwearos-library.json');
const constructionOutput = path.join(root, 'frontend/src/data/labwearos-construction.js');
const profileDir = process.env.LABWEAROS_PROFILE_DIR || path.join(os.homedir(), '.cache/sayrab-labwearos-export');
const outputArg = process.argv.find((arg) => arg.startsWith('--out='));
const outputFile = outputArg ? path.resolve(outputArg.slice('--out='.length)) : defaultOutput;
const downloadImages = process.argv.includes('--download-images');
const categories = ['Fits', 'Fabrics', 'Trims', 'Labels', 'Packaging', 'Construction'];
const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const accountExamples = JSON.parse(await fs.readFile(path.join(root, 'frontend/src/data/labwearos-import.json'), 'utf8')).exampleProducts;
await fs.mkdir(path.dirname(outputFile), { recursive: true });

const chromiumPath = process.env.CHROMIUM_PATH || (await fs.access('/usr/bin/chromium').then(() => '/usr/bin/chromium').catch(() => undefined));
const context = await chromium.launchPersistentContext(profileDir, {
  headless: false,
  ...(chromiumPath ? { executablePath: chromiumPath } : {}),
  viewport: { width: 1440, height: 1000 },
});
const page = context.pages()[0] || await context.newPage();
const prompt = createInterface({ input, output });

try {
  await page.goto(libraryUrl, { waitUntil: 'domcontentloaded' });
  try {
    await page.getByRole('button', { name: 'Fits', exact: true }).waitFor({ timeout: 12000 });
  } catch {
    console.log('Sign in to your LabwearOS account in the opened browser window, then return here.');
    await prompt.question('Press Enter after the Library page is visible... ');
    await page.goto(libraryUrl, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Fits', exact: true }).waitFor({ timeout: 60000 });
  }

  const assets = [];
  const groups = [];
  for (const category of categories) {
    await page.getByRole('button', { name: category, exact: true }).click();
    await page.waitForTimeout(700);
    const templateButton = page.getByRole('button', { name: 'LWS Templates', exact: true });
    if (await templateButton.count()) {
      const templatePressed = await templateButton.getAttribute('aria-pressed');
      if (templatePressed !== 'true') {
        await templateButton.click();
        await page.waitForTimeout(500);
      }
    }

    const accordions = page.locator('.MuiAccordion-root');
    const accordionCount = await accordions.count();
    for (let index = 0; index < accordionCount; index += 1) {
      const accordion = accordions.nth(index);
      const expanded = await accordion.evaluate((element) => element.classList.contains('Mui-expanded'));
      if (!expanded) {
        await accordion.scrollIntoViewIfNeeded();
        await accordion.locator('button').first().click();
        await page.waitForTimeout(120);
      }
    }
    await page.waitForTimeout(350);

    const categoryGroups = await accordions.evaluateAll((roots) => roots.map((root) => {
      const group = root.querySelector('h6')?.textContent?.trim() || 'Uncategorized';
      const cards = [...root.querySelectorAll('.MuiCard-root')].map((card) => {
        const heading = card.querySelector('h6')?.textContent?.trim();
        const id = card.innerText.match(/LWS-[A-Z]{2,3}\d+/)?.[0];
        const image = card.querySelector('img');
        if (!id || !heading) return null;
        return { id, name: heading, sourceImageUrl: image?.currentSrc || image?.src || null };
      }).filter(Boolean);
      const visibleCount = Number(root.innerText.match(/(\d+) assets?/)?.[1] || cards.length);
      return { name: group, visibleCount, capturedCount: cards.length, cards };
    }));

    for (const group of categoryGroups) {
      groups.push({ category, name: group.name, visibleCount: group.visibleCount, capturedCount: group.capturedCount });
      for (const card of group.cards) {
        const explicitUse = card.name.match(/\(\s*for\s+([^)]+)\)/i)?.[1]?.trim() || null;
        const asset = {
          id: card.id,
          name: card.name,
          category,
          group: group.name,
          ...(category === 'Construction' || category === 'Fits' ? { productFamily: group.name } : {}),
          ...(explicitUse ? { explicitUse, relationshipEvidence: 'source asset label' } : {}),
        };

        const observedIn = accountExamples.filter((example) => {
          const field = category === 'Fabrics' ? 'fabrics' : category === 'Trims' ? 'trims' : null;
          return field && (example[field] || []).some((entry) => normalize(entry) === normalize(card.name));
        }).map((example) => ({ productName: example.name, productCategory: example.category, evidence: 'captured example tech pack' }));
        if (observedIn.length) asset.observedInProducts = observedIn;

        if (downloadImages && card.sourceImageUrl) {
          try {
            const response = await context.request.get(card.sourceImageUrl, { timeout: 20000 });
            if (response.ok()) {
              const ext = path.extname(new URL(card.sourceImageUrl).pathname) || '.png';
              const folder = path.join(defaultAssetDir, category.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
              const destination = path.join(folder, `${card.id.toLowerCase()}${ext}`);
              await fs.mkdir(folder, { recursive: true });
              await fs.writeFile(destination, await response.body());
              asset.localImage = `/labwearos/library/${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/${path.basename(destination)}`;
            } else {
              asset.imageDownload = `HTTP ${response.status()}`;
            }
          } catch {
            asset.imageDownload = 'Download failed; the signed image link may have expired.';
          }
          await delay(100);
        }
        assets.push(asset);
      }
    }
    console.log(`${category}: ${categoryGroups.reduce((sum, group) => sum + group.capturedCount, 0)} entries in ${categoryGroups.length} groups`);
  }

  const uniqueAssets = [...new Map(assets.map((asset) => [`${asset.category}:${asset.id}`, asset])).values()];
  const relationshipCount = uniqueAssets.reduce((sum, asset) => sum + (asset.observedInProducts?.length || 0), 0);
  const exportData = {
    source: 'LabwearOS signed-in Library page',
    capturedAt: new Date().toISOString(),
    note: 'Only source labels and captured example-tech-pack matches are represented as relationships. Other product compatibility is intentionally left unspecified.',
    groups,
    assets: uniqueAssets,
    summary: {
      assetCount: uniqueAssets.length,
      groupCount: groups.length,
      observedExampleRelationships: relationshipCount,
      imagesDownloaded: uniqueAssets.filter((asset) => asset.localImage).length,
    },
  };
  await fs.writeFile(outputFile, `${JSON.stringify(exportData, null, 2)}\n`);
  const fabrics = uniqueAssets.filter((asset) => asset.category === 'Fabrics');
  const trims = uniqueAssets.filter((asset) => asset.category === 'Trims');
  const packaging = uniqueAssets.filter((asset) => asset.category === 'Packaging');
  const construction = uniqueAssets.filter((asset) => asset.category === 'Construction').map(({ id, name, group, productFamily, explicitUse, localImage }) => ({ id, name, group, ...(productFamily ? { productFamily } : {}), ...(explicitUse ? { explicitUse } : {}), ...(localImage ? { image: localImage } : {}) }));
  const explicitProductUses = uniqueAssets.filter((asset) => asset.explicitUse).map((asset) => ({
    assetId: asset.id,
    use: asset.explicitUse,
    evidence: asset.relationshipEvidence,
  }));
  await fs.writeFile(materialsOutput, `${JSON.stringify({
    source: exportData.source,
    relationshipPolicy: exportData.note,
    fabrics: fabrics.map((asset) => [asset.id, asset.group, asset.name, asset.localImage || null]),
    trims: trims.map((asset) => [asset.id, asset.group, asset.name, asset.localImage || null]),
    packaging: packaging.map((asset) => [asset.id, asset.group, asset.name, asset.localImage || null]),
    explicitProductUses,
  }, null, 2)}\n`);
  await fs.writeFile(constructionOutput, `export default ${JSON.stringify(construction, null, 2)};\n`);
  const categoryIndex = categories.map((category) => ({
    name: category,
    groups: groups.filter((group) => group.category === category).map((group) => [group.name, group.visibleCount]),
  }));
  await fs.writeFile(categoryOutput, `${JSON.stringify({ source: exportData.source, categories: categoryIndex }, null, 2)}\n`);
  console.log(`Wrote ${outputFile}`);
  console.log(`Updated ${materialsOutput}, ${constructionOutput}, and ${categoryOutput}`);
  console.log(JSON.stringify(exportData.summary, null, 2));
} finally {
  prompt.close();
  await context.close();
}
