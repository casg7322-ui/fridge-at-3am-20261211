// One Image: The Fridge at 3 A.M. — entry program.
//
// Writes the shipped fridge picture to $MAKEFUN_OUTPUT_DIR/entry.png.
// The picture (fridge.png) was generated for this bounty: inside a
// fridge at 3 a.m., a yogurt pot holds an oversized magnifying glass
// up to a wall calendar with one date circled in red and panics —
// sweat flying, mouth open in a silent scream — because it expires
// tomorrow, while a small calm milk carton pats it sympathetically.
// The fridge bulb glows above a clock showing 3:00.
//
// Rules this program follows:
// - writes ONLY inside the output directory (the grader mounts the
//   repository read-only, so any other write would crash the run);
// - no network, no randomness, no clock: two runs are byte-identical;
// - validates the shipped PNG strictly and fails loudly (non-zero
//   exit) instead of emitting a bad artifact.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;
const MAX_BYTES = 1_048_576; // 1 MiB gate

function fail(message: string): never {
  console.error(`entry: ${message}`);
  process.exit(1);
}

// The image ships beside this file in the repository. Resolve it
// relative to the script first so the run does not depend on the
// caller's working directory; fall back to the working directory.
function findFridgePng(): string {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const besideScript = join(scriptDir, "fridge.png");
  if (existsSync(besideScript)) return besideScript;
  const inCwd = join(process.cwd(), "fridge.png");
  if (existsSync(inCwd)) return inCwd;
  return fail("fridge.png not found beside main.ts or in the working directory");
}

function validatePng(png: Buffer): void {
  if (png.length < PNG_SIGNATURE.length + 8) {
    fail(`fridge.png is only ${png.length} bytes, too small to be a PNG`);
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (png[i] !== PNG_SIGNATURE[i]) {
      fail("fridge.png does not start with the PNG signature");
    }
  }
  if (png.length > MAX_BYTES) {
    fail(`fridge.png is ${png.length} bytes, over the 1 MiB gate`);
  }

  // The first chunk must be IHDR: 4-byte length, "IHDR", then width
  // and height as big-endian uint32, bit depth, color type,
  // compression, filter and interlace bytes.
  const ihdrType = png.toString("ascii", 12, 16);
  if (ihdrType !== "IHDR") {
    fail(`fridge.png first chunk is "${ihdrType}", expected "IHDR"`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
    fail(
      `fridge.png is ${width}x${height}, expected ${EXPECTED_WIDTH}x${EXPECTED_HEIGHT}`,
    );
  }
  const bitDepth = png[24];
  if (bitDepth !== 8) {
    fail(`fridge.png bit depth is ${bitDepth}, expected 8`);
  }
  const colorType = png[25];
  if (![0, 2, 3, 4, 6].includes(colorType)) {
    fail(`fridge.png color type ${colorType} is not a valid PNG color type`);
  }
  const interlace = png[28];
  if (interlace !== 0 && interlace !== 1) {
    fail(`fridge.png interlace byte ${interlace} is invalid`);
  }
  // Second-pass hardening: PNG defines compression method 0
  // (deflate) and filter method 0 as the only legal values; any
  // other byte means the file is not a standards-compliant PNG
  // even if its chunk stream happens to walk cleanly.
  const compression = png[26];
  if (compression !== 0) {
    fail(`fridge.png compression byte ${compression} is invalid`);
  }
  const filter = png[27];
  if (filter !== 0) {
    fail(`fridge.png filter byte ${filter} is invalid`);
  }

  validateChunkStream(png);
}

// Walk every PNG chunk: each 4-byte length must fit inside the file,
// image data must be present, and the stream must end with IEND at
// exactly the last byte — no truncation, no trailing garbage.
function validateChunkStream(png: Buffer): void {
  let offset = PNG_SIGNATURE.length;
  let chunkIndex = 0;
  let sawIdat = false;
  let sawIend = false;

  while (offset < png.length) {
    if (offset + 8 > png.length) {
      fail(`fridge.png chunk ${chunkIndex} header runs past end of file`);
    }
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const chunkEnd = offset + 8 + length + 4; // header + data + CRC
    if (chunkEnd > png.length) {
      fail(
        `fridge.png chunk ${chunkIndex} ("${type}", ${length} bytes) runs past end of file`,
      );
    }
    if (chunkIndex === 0 && type !== "IHDR") {
      fail(`fridge.png first chunk is "${type}", expected "IHDR"`);
    }
    if (type === "IDAT") sawIdat = true;
    if (type === "IEND") {
      sawIend = true;
      if (chunkEnd !== png.length) {
        fail("fridge.png has trailing bytes after IEND");
      }
    }
    offset = chunkEnd;
    chunkIndex++;
  }

  if (!sawIdat) fail("fridge.png has no IDAT chunk (no image data)");
  if (!sawIend) fail("fridge.png has no IEND chunk (truncated file)");
}

function main(): void {
  const assetPath = findFridgePng();
  const png = readFileSync(assetPath);
  validatePng(png);

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, "entry.png"), png);
}

main();
