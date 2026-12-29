/**
 * Escape XML/SVG text and attribute values.
 */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format integer with commas (e.g. 1234 -> 1,234).
 */
export function fmtNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}

/**
 * Wrap a sentence into <= maxLines lines based on approximate character width.
 */
export function wrapText(text, maxCharsPerLine, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    // Append any remaining words if this is the final line, truncating cleanly if needed
    const usedCount = lines.join(' ').split(/\s+/).filter(Boolean).length + current.split(/\s+/).filter(Boolean).length;
    const rest = words.slice(usedCount);
    let finalLine = rest.length ? `${current} ${rest.join(' ')}` : current;
    if (finalLine.length > maxCharsPerLine) {
      finalLine = finalLine.slice(0, maxCharsPerLine - 1).trimEnd() + '…';
    }
    lines.push(finalLine);
  }
  return lines;
}

/**
 * Generate staggered pop-in wave keyframes for a looping 12s cycle.
 * Resting CSS state is opacity:1, transform:none so prefers-reduced-motion
 * and static viewers always render the finished card.
 */
export function buildPopWavesCss({
  prefix = 'pw',
  steps = 20,
  duration = 12,
  buildStartPct = 0,
  buildSpanPct = 24,
  holdEndPct = 88,
  clearEndPct = 94,
  scaleFrom = 0.35,
}) {
  const rules = [
    `.${prefix}{transform-box:fill-box;transform-origin:center;}`,
  ];

  for (let i = 0; i < steps; i++) {
    const t0 = buildStartPct + (i / Math.max(1, steps - 1)) * buildSpanPct;
    const t1 = Math.min(holdEndPct - 1, t0 + 4.5);
    const t0Str = t0.toFixed(2);
    const t1Str = t1.toFixed(2);
    rules.push(
      `.${prefix}-${i}{animation:${prefix}-k-${i} ${duration}s cubic-bezier(0.22,1,0.36,1) infinite;}`
    );
    const preZero = t0 > 0.05 ? `0%,${t0Str}%{opacity:0;transform:scale(${scaleFrom});}` : `0%{opacity:0;transform:scale(${scaleFrom});}`;
    rules.push(
      `@keyframes ${prefix}-k-${i}{${preZero}${t1Str}%,${holdEndPct}%{opacity:1;transform:scale(1);}${clearEndPct}%,100%{opacity:0;transform:scale(${scaleFrom});}}`
    );
  }

  return rules.join('');
}

/**
 * Generate reduced-motion CSS override for every card.
 */
export const REDUCED_MOTION_CSS =
  `@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;opacity:1!important;transform:none!important;stroke-dashoffset:0!important;}}`;

/**
 * Wrap SVG inner content with root <svg>, embedded fonts, card frame, and styles.
 */
export function wrapSvg({ width, height, palette, fontCss, styleCss, body, title }) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">`,
    `<title>${esc(title)}</title>`,
    `<style>${fontCss}text{font-family:'JetBrains Mono',monospace;}${styleCss}${REDUCED_MOTION_CSS}</style>`,
    `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="${palette.card}" stroke="${palette.border}" stroke-width="2"/>`,
    body,
    `</svg>`,
  ].join('');
}

/**
 * Render a small "Sample data" pill badge in the top-right corner when data.isSample is true.
 */
export function renderSampleBadge({ x, y, palette }) {
  return [
    `<g transform="translate(${x},${y})">`,
    `<rect x="0" y="0" width="96" height="22" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}" stroke-width="1"/>`,
    `<rect x="8" y="8" width="6" height="6" rx="1.5" fill="${palette.squares[3]}"/>`,
    `<text x="19" y="15" font-size="10.5" font-weight="600" fill="${palette.secondary}">Sample data</text>`,
    `</g>`,
  ].join('');
}
