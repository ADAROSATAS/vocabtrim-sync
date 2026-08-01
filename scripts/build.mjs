import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const sourceRoot = path.join(root, "src");
const outputRoot = path.join(root, "dist");
const inputPath = path.join(sourceRoot, "index.html");

let html = await readFile(inputPath, "utf8");

const stylesheetPattern = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s+data-build-inline>/g;
for (const match of [...html.matchAll(stylesheetPattern)]) {
  const cssPath = path.resolve(sourceRoot, match[1]);
  const css = await readFile(cssPath, "utf8");
  html = html.replace(match[0], `<style>\n${css}\n</style>`);
}

const scriptPattern = /<script\s+src="([^"]+)"\s+data-build-inline><\/script>/g;
for (const match of [...html.matchAll(scriptPattern)]) {
  const scriptPath = path.resolve(sourceRoot, match[1]);
  const javascript = await readFile(scriptPath, "utf8");
  html = html.replace(match[0], `<script>\n${javascript}\n</script>`);
}

await mkdir(outputRoot, { recursive: true });
await writeFile(path.join(outputRoot, "vocabtrim-sync.html"), html, "utf8");
console.log(`Built dist/vocabtrim-sync.html (${Buffer.byteLength(html).toLocaleString()} bytes)`);
