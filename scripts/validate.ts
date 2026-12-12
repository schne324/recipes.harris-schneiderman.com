/**
 * npm run validate: checks every recipe file against the schema and cross-file rules.
 * Exits 1 with readable, grouped errors if anything is wrong.
 */
import { validateAll } from '../src/lib/recipe-files';

const red = (s: string) => (process.stdout.isTTY ? `\x1b[31m${s}\x1b[0m` : s);
const green = (s: string) => (process.stdout.isTTY ? `\x1b[32m${s}\x1b[0m` : s);
const dim = (s: string) => (process.stdout.isTTY ? `\x1b[2m${s}\x1b[0m` : s);

const { count, problems } = validateAll();

if (!problems.length) {
  console.log(green(`✔ ${count} recipe${count === 1 ? '' : 's'} valid`));
  process.exit(0);
}

const byFile = Map.groupBy(problems, (p) => p.file);
for (const [file, list] of byFile) {
  console.error(red(`✖ ${file}`));
  for (const p of list) console.error(`  ${p.path}: ${p.message}`);
  console.error('');
}
console.error(red(`${problems.length} problem${problems.length === 1 ? '' : 's'} in ${byFile.size} file${byFile.size === 1 ? '' : 's'}.`));
console.error(dim('Field reference: ADDING-RECIPES.md'));
process.exit(1);
