import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cardsDir = path.join(__dirname, 'cards');

function checkXmlTags(svg) {
  // Check for unescaped ampersands
  const badAmp = svg.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g);
  if (badAmp) {
    throw new Error(`Unescaped ampersand(s) found: ${badAmp.slice(0, 3).join(', ')}`);
  }

  // Strip style contents before checking tag balance so CSS selectors like > don't confuse parser
  const withoutStyle = svg.replace(/<style>[\s\S]*?<\/style>/g, '<style></style>');
  const tagRegex = /<\/?([a-zA-Z0-9:-]+)(?:\s[^>]*?)?(\/?)>/g;
  const stack = [];
  let match;
  while ((match = tagRegex.exec(withoutStyle)) !== null) {
    const full = match[0];
    const name = match[1];
    const selfClosing = match[2] === '/';
    if (full.startsWith('</')) {
      const top = stack.pop();
      if (top !== name) {
        throw new Error(`Mismatched closing tag </${name}> (expected </${top || 'none'}>)`);
      }
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  if (stack.length > 0) {
    throw new Error(`Unclosed tags: ${stack.join(', ')}`);
  }
}

async function main() {
  const files = (await fs.readdir(cardsDir)).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) {
    throw new Error('No SVG files found in profile/cards/');
  }

  for (const file of files) {
    const filePath = path.join(cardsDir, file);
    const svg = await fs.readFile(filePath, 'utf8');

    if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) {
      throw new Error(`${file}: missing root <svg> with SVG xmlns`);
    }
    if (/<script/i.test(svg)) {
      throw new Error(`${file}: contains forbidden <script>`);
    }
    if (/:hover/i.test(svg)) {
      throw new Error(`${file}: contains forbidden :hover rule`);
    }
    if (/foreignObject/i.test(svg)) {
      throw new Error(`${file}: contains forbidden foreignObject`);
    }
    const withoutXmlns = svg.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
    if (/https?:\/\//i.test(withoutXmlns)) {
      throw new Error(`${file}: contains external URL reference`);
    }
    if (!svg.includes('data:font/woff2;base64,')) {
      throw new Error(`${file}: missing embedded subsetted JetBrains Mono woff2`);
    }
    if (!svg.includes('prefers-reduced-motion:reduce')) {
      throw new Error(`${file}: missing prefers-reduced-motion support`);
    }

    checkXmlTags(svg);

    // Rasterize 1x PNG buffer in memory with sharp/librsvg to confirm valid SVG geometry
    const meta = await sharp(Buffer.from(svg)).png().toBuffer();
    if (!meta.length) {
      throw new Error(`${file}: sharp failed to rasterize SVG`);
    }

    const kb = (Buffer.byteLength(svg, 'utf8') / 1024).toFixed(1);
    console.log(`OK  ${file.padEnd(28)} (${kb} KB)`);
  }

  console.log(`\nValidated ${files.length} SVG cards successfully.`);
}

main().catch((err) => {
  console.error('Validation failed:', err.message);
  process.exit(1);
});
