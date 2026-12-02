# PLAN: T46 Hook `debug:clearPals` cho e2e (và T46b)

Code đọc ở `1f1783f` ("Start T46 before T47 (TASKS order)"). Nguồn:
- dòng T46 và T85 trong `TASKS.md`;
- `packages/server/src/systems/debug.ts` (`registerDebugHooks`: mẫu của mọi hook `debug:*`);
- `rooms/GameRoom.ts` (`if (process.env.PETGAME_DEBUG === "1") registerDebugHooks(this)` trong `onCreate`);
- `systems/wild.ts`:
  - `removePal`: đường dọn duy nhất (brains, aggro, choáng, trói, bỏ chạy, trong bóng, khiên, chiêu, đường đi); với thú đầu đàn thì hẹn hiện lại sau `ALPHA.respawnMs`; với trùm chỉ tắt `bossReturning`, không hẹn hiện lại;
  - `tickRespawn` (bù tới `WILD_PAL_TARGET` 80, mỗi `PAL_RESPAWN_MS` 5 s một con, ở chỗ ngẫu nhiên trên đất);
- `shared/src/combat.ts` (`AGGRESSIVE_SIGHT` 120, `BITE_KNOCKBACK` 16);
- `GameRoom.test.ts` (test hook `debug:xp`: bật bằng `vi.stubEnv("PETGAME_DEBUG", "1")`, và bản "không có trên server thật");
- `tests/e2e/reconnect.spec.ts`, `toasts.spec.ts`, `buttons.spec.ts`, `touchTargets.spec.ts`;
- `docs/architecture.md` (danh sách hook), `CLAUDE.md` (danh sách hook ở mục Kiến trúc).

**Người làm: coder.**

**Không được sửa** `tests/e2e/multiplayer.spec.ts`, `packages/client/src/game/labelLayout.ts`, `labelLayout.test.ts`. Không chạy `git stash`. Các test lướt, chiêu và `keys:` cần hook này đều nằm trong `multiplayer.spec.ts`, nên phần dùng hook ở đó tách sang **T46b**, chờ Q1 (T63).

## Mục tiêu

Test và công cụ chụp ảnh (T85) dọn được thú hoang quanh người chơi trước khi đứng lâu một chỗ. Cú cắn (đẩy lùi 16 px) hay trận đánh do thú đi theo gây ra không làm lệch vị trí, thông báo hay cảnh nữa. Hook chỉ có khi `PETGAME_DEBUG=1`, như mọi hook `debug:*`.

## Phạm vi

**T46 làm:**
- hook `debug:clearPals` trong `systems/debug.ts`;
- test tích hợp;
- dùng hook trong `tests/e2e/reconnect.spec.ts` (Thiết kế 3);
- tài liệu (`architecture.md`; câu chính xác cho `CLAUDE.md`).

**T46b (chờ Q1):** gọi `debug:clearPals` trong các test lướt, chiêu và `keys:` của `multiplayer.spec.ts`, ở chỗ chúng đứng tại `{3150, 2500}`.

**KHÔNG làm:**
- không đổi `removePal`, `tickRespawn` hay AI;
- không chặn thú hiện lại;
- không thêm tin trả lời;
- không đổi client;
- không dùng hook trong `scripts/shots` (việc của T85).

## Thiết kế

### 1. Hook `debug:clearPals`

`room.onMessage("debug:clearPals", (client, message?: { radius?: number }) => { … })`, đặt trong `registerDebugHooks`, cạnh `debug:spawnPal`. Như vậy hook chỉ được đăng ký khi `PETGAME_DEBUG === "1"`, cùng một chỗ chặn với mọi hook khác. JSDoc/chú thích tiếng Anh: "Test hook (never enabled in production): takes the wild pals within `radius` of the sender out of the world, so a test can stand still without being bitten; they come back through the normal spawner."

**Bảng hằng số** (đầu `debug.ts`, kèm JSDoc; số của công cụ thử, không phải số cân bằng):

| Tên | Giá trị | Lý do |
|---|---|---|
| `CLEAR_PALS.radius` | 600 | Mặc định: 5 lần tầm nhìn của thú hung dữ (`AGGRESSIVE_SIGHT` 120), và rộng hơn nửa khung hình desktop (640 × 360 px quanh người chơi) theo chiều dọc. Thú ngoài vòng này phải đi khá lâu mới tới. |
| `CLEAR_PALS.maxRadius` | 2000 | Trần: khoảng một phần ba bề rộng thế giới (6400 px). Một lần gọi không xoá sạch cả bản đồ, nên test không vô tình bỏ mất thú hoang ở chỗ khác. |

**Kiểm đầu vào** (như các hook khác):
- người gửi phải có `player`, không thì thôi;
- `message?.radius` là số hữu hạn thì kẹp vào `[0, CLEAR_PALS.maxRadius]`; không phải số, `NaN`, vô cực hay không có thì dùng `CLEAR_PALS.radius`.

**Cái gì là "thú hoang" ở đây.** Duyệt `room.state.pals` (chỉ chứa thú hoang; thú đi theo nằm ở `state.companions` nên không bao giờ bị đụng). Chọn con nào thoả **cả bốn**:
- `!pal.boss`: trùm là duy nhất trong thế giới. `removePal` không hẹn trùm hiện lại (chỉ `defeatBoss` hẹn), nên xoá nó là mất trùm tới khi phòng đóng, làm hỏng nhiệm vụ "hạ trùm" và mọi test trùm.
- `!pal.alpha`: thú đầu đàn gắn với hang của vùng và nhiệm vụ "thú đầu đàn". `removePal` có hẹn nó hiện lại, nhưng một lần dọn vô tình làm hang trống `ALPHA.respawnMs`. Test nào cần không có thú đầu đàn thì tránh hang, như hôm nay. Chỗ đứng của test (`{3150, 2500}`, giữa đồng cỏ) xa mọi hang.
- `!room.inBall.has(id)`: thú đang nằm trong bóng (lần bắt trượt đang lắc) là việc bắt đang dở. Kết quả đã gửi, client đang vẽ bóng lắc; xoá đi thì bóng vỡ ra không có thú.
- `distance(player, pal) <= radius`.

**Cách xoá:**
- gom id trước, rồi mới gọi `room.wild.removePal(id)` cho từng con (không xoá khỏi `MapSchema` trong lúc đang duyệt);
- `removePal` là đường dọn đầy đủ hiện có, nên không sót `Map` nào (não AI, aggro, gồng, chiêu đang bay, đường đi).

**Thú hiện lại:** theo đường thường. `tickRespawn` bù dần tới `WILD_PAL_TARGET`, mỗi `PAL_RESPAWN_MS` một con, ở chỗ ngẫu nhiên trên đất. Không có vùng cấm quanh người chơi: hook không đổi luật thế giới. Một con mới rơi vào vòng 600 px chỉ khoảng 3,7% mỗi lần (π · 600² so với 6400 × 4800, chưa trừ biển). Test cần yên lâu thì gọi lại hook.

**Nhiệm vụ, bắt thú, phần thưởng:** `removePal` không phát sự kiện nhiệm vụ, không cho XP, không rơi đồ, không gửi thông báo, không đụng `bossHelpers`. Vì vậy dọn thú:
- không tiến nhiệm vụ "bắt", "hạ", "thú đầu đàn", "trùm";
- không đổi đồ hay thú của ai;
- không phá lần bắt đang lắc (đã loại thú trong bóng).

Thú đi theo đang đánh một con bị dọn thì xử lý như khi con đó bị hạ (`targetPos` trả `undefined`, không ai nhắm tới nó nữa). Test 1 kiểm điều này.

**Gửi gì về:** không gửi gì, như các hook khác. Test đọc state.

### 2. Không bao giờ có trên server thật

Hook nằm trong `registerDebugHooks`, mà `GameRoom` chỉ gọi hàm này khi `PETGAME_DEBUG === "1"`. Test 4 gửi `debug:clearPals` khi không đặt biến này và kiểm không thú nào bị xoá. Không cấu hình deploy nào (`Dockerfile`, `render.yaml`, `fly.toml`) đặt biến đó; tester kiểm lại bằng `grep`.

### 3. Dùng ở đâu ngoài `multiplayer.spec.ts`

Đã xem 4 spec mới:

| Spec | Bị thú hoang làm lệch? | Dùng hook? |
|---|---|---|
| `reconnect.spec.ts`, test `a place lost while coming back…` | **Có.** Test dịch người chơi ra `start + (300, 300)`, đọc chỗ đứng `stood`, rồi cắt mạng, mất chỗ, tự vào lại, và kiểm chỗ mới lệch dưới 2 px so với `stood`. Từ T25b, người mất chỗ còn đứng trong thế giới 1,5 s; nếu bị cắn trước khi đọc `stood`, hay trong 1,5 s đó, thì bị đẩy 16 px và test hỏng. Thú đi theo (Leafkit, tự đánh) có thể khiêu khích thú phòng thủ ở gần. | **Có**: gọi ngay sau `debug:teleport`, trước khi đọc `stood` |
| `toasts.spec.ts` | Ít. Test đẩy thông báo của chính nó và đếm. Một trận đánh gần đó có thể sinh thông báo của game (ngất, thú kiệt sức) chen vào. Test đã chờ hết thông báo trước khi đẩy; chưa thấy hỏng. | Không (để T16 cân nhắc khi gom helper) |
| `buttons.spec.ts` | Không. Test đếm lời gọi ở client, không đọc vị trí hay máu. | Không |
| `touchTargets.spec.ts` | Không. Đo DOM; lớp nhãn có `pointer-events: none`. | Không |

**Thay đổi ở `reconnect.spec.ts`** (test `connection: a place lost while coming back…`): ngay sau `await sendFrom(page, "debug:teleport", …)`, thêm `await sendFrom(page, "debug:clearPals");`, kèm chú thích "no wild pal near: a bite would push the player 16 px from where the test reads it standing". Cần dọn cả quanh chỗ mới, nên gọi **sau** khi dịch chuyển, và trước khi chờ người bạn thấy chỗ mới. Không thêm kiểm nào khác.

## Kế hoạch triển khai

1. **`packages/server/src/systems/debug.ts`:** `CLEAR_PALS` (hằng số cấp module, JSDoc) và hook `debug:clearPals` (Thiết kế 1). Import `distance` từ `@petgame/shared` nếu chưa có.
2. **`packages/server/src/rooms/GameRoom.test.ts`:** test ở mục Test, đặt cạnh các test hook `debug:xp`.
3. **`tests/e2e/reconnect.spec.ts`:** một dòng như Thiết kế 3.
4. **`docs/architecture.md`:** dòng danh sách hook `debug:*` (mục server), thêm sau `emptyHold: …`: "clearPals: `{ radius }` (mặc định 600, tối đa 2000 px) xoá thú hoang quanh người gửi qua `removePal`, trừ trùm, thú đầu đàn và thú đang trong bóng; chúng hiện lại theo đường thường".
5. **`CLAUDE.md`:** coder không sửa file này. Ghi vào `PROGRESS.md` câu thay thế chính xác dưới đây để agent chính sửa:
   - Câu hiện có: "Hook thử nghiệm `debug:*` (spawnPal, give, givePal, gear, wardrobe, quest, setTime, teleport, endGrace, emptyHold, xp) chỉ bật khi `PETGAME_DEBUG=1` (Playwright tự đặt). Không bao giờ bật trên server thật."
   - Câu mới: "Hook thử nghiệm `debug:*` (spawnPal, give, givePal, gear, wardrobe, quest, setTime, teleport, endGrace, emptyHold, xp, clearPals) chỉ bật khi `PETGAME_DEBUG=1` (Playwright tự đặt). Không bao giờ bật trên server thật."
6. `npm run typecheck`, `npm test`, `npx playwright test tests/e2e/reconnect.spec.ts --workers=1`, rồi `npm run test:e2e`.

## Giao thức

Một tin client mới chỉ có khi `PETGAME_DEBUG=1`: `"debug:clearPals"`, nội dung `{ radius?: number }`. Không đổi schema, `ClientMessage`, `Profile`. Client của game không gửi tin này; chỉ test gửi qua `room.send`.

## Test

### Tích hợp (`GameRoom.test.ts`)

Các test bật hook bằng `vi.stubEnv("PETGAME_DEBUG", "1")` trước `setup()` và `vi.unstubAllEnvs()` trong `finally`, như test `debug:xp`. Thú đặt bằng `placeWild(room, species, player, dx)`; trước đó `room.state.pals.clear()` (giữ trùm khi test cần nó: lấy trùm bằng `bossOf(room)` **trước** khi dọn, rồi đặt lại).

- **C1** `the test hook clears the wild pals around the sender, but never the boss, a pack leader, a pal in a ball or anyone's own pal`:
  - Dựng quanh người chơi:
    - Emberpup cách 100 px (thú đi theo đang đánh nó: `control.targetPalId` trỏ tới nó, `aggroUntil = Infinity`);
    - Pebblet cách đúng 600 px (ở biên);
    - Leafkit cách 700 px;
    - một thú `alpha = true` cách 80 px;
    - trùm dời tới cách 150 px;
    - Bubbloon cách 120 px đang trong bóng (`room.inBall.set(id, now + 5000)`);
    - một thú đi theo (`giveCompanion`).

    Ghi `player.questIndex`, `questProgress`, gỗ và đá, số thú của người chơi.
  - Gửi `client.send("debug:clearPals")` (không nội dung), `ticks(room, 2)`.
  - Mong đợi:
    - Emberpup và Pebblet không còn trong `state.pals`, và `brains`, `wildAggro` không còn id của chúng;
    - Leafkit, thú đầu đàn, trùm, Bubbloon trong bóng vẫn còn;
    - thú đi theo vẫn còn, cùng chủ;
    - nhiệm vụ, tài nguyên, số thú không đổi;
    - thêm 10 tick không có lỗi (spy `console.error` không được gọi), và thú đi theo không còn đuổi theo con đã bị dọn.
- **C2** `the radius is clamped and a bad one falls back to the default`:
  - `{ radius: 1e9 }`: thú cách 1900 px bị xoá, cách 2100 px còn (trần 2000);
  - `{ radius: -5 }`: thú cách 30 px còn (bán kính 0);
  - `{ radius: "far" }`, `{ radius: NaN }`, `{ radius: Infinity }`: dùng mặc định (cách 590 px bị xoá, cách 610 px còn).

  Mỗi trường hợp dựng lại thú.
- **C3** `cleared pals come back through the normal spawner`: dọn hết quanh người chơi; `room.state.pals.size` nhỏ hơn mục tiêu. Gọi `(room as any).wild.tickRespawn(PAL_RESPAWN_MS)` → có thêm đúng một con. Bộ sinh thú chạy như thường sau khi dọn.
- **C4** `the clear-pals hook is not there on a real server (PETGAME_DEBUG not 1)`: `vi.stubEnv("PETGAME_DEBUG", undefined)`, thú cách 50 px, gửi `debug:clearPals` với `{ radius: 2000 }`, `ticks(room, 3)` → thú vẫn còn.

### E2E

`reconnect.spec.ts` có thêm một lời gọi (Thiết kế 3); test phải qua như trước. Tester chạy test đó 3 lần (`--repeat-each=3 --workers=1`) và ghi kết quả.

### Đột biến cho tester

Tất cả tạm thời: hoàn tác, kiểm bằng `sha256sum` hoặc `git diff --stat`, ghi lệnh và kết quả vào `PROGRESS.md`.

| # | Đột biến | Phải hỏng |
|---|---|---|
| M1 | đăng ký `debug:clearPals` ngoài `registerDebugHooks` (luôn có) | C4 |
| M2 | bỏ điều kiện `!pal.boss` | C1 (trùm mất) |
| M3 | bỏ điều kiện `!pal.alpha` | C1 |
| M4 | bỏ điều kiện thú trong bóng | C1 |
| M5 | xoá bằng `room.state.pals.delete(id)` thay vì `removePal` | C1 (`brains`/`wildAggro` còn id) |
| M6 | không kẹp trần | C2 (thú cách 2100 px bị xoá) |
| M7 | dùng `<` thay `<=` | C1 (Pebblet ở đúng 600 px còn) |
| M8 | không thay `NaN`/vô cực bằng mặc định | C2 |
| M9 | lấy tâm ở `(0, 0)` hay ở thú đi theo thay vì người chơi | C1 |
| M10 | gỡ dòng gọi hook khỏi `reconnect.spec.ts` | không test nào hỏng chắc chắn (hook chỉ bớt rủi ro chập chờn). Ghi rõ; không bắt buộc bắt |

## Tiêu chí hoàn thành

- [ ] `debug:clearPals` trong `registerDebugHooks`, `CLEAR_PALS` có JSDoc. Kiểm người gửi, kẹp bán kính, mặc định khi số sai. Xoá qua `removePal` mọi thú hoang trong vòng, trừ trùm, thú đầu đàn và thú trong bóng.
- [ ] C1-C4 qua; test cũ qua.
- [ ] `reconnect.spec.ts` gọi hook sau khi dịch chuyển; test qua 3 lần liền.
- [ ] Bảng đột biến M1-M10 cho đúng kết quả (M10 ghi rõ).
- [ ] `architecture.md` cập nhật; câu mới cho `CLAUDE.md` ghi trong `PROGRESS.md` (hoặc agent chính đã sửa).
- [ ] `grep -rn PETGAME_DEBUG Dockerfile render.yaml fly.toml` không ra gì.
- [ ] `git diff --stat` không có `tests/e2e/multiplayer.spec.ts`, `labelLayout.ts`, `labelLayout.test.ts`.
- [ ] `npm run typecheck`, `npm test`, `npm run test:e2e` qua.

## Rủi ro, câu hỏi mở

Không có mục CHẶN: hook chỉ có trong chế độ thử, không đổi luật hay dữ liệu.

1. **Thú hiện lại hay đi vào vòng** trong lúc test đứng lâu: hook không ngăn được. Ở đồng cỏ hầu hết thú là thụ động hay phòng thủ, nên ít khi tới cắn. Test cần chắc hơn thì gọi lại hook giữa chừng. T85 (ảnh) gọi nó trước mỗi cảnh.
2. **Thú đầu đàn và trùm không bị dọn:** test đứng gần hang hay núi lửa vẫn có thể bị đánh. Nếu sau này cần, thêm tuỳ chọn riêng (ví dụ `{ leaders: true }`) với luật hiện lại rõ ràng. Không làm bây giờ.

## Đề xuất cho `TASKS.md`

- **T46b (mới), chờ Q1 (T63):** trong `tests/e2e/multiplayer.spec.ts`, gọi `debug:clearPals` sau khi dịch chuyển tới `{3150, 2500}` ở các test lướt, chiêu và `keys:` (cú cắn đẩy lùi 16 px làm lệch phép đo). Không đổi gì khác trong các test đó.
- **T85:** dùng `debug:clearPals` (mặc định 600 px) trước mỗi cảnh của `npm run shots`, như dòng T85 đã ghi.
