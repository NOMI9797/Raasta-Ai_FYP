// The web server runs the hiring worker (libs/system/worker-host.js): it starts it now, keeps it alive,
// and wakes it whenever a job is queued. Set HIRING_WORKER_MODE=external to run the worker yourself instead.
// In `npm run dev` it also opens the first screens once (libs/system/dev-warmup.js), so they are compiled by the time you sign in.
import "./libs/load-env";
import { startWorkerHost } from "./libs/system/worker-host";
import { startDevWarmup } from "./libs/system/dev-warmup";
import { keepDatabaseAwake, warmDatabase } from "./libs/db";
import { ensureMediapipeFiles, mediapipeReady } from "./libs/system/mediapipe-files";

// Camera tracking needs public/mediapipe/ (git-ignored). Put it in place now if the files are on this
// machine, so a fresh checkout doesn't run interviews with an empty Behaviour tab.
function ensureCameraTrackingFiles() {
  if (mediapipeReady()) return;
  ensureMediapipeFiles({ download: false })
    .then(({ model }) => console.log(`[camera tracking] files put in public/mediapipe (model ${model})`))
    .catch((error) => console.warn(`[camera tracking] not available: ${error.message}. Interviews will have no Behaviour data until then.`));
}

export function startHiringWorkerHost() {
  startWorkerHost();
  startDevWarmup();
  // Opens database connections now, so the first screens don't each pay for a new one (docs/ai-hiring/21 §8)
  warmDatabase();
  // A cloud database (Neon) sleeps after 5 idle minutes; waking it made the next click wait about 6 s
  keepDatabaseAwake();
  ensureCameraTrackingFiles();
}
