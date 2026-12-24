# PLAN: D2 Thế giới 3D (coder) và D3 Model thú (asset-manager), làm song song

Thiết kế: `docs/design/3d.md`, viết tắt **3D §x**. File này chỉ nói ai làm gì, theo thứ tự nào, bàn giao gì. Con số, bảng màu, giao diện đầy đủ nằm ở 3D và là yêu cầu bắt buộc. Kế hoạch T93 cũ còn ở `git show e70b224:PLAN.md`.

## Mục tiêu

- Mở game với `?3d=1`: đi trong một thế giới 3D đẹp, đủ mọi vùng, có ngày đêm, xoay và zoom camera được bằng chuột, phím, cảm ứng.
- 13 loài thú và trùm có model thật, cử động, nhận ra ngay là con thú trong ảnh 2D.
- Không có `?3d=1` thì game vẫn y như hôm nay.

**Tiêu chuẩn số một là đẹp.** Mỗi mốc có ảnh chụp. Người làm phải mở ảnh bằng Read, tự chê, sửa, chụp lại, ít nhất 3 vòng, trước khi bàn giao. Test xanh mà ảnh xấu là chưa xong.

## Phạm vi

**Làm**

| Đợt | Người | Việc |
|---|---|---|
| Bước 0 | coder | gói, script, cấu hình, thư mục chung. Commit riêng, xong rồi D3 mới bắt đầu |
| D2a | coder | tách `WorldView`, bản 2D chạy qua nó |
| D2b | coder | khung 3D, camera, điều khiển, mặt đất, nước, trời, ngày đêm |
| D2c | coder | cỏ, cây đá, trang trí đợt 1, che khuất, đèn đêm |
| D3a | asset-manager | bộ công cụ SDF, chất liệu (mốc **M1**), trang xem model, 3 con mẫu |
| D3b | asset-manager | 10 loài còn lại, trùm, đủ cử động |

**Không làm:** server, `packages/shared`, giao thức, hồ sơ; model người chơi và đồ vật (D4); chiêu, thời tiết, vòng ngắm đẹp (D5); xoá bất cứ thứ gì của bản 2D (D6). Không sửa file trong `docs/` và `.claude/`, trừ khi agent chính giao.

**Điều kiện bắt đầu:** cây làm việc sạch (T93 đã commit ở `0105b1e`), và agent chính đã đặt lại `PROGRESS.md` với hai mục nêu bên dưới.

## Phân chia file (không ai sửa file của người kia)

| D2 (coder) | D3 (asset-manager) |
|---|---|
| `package.json`, `package-lock.json`, `packages/client/package.json`, `vitest.config.ts`, `packages/client/vite.config.ts` | |
| `packages/client/index.html`, `packages/client/src/main.ts` | `packages/client/models.html`, `packages/client/src/models.ts` |
| `packages/client/src/view/**`, `game/**`, `ui/**` | |
| `packages/client/src/world3d/**` trừ ba thư mục bên phải | `packages/client/src/world3d/pals/**`, `world3d/look/**` |
| `tools/models/nature/**`, `tools/models/tsconfig.json` | `tools/models/**` còn lại (`lib/`, `pals/`, `build.ts`) |
| `packages/client/public/assets/models/nature/**` | `packages/client/public/assets/models/pals/**` |
| `scripts/shots3d.mjs`, `scripts/viStrings.test.mjs` | `scripts/modelSheet.mjs`, `scripts/modelSheetLib.mjs` và test |
| `tests/e2e/world3d.spec.ts` | |

- `PROGRESS.md`: agent chính tạo sẵn hai mục `## D2 (coder)` và `## D3 (asset-manager)`. Mỗi bên chỉ dùng Edit trong mục của mình, không Write cả file.
- Cần đổi file của bên kia: ghi "NHỜ BÊN KIA:" trong mục của mình ở `PROGRESS.md` và nhắc trong câu trả lời cuối. Không tự sửa.
- `npm run build`, `npm run test:e2e`, `npm run shots`, `npm run shots3d`: chỉ D2 chạy (chung `dist/` và cổng 2567). D3 dùng Vite dev riêng ở cổng 5199 (`--strictPort`), không cần game server.
- D3 kiểm kiểu bằng `npx tsc -p packages/client` và `npx tsc -p tools/models`, chỉ chịu lỗi trong file của mình; D2 có thể đang sửa dở.
- Không ai `git add`, `commit` hay `stash`. Agent chính commit theo từng đợt và chỉ thêm file đúng cột.

## Thiết kế

Đọc 3D §2 (bảng màu, giờ), §3 (camera, phím), §4 (thế giới), §5 (kiến trúc, giao diện), §6 (chất lượng), §7 (model). Quyết định thêm cho đợt này:

- **Chữ hiển thị mới:** một dòng hướng dẫn phím camera, thêm vào chỗ gợi ý phím hiện có, chỉ hiện khi `view.kind === "3d"`: "Z / X: xoay góc nhìn · V: về hướng bắc · lăn chuột: gần, xa". Trên cảm ứng: "Kéo nửa phải để xoay, chụm hai ngón để gần, xa". Đặt ở `ui/strings.ts`. Chưa có chỗ gợi ý phím phù hợp thì dùng thông báo mức thấp nhất, một lần mỗi thiết bị (`localStorage` `petgame:cameraHint`).
- **Hình tạm trong D2:** người chơi, trại, rương, lửa trại dùng model dựng nhanh bằng bộ SDF (một hình mỗi thứ, không xương; người chơi nhún khi đi, áo theo màu của mình, có tóc và mắt). Hiệu ứng tạm: hạt tròn mềm và vòng trên mặt đất, đủ để mọi hàm của `EffectsView`, `SkillView`, `AimView` chạy đúng chỗ, đúng thời lượng, không lỗi. `warning` và `danger` phải **đúng kích thước** ngay từ đợt này, vì người chơi né theo nó.
- **Chân dung thú và hình ở sảnh** khi `?3d=1`: vẫn lấy ảnh 2D tới D4, D5. `portrait()` của 3D cắt ô `front` từ `assets/pals/<id>.webp` bằng canvas 2D, không import `palSprites.ts`.

## Giao diện chung giữa D2 và D3

Hai bên chỉ gặp nhau ở các chữ ký này. Đổi chữ ký phải ghi "NHỜ BÊN KIA:".

### Mốc M1 (D3 giao trước mọi model)

```ts
// packages/client/src/world3d/look/index.ts
/** Uniform dùng chung mọi chất liệu; D2 ghi giá trị mỗi khung hình, không thay object. */
export const look: {
  time: { value: number };
  wind: { value: Vector3 };        // x, z: hướng nhân độ mạnh; y: pha cơn gió
  rimColor: { value: Color }; rimStrength: { value: number };
};
export type Shading = "standard" | "lambert";
/** Đặt một lần lúc tạo thế giới, theo mức chất lượng, trước khi tạo chất liệu đầu tiên. */
export function setShading(mode: Shading): void;
export interface ClayOptions {
  key: string;                                      // khoá chương trình: cùng key thì cùng shader
  roughness?: number;                               // mặc định 0.78
  fade?: "none" | "uniform" | "instance";           // tan kiểu chấm Bayer: một uniform, hay attribute aFade mỗi instance
  extend?: (shader: WebGLProgramParametersWithUniforms) => void;   // D2 chèn đung đưa, tuyết phủ... vào đây
}
export function clayMaterial(o: ClayOptions): MeshStandardMaterial | MeshLambertMaterial;
export function glowMaterial(o: { key: string; strength?: number }): MeshBasicMaterial;   // toneMapped, màu đỉnh × strength
export function setFade(material: Material, opacity: number): void;                       // cho fade: "uniform"

// packages/client/src/world3d/pals/index.ts
export type PalModelId = string;                    // id loài, hoặc "boss"
/** Nạp mọi GLB thú. Con nào thiếu hay hỏng thì dùng hình tạm; không bao giờ reject. */
export function loadPalModels(base?: string): Promise<void>;
export interface PalMotion {                        // D2 giữ một object, ghi lại mỗi khung hình
  speed: number;                                    // đơn vị mỗi giây, đã làm mượt
  turn: number;                                     // rad mỗi giây
  windup: "" | "bite" | "stomp" | "skill"; windupAge: number; windupColor: number;
  dizzy: boolean; asleep: boolean;
  action: "" | "attack" | "hurt" | "throw" | "dash" | "ko" | "vanish" | "pop"; actionT: number;  // 0..1
  flash: number; flashColor: number;                // 0..1
  look?: { x: number; y: number };                  // hướng đầu muốn nhìn (rad) so với thân
}
export interface PalRig {
  readonly root: Object3D;                          // gốc ở chân, nhìn +z; D2 đặt vị trí và rotation.y
  readonly height: number;                          // đơn vị, đã nhân scale
  readonly radius: number;                          // nửa bề rộng, cho bóng tròn và vòng dưới chân
  readonly flies: boolean;
  animate(dt: number, motion: PalMotion): void;     // không cấp phát bộ nhớ
  setLod(level: 0 | 1): void; setOpacity(alpha: number): void; setCastShadow(on: boolean): void;
  dispose(): void;
}
export function createPalRig(id: PalModelId, height: number): PalRig;

// tools/models/lib/index.ts (chạy bằng Node)
export type Vec3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;
export const prim: { sphere; ellipsoid; roundCone; roundBox; disc; tube; sheet; flame; cone };      // mỗi hàm trả Sdf
export const op: { union; smoothUnion; smoothSubtract; mirrorX; translate; rotate; scale; noise };
export interface Part { name: string; bone?: string; sdf: Sdf; bounds: { min: Vec3; max: Vec3 }; blend?: number;
  rigid?: boolean; tau?: number }
export interface Layer { name: "clay" | "eyes" | "glow" | "glass"; parts: Part[];
  color(p: Vec3, n: Vec3): Vec3; edges?: Sdf[] }     // màu sRGB 0..1; edges: biên mảng màu cần kéo đỉnh về
export interface ModelSpec { name: string; step: number; layers: Layer[]; tris: { lod0: number; lod1: number };
  skeleton?: Bone[]; ao?: number }
export interface Bone { name: string; parent?: string; at: Vec3 }
export interface BuiltMesh { layer: string; lod: 0 | 1; positions: Float32Array; normals: Float32Array; colors: Float32Array;
  uvs?: Float32Array; joints?: Uint8Array; weights?: Float32Array; indices: Uint32Array }
export function buildModel(spec: ModelSpec): Promise<BuiltMesh[]>;
export function writeGlb(file: string, models: { name: string; meshes: BuiltMesh[]; skeleton?: Bone[] }[]): Promise<number>;  // số byte
```

- `createPalRig` chạy được **ngay ở M1** với hình tạm (dựng bằng `LatheGeometry`, màu của loài), nên D2 không phải chờ model.
- **Tín hiệu M1 xong:** `npx vitest run tools/models/lib packages/client/src/world3d/look packages/client/src/world3d/pals` qua, và mục D3 trong `PROGRESS.md` có dòng `M1: XONG`.
- D2a không cần M1. D2b chỉ cần `look/`. D2c cần `tools/models/lib`. Chưa có M1 thì D2 làm việc khác trong đợt; không tự viết bản thay thế.

### Tên file và tên trong GLB

- Thú: `packages/client/public/assets/models/pals/<id>.glb`, `boss.glb`, `index.json`. Mesh `<lớp>_lod<0|1>`; tên xương theo bảng 3D §7.3.
- Cây đá: `models/nature/nature.glb`. Mesh `<tên>_lod<0|1>` với `<tên>` đúng bằng tên model trong `layout.props` (`Tree_1_A`...).
- Định dạng chung: 3D §7.2.

## Kế hoạch triển khai: D2 (coder)

### Bước 0 (commit riêng, trước khi gọi D3)

1. `npm install`: `three@~0.186.1` chuyển thành dependency của `packages/client`, bỏ khỏi devDependencies ở gốc; thêm devDependencies ở gốc `@types/three@~0.186.0`, `meshoptimizer@^1.3.0`, `@gltf-transform/core`, `@gltf-transform/extensions`, `@gltf-transform/functions` (đều `^4.5.1`). Không nâng gói khác.
2. Script ở `package.json` gốc:
   - `models`: `node --import tsx tools/models/build.ts` (D3);
   - `models:nature`: `node --import tsx tools/models/nature/build.ts` (D2);
   - `models:sheet`: `node --import tsx scripts/modelSheet.mjs` (D3);
   - `shots3d`: `node --import tsx scripts/shots3d.mjs` (D2);
   - `typecheck`: thêm `tsc -p tools/models` trước phần e2e.
3. `tools/models/tsconfig.json` mở rộng `tsconfig.base.json`, `types: ["node"]`, `include: ["**/*.ts"]`. Tạo luôn `tools/models/nature/catalog.ts` để có file biên dịch được: tên 23 model và chiều cao (px) chép từ `HEIGHT` trong `game/art/nature.ts`, kèm loại (tán tròn, thông, cọ, xương rồng, bụi, đá).
4. `vitest.config.ts`: `include` thêm `tools/models/**/*.test.ts`.
5. `scripts/viStrings.test.mjs`: `GUARDED` thêm `packages/client/src/view` và `packages/client/src/world3d`. Thư mục chưa có thì bỏ qua, hoặc tạo `view/types.ts` ngay trong bước này.
6. `npm run typecheck`, `npm test`, `npm run build` sạch.

### D2a: tách phần vẽ (không đổi gì người chơi thấy)

1. `view/types.ts`: các giao diện ở 3D §5.2, có chú thích. Không import `pixi.js` hay `three`.
2. `game/view2d.ts`: `createWorld2d(assets): WorldView`, bọc `Stage`, `Ground`, `Water`, `Scenery`, `Lighting`, `Weather`, `Effects`, `skillfx`, `AimMarker`, các class trong `entities.ts`. Mẹo của 2D chỉ còn ở đây: trừ `lift` vào `y`, đổi `dir` thành bốn hướng, `marks`, `shadows`, `objects`.
3. `game/entities.ts`: thêm `heading` (vector đơn vị suy từ `facing`), `show`, `fade`, `leaveTrail` (thay `ghost()`), để class đúng giao diện. Không đổi hình.
4. `Game.ts`, `stateSync.ts`, `serverEvents.ts`, `controls.ts`, `hudBridge.ts`, `skillCasts.ts`, `labels.ts`: thay mọi `game.stage.marks/objects/shadows.addChild`, `game.shadowTexture`, `game.assets.pals`, `new PalActor(...)`, lời gọi `effects` có `y - lift`, bằng `game.view`. `game.stage`, `game.scenery` vẫn là thuộc tính của `Game` (trỏ vào `view`), vì e2e và `shots` đọc.
   - `controls.ts` dòng 58-70: dùng `me.heading` thay bảng `ahead`.
   - `hudBridge.ts` dòng 190: `heading = Math.atan2(h.x, h.y)`.
   - `restingNameTop(...)`: gọi `stage.restingNameTop(me.height)`; công thức 2D chuyển vào `view2d.ts`.
5. `main.ts`: `loadWorldView(): Promise<WorldView>` chọn `import("./game/view2d.ts")` hay `import("./world3d/index.ts")` theo `?3d=1`; `Game.create` nhận `WorldView`. Import động hỏng: xử lý như lỗi vào game hiện có (`startFailure`, `failToStart`).
6. **Mốc A:** `npm run shots -- --name d2a-before --only world,labels,aim` trên commit của bước 0 (chụp trước khi sửa), rồi `d2a-after`, rồi `--compare`. Mở các ảnh `world` bằng Read: không khác gì ngoài thú đi lại.
7. `npm run typecheck`, `npm test`, `npm run test:e2e` đủ bộ. `git grep -l "pixi.js" packages/client/src/game packages/client/src/ui` chỉ còn: `view2d`, `stage`, `ground`, `water`, `scenery`, `lighting`, `weather`, `entities`, `effects`, `skillfx`, `aimMarker`, `palSprites`, `art/`.

**Commit D2a** (agent chính) sau tester và reviewer.

### D2b: khung thế giới 3D

Hàm thuần viết và test trước, WebGL sau.

1. `world3d/coords.ts`: `UNIT = PIXELS_PER_UNIT`, `toUnits`, `headingYaw(dx, dy)`.
2. `world3d/quality.ts`: bảng `QUALITY` (3D §6), `pickQuality({ param, saved, renderer, touch, memory, cores })`, class `FrameGovernor` (trung vị 120 khung, chỉ hạ).
3. `world3d/cameraInput.ts`: `cameraToWorld(sx, sy, yaw, out)` theo 3D §3.3; `CameraGesture` là máy trạng thái thuần cho kéo và chụm: nhận sự kiện con trỏ đã rút gọn, trả `{ yaw, pitch, zoom, cancelJoystick, reset }`.
4. `world3d/cameraRig.ts`: khung nhìn theo tỉ lệ màn, theo sau, kẹp góc và zoom, `toScreen`, `restingNameTop`. Phần tính ma trận là hàm thuần để test không cần WebGL.
5. `world3d/heightfield.ts`: `buildHeightField(layout)`, `heightAt(x, y)` nhận px và trả đơn vị (3D §4.1). `world3d/groundMap.ts`: bản đồ màu, độ rợp, mặt nạ cỏ, độ sâu nước. Màu lấy từ `palettes.ts`; công thức hoà vùng tham khảo `buildColorMap` trong `ground.ts` (chép ý, không import).
6. `world3d/palettes.ts`, `dayPalette.ts`: bảng 3D §2.1, §2.2; `dayAt(t, out)` nội suy tuyến tính, liền mạch ở 0 và 1; `biomeLook` trộn theo khoảng cách tới ranh giới vùng.
7. `world3d/frameLoop.ts`: API của `ticker` (`started`, `start`, `stop`, `add`, `remove`), vẽ sau cùng (3D §5.3).
8. `world3d/stage3d.ts`: renderer (`NeutralToneMapping`, sRGB, bóng theo mức), mất ngữ cảnh WebGL, đổi cỡ, sương theo vùng, nắng khoá theo điểm bóng.
9. `world3d/terrain.ts`, `water.ts`, `sky.ts`, `lights.ts`: 3D §4.2, §4.3.
10. `ui/keyboard.ts`: `cameraKeys()` trả về phím nào đang giữ trong `z`, `x`, đi qua `paused()`. `Game.ts`: thêm `v`, `=`, `+`, `-` vào bảng hành động khi `view.kind === "3d"`. `controls.ts`: input, lướt, đánh, ném đều qua `cameraToWorld(…, stage.yaw)`; gửi lại khi chỉ yaw đổi tối đa 20 tin/giây. `ui/joystick.ts`: thêm `cancel()` và cho biết đã kéo bao xa. `ui/minimap.ts`: nhận `view?: number`, vẽ hình quạt hướng nhìn khi có.
11. `world3d/actors/`: `actor3d.ts` (chung: trễ vị trí, quay mặt mượt, thời lượng hành động như bản 2D, `freeze`, mờ, bóng tròn, vòng), `pal3d.ts` (bọc `createPalRig`, chọn lod theo khoảng cách và mức), `player3d.ts`, `camp3d.ts`, `chest3d.ts` (ở D2b là khối bo tròn đơn giản, D2c thay bằng hình tạm từ bộ SDF). `world3d/effects/`: bản tạm; hạt nằm trong một `InstancedMesh`, dấu mặt đất phủ theo lưới độ cao.
12. `world3d/index.ts`: `createWorld3d()` nối tất cả. `look` nhận giá trị mỗi khung hình.
13. `scripts/shots3d.mjs`: tự build, bật server ở cổng riêng (đặt `CLIENT_DIST`, `PETGAME_DEBUG=1`, `PETGAME_DB=:memory:`), dùng lại hàm của `shotsPage.mjs`, `shotsLib.mjs` khi được (chỉ import, không sửa). Cờ `--name`, `--only`, `--quality`, `--yaw`, `--pitch`. Ra `shots/<tên>/` và `report.json` (lệnh vẽ, tam giác, độ sáng, ms mỗi khung). Danh sách 14 cảnh: 3D §8.1. Đứng yên, thú dọn bằng `debug:clearPals`.
14. **Mốc B:** `npm run shots3d -- --name d2b-1 --only meadow-noon,lake,desert,snow,camp-night,sky-low`. Soi: đất có mảng lớn, hạt và nét cọ chưa hay còn phẳng; có thấy ô lặp, đường ranh vùng, mép mảnh địa hình không; nước có ba dải nông sâu và bọt mềm chưa; bóng có rung hay bệt đen không; đêm có đọc được không; trời có chỗ gãy màu không. Sửa rồi chụp lại, ít nhất 3 vòng, ghi mỗi vòng sửa gì vào `PROGRESS.md`.
15. `tests/e2e/world3d.spec.ts` (mục Test).

**Commit D2b.**

### D2c: cây cỏ và nét riêng từng vùng

1. `tools/models/nature/*.ts`: 23 model trong `catalog.ts` bằng bộ SDF. Tán tròn: 5-9 khối lá lệch nhau hoà mềm, mặt có nhiễu thành chùm lá, ba sắc từ dưới lên trên. Thông: 4-5 tầng rủ, mép xẻ. Đá: khối lồi vát mềm, mặt trên có rêu. Ngân sách 3D §7.2. Kèm tuyết phủ và biến thể vùng bằng `extend` của `clayMaterial`, không nhân đôi model.
   - Trang trí đợt 1: `Wildflowers`, `Lavender`, `Toadstools`, `TreeStump`, `HollowLog`, `LilyPads`, `Reeds`, `Ferns`, `Mushrooms`, `IceCrystal`, `SnowPile`, `Snowman`, `BarrelCactus`, `Skull`, `Slabs`, `LavaPool`, `LavaCrack`, `Vent`, `Obsidian`, `Seashells`, `Driftwood`, nón núi lửa. Phần còn lại thuộc D4.
   - Hình tạm: người chơi, trại, rương, lửa trại.
2. `world3d/nature/library.ts`: nạp `nature.glb`. GLB nén lượng tử hoá, nên **nhân ma trận của node vào `instanceMatrix`**, nếu không cây sẽ sai cỡ. `instances.ts`: `InstancedMesh` theo model và mức chi tiết, chọn theo ô lưới 8 đơn vị và khung nhìn, ghi lại chỉ khi camera qua ô mới hoặc xoay quá 4°. `scenery3d.ts`: đủ `SceneryView`, dùng `propMotion.ts`.
3. `world3d/nature/decor.ts`: đặt trang trí bằng seed cố định. `regionDecor` hiện phụ thuộc cỡ ảnh 2D, nên viết bản thuần riêng (số lượng theo `REGION_DECOR`), có test.
4. `world3d/nature/occlusion.ts`: phép thử che khuất thuần và độ tan (3D §3.4).
5. `world3d/grass.ts`: cỏ cuộn theo người chơi (3D §4.2).
6. `lights.ts`: bể đèn điểm; nguồn lấy từ lồng đèn, trại, dung nham, pha lê, nấm.
7. Không khí tối thiểu cho mỗi vùng bằng hạt sẵn có: phấn hoa, bụi cát, tuyết rơi, tàn lửa, đom đóm. Thời tiết đủ ở D5.
8. **Mốc C:** cả 14 cảnh, mức `medium` và `high`, thêm `--yaw 135` cho `meadow-noon`, `forest`, `volcano-night`. Soi theo cột "Soi điểm gì" và ba câu: mỗi vùng có nhận ra ngay khi che chữ không; có chỗ nào trống hơn 6 đơn vị ở đồng cỏ không; người chơi có luôn nổi rõ trên nền không. Ít nhất 3 vòng.
9. Đo ngân sách theo `report.json`. Dự trù 150 lệnh vẽ ở mức vừa: đất 14, nước 6, trời và mây 2, cỏ 1, cây đá 34, trang trí 12, lượt bóng của cây đá 14, nhân vật gồm bóng 45, dấu và hiệu ứng 18 (tổng 146).

**Commit D2c.**

## Kế hoạch triển khai: D3 (asset-manager)

Bước 0 của D2 phải xong trước. Đây là việc **thuần hình ảnh kèm mã dựng hình**, thuộc asset-manager.

### D3a: bộ công cụ và ba con mẫu

1. **M1, làm đầu tiên:** `tools/models/lib/` (`sdf.ts`, `mesh.ts` surface nets và chiếu đỉnh, `paint.ts` tô màu và bóng tiếp xúc, `skin.ts`, `simplify.ts`, `glb.ts`, `index.ts`), `world3d/look/` (`index.ts`, `clay.ts`, `eye.ts`, `glow.ts`), `world3d/pals/index.ts` với hình tạm. Thuật toán và thông số: 3D §7.1. Ghi `M1: XONG`.
   - Bẫy đã gặp khi thử: `simplifyWithAttributes` báo lỗi khi số chỉ số đích lớn hơn số gốc (kẹp bằng `Math.min`); `Math.hypot` với `undefined` ra NaN làm mất cả phần; phải chờ `MeshoptEncoder.ready` và `MeshoptDecoder.ready`; `GLTFLoader` cần `MeshoptDecoder` từ `three/examples/jsm/libs/meshopt_decoder.module.js`.
   - Dùng chung geometry giữa các con cùng loài; nhân bản xương bằng `SkeletonUtils.clone`; material nhân bản cho mỗi con (để nháy, mờ riêng) nhưng cùng `customProgramCacheKey`.
2. `packages/client/models.html` và `src/models.ts`: trang xem model. Tham số `?show=<id|all>&clip=<tên>&t=<0..1>&yaw=&pitch=&lod=&light=noon|dusk|night&quality=`. Có xoay bằng chuột, danh sách clip, bật tắt xương. `window.__models = { ready, pose(id, clip, t, yaw, pitch, lod) }` cho script chụp.
3. `scripts/modelSheet.mjs`: Vite dev cổng 5199, Chromium qua `chromiumLaunchOptions()`, ra `shots/models/<id>.png` và `report.json` theo 3D §7.6. Phép đo IoU và ΔE76 là hàm thuần trong `modelSheetLib.mjs`, có test.
4. **Ba con mẫu:** `emberpup` (bốn chân, lông, lửa), `voltmouse` (hai chân, tai lớn, quả cầu sáng), `bubbloon` (lơ lửng, lớp trong). Mỗi con một file `tools/models/pals/<id>.ts`; bộ xương ở `tools/models/pals/plans.ts`.
5. `world3d/pals/`: `rig.ts` (nạp, clone, mắt, lod), `motion/` (hàm thuần cho từng dáng: `quad.ts`, `biped.ts`, `float.ts`...), `spring.ts`, `gait.ts` (bảng sải chân theo loài). Cử động của ba con: đủ danh sách 3D §7.5.
6. **Mốc D (agent chính xem ảnh trước khi cho làm tiếp):** `npm run models:sheet -- --only emberpup,voltmouse,bubbloon`. Tự soi theo câu hỏi ở 3D §7.6, ít nhất 4 vòng mỗi con, ghi số đo và điều đã sửa mỗi vòng vào `PROGRESS.md`. Bài học lần thử: màu dễ bị quá gắt dưới nắng (giảm bão hoà màu đỉnh trước khi giảm đèn); mắt hở nhiều lòng trắng trông hoảng hốt; đuôi lửa hay rời thân (cho phần gốc chồng vào thân ít nhất 0,03); miệng phải là ống bám mặt.

**Commit D3a.** Mốc D chưa đẹp thì không đi tiếp D3b: sửa công cụ rẻ hơn sửa 14 con.

### D3b: đủ bộ

1. Thứ tự (con mở dáng mới trước): `scorchtail`, `bogbloom`, `coralcrab`, `mothlume`, `leafkit`, `frostfang`, `boulderhorn`, `boss`, `cactoad`, `ripplefin`, `pebblet`. Tạo hình bắt buộc: 3D §7.4. Đọc ảnh gốc bằng Read trước khi dựng mỗi con.
2. `boss` dùng chung mô tả với `boulderhorn` qua tham số, không chép file.
3. Sau mỗi con: `models:sheet --only <id>`, ít nhất 3 vòng soi và sửa.
4. **Mốc E:** một ảnh cả 13 con đứng cạnh nhau đúng tỉ lệ (`--lineup`), một ảnh giờ tối (phát sáng), một ảnh cỡ trong game (60 px). Soi: cùng một phong cách, cùng kiểu mắt, không con nào lạc khỏi đàn.
5. `npm run models` chạy lại hai lần ra cùng nội dung.

**Commit D3b.**

## Giao thức

Không đổi `schema.ts`, `messages.ts`, `Profile`. Client gửi cùng các tin như hôm nay. `input` nay có thể mang hướng bất kỳ; server đã nhận vector bất kỳ qua `normalizeInput`. Góc camera không gửi đi, nên không mở ra đường gian lận nào mới.

## Test

**D2, unit** (`packages/client/src/world3d/*.test.ts`, không cần WebGL)

| File | Ca |
|---|---|
| `cameraInput.test.ts` | yaw 0 trả đúng giá trị vào cho 8 hướng phím; yaw 90°, 180°; độ dài không quá 1; bậc 1/64 vòng; vừa xoay vừa giữ phím không quá 20 tin/giây; kéo dưới 6 px không xoay; ngón joystick không xoay; ngón thứ hai trong 250 ms thành chụm và nhả joystick, sau 250 ms thì không |
| `cameraRig.test.ts` | `toScreen` của điểm nhìn nằm giữa theo chiều ngang; điểm sau camera trả false; `restingNameTop` ≥ 356 ở 390×844 và nằm trong màn ở 844×390; kẹp góc 15-65° và zoom 0,65-1,5 |
| `heightfield.test.ts` | dốc ≤ 0,35 trên mọi ô đi được; bãi xuất phát lệch ≤ 0,06; mép nước lệch `isSea` ≤ 0,5 đơn vị; đáy biển và hồ thấp hơn `WATER_Y`; hai lần nướng giống hệt nhau |
| `dayPalette.test.ts` | đúng các mốc; liền mạch ở 0 và 1; nắng về 0 ở 0,72; độ cao nguồn sáng luôn > 0 khi có cường độ |
| `quality.test.ts` | tên SwiftShader, llvmpipe ra `software`; tham số URL thắng; cảm ứng ra `medium`; `FrameGovernor` chỉ hạ, bỏ qua lúc tab ẩn và 3 giây đầu |
| `decor.test.ts`, `occlusion.test.ts`, `frameLoop.test.ts` | trang trí không nằm trong nước, bãi xuất phát hay vật cản; che khuất trước, sau, sát camera; `stop()` rồi `start()`, vẽ sau cùng, `remove` trong lúc chạy |

Thêm một test canh phụ thuộc: `view/types.ts` không import thư viện vẽ; các file luật ở D2a không import `pixi.js`, `three`.

**D2, e2e** (`tests/e2e/world3d.spec.ts`, không sửa spec cũ)

1. Vào `/?3d=1`: `frames` tăng, `canvas[data-engine]` có, không lỗi console, `debugInfo().view` là `3d` và `software`; giữ D thì `me.x` tăng (yaw 0).
2. Giữ X tới khi yaw đổi quá 60°, giữ W: hướng đi trên server khớp hướng nhìn (lệch ≤ 10°).
3. Hai người cùng thế giới, một bản 2D và một bản 3D: thấy nhau, vị trí khớp trong 4 px khi đứng yên.
4. 390×844 cảm ứng: kéo ở nửa phải thì yaw đổi và joystick không hiện; kéo ở nửa trái thì nhân vật đi và yaw không đổi.

Dùng hook `debug:*` và chờ theo `frames`, không chờ theo giờ.

**D3, unit**

- `tools/models/lib/*.test.ts`: cầu bán kính 1 ra lưới kín, sai số ≤ 0,01, pháp tuyến hướng ra; smooth-min không lõm sai dấu; trọng số cộng bằng 1, tối đa 4 xương; giản lược đạt số tam giác đích; ghi rồi đọc lại GLB còn đủ skin, xương, màu, tên.
- `tools/models/pals/models.test.ts`: duyệt mọi loài trong `PAL_SPECIES` (`packages/shared/src/pals.ts`) và `boss`: có GLB, đúng xương của dáng, đúng lớp, chân ở y = 0, cao 1 ± 0,02, số tam giác và tổng byte trong ngân sách, không NaN.
- `world3d/pals/*.test.ts`: mọi cử động với mọi dáng ở t = 0, 0,5, 1 không ra NaN, không đưa chân xuống dưới −0,03; chân trụ trượt ≤ 0,02 đơn vị trong một bước; lò xo tắt dần với dt 1/20 và 1/144; `createPalRig` với id lạ trả hình tạm.

## Tiêu chí hoàn thành

**D2a**
- [ ] `npm run typecheck`, `npm test`, `npm run test:e2e` qua, không sửa spec cũ. Ảnh `d2a-before` và `d2a-after` như nhau.
- [ ] Không file luật nào import thư viện vẽ (test canh).

**D2b, D2c**
- [ ] Không có `?3d=1` thì trang không tải mã Three.js trong lúc chơi (xem tab mạng trong e2e hoặc log yêu cầu). Service worker lưu sẵn thì được phép.
- [ ] `?3d=1` chơi được đủ vòng: đi, lướt, đánh, ném bóng, chặt cây, mở bảng, chết và hồi sinh, ngày đêm; không lỗi console.
- [ ] Camera đúng 3D §3 bằng chuột, phím, cảm ứng, ở 1280×720, 390×844, 844×390. Menu chuột phải không hiện trên canvas.
- [ ] Đủ 14 cảnh, mỗi cảnh đạt cột "Soi điểm gì"; `PROGRESS.md` ghi ít nhất 3 vòng soi cho mỗi mốc.
- [ ] Mức `medium`: mọi cảnh ≤ 150 lệnh vẽ, ≤ 300 nghìn tam giác. Mức `software`: ≤ 90 và ≤ 120 nghìn; thời gian mỗi khung ở `meadow-noon` ≤ bản 2D đo cùng lúc trên cùng máy.
- [ ] Đêm ngoài vùng đèn sáng trung bình ≥ 38/255. Vùng đỏ `warning`, `danger` đúng kích thước (lệch ≤ 2 px thế giới).
- [ ] Không cấp phát mỗi khung hình: đi 60 giây, số geometry và texture trong `renderer.info.memory` không tăng dần.

**D3**
- [ ] M1 giao trước, chữ ký đúng mục Giao diện chung.
- [ ] 13 loài và trùm: IoU, ΔE đạt 3D §7.6, hoặc ghi lý do; bảng ảnh trả lời "đạt" cho mọi câu hỏi soi.
- [ ] Đủ 16 cử động cho mọi con; mắt chớp; tai, đuôi có trễ.
- [ ] Ngân sách tam giác 3D §7.2; tổng thư mục `models/pals` ≤ 1,6 MB.
- [ ] `npm run models` cho kết quả lặp lại được.

**Cả hai, sau khi ghép**
- [ ] `?3d=1` thấy thú thật đi lại trong thế giới. Bộ `shots3d` chạy lại có thú trong `meadow-noon`, `volcano-night`, `phone`; bóng và màu của thú hợp với cảnh.
- [ ] Typecheck, unit, build, e2e đủ bộ. Tester chạy e2e chính thức khi **không** có agent nào khác đang dựng hình (cùng dùng 4 nhân máy nên sẽ có lỗi quá giờ giả).

## Rủi ro, câu hỏi mở

Không có mục "CHẶN:".

1. **Đẹp hay không phụ thuộc vòng soi ảnh.** Test không chấm được. Vì vậy có Mốc D dừng lại sau 3 con, và agent chính nên tự mở ảnh ở các mốc B, C, D, E.
2. **D2a đụng gần hết phần luật của client.** Chữ bay, thông báo, nhãn có nhiều e2e canh; làm từng file, chạy `npm run typecheck` sau mỗi file, không gộp với việc 3D.
3. **Tốc độ trên điện thoại thật chưa đo được ở đây**: chỉ có SwiftShader. Trần lệnh vẽ, tam giác và bộ tự hạ mức là lớp bảo vệ; cần người dùng thử trên máy thật sau D2c.
4. **Nhận nhầm GPU phần mềm** làm e2e chậm gấp nhiều lần (đo được: 223 ms một khung so với 24 ms). Có test tên và e2e kiểm `quality === "software"`.
5. **Hai agent một cây làm việc.** Bảng phân chia file là hàng rào; reviewer kiểm `git diff --stat` theo cột.
6. **Lượng tải tăng tạm thời** từ D2 tới D6: service worker lưu sẵn cả mã 2D lẫn 3D. Chấp nhận, D6 xoá.

Mặc định đã chọn, người dùng có thể đổi mà không phải làm lại: xoay camera bằng Z/X vì Q và E đã có việc; giữ hồ sơ người chơi khi "xoá dữ liệu cũ" (3D §9).

## Đề xuất cho TASKS.md

Tách để mỗi dòng là một vòng coder → tester → reviewer và một commit:

- D2 thành **D2.0** (gói và khung), **D2a** (tách phần vẽ), **D2b** (địa hình, nước, trời, camera), **D2c** (cây cỏ, vùng, đèn).
- D3 thành **D3a** (công cụ SDF và 3 con mẫu, có Mốc D), **D3b** (11 con còn lại gồm trùm).
- Thứ tự: D2.0; rồi D2a song song D3a; rồi D2b song song D3b; rồi D2c.
- D4 nên tách tương tự: **D4a** người chơi, **D4b** đồ vật và trang trí đợt 2.
- Việc cho người dùng sau D2c: mở `?3d=1` trên điện thoại thật, báo máy, độ mượt, cảm giác camera.
