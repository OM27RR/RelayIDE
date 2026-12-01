import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');
const srcDir = path.join(serverRoot, 'src');
const distDir = path.join(serverRoot, 'dist');

async function collectTsFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectTsFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      files.push(full);
    }
  }
  return files;
}

await fs.rm(distDir, { recursive: true, force: true });
const tsFiles = await collectTsFiles(srcDir);

for (const file of tsFiles) {
  const source = await fs.readFile(file, 'utf8');
  const result = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      esModuleInterop: true,
      resolveJsonModule: true,
      verbatimModuleSyntax: false,
    },
  });

  const rel = path.relative(srcDir, file).replace(/\.ts$/, '.js');
  const outPath = path.join(distDir, rel);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, result.outputText, 'utf8');
}

console.log(`Built ${tsFiles.length} server files to dist/ (rss=${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB)`);
