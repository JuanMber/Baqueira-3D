// "Amigos": sign in with Google, join a private group and share your position with it.
// The position is only sent while sharing is on and you are inside the map.
import {
  agoText,
  cleanAvatar,
  cleanName,
  colorOf,
  initials,
  isPurgeable,
  isToday,
  makeGroupCode,
  normalizeGroupCode,
  readMembers,
  readPositions,
  shouldSend,
} from '../lib/friends.js';
import { describeLocation } from '../lib/location.js';
import { isAtMeetingPoint } from '../lib/meeting.js';
import { avatarFromFile } from './avatar-picker.js';
import { renderFriendsSheet } from './friends-sheet.js';

const USED_KEY = 'amigos'; // this device has signed in before: connect on start
const SHARING_KEY = 'amigos-compartir'; // group the user was sharing with when the app closed
const TICK_MS = 30 * 1000;
const FRESH_MS = 15 * 60 * 1000;
const COPIED_MS = 2500;
const isMobile = () => window.matchMedia('(max-width: 760px)').matches;

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Private mode: the feature still works, it just does not remember the choice.
    }
  },
};

function errorText(error) {
  const code = error?.code ?? '';
  if (error?.message === 'missing-group') return 'No hay ningún grupo con ese código. Revísalo.';
  if (error?.message === 'not-image') return 'Ese archivo no es una foto.';
  if (error?.message === 'too-big' || error?.name === 'EncodingError') return 'No se pudo usar esa foto. Prueba con otra.';
  if (error?.message === 'no-name') return 'Escribe un nombre.';
  if (code === 'auth/unauthorized-domain') return 'Este dominio no está autorizado en Firebase.';
  if (code === 'auth/popup-blocked') return 'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes.';
  if (code === 'auth/network-request-failed' || code === 'NETWORK_ERROR') return 'Sin conexión. Inténtalo de nuevo.';
  if (code === 'PERMISSION_DENIED' || /permission/i.test(error?.message ?? '')) return 'Sin permiso para ese grupo.';
  return 'Algo ha fallado. Inténtalo de nuevo.';
}

const isCancelled = (error) =>
  error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request';

// State that changes on its own (positions, clock); everything else comes from the user.
const DATA_KEYS = new Set(['members', 'positions', 'tick', 'roster', 'groupName']);

/** What the group sees: the saved profile, or the Google name and photo by default. */
function profileOf(saved, user) {
  const name = cleanName(saved?.name) ?? cleanName(user.name) ?? 'Sin nombre';
  const photo = saved ? cleanAvatar(saved.photo) : cleanAvatar(user.photo);
  return { name, photo };
}

function placeText(place, inside, meeting) {
  if (!inside) return 'fuera de este mapa';
  if (isAtMeetingPoint(meeting, place)) return `en ${meeting.name}`;
  return place.nearest ? `junto a ${place.nearest.name}` : `${place.ele} m`;
}

/**
 * Members of the group (except me) with what the sheet and the map need.
 * @param {{members: object[], positions: object[], user: object}} state
 */
function rosterOf({ members, positions, user, meeting }, data, now) {
  const byUid = new Map(positions.filter((p) => isToday(p.t, now)).map((p) => [p.uid, p]));
  return members
    .filter((member) => member.uid !== user?.uid)
    .map((member) => {
      const position = byUid.get(member.uid);
      const place = position ? describeLocation(position, data) : null;
      const inside = Boolean(place?.inside);
      const where = !position
        ? 'Sin posición hoy'
        : `${agoText(position.t, now)} · ${placeText(place, inside, meeting)}`;
      return {
        uid: member.uid,
        name: member.name,
        initials: initials(member.name),
        color: colorOf(member.uid),
        photo: member.photo,
        detail: where,
        fresh: Boolean(position) && now - position.t < FRESH_MS,
        point: inside ? { x: place.x, z: place.z } : null,
        t: position?.t ?? 0,
      };
    })
    .sort((a, b) => b.t - a.t || a.name.localeCompare(b.name, 'es'));
}

/**
 * @param {object} options
 * @param {HTMLElement} options.root the sheet
 * @param {HTMLButtonElement} options.button opens and closes the sheet
 * @param {object} options.config Firebase config
 * @param {object} options.data map data (frame, heightmap, pistes)
 * @param {object} options.store app store: reads `locating` and `me`, sets `locating`
 * @param {object} options.view needs setFriends and flyToPoint
 * @param {string|null} options.invite group code from an invitation link
 * @param {{name: string, x: number, z: number}|null} [options.meeting] the group's usual meeting place
 * @param {() => void} [options.onOpen] makes room for the sheet (each app closes its own panels)
 */
export function createFriends({ root, button, config, data, store, view, invite, meeting = null, onOpen = () => {} }) {
  let state = {
    open: false,
    phase: 'loading',
    user: null,
    group: null,
    members: [],
    positions: [],
    roster: [],
    profile: null, // {name, photo}: what the group sees
    isAdmin: false, // may create groups
    editing: false,
    draft: null, // profile being edited
    groupName: null,
    renaming: false,
    sharing: false,
    paused: false,
    busy: false,
    copied: false,
    error: null,
    invite,
    meeting,
  };
  let backend = null;
  let connecting = null;
  let stopWatching = null;
  let lastSent = null;
  let pending = 0;
  let userSession = 0;
  const purged = new Set();

  function update(patch) {
    state = { ...state, ...patch };
    if ('members' in patch || 'positions' in patch || 'user' in patch || 'tick' in patch) {
      state = { ...state, roster: rosterOf(state, data, Date.now()) };
      view.setFriends(state.roster.filter((m) => m.point).map((m) => ({ ...m, ...m.point })));
    }
    root.hidden = !state.open;
    button.setAttribute('aria-expanded', String(state.open));
    const visible = state.roster.filter((m) => m.point).length;
    button.dataset.count = visible > 0 ? String(visible) : '';
    // While the profile form is open, live updates must not rebuild it under the user's fingers.
    const onlyData = Object.keys(patch).every((key) => DATA_KEYS.has(key));
    const typing = state.editing || state.renaming;
    if (state.open && !(typing && onlyData)) renderFriendsSheet(root, state, handlers);
  }

  /** Runs an action against Firebase, showing its failure in the sheet. */
  async function run(task) {
    pending += 1;
    update({ busy: true, error: null });
    try {
      await task();
      pending -= 1;
      update({ busy: pending > 0 });
    } catch (error) {
      pending -= 1;
      update({ busy: pending > 0, error: isCancelled(error) ? null : errorText(error) });
    }
  }

  /** Loads the Firebase chunk once, however many times it is asked for while loading. */
  function connect() {
    connecting ??= import('../net/friends-backend.js').then(({ createFriendsBackend }) => {
      backend = createFriendsBackend(config);
      backend.onUser((user) => run(() => onUser(user)));
    });
    return connecting.catch((error) => {
      connecting = null;
      update({ error: errorText(error) });
    });
  }

  async function onUser(user) {
    const session = ++userSession;
    stopGroup();
    if (!user) {
      update({ user: null, profile: null, isAdmin: false, editing: false, draft: null, phase: 'signedOut' });
      return;
    }
    storage.set(USED_KEY, '1');
    update({ user, phase: 'loading', editing: false });
    const [saved, group, isAdmin] = await Promise.all([
      backend.getProfile(),
      backend.currentGroup(),
      backend.isAdmin(),
    ]);
    if (session !== userSession) return; // signed out or switched account meanwhile
    const profile = profileOf(saved, user);
    update({ profile, isAdmin });
    if (group) {
      watch(group);
      // Keeps the group's copy current (and upgrades entries from before profiles existed).
      // Not awaited: opening the group must never wait for a write.
      backend.saveProfile(profile, group).catch((error) => update({ error: errorText(error) }));
    } else {
      update({ phase: 'noGroup', open: state.open || Boolean(state.invite) });
    }
  }

  function onPositions(raw) {
    const positions = readPositions(raw);
    const now = Date.now();
    for (const position of positions) {
      if (!isPurgeable(position.t, now) || purged.has(position.uid)) continue;
      purged.add(position.uid);
      // Best effort: if the server clock disagrees, the stale entry stays hidden and is retried next visit.
      backend.purge(state.group, position.uid).catch(() => purged.delete(position.uid));
    }
    update({ positions });
  }

  function watch(group) {
    stopWatching?.();
    purged.clear();
    stopWatching = backend.watchGroup(group, {
      onName: (raw) => update({ groupName: cleanName(raw) }),
      onMembers: (raw) => update({ members: readMembers(raw) }),
      onPositions,
      onError: (error) => update({ error: errorText(error) }),
    });
    update({ phase: 'inGroup', group, invite: state.invite === group ? null : state.invite });
    if (storage.get(SHARING_KEY) === group) startSharing();
  }

  /**
   * Stops sharing and listening. Call it before leaving: a listener on a group you left fails.
   * @returns {Promise<void>} resolves once the position is off the group's maps
   */
  function stopGroup() {
    const unpublished = stopSharing({ keepIntent: false });
    stopWatching?.();
    stopWatching = null;
    update({
      group: null,
      groupName: null,
      renaming: false,
      members: [],
      positions: [],
      phase: state.user ? 'noGroup' : 'signedOut',
    });
    return unpublished;
  }

  async function join(code) {
    if (!(await backend.groupExists(code))) throw new Error('missing-group');
    await backend.joinGroup(code, state.profile);
    watch(code);
  }

  function startSharing() {
    lastSent = null;
    update({ sharing: true, paused: false });
    storage.set(SHARING_KEY, state.group);
    if (store.get().locating) publishIfDue(store.get().me);
    else store.set({ locating: true });
  }

  /**
   * Takes the position off the group's maps. With `keepIntent` (GPS lost, outside the map)
   * sharing resumes the next time the app opens; otherwise the choice is forgotten.
   */
  function stopSharing({ keepIntent }) {
    if (!state.sharing) return Promise.resolve();
    update({ sharing: false, paused: keepIntent });
    if (!keepIntent) storage.set(SHARING_KEY, null);
    return backend.unpublish(state.group).catch((error) => update({ error: errorText(error) }));
  }

  function publishIfDue(me) {
    if (!state.sharing || !me) return;
    const next = { lon: me.lon, lat: me.lat, t: Date.now() };
    if (!shouldSend(lastSent, next)) return;
    lastSent = next;
    backend
      .publish(state.group, { lon: me.lon, lat: me.lat, ele: me.ele })
      .catch((error) => update({ error: errorText(error) }));
  }

  const handlers = {
    close: () => update({ open: false }),
    signIn() {
      storage.set(USED_KEY, '1'); // after a redirect sign-in, reconnect as soon as the page loads
      run(() => backend.signIn());
    },
    signOut: () =>
      run(async () => {
        await stopGroup(); // while still signed in, or the rules refuse to remove the position
        await backend.signOut();
      }),
    create: () =>
      run(async () => {
        const code = makeGroupCode();
        await backend.createGroup(code, state.profile);
        watch(code);
      }),
    join(input) {
      const code = normalizeGroupCode(input);
      if (!code) update({ error: 'El código tiene 8 letras o números, como K7MZ 2QPA.' });
      else run(() => join(code));
    },
    switchToInvite: () =>
      run(async () => {
        const [from, target] = [state.group, state.invite];
        if (!(await backend.groupExists(target))) throw new Error('missing-group');
        await stopGroup();
        await backend.leaveGroup(from);
        await join(target);
      }),
    leave: () =>
      run(async () => {
        const group = state.group;
        await stopGroup();
        await backend.leaveGroup(group);
      }),
    renameGroup: () => update({ renaming: true, error: null }),
    cancelRename: () => update({ renaming: false, error: null }),
    saveGroupName: (input) =>
      run(async () => {
        const name = cleanName(input);
        await backend.setGroupName(state.group, name);
        update({ groupName: name, renaming: false });
      }),
    editProfile: () => update({ editing: true, draft: state.profile, error: null }),
    cancelProfile: () => update({ editing: false, draft: null, error: null }),
    // Typing only updates the draft: re-rendering would move the caret.
    draftName(name) {
      state = { ...state, draft: { ...state.draft, name } };
    },
    pickPhoto: (file) =>
      run(async () => {
        const photo = await avatarFromFile(file);
        update({ draft: { ...state.draft, photo } });
      }),
    dropPhoto: () => update({ draft: { ...state.draft, photo: null } }),
    saveProfile: () =>
      run(async () => {
        const name = cleanName(state.draft.name);
        if (!name) throw new Error('no-name');
        const profile = state.draft.photo ? { name, photo: state.draft.photo } : { name };
        await backend.saveProfile(profile, state.group);
        update({ profile: { name, photo: profile.photo ?? null }, editing: false, draft: null });
      }),
    share: (on) => (on ? startSharing() : stopSharing({ keepIntent: false })),
    invite: () =>
      run(async () => {
        const url = `${window.location.origin}${window.location.pathname}?grupo=${state.group}`;
        if (navigator.share) {
          const title = state.groupName ? `Únete a «${state.groupName}» en el mapa` : 'Únete a mi grupo en el mapa';
          await navigator.share({ title, url }).catch((error) => {
            if (error?.name !== 'AbortError') throw error;
          });
          return;
        }
        await navigator.clipboard.writeText(url);
        update({ copied: true });
        setTimeout(() => update({ copied: false }), COPIED_MS);
      }),
    flyTo(point) {
      view.flyToPoint(point.x, point.z);
      if (isMobile()) update({ open: false });
    },
  };

  store.subscribe((current, previous) => {
    if (!state.sharing) return;
    // GPS off, denied or outside the map: take the marker off the group's maps for now.
    if (!current.locating) stopSharing({ keepIntent: true });
    else if (current.me !== previous.me) publishIfDue(current.me);
  });

  // Keeps "hace 5 min" current and sends a heartbeat when the GPS is quiet.
  setInterval(() => {
    if (state.phase !== 'inGroup') return;
    update({ tick: Date.now() });
    publishIfDue(store.get().me);
  }, TICK_MS);

  button.hidden = false;
  button.addEventListener('click', () => {
    update({ open: !state.open });
    if (state.open) onOpen();
    connect();
  });
  if (storage.get(USED_KEY) || invite) {
    connect();
    if (invite) update({ open: true });
  }

  return {
    /** Closes the sheet, e.g. when another panel takes its place. */
    close: () => state.open && update({ open: false }),
  };
}
