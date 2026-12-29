import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const fontDir = path.join(path.dirname(require.resolve('@fontsource/jetbrains-mono/package.json')), 'files');

const fontBuffers = new Map();

async function loadWeight(weight) {
  if (fontBuffers.has(weight)) return fontBuffers.get(weight);
  const filePath = path.join(fontDir, `jetbrains-mono-latin-${weight}-normal.woff2`);
  const buf = await fs.readFile(filePath);
  fontBuffers.set(weight, buf);
  return buf;
}

/**
 * Subset JetBrains Mono to only the characters used in a single SVG card
 * and return @font-face CSS rules with embedded base64 woff2 data URIs.
 */
export async function buildEmbeddedFontCss(texts, weights = [400, 700]) {
  const combined = Array.isArray(texts) ? texts.join('') : String(texts || '');
  const uniqueChars = Array.from(new Set([' ', ...combined])).join('');

  const rules = [];
  for (const weight of weights) {
    const srcBuf = await loadWeight(weight);
    const subsetBuf = await subsetFont(srcBuf, uniqueChars, { targetFormat: 'woff2' });
    const b64 = Buffer.from(subsetBuf).toString('base64');
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};src:url('data:font/woff2;base64,${b64}') format('woff2');}`
    );
  }
  return rules.join('');
}
