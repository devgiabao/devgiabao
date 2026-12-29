import crypto from 'node:crypto';
import { buildEmbeddedFontCss } from './font.mjs';
import { renderIcon } from './icons.mjs';
import { rasterizePixelText } from './pixel-font.mjs';
import { PORTRAIT_SHADES } from './photo.mjs';
import {
  buildPopWavesCss,
  esc,
  fmtNum,
  renderSampleBadge,
  wrapSvg,
  wrapText,
} from './svg.mjs';

const CYCLE = 12;

const LANG_COLORS = {
  Python: '#3572A5',
  JavaScript: '#D99B00',
  TypeScript: '#3178C6',
  'C++': '#F34B7D',
  C: '#555555',
  PHP: '#777BB4',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Go: '#00ADD8',
  Rust: '#DEA584',
  Java: '#B07219',
  'C#': '#178600',
  Vue: '#41B883',
  Shell: '#89E051',
};

function getLangColor(name, fallback, theme) {
  if (name === 'JavaScript' && theme === 'dark') return '#FACC15';
  return LANG_COLORS[name] || fallback || (theme === 'dark' ? '#FF5A5E' : '#E1141A');
}

function shortHash(input) {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 7);
}

function formatDateRange(startIso, endIso) {
  if (!startIso || !endIso) return 'No active streak';
  const fmt = (iso) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  };
  const yrStart = startIso.slice(0, 4);
  const yrEnd = endIso.slice(0, 4);
  if (startIso === endIso) return `${fmt(startIso)}, ${yrEnd}`;
  if (yrStart === yrEnd) return `${fmt(startIso)} - ${fmt(endIso)}, ${yrEnd}`;
  return `${fmt(startIso)} ${yrStart} - ${fmt(endIso)} ${yrEnd}`;
}

/**
 * Card 1: Header (1280x420)
 */
export async function renderHeaderCard({ config, portraitGrid, palette, theme }) {
  const width = 1280;
  const height = 420;
  const texts = [config.role, config.location, `@${config.username}`];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const shades = PORTRAIT_SHADES[theme];
  const pCols = 40;
  const pPitch = 8;
  const pSize = 6.6;
  const pOriginX = 46;
  const pOriginY = 50;

  // Build portrait squares (bg static faint, foreground ripples diagonally)
  const pBgRects = [];
  const pFgRects = [];
  for (let y = 0; y < pCols; y++) {
    for (let x = 0; x < pCols; x++) {
      const val = portraitGrid[y][x];
      const rx = (pOriginX + x * pPitch).toFixed(1);
      const ry = (pOriginY + y * pPitch).toFixed(1);
      if (val === 0) {
        pBgRects.push(
          `<rect x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.5" fill="${palette.squares[0]}" opacity="0.55"/>`
        );
      } else {
        // Light mode: shades[0]=brightest skin .. shades[6]=darkest hair (val 1..7)
        // Dark mode: shades[6]=brightest skin .. shades[0]=darkest hair (flip index)
        const shadeColor = theme === 'light' ? shades[val - 1] : shades[7 - val];
        const wave = Math.min(23, Math.floor(((x + y) / (pCols * 2 - 2)) * 24));
        pFgRects.push(
          `<rect class="pw pw-${wave}" x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.5" fill="${shadeColor}"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel font name inside a contribution grid
  const pixel = rasterizePixelText(config.shortName || config.username);
  const gCols = Math.max(47, pixel.width + 6);
  const gRows = 11;
  const gPitch = 16;
  const gSize = 13;
  const gWidth = gCols * gPitch - (gPitch - gSize);
  const gOriginX = 408 + Math.max(0, Math.floor((828 - gWidth) / 2));
  const gOriginY = 58;
  const offsetCol = Math.floor((gCols - pixel.width) / 2);
  const offsetRow = 2;

  // Deterministic pseudo-random contribution grid behind the name
  let seed = 918273;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const nameSquares = [];
  const bgGridRects = [];
  const nameColMin = offsetCol;
  const nameColMax = offsetCol + pixel.width - 1;
  const litColor = theme === 'dark' ? palette.squares[4] : palette.squares[3];
  const sweepColor = theme === 'dark' ? '#FFF1F0' : '#FF8E88';

  // Generate per-column animation for name squares (left-to-right light up + soft sweep)
  const colStyles = [];
  const totalNameCols = Math.max(1, nameColMax - nameColMin + 1);
  for (let c = 0; c < totalNameCols; c++) {
    const startPct = 8 + (c / totalNameCols) * 18; // 8% -> 26%
    const litPct = startPct + 3.5;
    const sweepStart = 32 + (c / totalNameCols) * 14; // 32% -> 46%
    const sweepPeak = sweepStart + 3;
    const sweepEnd = sweepStart + 7;
    colStyles.push(
      `.nc-${c}{animation:nc-k-${c} ${CYCLE}s ease-in-out infinite;transform-box:fill-box;transform-origin:center;}` +
        `@keyframes nc-k-${c}{` +
        `0%,${startPct.toFixed(1)}%{fill:var(--bgc);transform:scale(1);opacity:0.9;}` +
        `${litPct.toFixed(1)}%,${sweepStart.toFixed(1)}%{fill:${litColor};transform:scale(1.06);opacity:1;}` +
        `${sweepPeak.toFixed(1)}%{fill:${sweepColor};transform:scale(1.14);opacity:1;}` +
        `${sweepEnd.toFixed(1)}%,88%{fill:${litColor};transform:scale(1);opacity:1;}` +
        `92%,96%{fill:var(--bgc);transform:scale(0.6);opacity:0.35;}` +
        `100%{fill:var(--bgc);transform:scale(1);opacity:0.9;}` +
        `}`
    );
  }

  for (let r = 0; r < gRows; r++) {
    for (let c = 0; c < gCols; c++) {
      const rx = gOriginX + c * gPitch;
      const ry = gOriginY + r * gPitch;
      const rVal = nextRand();
      const randLvl = rVal > 0.82 ? 2 : rVal > 0.52 ? 1 : 0;
      const bgCol = palette.squares[randLvl];

      const inTextRow = r >= offsetRow && r < offsetRow + pixel.height;
      const inTextCol = c >= offsetCol && c < offsetCol + pixel.width;
      const isNamePixel = inTextRow && inTextCol && pixel.rows[r - offsetRow][c - offsetCol];

      if (isNamePixel) {
        const colIdx = c - nameColMin;
        nameSquares.push(
          `<rect class="nc-${colIdx}" style="--bgc:${bgCol}" x="${rx}" y="${ry}" width="${gSize}" height="${gSize}" rx="2.5" fill="${litColor}"/>`
        );
      } else {
        bgGridRects.push(
          `<rect class="gbg" x="${rx}" y="${ry}" width="${gSize}" height="${gSize}" rx="2.5" fill="${bgCol}"/>`
        );
      }
    }
  }

  const popCss = buildPopWavesCss({
    prefix: 'pw',
    steps: 24,
    duration: CYCLE,
    buildStartPct: 0,
    buildSpanPct: 20,
    holdEndPct: 88,
    clearEndPct: 94,
    scaleFrom: 0.3,
  });

  const extraCss = [
    `.gbg{animation:gbg-dim ${CYCLE}s ease-in-out infinite;}`,
    `@keyframes gbg-dim{0%,8%{opacity:0.95;}22%,88%{opacity:0.42;}93%,96%{opacity:0.2;}100%{opacity:0.95;}}`,
    `.meta-fade{animation:meta-k ${CYCLE}s ease-out infinite;}`,
    `@keyframes meta-k{0%,10%{opacity:0;transform:translateY(6px);}22%,88%{opacity:1;transform:translateY(0);}93%,100%{opacity:0;transform:translateY(4px);}}`,
    ...colStyles,
  ].join('');

  const pinIcon = renderIcon('pin', {
    x: gOriginX,
    y: 317,
    size: 18,
    color: palette.squares[3],
  });

  const body = [
    `<g>${pBgRects.join('')}${pFgRects.join('')}</g>`,
    `<g>${bgGridRects.join('')}${nameSquares.join('')}</g>`,
    `<g class="meta-fade">`,
    `<text x="${gOriginX}" y="286" font-size="22" font-weight="700" fill="${palette.text}">${esc(config.role)}</text>`,
    pinIcon,
    `<text x="${gOriginX + 26}" y="331" font-size="15" font-weight="400" fill="${palette.secondary}">${esc(config.location)}  ·  @${esc(config.username)}</text>`,
    `</g>`,
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: popCss + extraCss,
    body,
    title: `${config.fullName || config.username} header card`,
  });
}

/**
 * Card 2: About (git log --graph panel, 1280x268)
 */
export async function renderAboutCard({ config, palette, theme }) {
  const width = 1280;
  const commits = (config.about || []).slice(0, 4);
  const rowGap = 44;
  const startY = 92;
  const height = startY + Math.max(1, commits.length - 1) * rowGap + 48;

  const hashes = commits.map((c) => shortHash(`${c.message}|${c.date}`));
  const texts = [
    '$ git log --graph --oneline',
    '(HEAD -> main)',
    ...commits.flatMap((c, i) => [hashes[i], c.message, c.date]),
  ];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const branchX = 56;
  const lineTop = startY;
  const lineLen = Math.max(10, (commits.length - 1) * rowGap);
  const headBg = theme === 'dark' ? palette.squares[2] : palette.squares[1];
  const accent = theme === 'dark' ? palette.squares[4] : palette.squares[3];

  const rows = commits.map((c, idx) => {
    const y = startY + idx * rowGap;
    const isHead = idx === 0;
    const nodeColor = isHead ? accent : palette.squares[2];
    const headPill = isHead
      ? `<rect x="172" y="${y - 16}" width="122" height="24" rx="6" fill="${headBg}" stroke="${accent}" stroke-width="1.2"/>` +
        `<text x="233" y="${y}" font-size="12" font-weight="700" text-anchor="middle" fill="${accent}">(HEAD -&gt; main)</text>`
      : '';
    const msgX = isHead ? 310 : 172;
    const msgText = wrapText(c.message, isHead ? 68 : 82, 1)[0] || '';

    return [
      `<g class="cm-${idx}">`,
      `<rect x="${branchX - 7}" y="${y - 10}" width="14" height="14" rx="3" fill="${nodeColor}"/>`,
      isHead ? `<rect x="${branchX - 3}" y="${y - 6}" width="6" height="6" rx="1" fill="${palette.card}"/>` : '',
      `<text x="86" y="${y}" font-size="14" font-weight="700" fill="${accent}">${esc(hashes[idx])}</text>`,
      headPill,
      `<text x="${msgX}" y="${y}" font-size="14.5" font-weight="400" fill="${palette.text}">${esc(msgText)}</text>`,
      `<text x="1238" y="${y}" font-size="13" font-weight="400" text-anchor="end" fill="${palette.secondary}">${esc(c.date)}</text>`,
      `</g>`,
    ].join('');
  });

  const commitCss = commits
    .map((_, idx) => {
      const t0 = 4 + idx * 5;
      const t1 = t0 + 5;
      return (
        `.cm-${idx}{animation:cm-k-${idx} ${CYCLE}s cubic-bezier(0.22,1,0.36,1) infinite;}` +
        `@keyframes cm-k-${idx}{0%,${t0}%{opacity:0;transform:translateX(-8px);}${t1}%,88%{opacity:1;transform:translateX(0);}93%,100%{opacity:0;transform:translateX(-4px);}}`
      );
    })
    .join('');

  const lineCss =
    `.branch-line{stroke-dasharray:${lineLen};stroke-dashoffset:0;animation:bl-draw ${CYCLE}s ease-out infinite;}` +
    `@keyframes bl-draw{0%,4%{stroke-dashoffset:${lineLen};}22%,88%{stroke-dashoffset:0;}93%,100%{stroke-dashoffset:${lineLen};}}`;

  const body = [
    `<rect x="40" y="28" width="10" height="10" rx="2" fill="${palette.squares[1]}"/>`,
    `<rect x="55" y="28" width="10" height="10" rx="2" fill="${palette.squares[2]}"/>`,
    `<rect x="70" y="28" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>`,
    `<text x="92" y="38" font-size="14" font-weight="700" fill="${palette.secondary}">$ git log --graph --oneline</text>`,
    `<line class="branch-line" x1="${branchX}" y1="${lineTop}" x2="${branchX}" y2="${lineTop + lineLen}" stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="square"/>`,
    rows.join(''),
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: lineCss + commitCss,
    body,
    title: 'About commit log',
  });
}

/**
 * Card 3: Stack (8 square tiles per row, flipping in one by one)
 */
export async function renderStackCard({ config, palette, theme }) {
  const width = 1280;
  const stack = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rowsCount = Math.max(1, Math.ceil(stack.length / cols));
  const tileW = 136;
  const tileH = 104;
  const gap = 16;
  const startX = 40;
  const startY = 68;
  const height = startY + rowsCount * tileH + (rowsCount - 1) * gap + 34;

  const texts = ['TECH STACK', `${stack.length} tools`, ...stack.map((s) => s.name)];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const tileCss = [];
  const tiles = stack.map((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tileW + gap);
    const y = startY + r * (tileH + gap);

    const t0 = 2 + (idx / Math.max(1, stack.length - 1)) * 22;
    const t1 = t0 + 5.5;
    tileCss.push(
      `.st-${idx}{transform-box:fill-box;transform-origin:center;animation:st-k-${idx} ${CYCLE}s cubic-bezier(0.22,1,0.36,1) infinite;}` +
        `@keyframes st-k-${idx}{0%,${t0.toFixed(1)}%{opacity:0;transform:scaleX(0.05) scaleY(0.92);}${t1.toFixed(1)}%,88%{opacity:1;transform:scaleX(1) scaleY(1);}93%,100%{opacity:0;transform:scaleX(0.05) scaleY(0.92);}}`
    );

    const iconColor = theme === 'dark' ? palette.squares[4] : palette.squares[3];
    const iconSvg = renderIcon(item.icon || item.name, {
      x: x + Math.round((tileW - 34) / 2),
      y: y + 20,
      size: 34,
      color: iconColor,
    });

    return [
      `<g class="st-${idx}">`,
      `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.2"/>`,
      `<rect x="${x + tileW - 14}" y="${y + 8}" width="6" height="6" rx="1.5" fill="${palette.squares[2]}"/>`,
      iconSvg,
      `<text x="${x + tileW / 2}" y="${y + 82}" font-size="13" font-weight="700" text-anchor="middle" fill="${palette.text}">${esc(item.name)}</text>`,
      `</g>`,
    ].join('');
  });

  const body = [
    `<rect x="40" y="28" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>`,
    `<text x="60" y="38" font-size="14" font-weight="700" fill="${palette.text}">TECH STACK</text>`,
    `<text x="1240" y="38" font-size="12.5" text-anchor="end" fill="${palette.secondary}">${stack.length} tools</text>`,
    tiles.join(''),
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: tileCss.join(''),
    body,
    title: 'Tech stack',
  });
}

/**
 * Card 4: Stats (half width 630x330, stacked square towers on log scale)
 */
export async function renderStatsCard({ data, palette, theme }) {
  const width = 630;
  const height = 340;
  const metrics = [
    { label: 'Commits', value: data.commits },
    { label: 'PRs', value: data.prs },
    { label: 'Issues', value: data.issues },
    { label: 'Stars', value: data.stars },
    { label: 'Repos', value: data.repos },
  ];

  const texts = [
    'GITHUB STATS',
    data.isSample ? 'Sample data' : '',
    ...metrics.flatMap((m) => [m.label, fmtNum(m.value)]),
  ];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const maxBlocks = 10;
  const blockSize = 16;
  const blockGap = 3;
  const pitch = blockSize + blockGap;
  const baseY = 278;
  const maxRef = Math.max(500, ...metrics.map((m) => m.value || 0));

  const blocksFor = (val) => {
    if (!val || val <= 0) return 0;
    const ratio = Math.log10(val + 1) / Math.log10(maxRef + 1);
    return Math.max(1, Math.min(maxBlocks, Math.round(ratio * maxBlocks)));
  };

  const animRules = [];
  const towers = metrics.map((m, colIdx) => {
    const cx = 86 + colIdx * 114;
    const bx = cx - blockSize / 2;
    const count = blocksFor(m.value);

    // Ghost slots so the scale height is always readable
    const ghosts = [];
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * pitch + blockGap;
      ghosts.push(
        `<rect x="${bx}" y="${by}" width="${blockSize}" height="${blockSize}" rx="3" fill="${palette.squares[0]}" opacity="0.5"/>`
      );
    }

    const filled = [];
    for (let b = 0; b < count; b++) {
      const by = baseY - (b + 1) * pitch + blockGap;
      const lvlIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.5));
      const color = palette.squares[lvlIdx];
      const cls = `sb-${colIdx}-${b}`;
      const t0 = 2 + colIdx * 2.2 + b * 1.4;
      const t1 = t0 + 4.5;
      animRules.push(
        `.${cls}{transform-box:fill-box;transform-origin:center;animation:${cls}-k ${CYCLE}s cubic-bezier(0.22,1,0.36,1) infinite;}` +
          `@keyframes ${cls}-k{0%,${t0.toFixed(1)}%{opacity:0;transform:translateY(-22px);}${t1.toFixed(1)}%,88%{opacity:1;transform:translateY(0);}93%,100%{opacity:0;transform:translateY(-10px);}}`
      );
      filled.push(
        `<rect class="${cls}" x="${bx}" y="${by}" width="${blockSize}" height="${blockSize}" rx="3" fill="${color}"/>`
      );
    }

    const topY = baseY - count * pitch - 8;
    const valT0 = 4 + colIdx * 2.2 + count * 1.4;
    const valT1 = valT0 + 4;
    animRules.push(
      `.sv-${colIdx}{animation:sv-k-${colIdx} ${CYCLE}s ease-out infinite;}` +
        `@keyframes sv-k-${colIdx}{0%,${valT0.toFixed(1)}%{opacity:0;transform:translateY(-6px);}${valT1.toFixed(1)}%,88%{opacity:1;transform:translateY(0);}93%,100%{opacity:0;transform:translateY(-4px);}}`
    );

    const valColor = theme === 'dark' ? palette.text : palette.text;
    return [
      `<g>`,
      ghosts.join(''),
      filled.join(''),
      `<text class="sv-${colIdx}" x="${cx}" y="${topY}" font-size="14" font-weight="700" text-anchor="middle" fill="${valColor}">${esc(fmtNum(m.value))}</text>`,
      `<text x="${cx}" y="306" font-size="13" font-weight="400" text-anchor="middle" fill="${palette.secondary}">${esc(m.label)}</text>`,
      `</g>`,
    ].join('');
  });

  const body = [
    `<rect x="30" y="28" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>`,
    `<text x="48" y="38" font-size="14" font-weight="700" fill="${palette.text}">GITHUB STATS</text>`,
    data.isSample ? renderSampleBadge({ x: 506, y: 21, palette }) : '',
    towers.join(''),
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: animRules.join(''),
    body,
    title: 'GitHub stats',
  });
}

/**
 * Card 5: Languages (half width 630x330, 10x10 waffle grid where 1 square = 1%)
 */
export async function renderLanguagesCard({ data, palette, theme }) {
  const width = 630;
  const height = 340;

  const rawLangs = (data.languages || []).filter((l) => l.percentage > 0);
  const top = rawLangs.slice(0, 5).map((l) => ({
    name: l.name,
    pct: l.percentage,
    color: getLangColor(l.name, l.color, theme),
  }));
  const restPct = rawLangs.slice(5).reduce((sum, l) => sum + l.percentage, 0);
  if (restPct > 0.2) {
    top.push({ name: 'Other', pct: restPct, color: palette.secondary });
  }

  // Hamilton apportionment so squares always sum to exactly 100
  const totalPct = top.reduce((s, l) => s + l.pct, 0) || 1;
  const normalized = top.map((l) => {
    const exact = (l.pct / totalPct) * 100;
    return { ...l, exact, squares: Math.floor(exact), rem: exact - Math.floor(exact) };
  });
  let remaining = 100 - normalized.reduce((s, l) => s + l.squares, 0);
  const byRem = [...normalized].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remaining && byRem.length > 0; i++) {
    byRem[i % byRem.length].squares++;
  }

  const cells = [];
  for (const lang of normalized) {
    for (let k = 0; k < lang.squares; k++) {
      cells.push(lang.color);
    }
  }
  while (cells.length < 100) cells.push(palette.squares[0]);

  const texts = [
    'TOP LANGUAGES',
    '1 square = 1%',
    data.isSample ? 'Sample data' : '',
    ...normalized.flatMap((l) => [l.name, `${l.pct.toFixed(1)}%`]),
  ];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const gridX = 32;
  const gridY = 74;
  const sq = 18;
  const gap = 4;
  const pitch = sq + gap;

  const gridRects = [];
  for (let idx = 0; idx < 100; idx++) {
    const r = Math.floor(idx / 10);
    const c = idx % 10;
    const x = gridX + c * pitch;
    const y = gridY + r * pitch;
    const wave = Math.min(24, Math.floor((idx / 99) * 25));
    gridRects.push(
      `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${palette.squares[0]}" opacity="0.45"/>` +
        `<rect class="pw pw-${wave}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${cells[idx]}"/>`
    );
  }

  const legend = normalized.map((l, idx) => {
    const ly = 84 + idx * 34;
    return [
      `<g class="lg-${idx}">`,
      `<rect x="282" y="${ly - 12}" width="14" height="14" rx="3" fill="${l.color}"/>`,
      `<text x="306" y="${ly}" font-size="14" font-weight="700" fill="${palette.text}">${esc(l.name)}</text>`,
      `<text x="596" y="${ly}" font-size="13.5" font-weight="400" text-anchor="end" fill="${palette.secondary}">${esc(l.pct.toFixed(1))}%</text>`,
      `</g>`,
    ].join('');
  });

  const popCss = buildPopWavesCss({
    prefix: 'pw',
    steps: 25,
    duration: CYCLE,
    buildStartPct: 0,
    buildSpanPct: 24,
    holdEndPct: 88,
    clearEndPct: 94,
    scaleFrom: 0.25,
  });

  const legendCss = normalized
    .map((_, idx) => {
      const t0 = 4 + idx * 3;
      const t1 = t0 + 4.5;
      return (
        `.lg-${idx}{animation:lg-k-${idx} ${CYCLE}s ease-out infinite;}` +
        `@keyframes lg-k-${idx}{0%,${t0}%{opacity:0;transform:translateX(6px);}${t1}%,88%{opacity:1;transform:translateX(0);}93%,100%{opacity:0;transform:translateX(4px);}}`
      );
    })
    .join('');

  const body = [
    `<rect x="30" y="28" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>`,
    `<text x="48" y="38" font-size="14" font-weight="700" fill="${palette.text}">TOP LANGUAGES</text>`,
    data.isSample ? renderSampleBadge({ x: 506, y: 21, palette }) : '',
    gridRects.join(''),
    legend.join(''),
    `<text x="32" y="308" font-size="11.5" fill="${palette.secondary}">10x10 grid · 1 square = 1%</text>`,
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: popCss + legendCss,
    body,
    title: 'Top languages',
  });
}

function computeStreaks(weeks) {
  const days = [];
  weeks.forEach((week, wIdx) => {
    week.forEach((day, dIdx) => {
      days.push({ ...day, wIdx, dIdx });
    });
  });

  let longest = { length: 0, startDate: null, endDate: null, keys: [] };
  let run = [];

  for (const day of days) {
    if (day.count > 0) {
      run.push(day);
      if (run.length > longest.length) {
        longest = {
          length: run.length,
          startDate: run[0].date,
          endDate: run[run.length - 1].date,
          keys: run.map((d) => `${d.wIdx},${d.dIdx}`),
        };
      }
    } else {
      run = [];
    }
  }

  // Current streak: end at today (last day) or yesterday if today is 0
  let endIdx = days.length - 1;
  if (endIdx >= 0 && days[endIdx].count === 0) {
    endIdx--;
  }
  const curRun = [];
  for (let i = endIdx; i >= 0; i--) {
    if (days[i].count > 0) curRun.push(days[i]);
    else break;
  }
  curRun.reverse();
  const current = {
    length: curRun.length,
    startDate: curRun[0]?.date || null,
    endDate: curRun[curRun.length - 1]?.date || null,
  };

  return {
    longest,
    current,
    firstDate: days[0]?.date || null,
    lastDate: days[days.length - 1]?.date || null,
  };
}

function levelIndex(level, count) {
  if (!count || count <= 0) return 0;
  switch (level) {
    case 'FOURTH_QUARTILE':
      return 4;
    case 'THIRD_QUARTILE':
      return 3;
    case 'SECOND_QUARTILE':
      return 2;
    case 'FIRST_QUARTILE':
      return 1;
    default:
      return count >= 8 ? 4 : count >= 5 ? 3 : count >= 2 ? 2 : 1;
  }
}

/**
 * Card 6: Streak (full width 1280x316, year graph + animated longest streak + totals)
 */
export async function renderStreakCard({ data, palette, theme }) {
  const width = 1280;
  const height = 316;
  const weeks = (data.weeks || []).slice(-53);
  const streaks = computeStreaks(weeks);
  const longestKeyOrder = new Map(streaks.longest.keys.map((k, idx) => [k, idx]));

  const totalRange = formatDateRange(streaks.firstDate, streaks.lastDate);
  const currentRange = formatDateRange(streaks.current.startDate, streaks.current.endDate);
  const longestRange = formatDateRange(streaks.longest.startDate, streaks.longest.endDate);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let prevMonth = -1;
  const gX = 68;
  const gY = 98;
  const sq = 13.5;
  const gap = 2.5;
  const pitch = sq + gap;

  weeks.forEach((w, wIdx) => {
    const first = w[0];
    if (!first?.date) return;
    const m = Number(first.date.slice(5, 7)) - 1;
    const dayOfMonth = Number(first.date.slice(8, 10));
    if (m !== prevMonth && wIdx < weeks.length - 1 && !(wIdx === 0 && dayOfMonth > 16)) {
      prevMonth = m;
      monthLabels.push(
        `<text x="${(gX + wIdx * pitch).toFixed(1)}" y="${gY - 12}" font-size="11" fill="${palette.secondary}">${monthNames[m]}</text>`
      );
    } else if (m !== prevMonth) {
      prevMonth = m;
    }
  });

  const texts = [
    'CONTRIBUTION STREAK',
    'Less',
    'More',
    'Mon',
    'Wed',
    'Fri',
    'TOTAL',
    'CURRENT STREAK',
    'LONGEST STREAK',
    `${fmtNum(data.totalContributions)}`,
    `${streaks.current.length} days`,
    `${streaks.longest.length} days`,
    totalRange,
    currentRange,
    longestRange,
    data.isSample ? 'Sample data' : '',
    ...monthNames,
  ];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const calRects = [];
  const streakOverlay = [];
  const streakCss = [];
  const streakHighlight = theme === 'dark' ? '#FF8E91' : '#9A0B10';
  const streakStroke = theme === 'dark' ? '#FBF3EC' : '#1E0B0C';
  const longestCount = Math.max(1, streaks.longest.keys.length);

  weeks.forEach((week, wIdx) => {
    week.forEach((day, dIdx) => {
      const x = (gX + wIdx * pitch).toFixed(1);
      const y = (gY + dIdx * pitch).toFixed(1);
      const lvl = levelIndex(day.level, day.count);
      const wave = Math.min(20, Math.floor((wIdx / Math.max(1, weeks.length - 1)) * 21));
      calRects.push(
        `<rect class="pw pw-${wave}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${palette.squares[lvl]}"/>`
      );

      const sIdx = longestKeyOrder.get(`${wIdx},${dIdx}`);
      if (sIdx !== undefined) {
        const t0 = 22 + (sIdx / longestCount) * 22;
        const t1 = t0 + 3.5;
        streakCss.push(
          `.sl-${sIdx}{transform-box:fill-box;transform-origin:center;animation:sl-k-${sIdx} ${CYCLE}s ease-out infinite;}` +
            `@keyframes sl-k-${sIdx}{0%,${t0.toFixed(1)}%{opacity:0;transform:scale(0.5);}${t1.toFixed(1)}%,88%{opacity:1;transform:scale(1);}93%,100%{opacity:0;transform:scale(0.5);}}`
        );
        streakOverlay.push(
          `<rect class="sl-${sIdx}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${streakHighlight}" stroke="${streakStroke}" stroke-width="1.3"/>`
        );
      }
    });
  });

  const popCss = buildPopWavesCss({
    prefix: 'pw',
    steps: 21,
    duration: CYCLE,
    buildStartPct: 0,
    buildSpanPct: 18,
    holdEndPct: 88,
    clearEndPct: 94,
    scaleFrom: 0.35,
  });

  const weekdayLabels = [
    `<text x="36" y="${(gY + 1 * pitch + 10.5).toFixed(1)}" font-size="11" fill="${palette.secondary}">Mon</text>`,
    `<text x="36" y="${(gY + 3 * pitch + 10.5).toFixed(1)}" font-size="11" fill="${palette.secondary}">Wed</text>`,
    `<text x="36" y="${(gY + 5 * pitch + 10.5).toFixed(1)}" font-size="11" fill="${palette.secondary}">Fri</text>`,
  ].join('');

  const legendSquares = palette.squares
    .map(
      (c, i) =>
        `<rect x="${112 + i * 17}" y="226" width="13" height="13" rx="2.5" fill="${c}"/>`
    )
    .join('');

  const statPanelX = 950;
  const statCards = [
    {
      label: 'TOTAL CONTRIBUTIONS',
      val: fmtNum(data.totalContributions),
      sub: totalRange,
      y: 68,
      accent: false,
    },
    {
      label: 'CURRENT STREAK',
      val: `${streaks.current.length} ${streaks.current.length === 1 ? 'day' : 'days'}`,
      sub: currentRange,
      y: 142,
      accent: false,
    },
    {
      label: 'LONGEST STREAK',
      val: `${streaks.longest.length} ${streaks.longest.length === 1 ? 'day' : 'days'}`,
      sub: longestRange,
      y: 216,
      accent: true,
    },
  ]
    .map(
      (s, i) => [
        `<g class="st-box-${i}">`,
        `<rect x="${statPanelX}" y="${s.y}" width="290" height="64" rx="10" fill="${palette.squares[0]}" stroke="${s.accent ? palette.squares[3] : palette.border}" stroke-width="${s.accent ? 1.5 : 1.1}"/>`,
        `<text x="${statPanelX + 14}" y="${s.y + 20}" font-size="10.5" font-weight="700" fill="${palette.secondary}">${esc(s.label)}</text>`,
        `<text x="${statPanelX + 14}" y="${s.y + 42}" font-size="18" font-weight="700" fill="${s.accent ? (theme === 'dark' ? palette.squares[4] : palette.squares[3]) : palette.text}">${esc(s.val)}</text>`,
        `<text x="${statPanelX + 276}" y="${s.y + 42}" font-size="10.5" text-anchor="end" fill="${palette.secondary}">${esc(s.sub)}</text>`,
        `</g>`,
      ].join('')
    )
    .join('');

  const statCss = [0, 1, 2]
    .map(
      (i) =>
        `.st-box-${i}{animation:stb-${i} ${CYCLE}s ease-out infinite;}` +
        `@keyframes stb-${i}{0%,${6 + i * 4}%{opacity:0;transform:translateX(8px);}${12 + i * 4}%,88%{opacity:1;transform:translateX(0);}93%,100%{opacity:0;transform:translateX(4px);}}`
    )
    .join('');

  const body = [
    `<rect x="40" y="28" width="10" height="10" rx="2" fill="${palette.squares[3]}"/>`,
    `<text x="60" y="38" font-size="14" font-weight="700" fill="${palette.text}">CONTRIBUTION STREAK</text>`,
    data.isSample ? renderSampleBadge({ x: 1144, y: 21, palette }) : '',
    monthLabels.join(''),
    weekdayLabels,
    calRects.join(''),
    streakOverlay.join(''),
    `<text x="68" y="237" font-size="11.5" fill="${palette.secondary}">Less</text>`,
    legendSquares,
    `<text x="206" y="237" font-size="11.5" fill="${palette.secondary}">More</text>`,
    statCards,
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: popCss + streakCss.join('') + statCss,
    body,
    title: 'Contribution streak',
  });
}

/**
 * Card 7a: Projects Heading Card (1280x64)
 */
export async function renderProjectsHeadingCard({ config, palette }) {
  const width = 1280;
  const height = 64;
  const count = (config.projects || []).length;
  const texts = ['FEATURED PROJECTS', `${count} repositories`];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const squares = [1, 2, 3, 4]
    .map(
      (lvl, i) =>
        `<rect class="pw pw-${i}" x="${40 + i * 16}" y="26" width="12" height="12" rx="2.5" fill="${palette.squares[lvl]}"/>`
    )
    .join('');

  const popCss = buildPopWavesCss({
    prefix: 'pw',
    steps: 4,
    duration: CYCLE,
    buildStartPct: 0,
    buildSpanPct: 10,
    holdEndPct: 88,
    clearEndPct: 94,
    scaleFrom: 0.3,
  });

  const body = [
    squares,
    `<text x="114" y="37" font-size="15" font-weight="700" fill="${palette.text}">FEATURED PROJECTS</text>`,
    `<text x="1240" y="37" font-size="13" text-anchor="end" fill="${palette.secondary}">${count} repositories</text>`,
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: popCss,
    body,
    title: 'Featured projects heading',
  });
}

/**
 * Card 7b: Individual Project Card (half width 630x195)
 */
export async function renderProjectCard({ project, index, palette, theme }) {
  const width = 630;
  const height = 195;
  const descLines = wrapText(project.description, 56, 2);
  const tags = (project.tags || []).slice(0, 3);
  const langColor = getLangColor(project.language, null, theme);

  const texts = [project.name, project.language, ...descLines, ...tags];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const repoIcon = renderIcon('repo', {
    x: 28,
    y: 26,
    size: 20,
    color: theme === 'dark' ? palette.squares[4] : palette.squares[3],
  });
  const arrowIcon = renderIcon('arrowupright', {
    x: 580,
    y: 26,
    size: 18,
    color: palette.secondary,
  });

  const descSvg = descLines
    .map(
      (line, i) =>
        `<text x="28" y="${78 + i * 22}" font-size="13.5" fill="${palette.secondary}">${esc(line)}</text>`
    )
    .join('');

  // Render tags right-aligned from x=602
  let tagCursorX = 602;
  const tagSvgs = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const label = tags[i];
    const pillW = Math.max(48, label.length * 7.6 + 20);
    tagCursorX -= pillW;
    tagSvgs.unshift(
      `<g class="pw pw-${3 + i}">` +
        `<rect x="${tagCursorX}" y="138" width="${pillW}" height="26" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>` +
        `<text x="${tagCursorX + pillW / 2}" y="155" font-size="11.5" font-weight="700" text-anchor="middle" fill="${palette.text}">${esc(label)}</text>` +
        `</g>`
    );
    tagCursorX -= 8;
  }

  const popCss = buildPopWavesCss({
    prefix: 'pw',
    steps: 6,
    duration: CYCLE,
    buildStartPct: index * 2,
    buildSpanPct: 16,
    holdEndPct: 88,
    clearEndPct: 94,
    scaleFrom: 0.5,
  });

  const body = [
    `<g class="pw pw-0">${repoIcon}</g>`,
    `<text class="pw pw-1" x="58" y="42" font-size="18" font-weight="700" fill="${palette.text}">${esc(project.name)}</text>`,
    `<g class="pw pw-2">${arrowIcon}</g>`,
    `<g class="pw pw-2">${descSvg}</g>`,
    `<g class="pw pw-3">`,
    `<rect x="28" y="145" width="12" height="12" rx="3" fill="${langColor}"/>`,
    `<text x="48" y="156" font-size="13" font-weight="700" fill="${palette.text}">${esc(project.language)}</text>`,
    `</g>`,
    tagSvgs.join(''),
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: popCss,
    body,
    title: `Project ${project.name}`,
  });
}

/**
 * Card 8: Link Button Card (296x84)
 */
export async function renderLinkCard({ link, index, palette, theme }) {
  const width = 296;
  const height = 84;
  const handle = link.handle.length > 21 ? `${link.handle.slice(0, 19)}..` : link.handle;
  const texts = [link.name, handle];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const iconColor = theme === 'dark' ? palette.squares[4] : palette.squares[3];
  const iconSvg = renderIcon(link.icon || link.name, {
    x: 28,
    y: 30,
    size: 24,
    color: iconColor,
  });

  const dots = [1, 2, 3, 4]
    .map((lvl, i) => {
      const dx = 258 + (i % 2) * 10;
      const dy = 32 + Math.floor(i / 2) * 10;
      return `<rect class="pw pw-${i}" x="${dx}" y="${dy}" width="7" height="7" rx="1.5" fill="${palette.squares[lvl]}"/>`;
    })
    .join('');

  const popCss = buildPopWavesCss({
    prefix: 'pw',
    steps: 4,
    duration: CYCLE,
    buildStartPct: index * 2.5,
    buildSpanPct: 12,
    holdEndPct: 88,
    clearEndPct: 94,
    scaleFrom: 0.35,
  });

  const body = [
    `<rect x="16" y="18" width="48" height="48" rx="10" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1.1"/>`,
    iconSvg,
    `<text x="78" y="38" font-size="14.5" font-weight="700" fill="${palette.text}">${esc(link.name)}</text>`,
    `<text x="78" y="57" font-size="11.5" fill="${palette.secondary}">${esc(handle)}</text>`,
    dots,
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: popCss,
    body,
    title: `${link.name} link`,
  });
}

/**
 * Card 9: Footer (1280x104, git push origin main -> progress squares -> Everything up-to-date)
 */
export async function renderFooterCard({ palette, theme }) {
  const width = 1280;
  const height = 104;
  const texts = ['$ git push origin main', 'Everything up-to-date'];
  const fontCss = await buildEmbeddedFontCss(texts, [400, 700]);

  const count = 28;
  const startX = 330;
  const y = 44;
  const sq = 16;
  const gap = 4;
  const pitch = sq + gap;

  const barBg = [];
  const barFill = [];
  const barCss = [];

  for (let i = 0; i < count; i++) {
    const x = startX + i * pitch;
    const lvl = 1 + Math.floor((i / (count - 1)) * 3.2);
    const fillColor = palette.squares[Math.min(4, lvl)];
    const t0 = 6 + (i / (count - 1)) * 24; // 6% -> 30%
    const t1 = t0 + 3;

    barBg.push(
      `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${palette.squares[0]}"/>`
    );
    barCss.push(
      `.fb-${i}{transform-box:fill-box;transform-origin:center;animation:fb-k-${i} ${CYCLE}s cubic-bezier(0.22,1,0.36,1) infinite;}` +
        `@keyframes fb-k-${i}{0%,${t0.toFixed(1)}%{opacity:0;transform:scale(0.3);}${t1.toFixed(1)}%,88%{opacity:1;transform:scale(1);}93%,100%{opacity:0;transform:scale(0.3);}}`
    );
    barFill.push(
      `<rect class="fb-${i}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${fillColor}"/>`
    );
  }

  const doneCss =
    `.ft-done{animation:ft-d ${CYCLE}s ease-out infinite;}` +
    `@keyframes ft-d{0%,32%{opacity:0;transform:translateX(8px);}38%,88%{opacity:1;transform:translateX(0);}93%,100%{opacity:0;transform:translateX(4px);}}`;

  const okColor = theme === 'dark' ? palette.squares[4] : palette.squares[3];

  const body = [
    `<text x="42" y="57" font-size="15" font-weight="700" fill="${palette.text}">$ git push origin main</text>`,
    barBg.join(''),
    barFill.join(''),
    `<g class="ft-done">`,
    `<rect x="930" y="44" width="16" height="16" rx="3" fill="${okColor}"/>`,
    `<path d="M934 52l3 3 5-6" fill="none" stroke="${palette.card}" stroke-width="2" stroke-linecap="square"/>`,
    `<text x="956" y="57" font-size="14.5" font-weight="700" fill="${palette.secondary}">Everything up-to-date</text>`,
    `</g>`,
  ].join('');

  return wrapSvg({
    width,
    height,
    palette,
    fontCss,
    styleCss: barCss.join('') + doneCss,
    body,
    title: 'Git push footer',
  });
}
