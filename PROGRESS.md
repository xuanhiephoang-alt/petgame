# PROGRESS: dựng lại game thành 3D (D2, D3)

Kế hoạch: `PLAN.md`; thiết kế: `docs/design/3d.md`. Mỗi bên chỉ sửa (Edit) trong mục của mình, không ghi đè cả file.

## D2 (coder)

### Bước 0: coder
- [x] Gói: `three@~0.186.1` (cài 0.186.1) chuyển sang dependencies của `packages/client`; devDependencies gốc thêm `@types/three@~0.186.0` (0.186.0), `meshoptimizer@^1.3.0` (1.3.0), `@gltf-transform/core`, `extensions`, `functions` `^4.5.1` (4.5.1). Không gói cũ nào đổi phiên bản (so `package-lock.json` trước và sau).
- [x] Script `shots3d`, `models`, `models:nature`, `models:sheet`; `typecheck` thêm `tsc -p tools/models` (`package.json`). Bốn script mới chưa chạy được tới khi D2, D3 viết file tương ứng.
- [x] `tools/models/tsconfig.json`; `tools/models/nature/catalog.ts` (`NATURE`: 23 model, loại, chiều cao px). Đã đối chiếu bằng script tạm: khớp `HEIGHT` trong `art/nature.ts` và đủ mọi model cây, bụi, đá trong `defaultWorld().layout.props` (`Grass_*` không tính, cỏ làm riêng ở D2c).
- [x] `vitest.config.ts`: thêm `tools/models/**/*.test.ts`.
- [x] `scripts/viStrings.test.mjs`: `GUARDED` thêm `view`, `world3d`, chỉ hai thư mục này được bỏ qua khi chưa có; đường dẫn cũ mà mất thì test vẫn báo lỗi.
- `three` vẫn nằm ở `node_modules/three` của gốc, nên trang web `tools/photo3d` tìm thấy như cũ (pytest nhóm `web`, `server`, `vendor`: 6 qua). `scripts/` không import `three`.
- Bản build client trước và sau giống hệt từng byte.
- Lệch kế hoạch: không.
- Lưu ý: `@gltf-transform/functions` kéo theo `sharp` (Apache-2.0, kèm libvips LGPL), chỉ là gói phụ khi phát triển, không vào bản build.
- Lệnh đã chạy: typecheck ✓, test ✓ (914 test, 57 file, bằng trước khi sửa), build ✓. Chưa chạy e2e.

### D2a, vòng 1: coder
- [x] Bước 1: `packages/client/src/view/types.ts`, mọi giao diện ở 3D §5.2, chỉ `import type` từ `@petgame/shared`.
- [x] Bước 2: `game/view2d.ts`: `loadAssets2d()`, `createWorld2d(assets)`. Tạo các lớp vẽ, nhân vật, trại, rương; đổi `lift` thành `y - lift`; `setArtScale` và độ phân giải canvas chuyển từ `main.ts` vào đây.
- [x] Bước 3: `entities.ts`: `heading`, `show`, `fade`, `leaveTrail` (`ghost()` thành `protected`). `stage.ts`, `scenery.ts`, `aimMarker.ts`, `effects.ts`, `skillfx.ts` khai báo đúng giao diện.
- [x] Bước 4: `Game.ts`, `stateSync.ts`, `serverEvents.ts`, `controls.ts`, `hudBridge.ts`, `skillCasts.ts`, `labels.ts` đi qua `game.view`. `game.stage`, `game.scenery`, `game.effects` là getter trỏ vào `view`. `debugInfo()` thêm `view`. Đèn đêm của luật dùng lại object mỗi khung.
- [x] Bước 5: `main.ts`: `loadWorldView()`. Nhánh 3D tìm `world3d/index.ts` bằng `import.meta.glob`: chưa có file thì `?3d=1` vào 2D, có file thì tự rẽ sang `createWorld3d()`.
- [x] Bước 6, Mốc A: `d2a-before` chụp trước khi sửa, rồi `d2a-after`; 32 cảnh mỗi bộ, `--compare` 0 mục cần xem, sprite nền lệch tối đa 1 ở các cảnh đứng cùng chỗ. Đã mở ảnh từng cặp: chỉ khác thú đi lại, bóng mây, hạt, pha lửa, và ngoại hình ngẫu nhiên của người chơi.
  - `meadow-dusk` của bộ before lại là ban ngày. Do công cụ: server đồng bộ `dayTime` mỗi giây một lần, cảnh này đứng cùng chỗ với `meadow-day` nên có lúc chụp trước khi giờ mới tới. Chụp lại code cũ (bản sao HEAD trong scratchpad) 3 lần: 2 lần hoàng hôn, 1 lần ban ngày; ảnh hoàng hôn cũ và mới như nhau. Không sửa công cụ (ngoài phạm vi).
- [x] Bước 7: chỉ các file trong danh sách của PLAN.md còn import `pixi.js`. Test canh: `view/boundary.test.ts` (4 test), canh cả file mới thêm vào `game/`, `ui/`, và cấm file luật import file vẽ 2D.
- Thử thêm bằng script tạm: `?3d=1` vào 2D, không lỗi console; mọi hàm `EffectsView` và cả 30 chiêu gọi qua `game.view` chạy hết, không lỗi, không còn hiệu ứng sót; chặn chunk `view2d` thì hiện thẻ "Không tải được game" kèm Tải lại.
- Lệch kế hoạch:
  - `restingNameTop` (công thức 2D) ở lại `labelLayout.ts`, `Stage.restingNameTop` gọi nó: chuyển vào `view2d.ts` thì `labelLayout.test.ts` phải nạp PixiJS trong Node và phải sửa test cũ.
  - `WorldView.init` chưa có tham số `keys: CameraKeys`: phím camera là việc của D2b (bước 10), thêm lúc đó để không có hàm rỗng.
  - `fade()` của thú 2D chỉ làm mờ thân, và thú trong bóng chỉ ẩn thân (`root.visible`), bóng dưới đất ở lại: đúng như bản cũ.
  - `ui/wardrobe.ts` và sảnh vẫn dùng `art/doll.ts` (có PixiJS) tới D4, nên PixiJS còn nằm trong gói chính; ghi là ngoại lệ trong test canh.
- Sửa thêm một dòng ở `gallery.ts` theo chữ ký mới của `shield`.
- Cần agent chính: `docs/architecture.md` còn mô tả cách cũ (`game/stage.ts` với `liveHeight`/`liveZoom`, `lights()`, `ghost`), chưa có `view/` và `view2d.ts`; PLAN.md không cho D2 sửa `docs/`.
- Lệnh đã chạy: typecheck ✓, test ✓ (942 test, 62 file, gồm cả test của D3), build ✓, e2e ✓ (94/94, 11,0 phút, một lượt, không sửa spec).

### D2b, bước 1-9: coder (bước 10-15 chờ D2a commit)

- [x] `docs/architecture.md`: `view/`, `view2d.ts`, luật `game.view`, chỗ rẽ `?3d=1`, các tên đã đổi ở D2a.
- [x] Bước 1-4: `world3d/{coords,quality,cameraInput,cameraRig}.ts`. `cameraInput.ts` có thêm `InputPace` (giới hạn 20 tin/giây khi chỉ góc camera đổi) để `controls.ts` dùng ở bước 10.
- [x] Bước 5: `heightfield.ts`, `groundMap.ts`; `noiseTile.ts` (nhiễu lặp được, tạo bằng code), `groundTextures.ts` (đưa lên GPU, GLSL chung).
- [x] Bước 6-8: `palettes.ts`, `dayPalette.ts`, `frameLoop.ts`, `stage3d.ts`; `atmosphere.ts` (ghép giờ trong ngày với không khí của vùng: sương, phơi sáng, uniform chung).
- [x] Bước 9: `terrain.ts`, `water.ts`, `sky.ts`, `lights.ts`.
- Các vòng soi ảnh (trang thử ở scratchpad, Vite cổng 5198; chụp mức cao 1280×720, dọc 390×844 mức vừa, và mức phần mềm):
  1. Dựng lần đầu. Thấy: cỏ xanh gắt, mặt đất nhăn như thảm, mép đường mòn nhoè, trời chỉ là một dải phẳng, hoàng hôn xỉn.
  2. Tách đất trống (đường mòn, bãi) thành lớp riêng có mép cỏ tua; hai sắc cỏ kiểu nét cọ, hoa dại, vân cát, bãi biển theo màu từng vùng; bớt bão hoà và độ gồ.
  3. Vẽ lại trời cho đúng khoảng camera thấy được (chỉ vài độ trên chân trời): mây, sao, mặt trời và trăng khuyết hạ thấp; bùn đầm lầy.
  4. Trời bắt đầu ngay ở mép sương thay vì ở chân trời thật (trước đó hở một dải phẳng); nắng chiều bớt đỏ; nước ban đêm bớt gắt.
  5-6. Tuyết hết ám xanh lục; bản shader rút gọn cho mức thấp và phần mềm. 7. Đêm sáng thêm.
- Số đo: tải bản đồ độ cao và màu khoảng 1,2 giây trong Node trên máy này. Mức phần mềm ở 1280×720: trung vị 33-43 ms/khung (15 khung mỗi cảnh, lúc máy đang tải nặng). Mức cao: 16-38 lệnh vẽ, 36-85 nghìn tam giác (đất, nước, trời, 1-4 thú, cả lượt bóng; chưa có cây). Độ sáng trung bình cả ảnh đêm 59-65/255; góc ngoài đèn 52-56; riêng phần tư trên của ảnh dọc (cụm cây rợp) 37, dưới mốc 38 một chút.
- Lệch kế hoạch:
  - Lưới độ cao lên GPU bằng `R16F` lọc tuyến tính, không phải `R32F` + `texelFetch`: cùng mẫu, chỉ khác sai số làm tròn, không cần extension.
  - §2.2: hoàng hôn (0,68) nắng `#FFBD88` 2,7 thay `#FF9A5C` 2,0, trời/đất hắt `#B4AEE6`/`#A87A64` 1,45; đêm hắt 1,0 thay 0,80. Số cũ làm cỏ nâu tối. Nắng và trăng cũng đổi chỗ khi cùng tắt ở t = 0,97. Cần sửa bảng trong `docs/design/3d.md`.
  - Vị trí mặt trời, trăng **vẽ trên trời** thấp hơn hướng chiếu sáng thật, nếu không thì góc chếch 15° không bao giờ thấy chúng.
  - `Quality` thêm trường `plain`. Đất dùng Lambert ở mọi mức. Hậu kỳ mức cao (bloom, tối góc) chưa làm.
- **Kiểm tra:** 8 file test mới, 47 test, qua hết. `npm run typecheck` ✓. Không chạy build, e2e, shots, `npm test` cả bộ theo yêu cầu. Lúc chạy thấy `world3d/pals/rig.test.ts` (D3, đang sửa) hỏng 1 ca trượt chân của `voltmouse`, không thuộc phần này.
- Chưa kiểm: mất ngữ cảnh WebGL, tự hạ mức khi đang chơi, GPU thật.
- Ảnh: `shots/world-preview/` (15 ảnh). Ba thú trong ảnh là model của D3; chưa có cây, cỏ 3D (D2c).

## D3 (asset-manager)

M1: XONG

### D3a, mốc M1: bộ công cụ SDF và chất liệu
- [x] `tools/models/lib/` (`sdf`, `mesh`, `paint`, `details`, `skin`, `simplify`, `glb`, `build`, `types`, `index`): cách dùng nằm ở ví dụ đầu `index.ts`. `part(name, sdf, {bone, blend...})` tự tính `bounds`; `pair()` tạo hai bên; `coats(màu nền, [{where, paint, soft?}])` trả `color` và `edges`.
- [x] `world3d/look/`: đúng chữ ký; thêm `glassMaterial`, `eyeMaterial`, `DEFAULT_EYE`.
- [x] `world3d/pals/index.ts`: `loadPalModels`, `createPalRig` chạy được ngay với hình tạm, `restingMotion()` cho một `PalMotion` đứng yên.
- Thêm vào giao diện chung (đều là trường tuỳ chọn, code theo chữ ký cũ không phải sửa): `Part.carve`; `Layer.surface`, `strokes`, `patches`, `detail`; `ModelSpec.eyes`; `ClayOptions` không đổi, `glowMaterial` nhận thêm `fade`, `extend`; `PalMotion.air` (0..1, thú đi bộ đang được nhấc khỏi mặt đất).
- **Cho D2:** vị trí trong GLB là phân số 16 bit của tầm với model. Model cao quá 1 đơn vị thì node mang tỉ lệ, nên vẫn phải nhân ma trận node vào `instanceMatrix`. Tên mesh cây đá: `<tên>_lod0`, `<tên>_lod1`; lớp khác `clay` là `<tên>_<lớp>_lod<n>`.
- Lệnh: `npx vitest run tools/models/lib packages/client/src/world3d/look packages/client/src/world3d/pals` ✓ (18 test), `npx tsc -p tools/models` ✓, `npx tsc -p packages/client` ✓.

### D3a, Mốc D: trang xem model, script chụp, ba con mẫu (chờ duyệt ảnh, chưa làm D3b)
- [x] `packages/client/models.html`, `src/models.ts`: trang xem model, `window.__models`; `scripts/modelSheet.mjs`, `modelSheetLib.mjs` (+ test).
- [x] `tools/models/pals/` (`plans.ts`, `parts.ts`, `emberpup.ts`, `voltmouse.ts`, `bubbloon.ts`), GLB và `index.json` ở `packages/client/public/assets/models/pals/`.
- [x] `world3d/pals/`: `rig`, `skel`, `spring`, `gait`, `hull`, `flash`, `stars`, `clips`, `models`, `motion/{quad,biped,float}`: đủ 16 cử động cho ba con.
- [x] Test: `tools/models/pals/models.test.ts`, `world3d/pals/motion.test.ts` (đo điểm thấp nhất của lưới sau khi gắn xương, không đo xương).

| Con | IoU trước / bên / sau | ΔE lớn nhất | Tam giác lod0 / lod1 | GLB |
|---|---|---|---|---|
| emberpup | 0,878 / 0,854 / 0,888 | 12,8 (tai, bên) | 6798 / 1498 | 108,2 kB |
| voltmouse | 0,899 / 0,822 / 0,887 | 14,0 (tai, trước; sát giới hạn 14) | 6998 / 1578 | 115,3 kB |
| bubbloon | 0,914 / 0,753 / 0,897 | 13,4 (bụng, bên) | 7798 / 1578 | 95,6 kB |

IoU của thú lơ lửng được phép dịch dọc khi so (`bestOverlap(..., reachY)`): độ cao lúc bay không thuộc bản vẽ. Trước khi có bước này bubbloon chỉ đạt 0,649 / 0,561.

**Các vòng soi emberpup**
1. Màu tối và ngả vàng (kem ΔE 25-28); lõi lửa thành đốm tròn. Sửa: `seen()` bù ánh sáng, `addWarmth`, lõi lửa vẽ bằng shader.
2. Lửa đổ bóng lên đầu mình, tai văng quá mạnh, mắt loá. Sửa: chỉ lớp `clay` đổ bóng, giảm lực tai, mắt nhám hơn.
3. Miệng lúc cắn là mảng đen vuông, dưới cằm hở vệt cam. Sửa: miệng bo góc có lưỡi, thêm lông cổ.
4. Soi phim cử động: lúc ngất thân lún 0,25 xuống đất, mí nhắm lộ hình đĩa. Sửa: `hull.ts` đặt thân nằm đúng mặt đất, tai dưới gập lại, mí nhắm hẳn thì để lộ da thật.
5. Chóp lửa cụt phẳng, vệt sáng mảnh như vết nứt trong lửa. Sửa: `flame(..., taper)`, làm mờ chỗ lõi hẹp.

**Các vòng soi voltmouse**
1. Mặt nạ tai tô tối cả thân, màu xỉn. Sửa: `region()`, `seen()`.
2. Tai quay thẳng nên nhìn bên không thấy hồng, viền tai thành đa giác. Sửa: xoay tai ra ngoài, `borderPosts` giữ góc trên đường màu khi giản lược.
3. Má lem ở lod1, tay dính thân, bước chân dài quá so với chân ngắn. Sửa: má viền sắc, tay tách ra, sải chân 0,27 / 0,52.
4. Nhìn từ camera game mắt xếch, trông cau có. Sửa: trán đưa ra trước, mắt cao hơn và hướng lên, đầu ngẩng thêm; choáng thì mí cụp ngoài, lấy đà thì mí cụp trong.
5. Thiếu vằn hông so với bản vẽ, bụng nhìn bên xỉn. Sửa: `flankBands`, bụng tự sáng nhẹ.

**Các vòng soi bubbloon**
1. Vệt bóng nằm sai phía, màu nhạt. Sửa dấu ma trận trong `glass.ts`.
2. Bụng xám, vây và đuôi nhạt, vòng xoáy nhìn chéo chỉ thấy cạnh, mắt nhắm như đeo kính. Sửa màu, `CURL_TURN`, mí.
3. Lòng vòng xoáy rối, đuôi mỏng. Sửa: xoáy một vòng rưỡi còn một vòng một phần tư, thuỳ đuôi đầy hơn.
4. Từ camera game mặt nằm quá thấp, nhảy thì chúi. Sửa: ngả thân lên 0,2 rad, bớt chúi khi bơi và nhảy.
5. Ngất thì vây và đuôi lún đất. Sửa: gập vây dưới, bay cao thêm.

**Khác PLAN.md**
- Chớp mắt bằng mí vẽ trong shader, không co xương mắt. Mọi dáng có thêm xương `jaw` (miệng mở). Cử động `jump` dùng `dash`, `cheer` dùng `throw`. Lửa và quả cầu không đổ bóng.
- `flyer`, `frog`, `lizard`, `crab` mới có bộ xương trong `plans.ts`, chưa có hàm cử động (D3b). `models.test.ts` mới duyệt ba con trong `PALS`; D3b mở ra đủ loài và `boss`.

**Cần chú ý**
- Dung lượng: ba con trung bình 109 kB, nhân 14 file là khoảng 1,53 MB, vượt trần 1,4 MB. Đầu D3b phải giảm tam giác hoặc số bit.
- Cho D2: 3D §2 đặt nắng ở **tây bắc**, camera nhìn về bắc, nên mặt thú sẽ bị ngược sáng. Trang xem model và mọi số đo ở trên dùng nắng **tây nam**. Đề xuất đổi sang tây nam.
- Chưa thử trong thế giới thật của D2, chưa đo tốc độ, chưa chạy build và e2e (PLAN.md giao D2).

- Lệnh: `npm test` ✓ (968 test, 64 file), `npx tsc -p tools/models` ✓, `npx tsc -p packages/client` ✓, `npm run models` hai lần ra cùng mã băm ✓, `npm run models:sheet -- --only emberpup,voltmouse,bubbloon --look` ✓ không mục nào ngoài giới hạn.
- Ảnh: `shots/models/first-look.png`, `compare.png`, `emberpup.png`, `voltmouse.png`, `bubbloon.png`, số đo `report.json`.

### Sửa sau kiểm thử D3a vòng 1 (asset-manager)
- Lỗi 1, chân trụ trượt: không đổi hệ số chia mà khoá điểm chạm đất. `gait.ts`: hàm `footstep` (vị trí tính từ pha) thay bằng lớp `Foot` có trạng thái. Chân đang chống lùi đúng bằng quãng thân đi được trong khung đó, ở mọi tốc độ; chỉ rời chỗ khi nhấc lên. Lúc nhấc và lúc chạm rơi giữa hai khung thì tính cả phần lẻ. Chân tụt lại quá xa thì bước đuổi theo, không bị kéo. Khi dừng, chân nhấc bước về chỗ đứng (trước đây cũng bị kéo lê), tối đa 0,42 giây.
  - `rig.ts` đưa thêm `travel`, `cycle`, `home`; `motion/state.ts` giữ 4 `Foot`; `quad.ts`, `biped.ts` không còn nhân `foot.z` với `going`.
- Lỗi 2, emberpup lún chân khi nằm ngủ: `quad.ts` nâng chân thêm 0,012 khi ngủ, như tester đề nghị.
- Test thêm: `rig.test.ts` 7 test (trùm, boulderhorn đầu đàn, pebblet đầu đàn ở 0,4 đến 2 lần tốc độ thật; bắt đầu đi, đổi tốc độ, dừng rồi đi lại ở 12 thời điểm trong nhịp; chân về đúng chỗ sau khi dừng). Ba con to này chưa có model hoặc chưa có bản to, nên test dùng khung xương emberpup và voltmouse với cỡ và tốc độ của chúng; D3b chạy lại bằng model thật.
- `motion.test.ts`: 1 test của `footstep` viết lại thành 2 test cho `Foot` (chân lùi đúng bằng thân tới 10 chữ số, không nhảy khi nhấc và chạm; dừng thì về chỗ). Không nới giới hạn nào.
- Đã chạy: `npx vitest run packages/client/src/world3d/pals tools/models scripts/modelSheetLib.test.mjs` 68/68 qua; `npm run typecheck` sạch. Đã xem ảnh đi, chạy, ngủ của hai con. Chưa chạy `npm test` cả repo. Hình, GLB không đổi.

### Sửa sau kiểm thử D3a vòng 2 (asset-manager)
- Chân kéo dài khi một khung đi quá xa (`gait.ts`, `rig.ts`, `motion/quad.ts`, `motion/biped.ts`):
  - Khung nào đi quá 1/4 sải (giật khung, nhảy vị trí) thì không còn bước nào để theo: chân đặt lại vào đúng chỗ của nhịp hiện tại, mặt đất hay trên không, trong chính khung đó.
  - Giới hạn chân xa chỗ đứng (`farOf`) lấy theo bước dài nhất của loài, cả phía trước lẫn phía sau; tới giới hạn giữa khung thì tính là đã nhấc đúng lúc đó.
  - Tốc độ âm trước đây bị coi là đứng yên nên chân bị bỏ lại. Giờ thú bước lùi, chân trụ vẫn khoá xuống đất.
- Hai sửa an toàn của reviewer: `loadPalModels` không reject khi `index.json` là `null` hay không phải danh sách; `rig.ts` quên gồng dậm khi bị choáng, ngủ, trúng đòn, gục, hoặc sau 0,5 giây không có đòn nào.
- Kết quả đo test của tester ("legs keep their length"): qua cả 4 tình huống, không sửa test đó.
- Test thêm trong `rig.test.ts`: `index.json` hỏng 7 kiểu; dt 0,1 / 0,25 / 1 / 30 giây (mỗi khung, mỗi 7, mỗi 23 khung) và nhảy vị trí 0,3 đến 50 đơn vị cả hai chiều, cho 2 con ở 3 cỡ (thường, đầu đàn, trùm); bị đẩy lùi −0,5 đến −12; quên gồng dậm.
  - Mốc so là chân lúc chạy hết sải: cho phép 1,2 lần, riêng bị đẩy lùi 1,35 lần (hơn lúc chạy khoảng 0,035 chiều cao thân). Phép đo trượt bỏ qua khung đi quá 1/4 sải, vì chân được đặt lại ở khung đó; độ dài chân đo mọi khung.
- Đã xem ảnh từng khung lúc bị đẩy lùi (−2, −5) và ngay sau khi nhảy vị trí, cả hai con. GLB và hình không đổi.
- Đã chạy: `npx vitest run packages/client/src/world3d/pals tools/models scripts/modelSheetLib.test.mjs` 86/86 qua. `npm run typecheck`: chỉ còn 1 lỗi ở `packages/client/src/world3d/effects/markShapes.test.ts` (không thuộc D3, đang có người làm).

## Kiểm thử (tester)

### Kiểm thử D2.0 vòng 1: PASS
- typecheck ✓   test ✓ (914, 57 file)   build ✓   e2e ✓ (94/94, 10,3 phút, chạy một lượt, không test nào phải chạy lại)   photo3d ✓ (45, trong venv có đủ gói như CI; xem dưới)
- Tiêu chí hoàn thành (PLAN.md, Bước 0):
  - [x] Gói: đúng phiên bản yêu cầu. `npm ci --dry-run` thoát 0, lock khớp `package.json`. So lock với HEAD: thêm mục mới, không gói cũ nào đổi phiên bản hay bị xoá.
  - [x] Script và `typecheck` đúng PLAN.md. `shots3d`, `models`, `models:nature`, `models:sheet` chưa chạy thử vì file đích thuộc các bước sau.
  - [x] `catalog.ts`: đối chiếu lại bằng script tạm, 23 model khớp `HEIGHT`; model duy nhất của `defaultWorld()` không có trong bảng là 4 loại `Grass_*` (theo kế hoạch).
  - [x] `vitest.config.ts`, `viStrings.test.mjs`: đúng yêu cầu, đường dẫn cũ bị mất vẫn báo lỗi.
- Lỗi do D2.0: không có.
- Lưu ý môi trường (không do D2.0): `python -m pytest -q` bằng Python hệ thống ra 5 hỏng, 40 qua. Máy thiếu `scipy` (3 test báo `ModuleNotFoundError: No module named 'scipy'`) và `fast-simplification` (`test_full_pipeline_from_png_files`: `assert 21468 <= (3000 * 1.1)`; `test_objects_from_one_image_into_an_atlas`: `assert (3 == 1)`). Cài đủ gói như `ci.yml` vào venv tạm ngoài repo thì 45/45 qua. Diff không đụng `tools/photo3d`.
- Test đã thêm: không (Bước 0 chỉ có cấu hình và dữ liệu, PLAN.md không yêu cầu test mới).

### Kiểm thử D3a vòng 1: FAIL
- typecheck ✓ (`tools/models`, `packages/client`)   test ✗ (1026 test cả repo: 1024 qua, 2 hỏng, đều là test mới thêm ở vòng này cho lỗi 1 và 2)   build, e2e, shots: không chạy (D2a đang dùng `dist/` và cổng 2567)   photo3d không chạy
- Tiêu chí hoàn thành:
  - [x] Chữ ký đúng mục Giao diện chung: gán từng hàm vào kiểu chép từ PLAN.md, `tsc` sạch.
  - [x] `npm run models` chạy lại ra cùng SHA-256 cho cả 3 GLB và `index.json`; `--only voltmouse` cũng vậy.
  - [x] `npm run models:sheet` ra `report.json` giống hệt bản đã nộp, không mục nào ngoài giới hạn. Đã xem ảnh cả ba con.
  - [x] Trang xem model: 3 con, `boss` và id lạ, 16 cử động × 2 lod × 3 thời điểm đều vẽ ra hình (chỉ `vanish` ở t = 1 là trống, đúng ý). Không lỗi script hay shader; console chỉ có 404 `favicon.ico` và cảnh báo của SwiftShader.
  - [x] Không NaN, kể cả dt = 0 và dt = 5 giây.
  - [x] `dispose()` không rò: tạo và huỷ 96 con, số geometry (21), texture (3), chương trình (4) đứng yên từ lần đo đầu.
  - [x] `animate()`: 39 con, cử động trộn lẫn: 34-57 byte mỗi con mỗi khung, 0,5-0,6 ms cho cả 39 con. Mã có một closure và một phép tách mảng trong `Trail.step` (`spring.ts`), nhưng bỏ đi thì số đo không giảm, nên không tính là lỗi.
  - [ ] Chân trụ không trượt: lỗi 1.
  - [ ] Chân không xuống dưới −0,03: lỗi 2.
- Lỗi 1: chân trụ trượt khi đi chậm hoặc vừa bắt đầu đi. `npx vitest run packages/client/src/world3d/pals/rig.test.ts -t "walks slowly"` -> `expected 0.12927027329749485 to be less than 0.02`.
  - Ở tốc độ thật trong game (đi, và gấp 1,5, gấp 2) thì không trượt. Nhưng mỗi lần emberpup từ đứng yên bắt đầu đi, chân trước trái bị kéo lê 0,24 đơn vị (khoảng 8 px) trong 12 khung; voltmouse 0,14.
  - Nguyên nhân: `motion/quad.ts` và `motion/biped.ts` nhân `foot.z` với `going`, còn pha ở `rig.ts` (`s.phase = ...`) vẫn chia cho cả sải chân, nên khi `s.walk` < 1 chân lùi chậm hơn đất.
  - Thử trên bản sao: chia cho `s.stride * Math.max(0.2, s.walk)` thì test qua, bước đầu của emberpup còn khoảng 0,05.
  - Nên sửa trước D3b: với bảng dáng đi hiện tại, boulderhorn đầu đàn, trùm và pebblet đầu đàn đi thường ngày đã ở dưới ngưỡng `s.walk` = 1 nên sẽ trượt suốt.
- Lỗi 2 (nhỏ): emberpup lún hai chân sau lúc nằm xuống ngủ. `npx vitest run packages/client/src/world3d/pals/rig.test.ts -t "sinks"` -> `sleep: -0.034 at 0.55 s` (giới hạn −0,03; model cao 1, lod0).
  - Test cũ không thấy vì chỉ xem lod1 và t = 0, 0,5, 1 như PLAN.md ghi; ở ba thời điểm đó vẫn đạt.
  - Thử trên bản sao: thêm `y += 0.012 * s.sleep` cho chân trong `quad.ts` (`biped.ts` đã có 0,018) thì qua.
- Test đã thêm: `packages/client/src/world3d/pals/rig.test.ts` (14 test): GLB hỏng hoặc thiếu chỉ thay đúng con đó, độ lún của lưới lod0 suốt mọi cử động, trượt của mọi chân, `dispose`, bóng và lod, nháy và mờ riêng từng con, chớp mắt, dt bất thường, hình tạm đủ 16 cử động.
- Đột biến trên bản sao ngoài repo: 18 lỗi cố ý, test bắt được cả 18.
- Lưu ý, không tính lỗi: `voltmouse` tai trước ΔE đúng 14,0 và `bubbloon` mặt bên IoU 0,753 đều sát giới hạn. `models.ts` không `dispose()` `SkeletonHelper` khi đổi thú lúc đang bật xương (chỉ là trang phát triển).

### Kiểm thử D3a vòng 2: FAIL
- typecheck ✓   test ✗ (thư mục D3a: 72 test có sẵn đều qua, 2 test mới thêm ở vòng này hỏng, cùng một lỗi)   build, e2e, shots, photo3d: không chạy
- Hai lỗi vòng 1: đã sửa. Test vòng 1 không bị nới (chỉ thêm test và một dòng import). Hai test thay cho test `footstep` canh tương đương: vẫn kiểm chân lùi đúng bằng thân, không nhảy khi nhấc và chạm; thêm số bước, tỉ lệ chống đất và việc về chỗ khi dừng.
- Lỗi 1 (mới, do cách sửa vòng 1): chân kéo dài khi một khung có quãng đi lớn. `npx vitest run packages/client/src/world3d/pals/rig.test.ts -t "legs keep their length"`. Độ dài chân so với lúc đứng (đi, chạy bình thường tối đa khoảng 2,4 lần; giới hạn của test khoảng 3,5):

  | Tình huống | emberpup | voltmouse |
  |---|---|---|
  | Một khung 0,25 giây | 3,7 | 5,8 |
  | Một khung 30 giây | 234,9 | 1008,8 |
  | Nhảy vị trí 50 đơn vị, tốc độ tính theo khung đó | 178,7 | 565,8 |
  | Tốc độ âm (−6) trong 0,2 giây | 5,8 | 17,4 |

  - Tại `gait.ts`, `Foot.step`: giới hạn `-far * 2` chỉ áp ở đầu hàm. `this.from = this.z + g.travel * ...` và `this.z = this.to - g.travel * ...` cộng cả quãng đi mà không chặn; phía trước (`z` dương) không có giới hạn nào.
  - Code vòng 1 không bị: cùng các tình huống, chân tối đa khoảng 2,1 lần.
  - Trong game: `Game.ts` chặn dt ở 0,1 giây nên tab ẩn không gây ra. Đường dễ gặp là thú bị dời chỗ đột ngột: bản 2D tính tốc độ bằng quãng đường chia dt, nếu actor 3D làm vậy thì tốc độ vọt lên vài khung.
  - Thử trên bản sao: chặn `z` trong ±1,2 × `far` ở cả hai chỗ đó thì cả thư mục `world3d/pals` qua, không trượt thêm khi đi thường.
- Đạt: bắt đầu, dừng, đổi tốc độ, dừng/đi mỗi 3 khung, 20/30/144 khung/giây, dt không đều, dt = 0, đổi LOD mỗi khung: chân trụ trượt ≤ 0,001 đơn vị, không NaN, không lún. `animate()` 31-44 byte mỗi con mỗi khung (vòng 1: 34-57), 0,7-0,9 ms cho 39 con. GLB và `index.json` không đổi.
- Không tính lỗi: xoay tại chỗ thì chân xoay theo thân (trượt 0,70 đơn vị ở emberpup, 0,25 ở voltmouse với 4 rad/giây), chưa có bước xoay. Bị đẩy lùi mà tốc độ đưa vào vẫn dương thì chân bước ngược chiều; D2 nên đưa tốc độ 0 lúc đó.
- Đột biến vào mã mới, trên bản sao đã chặn `z`: 17 lỗi cố ý, bắt được 10. Bảy cái lọt: phần lẻ lúc nhấc chân, điều kiện `ready`, bước đuổi theo khi quá `-far`, ngắm lại điểm đáp, độ cao bước ngắn, điều kiện `home` khi nhấc, sải chân sai 20%. Không cái nào làm chân trượt quá giới hạn.
- Test đã thêm: `rig.test.ts`, "legs keep their length through long frames, jumps of place and being pushed back" (2 con).

### Kiểm thử D3a vòng 3: PASS
- typecheck ✓   test ✓ (90/90, 7 file thuộc D3a)   build, e2e, shots, photo3d: không chạy
- Lỗi vòng 2 đã sửa. Chạy lại cả bảng tình huống (khung 0,25 / 1 / 30 giây, nhảy vị trí, tốc độ vọt rồi giảm dần, bị đẩy lùi): chân dài tối đa 1,96 lần lúc đứng ở emberpup, 2,25 lần ở voltmouse, ngang lúc đi thường. Test "legs keep their length" không bị sửa.
- Lỗi vòng 1 vẫn đạt: bắt đầu, dừng, đi chậm, đổi tốc độ, lùi trượt ≤ 0,004 đơn vị; không lún, không NaN. `animate()` 13-33 byte mỗi con mỗi khung. Ba GLB không đổi.
- Đặt lại chân khi một khung đi quá 1/4 sải, đo ở tốc độ thật (đi, đuổi × 1,8, thú theo chủ 190 px/giây), 20/24/30/40/60 khung/giây:
  - emberpup: không lần nào chân đang chống bị dời quá 0,02 đơn vị.
  - voltmouse (nhỏ và nhanh nhất), khung đều: không lần nào.
  - voltmouse, khung lệch ±30%: ở 60 khung/giây không lần nào; ở 20-40 khung/giây có 0-3 lần dời 0,107 đơn vị trong 38-75 giây. Xấu nhất là 20 khung/giây ở 190 px/giây: 20 lần trong 75 giây, tối đa 0,6 đơn vị, khi mỗi khung thân đã đi 0,3 đơn vị.
  - Bỏ việc đặt lại thì tệ hơn: cùng trường hợp xấu nhất, 21% số lần đo chân bị dời quá 0,02. Kết luận: không gây giật đáng kể, giữ nguyên.
- Đột biến vào mã mới, trên bản sao: 9 lỗi cố ý, bắt được 8. Lọt: bỏ `m.dizzy || m.asleep` khi quên gồng dậm, vì test chờ tổng 0,6 giây nên mốc 0,5 giây đã quên thay. Code đúng, chỉ là test chưa canh riêng nhánh đó.
- Còn lại, không tính lỗi: xoay tại chỗ chân vẫn xoay theo thân; D2 phải đưa tốc độ âm (hoặc 0) khi thú bị đẩy lùi.
- Test đã thêm: không.

### Kiểm thử D2a vòng 1: PASS
- typecheck ✓   test ✓ (968, 64 file, gồm cả test của D3)   build ✓   e2e ✓ (94/94, 13,2 phút, một lượt, không chạy lại, không sửa spec)   photo3d (không chạy)
- Tiêu chí hoàn thành D2a:
  - [x] typecheck, test, e2e qua, không sửa spec cũ. Ảnh trước và sau như nhau: 32 cảnh có trong `d2a-before` lệch sprite nền tối đa 2, không cảnh nào bị đánh dấu.
  - [x] Không file luật nào import thư viện vẽ (test canh).
- Ảnh: `d2a-check` đủ 6 nhóm, 53 ảnh, 0 cảnh hỏng. `--compare` báo 21 mục, đều là "missing" vì `d2a-before` không có `skills`, `alpha`, `toasts`. Tôi chụp thêm `skills`, `alpha` từ code cũ: 9/12 cảnh đứng cùng chỗ, sprite nền bằng nhau; 3 cảnh thú đầu đàn đứng chỗ khác nên không so được số. `toasts` không có bản cũ để so. Đã mở 14 cặp ảnh: chỉ khác thú đi lại, bóng mây, ngoại hình ngẫu nhiên.
- Rò sprite, nhãn: không. 10 vòng, mỗi vòng dịch chuyển qua 4 chỗ xa rồi về, sinh và xoá thú, bấm ném, đánh, lướt, cất và gọi thú, đặt trại, một bạn vào đặt trại rồi rời. Số node ngoài thực thể đang có không đổi (`objects` 2891, `shadows` 0, `marks` 1, `air` 0, `weather` 497), nhãn thừa 0, hiệu ứng sót 0; bản cũ cho cùng số.
- Đứt kết nối: 3 lần ép đứt trong 10 vòng trên (vòng 3, 6, 9), đều nối lại; thú và thú đi theo khớp số với server, không lỗi console. Rời phòng bằng "Về sảnh" là tải lại trang nên không có gì để đếm.
- Test canh: đột biến trên bản sao, bắt 7/7 (`pixi.js`, `import type` từ `three`, `import()` động, `view/types.ts`, `palSprites`, `world3d`, file luật mới). Cây thật không bị đụng.
- `window.__petgame.game`: mọi tên e2e và shots đọc vẫn còn. `aimMarker`, `lighting`, `weather`, `ground`, `water`, `assets` không còn trên `Game`; không spec hay script nào dùng.
- Thời gian khung hình (trung vị 300 khung, 2 lượt xen kẽ, 2 chỗ): luật 0,6-0,8 ms cũ, 0,6-1,0 ms mới; vẽ 0,9-1,8 ms cũ, 0,7-1,5 ms mới; thực tế 45-60 ms và 44-55 ms một khung. Không thấy chậm đi, nhưng máy đang bận (tải 2,5-6) nên chỉ phát hiện được chênh lệch lớn.
- Lỗi: không có.
- Test đã thêm: không.
