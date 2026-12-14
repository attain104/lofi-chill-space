#!/usr/bin/env node
/**
 * UI Design System Regression Guard (SPEC §5 / HANDOFF 收尾 · 防回退)
 *
 * Blocks regression back to legacy patterns:
 *  - bg-black/* or bg-white/* on UI controls (allows modal backdrop `inset-0` / explicit `// keep: mask`)
 *  - `${palette.*` inline template string concatenation (allows lines tagged `// keep: dynamic`)
 *  - `backgroundColor: palette.accent`
 *  - legacy surface/button class names (cs-washi-card, cs-craft-dock, cs-brass-btn) in TSX
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCAN_TARGETS = [path.join(ROOT, 'src', 'components'), path.join(ROOT, 'src', 'App.tsx')];

const RULES = [
  {
    name: 'no-raw-black-white-bg',
    pattern: /\b(?:hover:|active:|focus:)?bg-(?:black|white)\//,
    allow: (line, prevLine) =>
      /\binset-0\b/.test(line) || /keep:\s*(?:dynamic|mask)/.test(line) || /keep:\s*(?:dynamic|mask)/.test(prevLine),
    hint: 'Use semantic tokens (bg-hover, bg-press, bg-ink/*, bg-surface/*) instead of bg-black/* or bg-white/*.',
  },
  {
    name: 'no-palette-template-concat',
    pattern: /\$\{palette\./,
    allow: (line, prevLine) => /keep:\s*dynamic/.test(line) || /keep:\s*dynamic/.test(prevLine),
    hint: 'Use CSS tokens / Tailwind classes instead of `${palette.*` string concatenation.',
  },
  {
    name: 'no-inline-accent-bg',
    pattern: /backgroundColor\s*:\s*[^,\n}]*palette\.accent/,
    allow: (line, prevLine) => /keep:\s*dynamic/.test(line) || /keep:\s*dynamic/.test(prevLine),
    hint: 'Use <Button variant="primary"> or Tailwind bg-accent instead of inline backgroundColor: palette.accent.',
  },
  {
    name: 'no-legacy-cs-aliases',
    pattern: /\bcs-(?:washi-card|craft-dock|brass-btn)\b/,
    allow: () => false,
    hint: 'Use <Surface> / <Button variant="primary"> instead of legacy .cs-washi-card / .cs-craft-dock / .cs-brass-btn.',
  },
];

function collectFiles(target) {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  const out = [];
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.test.tsx')) {
      out.push(full);
    }
  }
  return out;
}

const files = SCAN_TARGETS.flatMap(collectFiles);
const violations = [];

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const prevLine = i > 0 ? lines[i - 1] : '';
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

    for (const rule of RULES) {
      if (rule.pattern.test(line) && !rule.allow(line, prevLine)) {
        violations.push({
          file: path.relative(ROOT, file),
          line: i + 1,
          rule: rule.name,
          text: trimmed,
          hint: rule.hint,
        });
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`\n[lint:ui] Found ${violations.length} UI token regression(s):\n`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line} [${v.rule}]`);
    console.error(`    ${v.text}`);
    console.error(`    -> ${v.hint}\n`);
  }
  process.exit(1);
}

console.log(`[lint:ui] OK — scanned ${files.length} files, 0 UI token regressions.`);
