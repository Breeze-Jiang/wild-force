import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const [sourcePath, outputDir] = process.argv.slice(2);

if (!sourcePath || !outputDir) {
  throw new Error("Usage: node extract-reference-assets.mjs <source> <output-dir>");
}

const source = await readFile(sourcePath, "utf8");
await mkdir(outputDir, { recursive: true });

const assets = [
  ["wT", "wolf-desktop.png"],
  ["qT", "wolf-depth-desktop.png"],
  ["ST", "wolf-mobile.jpg"],
  ["BT", "wolf-depth-mobile.jpg"],
];

const written = [];

for (const [symbol, fileName] of assets) {
  const marker = `${symbol}="data:image/`;
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) {
    throw new Error(`Embedded asset ${symbol} was not found`);
  }

  const dataStart = markerIndex + symbol.length + 2;
  const dataEnd = source.indexOf('"', dataStart);
  if (dataEnd < 0) {
    throw new Error(`Embedded asset ${symbol} is unterminated`);
  }

  const dataUrl = source.slice(dataStart, dataEnd);
  const match = /^data:image\/(png|jpeg);base64,(.+)$/s.exec(dataUrl);
  if (!match) {
    throw new Error(`Embedded asset ${symbol} has an unsupported data URL`);
  }

  const destination = path.join(outputDir, fileName);
  const bytes = Buffer.from(match[2], "base64");
  await writeFile(destination, bytes);
  written.push({ symbol, fileName, bytes: bytes.length });
}

console.log(JSON.stringify({ written }, null, 2));
