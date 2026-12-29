import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { photoTo40x40Grid } from './lib/photo.mjs';
import { buildSampleData } from './lib/sample-data.mjs';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard,
} from './lib/cards.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const dataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');
const readmePath = path.join(rootDir, 'README.md');

function pictureBlock({ name, alt, width }) {
  return [
    `<picture>`,
    `<source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />`,
    `<source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />`,
    `<img alt="${alt}" src="profile/cards/${name}-light.svg" width="${width}" />`,
    `</picture>`,
  ].join('');
}

function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildReadme(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  const lines = [
    `<p align="center">${pictureBlock({
      name: 'header',
      alt: `${escapeHtmlAttr(config.fullName || config.username)} profile header`,
      width: '100%',
    })}</p>`,
    '',
    `<p align="center">${pictureBlock({
      name: 'about',
      alt: 'About me git log graph',
      width: '100%',
    })}</p>`,
    '',
    `<p align="center">${pictureBlock({
      name: 'stack',
      alt: 'Tech stack tools',
      width: '100%',
    })}</p>`,
    '',
    `<p align="center">`,
    `  ${pictureBlock({ name: 'stats', alt: 'GitHub statistics', width: '49%' })}`,
    `  ${pictureBlock({ name: 'languages', alt: 'Top programming languages', width: '49%' })}`,
    `</p>`,
    '',
    `<p align="center">${pictureBlock({
      name: 'streak',
      alt: 'GitHub contribution streak',
      width: '100%',
    })}</p>`,
    '',
    `<p align="center">${pictureBlock({
      name: 'projects-heading',
      alt: 'Featured projects heading',
      width: '100%',
    })}</p>`,
    '',
  ];

  for (let i = 0; i < projects.length; i += 2) {
    lines.push(`<p align="center">`);
    for (let j = i; j < Math.min(i + 2, projects.length); j++) {
      const p = projects[j];
      const pic = pictureBlock({
        name: `project-${j + 1}`,
        alt: `${escapeHtmlAttr(p.name)} repository card`,
        width: '49%',
      });
      lines.push(`  <a href="${escapeHtmlAttr(p.url)}">${pic}</a>`);
    }
    lines.push(`</p>`, '');
  }

  lines.push(`<p align="center">`);
  links.forEach((link, idx) => {
    const pic = pictureBlock({
      name: `link-${idx + 1}`,
      alt: `${escapeHtmlAttr(link.name)} link`,
      width: '23%',
    });
    lines.push(`  <a href="${escapeHtmlAttr(link.url)}">${pic}</a>`);
  });
  lines.push(`</p>`, '');

  lines.push(
    `<p align="center">${pictureBlock({
      name: 'footer',
      alt: 'git push origin main footer',
      width: '100%',
    })}</p>`,
    ''
  );

  return lines.join('\n');
}

async function main() {
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

  let data;
  try {
    const raw = await fs.readFile(dataPath, 'utf8');
    data = JSON.parse(raw);
  } catch {
    console.log('No profile/data/github.json found; rendering with sample data.');
    data = buildSampleData(config.username);
  }

  const photoPath = path.resolve(rootDir, config.photo || 'IMG_7262 4x6.jpg');
  const portraitGrid = await photoTo40x40Grid(photoPath, config.photoCrop || null);

  await fs.mkdir(cardsDir, { recursive: true });

  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);

  let renderedCount = 0;
  for (const theme of ['light', 'dark']) {
    const palette = config.colors[theme];
    const tasks = [
      ['header', () => renderHeaderCard({ config, portraitGrid, palette, theme })],
      ['about', () => renderAboutCard({ config, palette, theme })],
      ['stack', () => renderStackCard({ config, palette, theme })],
      ['stats', () => renderStatsCard({ data, palette, theme })],
      ['languages', () => renderLanguagesCard({ data, palette, theme })],
      ['streak', () => renderStreakCard({ data, palette, theme })],
      ['projects-heading', () => renderProjectsHeadingCard({ config, palette })],
      ...projects.map((project, index) => [
        `project-${index + 1}`,
        () => renderProjectCard({ project, index, palette, theme }),
      ]),
      ...links.map((link, index) => [
        `link-${index + 1}`,
        () => renderLinkCard({ link, index, palette, theme }),
      ]),
      ['footer', () => renderFooterCard({ palette, theme })],
    ];

    const results = await Promise.all(
      tasks.map(async ([name, fn]) => ({ name, svg: await fn() }))
    );

    for (const { name, svg } of results) {
      const outFile = path.join(cardsDir, `${name}-${theme}.svg`);
      await fs.writeFile(outFile, svg, 'utf8');
      renderedCount++;
    }
  }

  const readme = buildReadme(config);
  await fs.writeFile(readmePath, readme, 'utf8');

  console.log(`Rendered ${renderedCount} SVG cards into profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
