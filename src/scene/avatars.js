// Friends drawn as HTML avatars projected over the 3D view. Never hidden by the relief,
// like the user's own marker: finding someone matters more than realism.
import * as THREE from 'three';
import { el } from '../ui/dom.js';

const LIFT_M = 25;

function avatarElement(friend) {
  const disc = el('span', { className: 'avatar__disc', text: friend.initials });
  if (friend.photo) {
    const photo = el('img', { className: 'avatar__photo', src: friend.photo, alt: '', referrerpolicy: 'no-referrer' });
    photo.addEventListener('error', () => photo.remove());
    disc.append(photo);
  }
  return el('div', { className: 'avatar', style: { '--avatar': friend.color } }, [
    disc,
    el('span', { className: 'avatar__name', text: friend.name }),
  ]);
}

/**
 * @param {HTMLElement} container
 * @param {{sample: (x: number, z: number) => number}} heightmap
 */
export function createAvatars(container, heightmap) {
  /** @type {Map<string, {element: HTMLElement, position: number[], key: string}>} */
  const items = new Map();
  const projected = new THREE.Vector3();

  /**
   * @param {{uid: string, name: string, initials: string, color: string, photo: string|null,
   *   x: number, z: number, fresh: boolean}[]} friends
   */
  function set(friends) {
    const wanted = new Set(friends.map((friend) => friend.uid));
    for (const [uid, item] of items) {
      if (wanted.has(uid)) continue;
      item.element.remove();
      items.delete(uid);
    }
    for (const friend of friends) {
      const key = `${friend.name}|${friend.photo}|${friend.color}`;
      let item = items.get(friend.uid);
      if (!item || item.key !== key) {
        item?.element.remove();
        item = { element: avatarElement(friend), key };
        items.set(friend.uid, item);
        container.append(item.element);
      }
      item.position = [friend.x, heightmap.sample(friend.x, friend.z) + LIFT_M, friend.z];
      item.element.dataset.fresh = String(friend.fresh);
    }
  }

  function update(camera, width, height) {
    for (const item of items.values()) {
      projected.fromArray(item.position).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      const onScreen = projected.z > -1 && projected.z < 1 && x > -40 && x < width + 40 && y > -40 && y < height + 40;
      item.element.hidden = !onScreen;
      if (onScreen) item.element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  return { set, update };
}
