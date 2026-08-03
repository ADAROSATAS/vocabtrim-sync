import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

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
const outputFiles = ["index.html", "vocabtrim-sync.html"];
for (const filename of outputFiles) {
  await writeFile(path.join(outputRoot, filename), html, "utf8");
}
const digest = createHash("sha256").update(html).digest("hex");
await writeFile(
  path.join(root, "CHECKSUMS.txt"),
  outputFiles.map((filename) => `${digest}  dist/${filename}`).join("\n") + "\n",
  "utf8"
);
console.log(`Built ${outputFiles.map((name) => `dist/${name}`).join(" and ")} (${Buffer.byteLength(html).toLocaleString()} bytes each)`);
