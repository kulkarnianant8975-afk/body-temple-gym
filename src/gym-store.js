// The gym details the bot uses. Edits from the admin page are saved to
// DATA_DIR/gym.json (kept across rebuilds) and win over config/gym.json.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { loadGym } from './gym.js';

const savedFile = () => path.join(config.dataDir, 'gym.json');

export const gymSource = () => (fs.existsSync(savedFile()) ? savedFile() : config.gymConfigFile);

/** Load the current gym details. The returned object is updated in place by saveGym. */
export const loadCurrentGym = () => loadGym(gymSource());

export function saveGym(gym, next) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = `${savedFile()}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`);
  fs.renameSync(tmp, savedFile());
  // Everyone holding `gym` (the bot, the AI prompt) sees the new details at once.
  for (const k of Object.keys(gym)) delete gym[k];
  Object.assign(gym, next);
  return gym;
}
