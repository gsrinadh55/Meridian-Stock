import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const require = createRequire(import.meta.url);
let cachedAuth = null;

function loadFirebaseAppletConfig() {
  try {
    return require('../../firebase-applet-config.json');
  } catch {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(raw);
  }
}

function getFirebaseAdminAuth() {
  if (cachedAuth) return cachedAuth;
  const config = loadFirebaseAppletConfig();
  if (!config.projectId || config.projectId === 'remixed-project-id') {
    throw new Error('Firebase project configuration is missing or not provisioned.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId: config.projectId });
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export { getFirebaseAdminAuth, loadFirebaseAppletConfig };
