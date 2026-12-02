// A clickable HTML pin projected over the 3D view, always drawn (never hidden by the relief).
import * as THREE from 'three';

const LIFT_M = 30;
const MARGIN_PX = 60;

/**
 * @param {HTMLElement} container
 * @param {{sample: (x: number, z: number) => number}} heightmap
 * @param {{x: number, z: number, element: HTMLElement}} pin
 */
export function createPin(container, heightmap, { x, z, element }) {
  const position = new THREE.Vector3(x, heightmap.sample(x, z) + LIFT_M, z);
  const projected = new THREE.Vector3();
  container.append(element);

  return {
    update(camera, width, height) {
      projected.copy(position).project(camera);
      const px = (projected.x * 0.5 + 0.5) * width;
      const py = (-projected.y * 0.5 + 0.5) * height;
      const onScreen =
        projected.z > -1 && projected.z < 1 && px > -MARGIN_PX && px < width + MARGIN_PX && py > -MARGIN_PX && py < height + MARGIN_PX;
      element.hidden = !onScreen;
      if (onScreen) element.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    },
  };
}
