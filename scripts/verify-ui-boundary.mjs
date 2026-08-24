import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const featuresRoot = path.join(root, 'apps', 'web', 'src', 'features');
const uiRoot = path.join(root, 'apps', 'web', 'src', 'components', 'ui');

function filesUnder(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(target) : [target];
  });
}

const featureFiles = filesUnder(featuresRoot).filter((file) => /\.(tsx|ts)$/.test(file));
const forbidden = [
  /<button(?:\s|>)/,
  /<input(?:\s|>)/,
  /<textarea(?:\s|>)/,
  /<select(?:\s|>)/,
  /<dialog(?:\s|>)/,
  /role\s*=\s*["']dialog["']/,
  /aria-modal\s*=/,
  /\btrapFocus\b/,
  /focus-trap/,
  /\bonKeyDown(?:Capture)?\s*=/,
  /(?:document|window)\.addEventListener\s*\(\s*["']keydown["']/,
  /(?:document|window)\.onkeydown\s*=/,
  /\.showModal\s*\(/,
];
const violations = [];
for (const file of featureFiles) {
  const source = fs.readFileSync(file, 'utf8');
  for (const pattern of forbidden) {
    if (pattern.test(source)) violations.push(`${path.relative(root, file)} matches ${pattern}`);
  }
}
if (violations.length) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`✓ UI boundary: ${featureFiles.length} feature files contain no native business controls`);
}

for (const [file, marker] of [
  ['button.tsx', 'data-slot="button"'],
  ['input.tsx', 'data-slot="input"'],
  ['textarea.tsx', 'data-slot="textarea"'],
  ['select.tsx', 'data-slot="select-trigger"'],
  ['checkbox.tsx', 'data-slot="checkbox"'],
  ['badge.tsx', 'data-slot="badge"'],
  ['skeleton.tsx', 'data-slot="skeleton"'],
]) {
  const target = path.join(uiRoot, file);
  const source = fs.readFileSync(target, 'utf8');
  if (!source.includes(marker)) {
    console.error(`${path.relative(root, target)} is missing ${marker}`);
    process.exitCode = 1;
  }
}
if (!process.exitCode) console.log('✓ UI boundary: project primitives expose stable data-slot markers');
