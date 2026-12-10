import { Object3D, Quaternion, Vector3 } from 'three'

/** Find the frame shared by the bench's tray and its vessels. */
export function findGravityFrame(object: Object3D): Object3D | null {
  let parent = object.parent
  while (parent && parent.name !== 'liquid-gravity-frame') parent = parent.parent
  return parent
}

/** Convert a direction in bench coordinates to world coordinates. */
export function benchDirectionToWorld(direction: Vector3, frame: Object3D | null, q: Quaternion) {
  if (frame) direction.applyQuaternion(frame.getWorldQuaternion(q))
  return direction
}
