// Firebase side of the friends feature: Google sign-in and the group in the Realtime Database.
// Loaded on demand, so the map does not pay for the SDK until someone uses it.
//
// Data layout (see database.rules.json):
//   admins/{uid}                      true for the accounts allowed to create groups (set in the console)
//   users/{uid}/group                 the one group this account belongs to
//   users/{uid}/profile               chosen name and avatar ({name, photo?})
//   groups/{code}/created             set once by whoever creates the group; lets people check a code
//   groups/{code}/name                optional name any member can change
//   groups/{code}/members/{uid}       copy of the profile; membership is what grants access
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
  update,
} from 'firebase/database';

// Same site as the Vite dev server, so the sign-in redirect is not treated as third party.
const EMULATOR_HOST = 'localhost';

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
    /** Whether someone created a group with this code (a typo must not create an empty group). */
    async groupExists(code) {
      return (await get(at(`groups/${code}/created`))).exists();
    },
    /** @returns {Promise<{name: string, photo?: string}|null>} the profile saved by this account */
    /** Only administrators (added by hand in the Firebase console) may create groups. */
    async isAdmin() {
      return (await get(at(`admins/${uid()}`))).val() === true;
    },
    async getProfile() {
      const snapshot = await get(at(`users/${uid()}/profile`));
      return snapshot.exists() ? snapshot.val() : null;
    },
    /** Saves the profile and, when in a group, the copy the other members read. */
    saveProfile(profile, code) {
      const paths = { [`users/${uid()}/profile`]: profile };
      if (code) paths[`groups/${code}/members/${uid()}`] = profile;
      return update(ref(db), paths);
    },
    // Joining and leaving touch several paths in one atomic update, so a lost connection
    // never leaves the account half in a group.
    createGroup(code, profile) {
      return update(ref(db), {
        [`groups/${code}/created`]: serverTimestamp(),
        [`groups/${code}/members/${uid()}`]: profile,
        [`users/${uid()}/group`]: code,
      });
    },
    joinGroup(code, profile) {
      return update(ref(db), {
        [`groups/${code}/members/${uid()}`]: profile,
        [`users/${uid()}/group`]: code,
      });
    },
    leaveGroup(code) {
      return update(ref(db), {
        [`groups/${code}/positions/${uid()}`]: null,
        [`groups/${code}/members/${uid()}`]: null,
        [`users/${uid()}/group`]: null,
      });
    },

    /**
     * Listens to the group. Returns a function that stops listening.
     * @param {{onName: Function, onMembers: Function, onPositions: Function, onError: Function}} handlers raw snapshots
     */
    watchGroup(code, { onName, onMembers, onPositions, onError }) {
      const stops = [
        onValue(at(`groups/${code}/name`), (snapshot) => onName(snapshot.val()), onError),
        onValue(at(`groups/${code}/members`), (snapshot) => onMembers(snapshot.val()), onError),
        onValue(at(`groups/${code}/positions`), (snapshot) => onPositions(snapshot.val()), onError),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** @param {{lon: number, lat: number, ele: number|null}} position */
    publish(code, { lon, lat, ele }) {
      const value = { lon, lat, t: serverTimestamp() };
      if (Number.isFinite(ele)) value.ele = ele;
      return set(at(`groups/${code}/positions/${uid()}`), value);
    },
    /** @param {string|null} name null removes it */
    setGroupName: (code, name) => (name ? set(at(`groups/${code}/name`), name) : remove(at(`groups/${code}/name`))),
    unpublish: (code) => remove(at(`groups/${code}/positions/${uid()}`)),
    /** Deletes someone's position from a previous day (allowed by the rules after 12 h). */
    purge: (code, otherUid) => remove(at(`groups/${code}/positions/${otherUid}`)),
  };
}
