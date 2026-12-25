// Imported first: everything that asks for `userData` must already get the folder of THIS app. Electron would take the name from package.json,
// which is Show's, and the two would share one profile and one single-instance lock.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';

export const APP_NAME = 'ArtLux Interactive';
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.urbandronedesign.artlux.interactive');
// Given on the command line, by a test or a second bench: Chromium has already taken it.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const dir = join(app.getPath('appData'), APP_NAME);
  mkdirSync(dir, { recursive: true });
  app.setPath('userData', dir);
}
