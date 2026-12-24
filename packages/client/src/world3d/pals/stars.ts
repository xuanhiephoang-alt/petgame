import { BufferAttribute, BufferGeometry, Mesh, type MeshBasicMaterial } from "three";
import { glowMaterial } from "../look/index.ts";

let shape: BufferGeometry | undefined;

/** Three little stars on a ring of radius 1. Each point has the middle of its star as position and its own place as uv. */
function geometry(): BufferGeometry {
  if (shape) return shape;
  const middles: number[] = [], offsets: number[] = [], colors: number[] = [], index: number[] = [];
  const size = 0.3;
  for (let n = 0; n < 3; n++) {
    const turn = (n / 3) * Math.PI * 2, start = middles.length / 3;
    const put = (r: number, a: number, c: [number, number, number]): void => {
      middles.push(Math.cos(turn), 0, Math.sin(turn));
      offsets.push(Math.cos(a) * r, Math.sin(a) * r);
      colors.push(...c);
    };
    put(0, 0, [1, 0.9, 0.42]);
    for (let k = 0; k < 10; k++) put(k % 2 ? size * 0.55 : size, Math.PI / 2 + (k / 10) * Math.PI * 2, [1, 0.62, 0.08]);
    for (let k = 0; k < 10; k++) index.push(start, start + 1 + k, start + 1 + ((k + 1) % 10));
  }
  shape = new BufferGeometry();
  shape.setAttribute("position", new BufferAttribute(new Float32Array(middles), 3));
  shape.setAttribute("uv", new BufferAttribute(new Float32Array(offsets), 2));
  shape.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
  shape.setIndex(index);
  return shape;
}

let material: MeshBasicMaterial | undefined;

/** The stars that circle a dizzy pal's head, always facing the viewer; scale it to the head's half width. */
export function dizzyStars(): Mesh {
  material ??= glowMaterial({
    key: "stars",
    extend: (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\nmvPosition.xy += uv * length(modelViewMatrix[0].xyz);\ngl_Position = projectionMatrix * mvPosition;");
    },
  });
  const mesh = new Mesh(geometry(), material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}
