// Web configuration of the Firebase project shared by Baqueira 3D and Valtho 3D.
// These values identify the project; they are public by design. What protects the
// data are the rules in database.rules.json (copy them into the Firebase console).
// While it is null, the "Amigos" button stays hidden.
export const FIREBASE_CONFIG = null;

// Local test setup (npm run emulators, then open the app with ?emulador).
export const EMULATOR_CONFIG = {
  apiKey: 'demo-key',
  authDomain: 'demo-amigos.firebaseapp.com',
  projectId: 'demo-amigos',
  databaseURL: 'http://localhost:9000/?ns=demo-amigos-default-rtdb',
};

/** The config to use, or null when the friends feature is not set up. */
export function friendsConfig() {
  const wantsEmulator = import.meta.env.DEV && new URLSearchParams(window.location.search).has('emulador');
  if (wantsEmulator) return { ...EMULATOR_CONFIG, emulator: true };
  return FIREBASE_CONFIG;
}
