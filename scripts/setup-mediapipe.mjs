import fs from "node:fs/promises";
import path from "node:path";

const PROJECT_ROOT = process.cwd();
const SRC_WASM_DIR = path.join(
  PROJECT_ROOT,
  "node_modules",
  "@mediapipe",
  "tasks-vision",
  "wasm"
);
const DEST_MEDIAPIPE_DIR = path.join(PROJECT_ROOT, "public", "mediapipe");
const DEST_WASM_DIR = path.join(DEST_MEDIAPIPE_DIR, "wasm");
const MODEL_PATH = path.join(DEST_MEDIAPIPE_DIR, "pose_landmarker_lite.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const MIN_MODEL_BYTES = 1_000_000;

async function copyWasmFiles() {
  try {
    const entries = await fs.readdir(SRC_WASM_DIR, { withFileTypes: true });
    await fs.mkdir(DEST_WASM_DIR, { recursive: true });
    let copied = 0;

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const src = path.join(SRC_WASM_DIR, entry.name);
      const dest = path.join(DEST_WASM_DIR, entry.name);
      await fs.copyFile(src, dest);
      copied += 1;
    }
    console.log(`[setup-mediapipe] Copied ${copied} WASM files to public/mediapipe/wasm`);
  } catch (err) {
    console.warn(
      "[setup-mediapipe] Warning: could not copy WASM files:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

async function ensurePoseModel() {
  try {
    const stat = await fs.stat(MODEL_PATH);
    if (stat.size >= MIN_MODEL_BYTES) {
      return;
    }
  } catch {
    // File does not exist yet
  }

  try {
    await fs.mkdir(DEST_MEDIAPIPE_DIR, { recursive: true });
    console.log("[setup-mediapipe] Downloading pose_landmarker_lite.task...");
    const res = await fetch(MODEL_URL);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < MIN_MODEL_BYTES) {
      throw new Error(`Downloaded model too small (${buf.byteLength} bytes)`);
    }
    await fs.writeFile(MODEL_PATH, buf);
    console.log(
      `[setup-mediapipe] Saved pose_landmarker_lite.task (${(buf.byteLength / 1024 / 1024).toFixed(2)} MB)`
    );
  } catch (err) {
    console.warn(
      "[setup-mediapipe] Warning: could not download pose model (will fall back to CDN at runtime):",
      err instanceof Error ? err.message : String(err)
    );
  }
}

await copyWasmFiles();
await ensurePoseModel();
