# PLAN: T41 Tinh chỉnh tìm đường sau T9 (và T41b)

Code đọc ở `2219f66` ("Mark T40 done, add T97 and a phone check, start T41"). Nguồn:
- dòng T41 trong `TASKS.md`;
- `REVIEW.md` của commit T9 `c870cb7` và của commit T21 `b255612` (mục "Góp ý không bắt buộc");
- `packages/server/src/ai/pathing.ts` (`PATHING`, `Walker`, `PathPlanner.steer`, `run`, `drop`, `detourLimit`) và `pathing.test.ts`;
- `packages/shared/src/pathfind.ts` (`NavGrid.findPath`, `lineClear`, `clearanceAt`) và `pathfind.test.ts`;
- `packages/server/src/systems/movement.ts`: `BOSS_DETOUR`; ba lời gọi `paths.steer` của thú hoang (thú đầu đàn về hang, đuổi, trùm về nhà trong `bossHeadHome`) và một của thú đi theo;
- `systems/leaders.ts` (`spawnBoss`), `systems/wild.ts` (`removePal`), `GameRoom.test.ts` (describe `boss movement`).

Số dòng có thể trôi: tìm theo tên.

**Người làm: coder.**

**Không được sửa** `tests/e2e/multiplayer.spec.ts`, `packages/client/src/game/labelLayout.ts`, `labelLayout.test.ts`. Không chạy `git stash`.

## Kiểm lại từng mục với code hiện tại (sau T10, T21, T54, T57)

| # | Mục | Hiện trạng | Làm |
|---|---|---|---|
| 1 | `steer` trả sớm mà yêu cầu vẫn nằm trong hàng | **Còn.** Hai nhánh `inReach` và `lineClear` chỉ `drop(t)`, không `queue.delete(key)`. `run` chỉ bỏ yêu cầu *cũ* (`staleMs`); thú vẫn gọi `steer` mỗi tick thì yêu cầu thừa vẫn được tìm, tốn ngân sách. | T41 |
| 2 | Bỏ đường cũ khi đích nhảy xa, hoặc sau một khoảng im lặng | **Còn.** `jumpPx` chỉ xét *thú* bị dời chỗ. Đích nhảy xa (đổi mục tiêu, người chơi bị đưa về trại) chỉ làm `needs` đúng, nên thú vẫn đi đường cũ cho tới lần tìm sau (tới `retryMs` 0,5 s, hay `failRetryMs` 2 s nếu lần trước không thấy đường). Sau khoảng im lặng (`staleMs`) chỉ đặt lại `stuck`. | T41 |
| 3 | Chặn `maxNodes > tickBudget` | **Còn.** Điều kiện `expanded + lim.maxNodes > lim.tickBudget` đúng ngay từ đầu nếu `maxNodes > tickBudget`, nên không bao giờ tìm. Bảng thật (1500 < 3000) không gặp, nhưng bảng thử thì có. | T41 |
| 4 | A* thoát hốc hẹp | **Còn.** `findPath` nhận ô đầu bất kể khoảng trống, nhưng ô láng giềng phải có `clearance ≥ radius`. Thú bị đẩy vào hốc thì trả `none`. | **T41b**: đổi A* dùng chung, cần đo trước (Thiết kế 5) |
| 5 | Câu kiểm luôn đúng trong `pathing.test.ts` | **Còn**: `expect(searchesAt.filter(…).length).toBeLessThanOrEqual(searchesAt.length)` trong test `waits before searching again`. | T41 |
| 6 | Câu kiểm "chỗ đứng hợp lệ" trong test chỗ đứng hẹp của `pathfind.test.ts` | **Còn**: test `lets a body leave a spot that is tighter than the body's own cell clearance` không kiểm `(1029, 990)` là chỗ thân 15 được đứng. | T41 |
| 7 | Đổi đích (đuổi ↔ về nhà, cùng key `w:${id}`) thì bỏ đường và đặt lại thời điểm tìm | **Còn.** Ba lời gọi `steer` của thú hoang dùng chung key `w:${id}` (thú đầu đàn về hang, đuổi, trùm về nhà). Thú đi theo cũng đổi giữa chủ và mục tiêu (`target ?? owner`) trên cùng key `c:${id}`. | T41 (gộp với mục 2) |
| 8 | Chuyển JSDoc của `spawnBoss` về đúng chỗ | **Đã xong, bỏ.** Sau T10, `spawnBoss` ở `systems/leaders.ts` và JSDoc "The giant Boulderhorn appears at the foot of the volcano." nằm ngay trên nó. `bossHeadHome` (`movement.ts`) có JSDoc riêng, đúng. | — |
| 9 | Test trùm đang về bị khiêu khích rồi về tiếp; `bossReturning` tắt sau khi bị hạ hoặc xuất hiện lại | **Còn**: chưa có test. Code đã có (`removePal` và `spawnBoss` đặt `bossReturning = false`). | T41 |
| 10 | Test tường dài dựng `max` từ tốc độ loài thay vì 648 | **Còn**: test `keeps the boss pressing on…` ghi `max: 648`. `BOSS_DETOUR` tính đúng trong `movement.ts` nhưng không xuất ra. | T41 |
| 11 | (Tuỳ chọn) đo `maxPath` có giúp thú thường không | Chưa đo. | **T41b** (việc đo) |

## Mục tiêu

Thú hoang, thú đầu đàn, trùm và thú đi theo:
- không còn đi theo đường cũ tới một đích đã đổi;
- không phải chờ tới 2 s mới được tìm đường cho đích mới;
- không phí ngân sách tìm đường cho yêu cầu không còn cần.

Test đúng nghĩa hơn: không còn câu kiểm luôn đúng, không còn số 648 viết tay, có test cho việc trùm về nhà. Vẫn trong ngân sách tick (20 tick/giây, `tickBudget` 3000 ô ≈ 3 ms), server vẫn quyết mọi thứ.

## Phạm vi

**T41 làm:** mục 1, 2+7, 3, 5, 6, 9, 10.

**T41b (tách, đề xuất ở cuối):** mục 4 và 11. Cả hai cần đo trên thế giới thật trước khi quyết; mục 4 đổi A* dùng chung cho cả server.

**KHÔNG làm:** không đổi `findPath`/`NavGrid`, không đổi `maxNodes`, `tickBudget`, `searchesPerTick`, `retryMs`, `failRetryMs`, `repathPx`, `jumpPx`, `staleMs`; không đổi tốc độ, tầm, luật đuổi; không đổi client.

## Thiết kế

### 1. Bỏ yêu cầu thừa khi `steer` trả sớm

Trong `PathPlanner.steer`, hai nhánh trả `goal` sớm (`inReach`, và `!t.forced && lineClear`) thêm `this.queue.delete(key)` cạnh `this.drop(t)`.

### 2. "Đích mới": bỏ đường, cho tìm ngay

**Hằng số mới trong `PATHING`:**

| Tên | Giá trị | Lý do |
|---|---|---|
| `goalJumpPx` | 96 | Đích dịch hơn 96 px giữa hai lần `steer` liên tiếp thì không phải vì nó đi. Thứ nhanh nhất là người chơi lướt (`DASH_SPEED` 520 px/s), tức 26 px trong một tick 50 ms, 52 px nếu tick trễ gấp đôi. Cú dậm của trùm đẩy 44 px (`STOMP_KNOCKBACK`); cộng với một bước lướt vẫn dưới 96. Nhảy xa hơn là đổi mục tiêu, bị đưa về trại sau khi ngất, hay bị dịch chuyển. |

**Track nhớ thêm** `lastGoal: Vec2` (chép, không giữ tham chiếu) và `purpose: string`.

**`steer(key, pos, goal, walker, now, purpose = "")`** nhận thêm tham số `purpose` (một chuỗi ngắn: thú hoang `"chase"` hay `"home"`; thú đi theo `"follow"` hay `"fight"`).

**Hàm thuần mới** (`pathing.ts`, có unit test):
```ts
/**
 * Whether the goal is a new one rather than the old one moving on: another purpose (chasing → walking home), a jump
 * between two calls too far for anything to walk (goalJumpPx), or a quiet gap (staleMs) after which the goal is no
 * longer where the path was made for (repathPx).
 */
export function isNewGoal(
  prev: { purpose: string; goal: Vec2; pathGoal: Vec2; hasPath: boolean; lastSteerAt: number; known: boolean },
  purpose: string,
  goal: Vec2,
  now: number,
  lim: PathLimits,
): boolean
```

**Luật**, khi `known` (đã có lần gọi trước):
- `purpose !== prev.purpose` → đúng;
- `distance(goal, prev.goal) > lim.goalJumpPx` → đúng;
- `now - prev.lastSteerAt > lim.staleMs && prev.hasPath && distance(goal, prev.pathGoal) > lim.repathPx` → đúng;
- còn lại → sai.

Lần gọi đầu tiên (`!known`) luôn sai.

**Khi đúng**, trong `steer`, trước phần còn lại:
- `drop(t)`, `queue.delete(key)`, `t.stuck = 0`;
- `t.nextSearchAt = now`: câu hỏi mới không phải chờ lần hỏi trước, kể cả khi lần trước vừa thất bại (`failRetryMs`).

Rồi luôn ghi `t.lastGoal` và `t.purpose`.

**Sau khoảng im lặng mà đích còn gần chỗ cũ:** giữ đường (thú bị choáng hay đang gồng, đường vẫn đúng). Đây là khác biệt có chủ ý với "luôn bỏ đường sau khoảng im lặng": đường vẫn đi được, bỏ đi chỉ tốn thêm một lần tìm.

**Chỗ gọi** (`systems/movement.ts`):
- thú đầu đàn về hang: `"home"`;
- đuổi mục tiêu: `"chase"`;
- `bossHeadHome`: `"home"`;
- thú đi theo: `target ? "fight" : "follow"`.

Tham số mặc định `""` giữ nguyên hành vi cho mọi chỗ gọi khác và cho test cũ.

**Chi phí:** vài phép so mỗi lần gọi `steer`, không cấp phát (`lastGoal` là object của track, ghi đè toạ độ). Số lần tìm có thể tăng chút ít, vì đích mới được tìm ngay, nhưng `run` vẫn giữ `searchesPerTick` và `tickBudget`. Phần đo (mục Test) kiểm điều này.

### 3. Ngân sách khi `maxNodes > tickBudget`

Trong `run`: `if (searches >= lim.searchesPerTick || (searches > 0 && expanded + lim.maxNodes > lim.tickBudget)) break;`. Lần tìm đầu mỗi tick luôn được chạy. Một lần tìm tự giới hạn ở `maxNodes`, nên tick đó tốn tối đa `maxNodes` ô. JSDoc của `tickBudget` thêm: "the first search of a tick always runs, even when maxNodes alone is over it".

### 4. Một nguồn cho `BOSS_DETOUR`

Chuyển `BOSS_DETOUR` từ `movement.ts` sang `ai/pathing.ts`, cạnh `detourLimit`, `export`, kèm JSDoc (độ dài tối đa = tốc độ đuổi của trùm × `WILD_AGGRO_MS`). `pathing.ts` import `BOSS`, `getSpecies`, `WILD_CHASE_SPEED_FACTOR`, `WILD_AGGRO_MS` từ `@petgame/shared`. `movement.ts` import nó. Test `keeps the boss pressing on…` dùng `BOSS_DETOUR` thay cho `{ …, max: 648 }`. Test `matches the boss table` thêm `expect(BOSS_DETOUR.max).toBeCloseTo(648)`, để khi đổi tốc độ loài chỉ một chỗ hỏng và nói rõ vì sao.

### 5. Hai việc tách sang T41b

- **Hốc hẹp (mục 4).** Cách reviewer gợi ý là cho bước đầu ra khỏi ô đầu dùng bán kính `radius − 4`, chỉ khi chính ô đầu chật hơn `radius`. Việc này đổi `findPath` dùng chung cho cả thú hoang, thú đi theo và trùm, và có thể cho ra điểm mốc mà thân không đi tới được (`grid.resolve` đẩy ra, rồi lại kẹt, rồi tìm lại). Cần đo trước:
  - bao nhiêu lần tìm trên thế giới thật trả `none` mà ô đầu chật hơn `radius`;
  - sau khi đổi, thú có thoát thật không (mô phỏng bằng `stepChase`).

  Có số rồi mới quyết.
- **`maxPath` cho thú thường (mục 11).** Chỉ là đo: mô phỏng đuổi có seed, so tỉ lệ tới đích và quãng đi vòng khi có và không có `detourLimit` cho thú thường. Không đổi code nếu số không cho thấy lợi.

## Kế hoạch triển khai

1. **`packages/server/src/ai/pathing.ts`:**
   - `PATHING.goalJumpPx = 96` có JSDoc (bảng Thiết kế 2);
   - `isNewGoal` (thuần, xuất ra);
   - `Track` thêm `lastGoal`, `purpose`;
   - `steer` nhận `purpose` và dùng `isNewGoal` (Thiết kế 2), hai `queue.delete` (Thiết kế 1);
   - `run` có điều kiện `searches > 0` (Thiết kế 3);
   - `BOSS_DETOUR` (Thiết kế 4).
2. **`packages/server/src/systems/movement.ts`:** truyền `purpose` ở 4 chỗ gọi `steer`; import `BOSS_DETOUR` từ `../ai/pathing.ts`, bỏ bản cục bộ và các import thừa.
3. **`packages/server/src/ai/pathing.test.ts`:**
   - sửa câu kiểm luôn đúng;
   - dùng `BOSS_DETOUR`;
   - test mới ở mục Test.
4. **`packages/shared/src/pathfind.test.ts`:** trong test chỗ đứng hẹp thêm `expect(new CollisionGrid([tree(1000, 1000), tree(1058, 1000)]).blocked({ x: 1029, y: 990 }, 15)).toBe(false);`, kèm chú thích "a 15 px body may stand here: only its cell is tighter". Coder dùng đúng helper `tree`/`CollisionGrid` của file; nếu `nav()` dựng từ cùng danh sách thì tách danh sách ra một biến.
5. **`packages/server/src/rooms/GameRoom.test.ts`:** hai test trùm (mục Test), trong describe `boss movement`.
6. **`docs/architecture.md`:** dòng về `ai/pathing.ts`:
   - `steer(…, purpose)`;
   - đích mới (`isNewGoal`: đổi mục đích, nhảy quá `goalJumpPx`, hay đích đã dịch sau một khoảng im lặng) thì bỏ đường và cho tìm ngay;
   - `steer` trả sớm thì bỏ yêu cầu trong hàng;
   - lần tìm đầu mỗi tick luôn chạy;
   - `BOSS_DETOUR` ở `pathing.ts`.

   `docs/design/pals.md`, mục "Đi vòng cây, đá": một câu "Đổi đích (đuổi sang về nhà, chủ sang mục tiêu) thì bỏ đường cũ và tìm lại ngay." Nếu mục đó không nói về chi tiết này thì chỉ sửa `architecture.md`.
7. `npm run typecheck`, `npm test`; phép đo ở mục Test.

## Giao thức

Không đổi schema, message, `Profile`. Chỉ server, chỉ AI. Client không đổi.

## Test

### Unit: `pathing.test.ts`

**`isNewGoal`** (bảng `PATHING`):

| Trường hợp | Mong đợi |
|---|---|
| lần gọi đầu (`known` false) | sai |
| cùng mục đích, đích dịch 40 px | sai |
| cùng mục đích, đích dịch 97 px | đúng |
| đổi mục đích, đích đứng yên | đúng |
| im 300 ms (> `staleMs`), có đường, đích dịch 49 px khỏi `pathGoal` | đúng |
| im 300 ms, đích dịch 20 px | sai |
| im 300 ms, không có đường | sai |

**`steer` và `run`:**
- **Bỏ yêu cầu khi trả sớm:** thú trong hốc cây (`treeCup`) gọi `steer` (vào hàng), rồi ngay tick đó gọi lại khi đã ở trong tầm. `run` cho `lastRun.searches === 0`. Cũng vậy với nhánh `lineClear`: dời đích ra phía trống sau khi đã vào hàng.
- **Đích nhảy xa:** thú có đường quanh hốc cây. Đích dịch 200 px trong một tick (cùng mục đích): `waypoints` thành `undefined` ngay; `run` cùng tick tìm (`searches === 1`), dù chưa hết `retryMs`.
- **Đổi mục đích sau lần tìm thất bại:** trong vòng cây (`treeRing`, đích ngoài vòng) lần tìm trả `none` (`nextSearchAt` + 2 s). Đổi `purpose` sang `"home"` với một đích khác tới được: `run` tìm ngay ở tick đó, không chờ 2 s.
- **Khoảng im lặng, đích còn gần:** có đường; không gọi `steer` 400 ms; gọi lại với đích dịch 10 px. Đường vẫn còn (cùng điểm mốc), `run` không tìm.
- **Ngân sách khi `maxNodes > tickBudget`:** `new PathPlanner(nav, { ...PATHING, maxNodes: 4000, tickBudget: 3000 })`, hai thú cùng cần tìm. Tick đầu `searches === 1` (hôm nay là 0); tick sau, thú còn lại được tìm.
- **Thay câu kiểm luôn đúng** trong `waits before searching again`: sau lần tìm lại đầu tiên (`again`), mọi hai lần tìm liên tiếp cách nhau ít nhất `PATHING.retryMs`. Gom các `now` có `searches > 0` thành mảng, kiểm từng hiệu ≥ `retryMs`.
- **`BOSS_DETOUR`:** test tường dài dùng nó; `matches the boss table` kiểm `BOSS_DETOUR.max ≈ 648`.

Các test cũ của `PathPlanner` (benchmark 100 thú, `maxPath`, đi thẳng khi thông, kẹt thì tìm, dời xa thì bỏ đường, quên và bỏ yêu cầu cũ) qua không đổi.

### Unit: `pathfind.test.ts`

Câu kiểm "chỗ đứng hợp lệ" (bước 4).

### Tích hợp: `GameRoom.test.ts` (describe `boss movement`)

- **T1** `a boss walking home that is provoked fights, then keeps walking home, even once within its leash`:
  - Trùm đặt cách nhà `BOSS.leash + 150`, không mục tiêu. Tick tới khi `bossReturning === true`.
  - Đặt một người chơi cạnh trùm, `provoke` trùm nhắm người đó. Vài tick: trùm đuổi (`wildAggro` có), `bossReturning` vẫn `true`.
  - Đưa người chơi đi xa, xoá aggro (hoặc chờ hết `WILD_AGGRO_MS` bằng cách đặt `until` về quá khứ). Đặt trùm ở khoảng `BOSS.leash − 50` (trong vùng xích nhưng ngoài `BOSS.homeRadius`).
  - Mong đợi: trùm đi về nhà (khoảng cách tới `bossHome` giảm sau 20 tick) và `bossReturning` tắt khi tới `homeRadius`.
- **T2** `bossReturning clears when the boss is defeated, and the boss that appears again starts calm at home`:
  - Đặt `bossReturning = true`; hạ trùm (máu 5, đánh, như test có sẵn của describe `boss`) → sau `BossDefeated`, `bossReturning === false`.
  - Gọi `(room as any).leaders.spawnBoss()` (khỏi chờ `BOSS.respawnMs`) → trùm mới gần `bossHome`, `bossReturning === false`.
  - Đặt `bossReturning = true` trên trùm mới, gọi lại `spawnBoss()` nếu hàm cho phép gọi khi trùm còn sống. Nếu không cho, chỉ kiểm lần sinh sau khi bị hạ.
- **T3** `a pal that stops chasing to walk home leaves its chase path at once`: thú đầu đàn có đường đuổi quanh cây (`paths.waypoints("w:<id>")` có), bị dẫn quá `ALPHA.leash` → tick kế tiếp `waypoints` của nó không còn là đường đuổi cũ (`undefined`, hay một đường mới tới gần hang). Nếu dựng cảnh đuổi quanh cây trong phòng thật quá rườm, coder viết test này ở mức `PathPlanner` (đổi `purpose`) và ghi lý do.

### Đo hiệu năng và tính tất định

Script chỉ đọc trong scratchpad, chạy bằng `npx tsx`, import `packages/server/src/ai/pathing.ts` và shared; tester chạy trên HEAD `2219f66` (bản gốc chép ra scratchpad) và trên bản mới, ghi vào `PROGRESS.md`.
- **Cảnh:** `defaultWorld()` và `defaultNav()`; `mulberry32(41)` sinh 100 thú (Emberpup thân 15, Boulderhorn, và 5 con cỡ trùm thân 40) và đích trên đất liền cách 150-600 px.
- **Mỗi tick 50 ms, 1200 tick (60 s):**
  - mỗi thú `steer` rồi `stepChase`;
  - cứ 40 tick, đích nhảy tới một điểm mới (giả đổi mục tiêu), và 10% thú đổi `purpose`;
  - `planner.run(now)` mỗi tick.
- **Ghi:** tỉ lệ tới đích (trong `goalRadius` trước lần nhảy kế tiếp), số lần tìm mỗi tick (trung bình, lớn nhất), số ô mở mỗi tick (lớn nhất), thời gian `run` mỗi tick (trung vị, p99, bằng `performance.now()`).
- **Đạt khi:**
  - số ô mở mỗi tick ≤ `tickBudget` (3000);
  - số lần tìm mỗi tick ≤ `searchesPerTick`;
  - p99 thời gian `run` ≤ 3 ms trên máy CI 4 nhân (con số `tickBudget` ghi "about 3 ms");
  - tỉ lệ tới đích không thấp hơn HEAD quá 0,5 điểm phần trăm cho mỗi cỡ thân. Mong đợi là cao hơn: đích mới được tìm ngay.
- **Tất định:** chạy bản mới hai lần với cùng seed thì cho đúng cùng số (tỉ lệ, tổng số lần tìm, tổng số ô). Có `random` từ ngoài (`mulberry32`); `PathPlanner` không dùng `Math.random`.

Benchmark có sẵn trong `pathing.test.ts` (100 thú) vẫn qua.

### Đột biến cho tester

Tất cả tạm thời: hoàn tác, kiểm bằng `sha256sum` hoặc `git diff --stat`, ghi lệnh và kết quả vào `PROGRESS.md`.

| # | Đột biến | Phải hỏng |
|---|---|---|
| M1 | bỏ `queue.delete` ở nhánh `inReach` | unit "bỏ yêu cầu khi trả sớm" (trong tầm) |
| M2 | bỏ `queue.delete` ở nhánh `lineClear` | unit (đường thông) |
| M3 | bỏ `searches > 0 &&` | unit "`maxNodes > tickBudget`" |
| M4 | `isNewGoal` bỏ so `purpose` | unit `isNewGoal`; unit "đổi mục đích sau lần tìm thất bại"; T3 |
| M5 | khi đích mới không đặt `nextSearchAt = now` | unit "đổi mục đích sau lần tìm thất bại" (chờ 2 s) |
| M6 | `isNewGoal` bỏ so `goalJumpPx` | unit `isNewGoal` (97 px); unit "đích nhảy xa" |
| M7 | sau khoảng im lặng luôn bỏ đường | unit "khoảng im lặng, đích còn gần" |
| M8 | `movement.ts` không truyền `purpose` | T3 (hoặc unit tương ứng, nếu T3 viết ở mức planner) |
| M9 | `removePal` không đặt `bossReturning = false` | T2 |
| M10 | nhánh đuổi của trùm đặt `bossReturning = false` | T1 (trùm không về tiếp khi đã ở trong vùng xích) |
| M11 | `BOSS_DETOUR.max` viết lại 648 cứng trong `pathing.ts` | test "matches the boss table" vẫn qua: không bắt được bằng số, vì bằng nhau. Tester ghi lại: đây là lý do JSDoc nói nó được dựng từ bảng. Không bắt buộc bắt |

## Tiêu chí hoàn thành

- [ ] `steer` bỏ yêu cầu khi trả sớm; nhận `purpose`; dùng `isNewGoal` để bỏ đường và cho tìm ngay khi đích mới; giữ đường sau khoảng im lặng nếu đích còn gần.
- [ ] `run` luôn chạy lần tìm đầu mỗi tick.
- [ ] `PATHING.goalJumpPx` có JSDoc nói lý do; `BOSS_DETOUR` ở `pathing.ts`, xuất ra, dùng ở `movement.ts` và test.
- [ ] 4 chỗ gọi `steer` trong `movement.ts` truyền `purpose`.
- [ ] Câu kiểm luôn đúng được thay bằng kiểm khoảng cách giữa các lần tìm; test chỗ đứng hẹp có câu kiểm chỗ đứng hợp lệ.
- [ ] T1, T2, T3 và các unit test mới qua; test cũ của `pathing`, `pathfind`, `boss movement` qua.
- [ ] Phép đo đạt ngưỡng (ngân sách, p99 ≤ 3 ms, tỉ lệ tới đích không tụt quá 0,5 điểm) và tất định; ghi số HEAD và số mới vào `PROGRESS.md`.
- [ ] Bảng đột biến M1-M11 cho đúng kết quả (M11 ghi rõ).
- [ ] Không đổi `findPath`, client, schema. `git diff --stat` không có `tests/e2e/multiplayer.spec.ts`, `labelLayout.ts`, `labelLayout.test.ts`.
- [ ] `npm run typecheck`, `npm test` qua. Tài liệu cập nhật như bước 6.

## Rủi ro, câu hỏi mở

Không có mục CHẶN.

1. **Tìm nhiều hơn khi đích đổi liên tục** (thú đi theo đổi qua lại giữa chủ và mục tiêu). Mỗi lần đổi chỉ cho tìm ngay một lần; `run` vẫn giữ trần mỗi tick. Phép đo có 10% thú đổi mục đích mỗi 2 s để thấy được chi phí.
2. **`goalJumpPx` 96:** một đích thật sự di chuyển nhanh hơn 96 px mỗi tick (hiện không có) sẽ làm thú bỏ đường mỗi tick. Ghi trong JSDoc rằng con số phải lớn hơn bước nhanh nhất của mọi đích.

## Đề xuất cho `TASKS.md`

- **T41b (mới, ưu tiên thấp), đo trước rồi mới quyết:**
  - Hốc hẹp: đo trên `defaultWorld` (mô phỏng có seed) bao nhiêu lần tìm trả `none` khi ô đầu chật hơn thân. Nếu đáng kể, thử cho bước đầu dùng bán kính `radius − 4` chỉ khi ô đầu chật hơn `radius` (hằng số trong bảng của `pathfind.ts`), kèm test tương đương: mọi lần tìm có ô đầu đủ rộng cho đúng kết quả cũ.
  - Đo xem `detourLimit` (như `BOSS_DETOUR`) có giúp thú thường không: tỉ lệ tới đích và quãng đi vòng, có và không giới hạn.
- Bỏ khỏi T41 mục "JSDoc của `spawnBoss`": đã đúng chỗ sau T10 (`systems/leaders.ts`).
