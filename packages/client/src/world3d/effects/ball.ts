import { BufferAttribute, Color, Group, Mesh, SphereGeometry, type BufferGeometry, type Material } from "three";
import { clayMaterial } from "../look/index.ts";

/** Diameter (units): larger than life, to be seen from the camera's height. */
const SIZE = 0.38;
const geometries = new Map<boolean, BufferGeometry>();
let clay: Material | undefined;

/** The colours of the 2D ball: white below, red (or blue, the great ball) above, a dark belt and a button. */
function geometry(great: boolean): BufferGeometry {
  const found = geometries.get(great);
  if (found) return found;
  const g = new SphereGeometry(0.5, 32, 24), p = g.attributes.position, colors = new Float32Array(p.count * 3);
  const top = new Color(great ? "#3d7be0" : "#e53935"), low = new Color("#f4f4f4"), belt = new Color("#2a2730"), white = new Color("#ffffff");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), button = p.getZ(i) > 0 ? Math.hypot(p.getX(i), y) : 1;
    const c = button < 0.1 ? white : button < 0.17 || Math.abs(y) < 0.04 ? belt : y > 0 ? top : low;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  geometries.set(great, g);
  return g;
}

/** A capture ball standing on its origin; the caller removes it from the scene. Shape and clay are shared by all. */
export function makeBall(great: boolean): Group {
  clay ??= clayMaterial({ key: "ball", roughness: 0.35 });
  const mesh = new Mesh(geometry(great), clay), root = new Group();
  mesh.scale.setScalar(SIZE);
  mesh.position.y = SIZE / 2;
  mesh.castShadow = true;
  root.add(mesh);
  return root;
}

export function disposeBalls(): void {
  for (const g of geometries.values()) g.dispose();
  geometries.clear();
  clay?.dispose();
  clay = undefined;
}
