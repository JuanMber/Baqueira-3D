// Firebase side of the friends feature: Google sign-in and the group in the Realtime Database.
// Loaded on demand, so the map does not pay for the SDK until someone uses it.
//
// Data layout (see database.rules.json):
//   users/{uid}/group                 the group this account belongs to
//   groups/{code}/members/{uid}       display name; membership is what grants access
//   groups/{code}/positions/{uid}     last position shared today
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
} from 'firebase/database';

// Same site as the Vite dev server, so the sign-in redirect is not treated as third party.
const EMULATOR_HOST = 'localhost';
const MAX_PHOTO_CHARS = 500; // same limit as database.rules.json

/**
 * @param {object} config Firebase web config; `emulator: true` uses the local emulators
 */
export function createFriendsBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getDatabase(app);
  if (config.emulator) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(db, EMULATOR_HOST, 9000);
  }
  const uid = () => auth.currentUser?.uid;
  const at = (path) => ref(db, path);

  return {
    /** @param {(user: {uid: string, name: string, photo: string|null}|null) => void} callback */
    onUser(callback) {
      return onAuthStateChanged(auth, (user) =>
        callback(user ? { uid: user.uid, name: user.displayName || 'Sin nombre', photo: user.photoURL } : null),
      );
    },
    // A popup works on GitHub Pages; the redirect flow breaks there when third-party storage is
    // blocked. Against the local emulators (same site) a redirect is fine and easier to test.
    signIn: () => (config.emulator ? signInWithRedirect : signInWithPopup)(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),

    async currentGroup() {
      const snapshot = await get(at(`users/${uid()}/group`));
      return snapshot.exists() ? snapshot.val() : null;
    },
    async joinGroup(code, name) {
      await set(at(`groups/${code}/members/${uid()}`), name);
      await set(at(`users/${uid()}/group`), code);
    },
    async leaveGroup(code) {
      await remove(at(`groups/${code}/positions/${uid()}`));
      await remove(at(`groups/${code}/members/${uid()}`));
      await remove(at(`users/${uid()}/group`));
    },

    /**
     * Listens to the group. Returns a function that stops listening.
     * @param {{onMembers: Function, onPositions: Function, onError: Function}} handlers raw snapshots
     */
    watchGroup(code, { onMembers, onPositions, onError }) {
      const stops = [
        onValue(at(`groups/${code}/members`), (snapshot) => onMembers(snapshot.val()), onError),
        onValue(at(`groups/${code}/positions`), (snapshot) => onPositions(snapshot.val()), onError),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** @param {{name: string, photo: string|null, lon: number, lat: number, ele: number|null}} position */
    publish(code, { name, photo, lon, lat, ele }) {
      const value = { name, lon, lat, t: serverTimestamp() };
      if (photo && photo.length <= MAX_PHOTO_CHARS) value.photo = photo;
      if (Number.isFinite(ele)) value.ele = ele;
      return set(at(`groups/${code}/positions/${uid()}`), value);
    },
    unpublish: (code) => remove(at(`groups/${code}/positions/${uid()}`)),
    /** Deletes someone's position from a previous day (allowed by the rules after 12 h). */
    purge: (code, otherUid) => remove(at(`groups/${code}/positions/${otherUid}`)),
  };
}
