import { Bone, Matrix4, Quaternion, Vector3 } from "three";

/** A joint of the standing pose, in model space (one unit tall, feet at 0). */
export interface Joint { name: string; parent: number; at: Vector3 }

const IDENTITY = new Matrix4();
const m = new Matrix4(), d0 = new Vector3(), d1 = new Vector3(), q0 = new Quaternion(), q1 = new Quaternion(), s0 = new Vector3(), axis = new Vector3(1, 0, 0);

/**
 * The bones of one pal, and the small set of moves poses are made of.
 * Every frame: reset(), add the movements, update(), then plant() the feet.
 * Nothing here allocates after construction.
 */
export class Skel {
  readonly bones: Bone[];
  /** Matrix of each bone relative to the model, as of the last update(). */
  readonly frames: Matrix4[];
  private readonly index = new Map<string, number>();

  constructor(readonly joints: Joint[]) {
    this.bones = joints.map((j, i) => {
      const bone = new Bone();
      bone.name = j.name;
      this.index.set(j.name, i);
      return bone;
    });
    joints.forEach((j, i) => {
      if (j.parent >= 0) this.bones[j.parent]!.add(this.bones[i]!);
    });
    this.frames = joints.map(() => new Matrix4());
    this.reset();
    this.update();
  }

  /** Position in `joints`, -1 when this pal has no such bone. */
  find(name: string): number {
    return this.index.get(name) ?? -1;
  }

  reset(): void {
    for (let i = 0; i < this.bones.length; i++) {
      const j = this.joints[i]!, b = this.bones[i]!;
      b.position.copy(j.at);
      if (j.parent >= 0) b.position.sub(this.joints[j.parent]!.at);
      b.rotation.set(0, 0, 0);
      b.scale.set(1, 1, 1);
    }
  }

  /** Turns a bone further (radians): x nods, y turns, z tilts. Unknown bones are ignored, so plans can share movements. */
  rot(name: string, x: number, y = 0, z = 0): void {
    const b = this.bones[this.find(name)];
    if (b) b.rotation.set(b.rotation.x + x, b.rotation.y + y, b.rotation.z + z);
  }

  move(name: string, x: number, y: number, z: number): void {
    const b = this.bones[this.find(name)];
    if (b) b.position.set(b.position.x + x, b.position.y + y, b.position.z + z);
  }

  size(name: string, x: number, y = x, z = x): void {
    const b = this.bones[this.find(name)];
    if (b) b.scale.set(b.scale.x * x, b.scale.y * y, b.scale.z * z);
  }

  /** Squashes (positive) or stretches the whole body, keeping its volume. */
  squash(amount: number): void {
    const y = 1 - amount;
    this.size("hips", 1 / Math.sqrt(y), y, 1 / Math.sqrt(y));
  }

  /** Works out where every bone is now. */
  update(from = 0): void {
    for (let i = from; i < this.bones.length; i++) this.updateOne(i);
  }

  private updateOne(i: number): void {
    const b = this.bones[i]!, parent = this.joints[i]!.parent;
    b.updateMatrix();
    this.frames[i]!.multiplyMatrices(parent < 0 ? IDENTITY : this.frames[parent]!, b.matrix);
  }

  /** Where a bone is now, relative to the model. */
  place(i: number, out: Vector3): Vector3 {
    return out.setFromMatrixPosition(this.frames[i]!);
  }

  /**
   * Puts the foot `lower` of the leg `upper` at `offset` from its resting place
   * on the ground, whatever the body does, tipped by `pitch`. The leg stretches
   * or folds a little instead of sliding the foot. Call after update().
   */
  plant(upper: number, lower: number, x: number, y: number, z: number, pitch: number): void {
    if (upper < 0 || lower < 0) return;
    const up = this.bones[upper]!, low = this.bones[lower]!, parent = this.frames[this.joints[upper]!.parent]!;
    const rest = this.joints[lower]!.at;
    d0.copy(rest).sub(this.joints[upper]!.at);
    // The target seen from the bone that carries the leg.
    m.copy(parent).invert();
    d1.set(rest.x + x, rest.y + y, rest.z + z).applyMatrix4(m).sub(up.position);
    const length = d1.length() || 1e-6;
    q0.setFromUnitVectors(d0.normalize(), d1.multiplyScalar(1 / length));
    up.quaternion.copy(q0);
    low.position.copy(d0).multiplyScalar(length);
    // Undo the turns above it, so that the sole stays level.
    parent.decompose(s0, q1, d1);
    q1.multiply(q0).invert();
    low.quaternion.copy(q1).multiply(q0.setFromAxisAngle(axis, pitch));
    this.updateOne(upper);
    this.updateOne(lower);
  }
}
