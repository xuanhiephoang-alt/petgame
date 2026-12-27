# PLAN: T101 Trại sống

Thiết kế và **mọi con số**: `docs/design/camp.md`, viết tắt **C §x**. File này nói ai làm gì, ở file nào, theo thứ tự nào. Số trong C là yêu cầu bắt buộc; thấy sai thì báo, không tự đổi.

Kế hoạch D2/D3 cũ còn ở `git show 6c1baeb:PLAN.md`.

## Mục tiêu

- Người chơi đặt được rương, ổ nghỉ, bàn chế tạo, ruộng, lò nung quanh trại, bằng ngón tay hoặc bàn phím.
- Thấy thú tự đi chặt cây, đào đá, gieo, tưới, gặt, nhóm lò và vác đồ về.
- Có chuỗi đồ mới (quặng, thỏi, cuốc, kiếm, giáp sắt, bóng vàng, bánh mì) để đi xa hơn và bắt thú khó hơn.
- Thú, đồ, cấp trại và nhiệm vụ đã lưu còn nguyên.

## Phạm vi

**Làm**, mỗi phần một commit, xong phần nào chơi được phần đó:

| Phần | Người | Việc | Bắt đầu khi | Người dùng thấy |
|---|---|---|---|---|
| **a1** | coder | shared + server: thú làm việc thật; đặt, dời, gỡ rương và ổ; lưu | **ngay**, trong worktree riêng | thú chạy ra cây chặt rồi về lều (cả trên client hiện tại) |
| **M1** | asset-manager | model rương, ổ, 6 bó đồ vác | ngay | |
| **a2** | coder | client: bảng Trại, đặt công trình, thú vác đồ; bật trần kho, tặng rương | a1 xong và D4, D5 đã commit | tự xây trại |
| **b1** | coder | shared + server: ruộng, lò, mạch quặng, đồ mới | a1 xong; worktree riêng, song song với a2 | |
| **M2** | asset-manager | model bàn, ruộng, cây trồng, lò, mạch quặng, cuốc, kiếm, giáp sắt, bóng vàng | sau M1 | |
| **b2** | coder | client cho b1, bật công thức mới | a2, b1, M2 | lò, ruộng, đồ sắt |
| **c** | coder | nhiệm vụ mới, dọn, đo tải, tài liệu | b2 | được dẫn dắt từng bước |

Mỗi phần đi đủ vòng coder, tester, reviewer. Phần a2 là mốc đáng cho người dùng chơi thử đầu tiên.

**Không làm:** cấp nhân vật (T102), cưỡi thú (T103), loại bóng khác bóng vàng (T104), đói no và trại bị tấn công (T105), chia sẻ trại, đánh nhau giữa người chơi, tường, cửa, sàn. Không đụng cách bắt thú, chiêu, trùm ngoài `cooldownMs` của búa sắt. Bản 2D chỉ cần hình tạm không lỗi.

**Tránh dẫm chân:** cây làm việc chính đang có code client D4/D5 chưa commit. a1 và b1 **chỉ** sửa `packages/shared/**`, `packages/server/**`, và nơi test client gọi kiểu đổi (nếu có thì ghi vào PROGRESS.md, không tự sửa file đang dở của người khác).

## Thiết kế

Đọc C trước khi viết dòng code nào. Vài quyết định kỹ thuật không có trong C:

- **Không có tin nhắn riêng cho từng nhát chặt.** Client tự chạy nhịp 1,1 giây từ `Companion.task` và `Companion.site`. Đỡ khoảng 23 tin mỗi giây ở phòng đầy.
- **`Companion.task` chỉ có giá trị khi thú đã tới chỗ làm**; đang đi thì là `""`. `carry`, `carryN` có giá trị khi đang vác.
- **Vị trí thú thợ gửi lên state là số nguyên**, server giữ số lẻ riêng. Đo: 250 so với 450 byte mỗi nhịp cho 25 thú.
- **Mạch quặng là đá có cờ `ore`**, thêm vào **cuối** `layout.props`, sinh bằng bộ số ngẫu nhiên riêng. Số thứ tự cây đá cũ (`nodeId`) và vị trí cây, rương báu không đổi; client chưa cập nhật vẫn vẽ nó như tảng đá, nên không có vật cản tàng hình.
- **Trần kho và quà tặng rương bật ở a2**, không phải a1. Chưa có nút đặt rương mà đã chặn ở 40 thì người chơi bị thiệt.
- **Công thức và trang phục mới bật ở b2**, khi đã có model (test đòi mọi `wearables` có mesh).

## Kế hoạch triển khai

### a1. Thú làm việc thật, rương và ổ (shared + server)

**Shared**

1. `data/pals.json`, `pals.ts`: `workSkills` thành `Partial<Record<WorkSkill, 1 | 2 | 3>>` đúng bảng C §4.1.
2. `data/buildings.json` và `buildings.ts` mới: `BuildingKind`, bảng 5 loại (tên, icon, giá từng cái, số tối đa theo cấp trại, bán kính, chặn đường). Hàm thuần:
   - `buildingCost(kind, owned)`, `buildingCap(kind, campLevel)`;
   - `placeBlocker(kind, spot, ctx)` trả câu từ chối hoặc `undefined`, theo đúng thứ tự C §3.3. `ctx` nhận lều, công trình, lều người khác, lưới vật cản, địa hình, nguyên liệu, `ignoreId` (khi dời);
   - `snapSpot(pos)` lưới 8 px; `moveCamp(buildings, from, to, ctx)` trả vị trí mới từng cái và danh sách phải gỡ;
   - `freeCampSpot(...)` tìm chỗ gần nhất cho cả trại (vòng 1200 px, bước 32 px), dừng ở chỗ đầu tiên hợp lệ.
   - Bật `chest`, `nest` bằng danh sách `BUILDABLE`; server từ chối loại ngoài danh sách. b1 thêm 3 loại còn lại.
3. `jobs.ts` mới: `JOBS` (gốc giây, kỹ năng), `workMs(job, tier, level, campLevel, nests)`, `carryAmount(level)`, `chooseJob(pal, camp, claims, random)` theo C §4.3, `REST` (150 s, 8 s), `WORK_REACH` 480, `WORKER_SPEED` 70, `campNodes(layout, camp)`.
4. `work.ts`: bỏ `SKILL_OUTPUT`, `workOutput`, `workIntervalMs`, `workSpot`; giữ `RESOURCES`, `RESOURCE_INFO`. `crafting.ts`: bỏ `campSpeed`; `CRAFT_RANGE` 240; `offlineProduction` viết lại theo C §8 với tham số `room` (chỗ trống mỗi loại; a1 truyền 300 như cũ); `storageCap(chests)` theo C §6.
5. `collision.ts`: `LayeredGrid` cùng giao diện `CollisionGrid` (`circles`, `query`, `blocked`, `resolve`), gồm lưới nền và danh sách công trình `setExtra(circles)`.
6. `pathfind.ts`: `NavGrid.fork()` chép riêng `clearance` (120 KB), dùng chung `sea` và bộ nháp; `setExtra(circles)` phục hồi ô cũ từ bản nền rồi đóng dấu lại quanh công trình. `defaultNav()` không bao giờ bị sửa.
7. `schema.ts`, `messages.ts`, `notices.ts`: xem mục Giao thức. Câu từ chối ở C §3.3.

**Server**

8. `systems/building.ts` mới, class `Buildings`: `build`, `move`, `dismantle`, `loadFor(player, profile)`, `removeFor(sessionId)`, `refreshObstacles()` (dựng lại lớp công trình của lưới và nav, xoá đường đã nhớ, đẩy người và thú đang đè ra). `systems/camp.ts` `placeBase`: khoảng cách 320; đã có trại thì qua `moveCamp`.
9. `systems/workers.ts` mới, class `Workers`: máy trạng thái mỗi thú (tìm, đi, làm, vác về, nghỉ); `claims: Map<chỗ, palId>`; danh sách nút của mỗi trại tính một lần khi dựng hoặc dời. Đi bằng `room.paths.steer("c:" + id, ..., "work")`. Thời gian là mốc `clock.currentTime`, không đếm từng tick.
   - Thú đang giữ việc mà bị gọi về, chủ rời phòng, công trình bị gỡ: nhả mọi chỗ, bỏ đồ đang vác (chưa cộng vào ví).
   - Chọn việc tối đa 4 thú mỗi tick, thú không có việc hỏi lại sau 1 giây.
10. `systems/movement.ts`: nhánh `mode === "work"` gọi `workers.step(...)`. Vẫn nằm trong `tickCompanions` nên `tickOrder.test.ts` không đổi. `systems/party.ts`: `sendToWork`, `startWork`, `rest` nối vào `Workers`; bỏ `workSpotFor`.
11. `systems/combat.ts` `sheltered`: thêm thú `mode === "work"`; kiểm cả đường chiêu diện rộng của thú hoang.
12. `rooms/GameRoom.ts`: `obstacles` là `LayeredGrid`, `paths` dùng `defaultNav().fork()`; `onJoin` nạp công trình **trước** khi gọi `startWork`, xử lý trại trùng chỗ (C §8); `removePlayer` lưu rồi xoá công trình. Người chơi vào lại chỗ cũ được `resolve` khỏi công trình.
13. `persistence/store.ts`, `systems/saving.ts`: xem mục Giao thức.
14. `systems/debug.ts`: `debug:build { kind, x, y }` bỏ qua giá, `debug:workFast { factor }` chia thời gian làm (tối đa 20) cho test và ảnh chụp.

### M1. Model đợt đầu (asset-manager)

Thư mục mới `tools/models/buildings/**` và `packages/client/public/assets/models/buildings/**`, theo khuôn `tools/models/items`. Không sửa `items/`.

- `chest`: 3 mức đầy (nút `fill1..3`), nắp là nút riêng để bật mở. `nest`: ổ rơm viền vải màu chủ, thú to nhất (bán kính 20 px) nằm vừa.
- Bó đồ vác: gỗ, đá, quả, lúa, quặng, thỏi.
- Trần tam giác C §15; file ≤ 120 KB. Ảnh kiểm tra ban ngày và ban đêm, tự chê và sửa ít nhất 2 vòng. Rương gỗ đặt cạnh rương báu phải phân biệt được ngay.

### a2. Client: xây trại (cần D4, D5 đã commit)

1. Server trước: bật `storageCap` cho thú và lúc vắng; `campGift` (C §12); giá trại 2 mới trong `recipes.json` (**trại 3 giữ giá cũ tới b2** vì chưa có thỏi).
2. `game/buildMode.ts` mới: trạng thái đang đặt (loại, hướng, vị trí, lý do), dùng `placeBlocker` của shared; không gửi gì tới khi bấm Đặt. Thoát theo C §10.2.
3. `ui/camp.ts` mới: bảng Trại, theo khuôn `ui/crafting.ts`; liệt kê theo danh sách `CAMP_PANEL` của client (a2: rương, ổ). `ui/hud.ts`: nút 🏕️ mở bảng khi đã có trại, chấm vàng khi kho đầy; ba nút Đặt, Xoay, Thôi thế chỗ cụm nút đánh; nút tròn cạnh công trình. `ui/keyboard.ts`: Space, Enter, R, Escape, B, F.
4. `view/types.ts`: `BuildingView { place, update, bump, destroy }`, `SceneryView.workHit(index)`, `PalView` thêm `setCarry(kind, n)` và ngủ; `WorldView.ghost(kind | "")`. `game/stateSync.ts`: thêm, đổi, xoá công trình; cập nhật `LayeredGrid` của `Game` cho dự đoán.
5. `world3d/actors/buildings3d.ts`: một `BatchedMesh` cho mọi công trình, một cho đồ vác; chưa có model thì khối tạm từ `things.ts`. `view2d`: hình tròn màu có icon.
6. Thú thợ: khi có `task` thì quay mặt vào `site` và chạy nhịp 1,1 giây; tiếng chỉ phát trong 400 px. `serverEvents.ts` `Produced`: nắp rương bật, chữ "+n" ở rương.
7. `ui/party.ts`: hiện tay nghề (hình và số sao 1-3) để người chơi biết giao ai.
8. e2e và `scripts/shots3d.mjs`: chỗ bấm `.base-btn` lần hai nay mở bảng.

### b1. Ruộng, lò, quặng (shared + server)

1. `work.ts`: thêm `ore`, `ingot`, `wheat` vào `RESOURCES`. `resourcesShown` cho HUD chỉ ba loại cũ (`ui/hud.ts` đang lặp `RESOURCES`: phần sửa này nằm trong commit b1, một dòng, làm sau khi D4 commit; nếu chưa commit thì b1 chờ ở bước này).
   - `rollChestLoot` và `palDrops` giữ nguyên ba loại cũ.
2. `buildings.ts`: `BUILDABLE` thêm `bench`, `field`, `furnace`. `farm.ts` mới: `fieldStage(plantedAt, wateredAt, now)`, `fieldNext(...)`. `smelt.ts` mới: tốc độ lò theo thợ, quạt, chủ đứng gần.
3. `worldgen.ts`: 36 mạch quặng, `Prop.ore`; `gathering.ts`: `NodeKind` thêm `"ore"`, 5 đòn, 180 giây. `gatherAmount`: cuốc và búa gấp đôi cho đá, quặng.
4. `jobs.ts`: gieo, tưới, gặt, nhóm lửa, quay, làm nguội, khuân; xác suất quặng.
5. `crafting.ts`: `ITEMS` thêm `goldBalls`, `bread`; `Recipe.bench?: boolean`; `GOLD_BALL_BONUS` 2,2; `craftBlocker` kiểm bàn. `capture.ts`, `messages.ts`: ném bóng gửi `ball: "" | "great" | "gold"` (server vẫn hiểu cờ cũ).
6. Server: `systems/production.ts` mới (ruộng, lò; đơn hàng, huỷ, quạt, tự nhặt thỏi trong 48 px). `combat.ts` `handleAttack`: thứ tự thú, bụi quả, ruộng của mình, lò, cây đá. `camp.ts` `eat`: chọn bánh mì hay quả (C §7), mỗi loại một thời gian chờ.
7. Vắng mặt cho ruộng, lò (C §8).

### M2. Model đợt hai (asset-manager)

Bàn, đất ruộng, cây lúa và quả 3 giai đoạn, lò (nút `glow` cho lửa), mạch quặng. Cuốc, kiếm, giáp sắt theo khuôn đồ đội D4a, đủ mức gần và xa. Bóng vàng theo khuôn hai bóng cũ. Trần C §15; `buildings.glb` cả hai đợt ≤ 250 KB. Mạch quặng phải thấy được từ xa giữa đá thường (ánh cam, không phát sáng ban ngày).

### b2. Client cho b1

1. `recipes.json`, `wearables.json`: 5 công thức, 3 trang phục, giá trại 3, búa 600 ms.
2. `ui/camp.ts`: thêm 3 thẻ; bảng nhỏ của lò và ruộng (C §10.3). `ui/crafting.ts`: hiện quặng, thỏi, lúa; ghi "cần bàn".
3. Hình: ruộng 4 giai đoạn, lửa và khói lò (≤ 1 đèn điểm mỗi lò, lấy trong hạn mức có sẵn), thanh tiến độ, mạch quặng thay đá tạm.
4. Nút Bóng xoay ba loại, nút Ăn đổi hình.

### c. Nhiệm vụ, dọn, đo

1. `quests.ts`: 33 mục C §11.2; `QUEST_ORDER_V1`; sự kiện `build`, `reap`, `smelt`, `ore`, `expert`; `currentQuest(done)`. `catchUpQuest` tính việc đã làm, lặp tới khi không còn mục nào xong sẵn.
2. `store.ts`: `quest` dạng mới; đọc được dạng cũ. `debug:quest` nhận thêm `id`; e2e đổi số thứ tự cứng (0, 3, 15, 16) sang `id`.
3. Đo tải: 5 người, 60 công trình, 25 thú, 5 phút, so với commit trước a1.
4. Tài liệu: `docs/architecture.md`, `docs/design/pals.md` (tay nghề, số nhiệm vụ), `multiplayer.md` (trại dời tạm), `hud.md` (bảng Trại, phím B, F).
5. Đo lại nhịp chơi: thời gian đến trại 2, thỏi đầu, trại 3. Lệch quá 30% so với C §2 thì báo để chỉnh số.

## Giao thức

**State**

| Chỗ | Trường | Phần |
|---|---|---|
| `GameState.buildings` | `MapSchema<Building>` | a1 |
| `Building` | `ownerId`, `kind`, `x`, `y`, `turn` (0-7) | a1 |
| | `crop`, `stage` (0 trống, 1 gieo, 2 lớn, 3 chín), `left`, `ready`, `progress` (0-20, tức bước 5%) | b1 |
| `Companion` | `task`, `site`, `carry`, `carryN` | a1 |
| | `task = "sleep"` khi nghỉ, `"full"` khi kho đầy | a1 |
| `Player` | `ore`, `ingot`, `wheat`, `goldBalls`, `bread` | b1 |

Trần kho tính ở client từ số rương trong state, không cần trường riêng.

**Tin từ client**, đều qua `present(...)`, server kiểm lại tất cả:

| Tin | Kiểm |
|---|---|
| `build { kind, x, y, turn }` | loại thuộc `BUILDABLE`; số hữu hạn; tự làm tròn lưới; người cách chỗ đặt ≤ 128 px; `placeBlocker`; cách lần trước ≥ 150 ms |
| `moveBuilding { id, x, y, turn }` | chủ; các điều trên trừ giá |
| `dismantle { id }` | chủ; đứng trong 240 px quanh lều |
| `order { id, count }`, `cancelOrder { id }` | chủ; là lò; `count` nguyên 1-10; đủ quặng, gỗ; hàng chờ cộng thỏi chưa lấy ≤ 10; đứng ở trại |
| `setCrop { id, crop }` | chủ; là ruộng; `wheat` hoặc `berries` |

`placeBase` giữ nguyên tên: đã có trại thì là dời trại.

**Hồ sơ** (`Profile`, mọi trường thiếu đều có mặc định, hồ sơ cũ đọc được):

| Trường | Đọc |
|---|---|
| `buildings: { kind, dx, dy, turn, crop?, stage?, left?, ready?, sinceMs? }[]` | toạ độ **so với lều**; bỏ loại lạ, số hỏng; cắt theo số tối đa của cấp trại; nằm ngoài 240 px thì bỏ và hoàn giá |
| `resources`, `items` thêm loại mới | thiếu là 0 |
| `campGift: boolean` | hồ sơ cũ có trại: `false`, nhận quà rồi thành `true`; hồ sơ mới: `true` |
| `quest: { done, progress }` (c) | dạng `{ index, progress }` đổi qua `QUEST_ORDER_V1`; id lạ thì bỏ |

- Trại đang dời tạm: lưu vị trí lều **gốc**, tới khi người chơi tự xây, dời hay gỡ.
- Quay về bản code cũ sau phần c thì chuỗi nhiệm vụ về đầu (bản cũ không đọc được `done`). Để tránh, c ghi kèm `index`, `progress` kiểu cũ: `index` là số mục đầu liên tiếp của `QUEST_ORDER_V1` đã xong.

## Test

**Unit (shared)**
- `buildings.test.ts`: từng lý do từ chối, đúng thứ tự; giá và số tối đa; khe 40 px (đặt ngẫu nhiên 200 trại đầy: từ lều luôn có đường ra ngoài 300 px cho thân 20 px); `moveCamp` không mất cái nào mà không báo; `freeCampSpot`.
- `jobs.test.ts`: bảng tốc độ C §4.2 đúng ±2%; mọi loài, có hoặc không có cây đá, đều có việc khi kho còn chỗ; Leafkit một mình vẫn chăm ruộng; kho đầy thì đổi loại; hai con không nhận một chỗ.
- `collision.test.ts`, `pathfind.test.ts`: thêm rồi bỏ công trình trả lưới về y hệt bản nền; `defaultNav()` không đổi.
- `crafting.test.ts`: vắng mặt theo C §8, không vượt chỗ trống, không trừ đồ đang vượt trần.
- b1: `farm.test.ts`, `smelt.test.ts`; `worldgen.test.ts`: cây, đá, rương báu, bụi quả **giống hệt trước** khi thêm quặng (so mã băm), đủ 12 mạch mỗi vùng và đều đi tới được.
- c: `quests.test.ts`: với mỗi `index` 0-17 của hồ sơ cũ, không mất tiến độ, không thưởng lại, đi hết chuỗi được.

**Tích hợp (`GameRoom.test.ts`, file mới `systems/camp.test.ts`)**
- Thú đi tới cây, làm, về rương, ví tăng đúng số; vị trí gửi đi là số nguyên; cây không vào `felled`.
- Gọi về giữa chừng, chủ rớt mạng, chủ rời phòng: không giữ chỗ, không cộng thừa.
- Thú thợ không bị nhắm, không mất máu vì chiêu diện rộng.
- Xây, dời, gỡ: sai chủ, xa, hết đồ, số `NaN`, quá nhanh, quá số tối đa. Gỡ rồi đặt 20 lần thì ví không đổi.
- Lưu rồi vào lại: đủ công trình, đúng chỗ. Hai hồ sơ cùng chỗ trại: người sau dời tạm, hồ sơ giữ chỗ gốc.
- a2: hồ sơ cũ có 500 gỗ còn đủ 500, được một rương đúng một lần.
- b1: đặt nung trả ngay, huỷ hoàn đủ; người lạ quạt được mà không nhặt được; ruộng qua đủ vòng.
- Sửa các test cũ về cộng tài nguyên cạnh lều (khoảng dòng 583-612, 680-705, 4377-4405) theo luật mới; không xoá ý kiểm tra.

**E2E**
- a2, một test ở 390×844 và một ở 1280×720: mở bảng, đặt rương bằng nút, xoay, thôi, dời; client và server cùng vị trí khi đi đâm vào rương; nút ≥ 44 px, không đè nhau; thú vác đồ về.
- b2: đặt lò (cho đồ bằng `debug:give`), nung một thỏi, làm cuốc.
- Sửa `multiplayer.spec.ts` (khoảng dòng 112, 149) và `touchTargets.spec.ts`.

## Tiêu chí hoàn thành

**Mọi phần:** `npm run typecheck`, `npm test`, `npm run build`, e2e xanh; không tắt test nào; không thêm vòng import (`imports.test.ts`); chữ mới nằm trong `NOTICES` hoặc `strings.ts`.

**a1**
- [ ] Một thú cấp 1 bậc 2 trong đồng cỏ mang về gỗ ở tốc độ C §4.2 (±20%, đo 5 phút giờ giả lập).
- [ ] Trại ở đầm lầy và núi lửa không có con nào đứng không khi kho còn chỗ.
- [ ] 25 thú, 5 trại: tick trung bình tăng ≤ 0,3 ms, lần dài nhất ≤ 5 ms.
- [ ] Hồ sơ thật kiểu cũ đọc được, ghi lại, đọc lại giống nhau.

**M1, M2**
- [ ] Trong trần tam giác và dung lượng; agent chính duyệt ảnh trước khi commit.

**a2**
- [ ] Từ lúc bấm 🏕️ tới lúc có rương: tối đa 3 lần chạm (không tính đi lại).
- [ ] Không giật lùi khi đi sát rương ở độ trễ 150 ms.
- [ ] Thêm ≤ 8 lệnh vẽ, ≤ 18 nghìn tam giác cho một trại đầy; tổng cảnh vẫn trong trần của mức vừa.
- [ ] Ảnh dọc, ngang, desktop: lúc đặt, bảng Trại, thú vác đồ, thú ngủ.
- [ ] Hồ sơ cũ: không mất món nào, một rương, một thông báo.

**b1, b2**
- [ ] Đi được trọn chuỗi quặng, thỏi, cuốc sắt chỉ bằng thao tác người chơi, kể cả khi không có thú hệ lửa.
- [ ] Một mẻ 10 thỏi không bao giờ mất nguyên liệu khi huỷ, gỡ lò, rời phòng hay sập server sau khi lưu.

**c**
- [ ] Hồ sơ cũ ở mọi vị trí 0-17 tiếp tục đúng.
- [ ] Tải: băng thông mỗi người thêm ≤ 3 kB/s, tick ≤ 0,3 ms với cả ruộng và lò.

## Rủi ro, câu hỏi mở

Không có mục "CHẶN:". Mọi quyết định đều đảo lại được và không làm hỏng hồ sơ.

| Rủi ro | Xử lý |
|---|---|
| a2 đợi D4, D5 commit; D4a đang chờ trả lời Q2 | a1, b1, M1 không phụ thuộc. Nếu Q2 kéo dài: đề xuất commit phần D4b, D5 trước để a2 bắt đầu |
| Mức vừa đã dùng khoảng 256 nghìn trên 300 nghìn tam giác | một trại đầy 15-18 nghìn, còn vừa; hai trại sát nhau thì giảm tầm vẽ gần của công trình trước, rồi mới tới bóng |
| Người chơi cũ có trại 3 chưa dựng ổ: thú cấp 5-9 chậm hơn, nặng nhất còn khoảng 60% | chấp nhận, bù bằng ổ và sức khuân (C §12). Cần nhẹ hơn thì tặng thêm một ổ, chỉ đổi một dòng |
| Vắng mặt nhận ít hơn nhiều so với nay | có chủ ý (C §12); người dùng muốn rộng tay hơn thì tăng trần rương |
| Vật cản mới lệch giữa client và server trong khoảng một nhịp | đẩy ra bằng `resolve` hai phía; có test đi sát rương |
| Tốc độ khai thác của người (35-50 mỗi phút) là giả định | đo lại ở phần c |

**Nên cho người dùng biết, không cần chờ trả lời:** người chơi khác chỉ xem và quạt lò giúp được, không lấy được đồ. Nếu người dùng muốn trại chung cho cả nhóm thì đó là nhiệm vụ riêng.

## Đề xuất cho `TASKS.md`

Tách T101 thành:
- **T101a1** thú làm việc thật, rương, ổ (shared, server): làm ngay trong worktree
- **T101m1** model rương, ổ, đồ vác (asset-manager): làm ngay
- **T101a2** xây trại trên client: chờ D4, D5
- **T101b1** ruộng, lò, quặng (shared, server): sau a1
- **T101m2** model bàn, ruộng, lò, mạch quặng, đồ sắt, bóng vàng (asset-manager): sau m1
- **T101b2** client ruộng, lò, đồ mới
- **T101c** nhiệm vụ mới, đo tải, tài liệu

Ghi thêm vào T102: cung sắt và bánh thú (số đã có trong `BALANCE.md`) làm phần thưởng lên cấp; kinh nghiệm xây tính theo số cái cao nhất từng có. Ghi vào T103: phím G, yên cương làm bằng thỏi.
