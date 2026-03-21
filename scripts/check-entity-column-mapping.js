#!/usr/bin/env node

/**
 * Guardrail: detect risky TypeORM entity mappings where a camelCase property
 * uses @Column(...) without explicit { name: 'snake_case' } mapping.
 *
 * Usage:
 *   node scripts/check-entity-column-mapping.js
 *   node scripts/check-entity-column-mapping.js --strict
 */

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const STRICT = process.argv.includes('--strict');

function walk(dir, acc = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, acc);
      continue;
    }
    if (entry.isFile() && fullPath.endsWith('.entity.ts')) {
      acc.push(fullPath);
    }
  }
  return acc;
}

function isCamelCase(name) {
  return /[A-Z]/.test(name);
}

function analyzeFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const issues = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes('@Column(')) continue;

    // Collect full decorator block (handles multiline)
    let decoratorText = line;
    let balance =
      (line.match(/\(/g) || []).length - (line.match(/\)/g) || []).length;
    let j = i;
    while (balance > 0 && j + 1 < lines.length) {
      j += 1;
      decoratorText += '\n' + lines[j];
      balance += (lines[j].match(/\(/g) || []).length;
      balance -= (lines[j].match(/\)/g) || []).length;
    }

    // Find next property line (skip blank lines and decorators)
    let k = j + 1;
    while (k < lines.length) {
      const next = lines[k].trim();
      if (!next || next.startsWith('@')) {
        k += 1;
        continue;
      }
      break;
    }

    if (k >= lines.length) {
      i = j;
      continue;
    }

    const propLine = lines[k].trim();
    const propMatch = propLine.match(/^([A-Za-z_][A-Za-z0-9_]*)[!?]?\s*:/);
    if (!propMatch) {
      i = j;
      continue;
    }

    const propName = propMatch[1];
    const hasExplicitName = /\bname\s*:/.test(decoratorText);

    if (isCamelCase(propName) && !hasExplicitName) {
      issues.push({
        filePath,
        line: i + 1,
        property: propName,
        message: `@Column sans { name: ... } sur propriété camelCase '${propName}' (risque de mismatch SQL).`,
      });
    }

    i = j;
  }

  return issues;
}

function main() {
  if (!fs.existsSync(SRC_DIR)) {
    console.error(
      '❌ Dossier src introuvable. Lance le script depuis la racine du backend.',
    );
    process.exit(1);
  }

  const files = walk(SRC_DIR);
  const allIssues = files.flatMap(analyzeFile);

  if (!allIssues.length) {
    console.log(
      '✅ Aucun risque détecté: toutes les propriétés @Column camelCase sont mappées explicitement.',
    );
    process.exit(0);
  }

  console.log(`⚠️ ${allIssues.length} risque(s) détecté(s) dans les entités:`);
  for (const issue of allIssues) {
    const relative = path.relative(ROOT, issue.filePath).replace(/\\/g, '/');
    console.log(`- ${relative}:${issue.line} -> ${issue.message}`);
  }

  if (STRICT) {
    console.error(
      '\n❌ Mode strict actif: échec pour éviter une régression DB/ORM.',
    );
    process.exit(1);
  }

  console.log(
    "\nℹ️ Mode info: pas d'échec. Relance avec --strict pour bloquer en CI.",
  );
  process.exit(0);
}

main();
