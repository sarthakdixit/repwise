// Builds the hostable copies of the privacy policy (docs/privacy-policy.md and docs/privacy-policy.html)
// from the single source of truth in src/lib/privacy.ts. Run with: npm run privacy
// Needs Node 22.18 or newer (it reads the TypeScript file directly).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const policy = await import(pathToFileURL(join(root, 'src', 'lib', 'privacy.ts')).href);
const { POLICY_TITLE, POLICY_UPDATED, POLICY_SECTIONS, DEVELOPER_NAME, CONTACT_EMAIL } = policy;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const isBullet = (line) => line.startsWith('• ');

// Markdown
const md = [`# ${POLICY_TITLE}`, '', `_Updated ${POLICY_UPDATED}_`, ''];
for (const section of POLICY_SECTIONS) {
  md.push(`## ${section.title}`, '');
  let inList = false;
  for (const line of section.body) {
    if (isBullet(line)) {
      md.push(`- ${line.slice(2)}`);
      inList = true;
    } else {
      if (inList) md.push('');
      md.push(line, '');
      inList = false;
    }
  }
  if (inList) md.push('');
}

// HTML (a single self-contained page, easy to host anywhere)
const html = [
  '<!doctype html>',
  '<html lang="en">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  `<title>${esc(POLICY_TITLE)}</title>`,
  '<style>body{font:16px/1.6 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#1a1c21}h1{font-size:1.8rem}h2{font-size:1.15rem;margin-top:2rem}li{margin:.25rem 0}.u{color:#666;font-size:.9rem}</style>',
  '</head>',
  '<body>',
  `<h1>${esc(POLICY_TITLE)}</h1>`,
  `<p class="u">Updated ${esc(POLICY_UPDATED)}</p>`,
];
for (const section of POLICY_SECTIONS) {
  html.push(`<h2>${esc(section.title)}</h2>`);
  let open = false;
  for (const line of section.body) {
    if (isBullet(line)) {
      if (!open) html.push('<ul>');
      open = true;
      html.push(`<li>${esc(line.slice(2))}</li>`);
    } else {
      if (open) html.push('</ul>');
      open = false;
      html.push(`<p>${esc(line)}</p>`);
    }
  }
  if (open) html.push('</ul>');
}
html.push('</body>', '</html>', '');

mkdirSync(join(root, 'docs'), { recursive: true });
writeFileSync(join(root, 'docs', 'privacy-policy.md'), md.join('\n'));
writeFileSync(join(root, 'docs', 'privacy-policy.html'), html.join('\n'));
console.log('Wrote docs/privacy-policy.md and docs/privacy-policy.html');

const placeholders = [DEVELOPER_NAME, CONTACT_EMAIL].filter((v) => v.startsWith('['));
if (placeholders.length) {
  console.warn(
    `\nWarning: fill in ${placeholders.join(' and ')} in src/lib/privacy.ts, then run this again, before you publish.`,
  );
}
