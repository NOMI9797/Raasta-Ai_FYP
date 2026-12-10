#!/usr/bin/env node
// Puts the face-tracking runtime and model where the interview room loads them from (public/mediapipe/).
// See libs/system/mediapipe-files.js. Serving them from the app means the candidate's browser never
// contacts a third party. Both are git-ignored. The web server also does this at startup when the model
// is already on this machine; this script can download it (about 4 MB) when it isn't.
//
// Usage: npm run sync:mediapipe
import { ensureMediapipeFiles } from "../libs/system/mediapipe-files";

ensureMediapipeFiles()
  .then(({ runtime, model }) => {
    console.log(`runtime: ${runtime} to public/mediapipe/wasm`);
    console.log(`model: ${model}`);
  })
  .catch((error) => {
    console.error(`sync:mediapipe failed: ${error.message}`);
    process.exit(1);
  });
