// Web configuration of the Firebase project "mapas-esqui-3d" (Spark plan, free).
// These values identify the project; they are public by design. What protects the
// data are the rules in database.rules.json (published in the Firebase console).
// Set it to null to hide the "Amigos" button.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAG5w2NieVyy8sBThAWRrgQGotuaJXxQQw',
  authDomain: 'mapas-esqui-3d.firebaseapp.com',
  databaseURL: 'https://mapas-esqui-3d-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'mapas-esqui-3d',
  storageBucket: 'mapas-esqui-3d.firebasestorage.app',
  messagingSenderId: '397795600431',
  appId: '1:397795600431:web:412d0683047a96e84f3eda',
};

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
