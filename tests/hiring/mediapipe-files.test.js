// Camera-tracking files (libs/system/mediapipe-files.js): copied into public/mediapipe from what is on
// this machine, downloaded only when allowed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { ensureMediapipeFiles, mediapipeReady } from "../../libs/system/mediapipe-files";

function fakeRoot({ engineModel = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mp-"));
  const wasm = path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
  fs.mkdirSync(wasm, { recursive: true });
  fs.writeFileSync(path.join(wasm, "vision_wasm_internal.wasm"), "w");
  fs.writeFileSync(path.join(wasm, "vision_wasm_internal.js"), "j");
  if (engineModel) {
    fs.mkdirSync(path.join(root, "services", "ai-engine", ".models"), { recursive: true });
    fs.writeFileSync(path.join(root, "services", "ai-engine", ".models", "face_landmarker.task"), Buffer.alloc(1_200_000));
  }
  return root;
}

test("mediapipe files: copied from node_modules and the AI engine's model folder, without the network", async () => {
  const root = fakeRoot({ engineModel: true });
  try {
    assert.equal(mediapipeReady(root), false);
    const result = await ensureMediapipeFiles({ root, download: false, fetchImpl: () => { throw new Error("no network"); } });
    assert.match(result.model, /copied/);
    assert.equal(mediapipeReady(root), true);
    assert.equal((await ensureMediapipeFiles({ root, download: false })).model, "present");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("mediapipe files: no model on this machine is an error at startup, and a download when allowed", async () => {
  const root = fakeRoot();
  try {
    await assert.rejects(ensureMediapipeFiles({ root, download: false }), /npm run sync:mediapipe/);
    const fetchImpl = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1_100_000) });
    assert.match((await ensureMediapipeFiles({ root, fetchImpl })).model, /downloaded/);
    assert.equal(mediapipeReady(root), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
