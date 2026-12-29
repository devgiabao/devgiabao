import * as simpleIcons from 'simple-icons';

/**
 * Simple 24x24 line/path icons for brands not in simple-icons or UI glyphs.
 */
const CUSTOM_ICONS = {
  linkedin: {
    type: 'line',
    elements: [
      '<rect x="3" y="3" width="18" height="18" rx="3"/>',
      '<path d="M8 11v5"/>',
      '<path d="M8 8v.01"/>',
      '<path d="M12 16v-5"/>',
      '<path d="M12 13a2.5 2.5 0 0 1 5 0v3"/>',
    ].join(''),
  },
  mail: {
    type: 'line',
    elements: [
      '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/>',
      '<path d="M3.5 6.5 12 13l8.5-6.5"/>',
    ].join(''),
  },
  email: {
    type: 'line',
    elements: [
      '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/>',
      '<path d="M3.5 6.5 12 13l8.5-6.5"/>',
    ].join(''),
  },
  repo: {
    type: 'line',
    elements: [
      '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/>',
      '<path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>',
      '<path d="M8 7h8"/>',
    ].join(''),
  },
  pin: {
    type: 'line',
    elements: [
      '<path d="M12 21s-6-5.2-6-10.5a6 6 0 1 1 12 0C18 15.8 12 21 12 21Z"/>',
      '<rect x="10" y="8.5" width="4" height="4" rx="1"/>',
    ].join(''),
  },
  arrowupright: {
    type: 'line',
    elements: [
      '<path d="M7 17 17 7"/>',
      '<path d="M8 7h9v9"/>',
    ].join(''),
  },
  code: {
    type: 'line',
    elements: [
      '<path d="m8 8-4 4 4 4"/>',
      '<path d="m16 8 4 4-4 4"/>',
      '<path d="m13.5 6-3 12"/>',
    ].join(''),
  },
};

function normalizeSlug(slug) {
  return String(slug || '')
    .toLowerCase()
    .replace(/\+/g, 'plus')
    .replace(/\./g, 'dot')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Render an icon inside a nested <svg> at (x, y) with given size and color.
 * Uses simple-icons when available and falls back to crisp 24x24 line icons.
 */
export function renderIcon(slug, { x, y, size, color }) {
  const norm = normalizeSlug(slug);
  const exportName = norm ? `si${norm[0].toUpperCase()}${norm.slice(1)}` : '';
  const si = exportName && simpleIcons[exportName];

  if (si && si.path) {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}"><path d="${si.path}"/></svg>`;
  }

  const custom = CUSTOM_ICONS[norm] || CUSTOM_ICONS.code;
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">${custom.elements}</svg>`;
}
