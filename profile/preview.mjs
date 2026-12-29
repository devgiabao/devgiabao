import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const cardsDir = path.join(__dirname, 'cards');

const PORT = Number(process.env.PORT || 4173);

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderColumn(theme, config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = (config.links || []).slice(0, 4);
  const card = (name, width, alt) =>
    `<img src="/cards/${name}-${theme}.svg" alt="${escHtml(alt)}" width="${width}" />`;

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const rowItems = [];
    for (let j = i; j < Math.min(i + 2, projects.length); j++) {
      const p = projects[j];
      rowItems.push(
        `<a href="${escHtml(p.url)}" target="_blank" rel="noreferrer">${card(`project-${j + 1}`, '49%', p.name)}</a>`
      );
    }
    projectRows.push(`<p class="row pair">${rowItems.join('')}</p>`);
  }

  const linkItems = links.map(
    (l, idx) =>
      `<a href="${escHtml(l.url)}" target="_blank" rel="noreferrer">${card(`link-${idx + 1}`, '23%', l.name)}</a>`
  );

  return `
    <section class="readme-col theme-${theme}">
      <div class="col-head">
        <span class="badge">${theme.toUpperCase()} MODE</span>
        <span class="dim">GitHub README width (896px)</span>
      </div>
      <div class="markdown-body">
        <p class="row">${card('header', '100%', 'Header')}</p>
        <p class="row">${card('about', '100%', 'About')}</p>
        <p class="row">${card('stack', '100%', 'Stack')}</p>
        <p class="row pair">
          ${card('stats', '49%', 'Stats')}
          ${card('languages', '49%', 'Languages')}
        </p>
        <p class="row">${card('streak', '100%', 'Streak')}</p>
        <p class="row">${card('projects-heading', '100%', 'Projects heading')}</p>
        ${projectRows.join('\n')}
        <p class="row links">${linkItems.join('')}</p>
        <p class="row">${card('footer', '100%', 'Footer')}</p>
      </div>
    </section>
  `;
}

function buildHtml(config) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(config.username)} — GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #1b1f24;
      color: #e6edf3;
    }
    .toolbar {
      max-width: 1840px;
      margin: 0 auto 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 10px;
      background: #24292f;
      border: 1px solid #30363d;
    }
    .toolbar h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }
    .controls {
      display: flex;
      gap: 8px;
    }
    button {
      cursor: pointer;
      border: 1px solid #444c56;
      background: #2d333b;
      color: #cdd9e5;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
    }
    button.active {
      background: #e1141a;
      border-color: #e1141a;
      color: #ffffff;
    }
    .grid {
      max-width: 1840px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 24px;
    }
    .readme-col {
      width: 100%;
      max-width: 930px;
      border-radius: 12px;
      padding: 16px;
      border: 1px solid #30363d;
    }
    .theme-light {
      background: #ffffff;
      color: #1f2328;
      border-color: #d0d7de;
    }
    .theme-dark {
      background: #0d1117;
      color: #e6edf3;
      border-color: #30363d;
    }
    .col-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      font-size: 12px;
    }
    .badge {
      padding: 3px 8px;
      border-radius: 999px;
      font-weight: 700;
      font-size: 11px;
      background: rgba(225, 20, 26, 0.14);
      color: #e1141a;
    }
    .dim { opacity: 0.7; }
    .markdown-body {
      width: 100%;
      max-width: 896px;
      margin: 0 auto;
    }
    .row {
      margin: 0 0 12px;
      text-align: center;
      line-height: 0;
    }
    .row:last-child { margin-bottom: 0; }
    .pair img, .pair a {
      vertical-align: top;
    }
    .pair a, .links a {
      text-decoration: none;
    }
    .pair > img + img,
    .pair > a + a {
      margin-left: 1.5%;
    }
    .links > a + a {
      margin-left: 2%;
    }
    .hide { display: none; }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>${escHtml(config.fullName || config.username)} (@${escHtml(config.username)}) — Animated SVG README Preview</h1>
    <div class="controls">
      <button id="btn-both" class="active" onclick="setMode('both')">Side by Side</button>
      <button id="btn-light" onclick="setMode('light')">Light Only</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark Only</button>
    </div>
  </div>
  <main class="grid">
    ${renderColumn('light', config)}
    ${renderColumn('dark', config)}
  </main>
  <script>
    function setMode(mode) {
      document.querySelectorAll('.controls button').forEach(b => b.classList.remove('active'));
      document.getElementById('btn-' + mode).classList.add('active');
      document.querySelector('.theme-light').classList.toggle('hide', mode === 'dark');
      document.querySelector('.theme-dark').classList.toggle('hide', mode === 'light');
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
      const html = buildHtml(config);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/cards/') && urlPath.endsWith('.svg')) {
      const fileName = path.basename(urlPath);
      const svg = await fs.readFile(path.join(cardsDir, fileName), 'utf8');
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(svg);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
