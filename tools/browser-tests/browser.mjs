// Launches the browser for the tests. Playwright's own Chromium is used when it has been
// downloaded (npx playwright install chromium); otherwise CHROME_PATH, or the Chrome, Edge
// or Brave already installed on this machine, so `npm test` runs on a fresh clone.
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const INSTALLED = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge', '/snap/bin/chromium'],
  win32: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe']
};

export function executablePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  try { if (existsSync(chromium.executablePath())) return undefined; } catch {}
  return (INSTALLED[process.platform] || []).find(p => existsSync(p));
}

export const launch = (options = {}) => chromium.launch({ executablePath: executablePath(), ...options });
