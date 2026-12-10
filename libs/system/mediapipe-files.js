// The camera-tracking files the interview room loads from the app itself (public/mediapipe/):
//   wasm/                  the MediaPipe WebAssembly runtime, copied from node_modules/@mediapipe/tasks-vision
//   face_landmarker.task   the face model (about 4 MB), copied from the AI engine's model folder, or
//                          downloaded once from Google's model storage when allowed
// Both are git-ignored, so a fresh checkout has neither: without them the candidate's browser can't
// start tracking and the Behaviour tab stays empty. `npm run sync:mediapipe` puts them in place; the
// web server also does it at startup when it can without the network (instrumentation-node.js).
// Relative imports only (runs from scripts and the server start hook).
import fs from "fs";
import path from "path";

export const MODEL_NAME = "face_landmarker.task";
export const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const MIN_MODEL_BYTES = 1_000_000;

export function mediapipePaths(root = process.cwd()) {
  const target = path.join(root, "public", "mediapipe");
  return {
    target,
    wasmSource: path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm"),
    wasmTarget: path.join(target, "wasm"),
    model: path.join(target, MODEL_NAME),
    engineModel: path.join(root, "services", "ai-engine", ".models", MODEL_NAME),
  };
}

const bigEnough = (file) => fs.existsSync(file) && fs.statSync(file).size > MIN_MODEL_BYTES;

/** Are both the runtime and the model where the interview room loads them from? */
export function mediapipeReady(root = process.cwd()) {
  const p = mediapipePaths(root);
  return bigEnough(p.model) && fs.existsSync(p.wasmTarget) && fs.readdirSync(p.wasmTarget).some((f) => f.endsWith(".wasm"));
}

/**
 * Put the runtime and the model in place. Returns { runtime, model } describing what happened
 * ("copied", "present", "downloaded"). Throws when something can't be done; with download: false a
 * model that isn't on this machine is an error instead of a download.
 */
export async function ensureMediapipeFiles({ root = process.cwd(), download = true, fetchImpl = fetch } = {}) {
  const p = mediapipePaths(root);
  if (!fs.existsSync(p.wasmSource)) throw new Error("@mediapipe/tasks-vision is not installed. Run: npm install");
  fs.mkdirSync(p.wasmTarget, { recursive: true });
  for (const file of fs.readdirSync(p.wasmSource)) fs.copyFileSync(path.join(p.wasmSource, file), path.join(p.wasmTarget, file));
  const result = { runtime: `copied ${fs.readdirSync(p.wasmTarget).length} files`, model: "present" };

  if (bigEnough(p.model)) return result;
  if (bigEnough(p.engineModel)) {
    fs.copyFileSync(p.engineModel, p.model);
    return { ...result, model: "copied from services/ai-engine/.models" };
  }
  if (!download) throw new Error("the face model is not on this machine yet. Run: npm run sync:mediapipe");
  const res = await fetchImpl(MODEL_URL);
  if (!res.ok) throw new Error(`model download failed: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length < MIN_MODEL_BYTES) throw new Error("model download looks incomplete");
  fs.writeFileSync(p.model, bytes);
  return { ...result, model: `downloaded (${(bytes.length / 1e6).toFixed(1)} MB)` };
}
