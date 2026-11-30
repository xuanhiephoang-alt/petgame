# PROGRESS: T41 Tinh chỉnh tìm đường sau T9

## Vòng 1: coder

### Phép đo (script `scratchpad/pathsim.mts`, sao lưu ở `scratchpad/t41-backup/`; chạy bằng `npx tsx pathsim.mts <head|new>`)
Cảnh: `defaultWorld()`, `defaultNav()`, `mulberry32(41)`, 100 thú (60 Emberpup thân 15, 35 Boulderhorn, 5 cỡ trùm thân 40) trên đất liền, đích cách 150-600 px; 1200 tick 50 ms; mỗi tick `steer` rồi `stepChase`, `run`; cứ 40 tick đích nhảy tới điểm mới và 10% thú đổi `purpose`. Bản HEAD là bản chép nguyên `pathing.ts` trước khi sửa (`scratchpad/head-ai/pathing.ts`).

| Seed 41 | HEAD | Mới |
|---|---|---|
| lần tìm mỗi tick (trung bình / lớn nhất / tổng) | 1,693 / 8 / 2032 | 1,707 / 8 / 2048 |
| ô mở mỗi tick (lớn nhất / tổng) | 2000 / 149 949 | 2324 / 142 061 |
| tick vượt ngân sách 3000 ô | 0 | 0 |
| `run` mỗi tick: trung vị / p99 (ms) | 0,001 / 1,092 | 0,001 / 0,961 |
| tới đích, Emberpup (thân 15) | 33,28% (579/1740) | 30,29% (527/1740) |
| tới đích, Boulderhorn | 9,46% (96/1015) | 11,82% (120/1015) |
| tới đích, cỡ trùm (thân 40) | 8,28% (12/145) | 7,59% (11/145) |

**Tất định:** chạy hai lần cùng seed 41 cho đúng cùng số ở cả hai bản (tỉ lệ, tổng lần tìm, tổng ô, ô lớn nhất).

**Đối chiếu tiêu chí của kế hoạch:** ngân sách (≤ 3000 ô, ≤ 8 lần tìm mỗi tick) đạt; p99 ≤ 3 ms đạt (0,96 ms trên máy này); tất định đạt. **Tiêu chí "tỉ lệ tới đích không thấp hơn HEAD quá 0,5 điểm" KHÔNG đạt trên seed 41** cho Emberpup (-3,0 điểm) và cỡ trùm (-0,7 điểm). Boulderhorn cao hơn (+2,4 điểm). Mô phỏng hỗn loạn (mọi thay đổi nhỏ dịch quỹ đạo) và cỡ mẫu cỡ trùm chỉ 145 chuyến, nên tôi chạy thêm 6 seed (42-47) trên cả hai bản và cộng dồn:

| Cộng dồn 6 seed (42-47) | HEAD | Mới | Chênh |
|---|---|---|---|
| Emberpup | 32,99% (3444/10440) | 34,26% (3577/10440) | +1,27 |
| Boulderhorn | 11,74% (715/6090) | 12,61% (768/6090) | +0,87 |
| cỡ trùm | 11,95% (104/870) | 10,69% (93/870) | -1,26 |

Hai cỡ đầu cao hơn HEAD; cỡ trùm thấp hơn 1,26 điểm với sai số chuẩn khoảng 1,1 điểm (870 chuyến), tức trong nhiễu nhưng vượt ngưỡng 0,5 của kế hoạch. Tôi không chỉnh hằng số nào (kế hoạch cấm đổi `jumpPx` v.v.) để làm đẹp số; ghi lại cho người duyệt. Thử tắt từng phần (seed 41, biến môi trường tạm đã gỡ): tắt riêng "nhảy xa" hay "đổi mục đích" hay "đặt lại `nextSearchAt`" đều dịch từng cỡ lên xuống vài điểm, không phần nào cho thấy nguyên nhân rõ ràng; khi tắt cả hai điều kiện đích mới thì ra gần HEAD (33,33% / 10,15% / 11,72%). Trong mô phỏng, mọi thú đổi đích đúng cùng một tick (`tick % 40`), nên 100 yêu cầu tìm dồn vào cùng lúc và chờ tối đa 8 lần mỗi tick, khác với game thật nơi các đổi đích rải đều.

### Mã
- [x] `ai/pathing.ts`: `PATHING.goalJumpPx` = 96 (JSDoc nêu lý do), `isNewGoal` + `GoalMemory` (thuần, xuất ra), `Track.lastGoal`/`purpose`, `steer(…, purpose = "")` dùng `isNewGoal` (bỏ đường, `queue.delete`, `stuck = 0`, `nextSearchAt = now`), hai `queue.delete` ở nhánh trả sớm, `run` có `searches > 0 &&` (JSDoc `tickBudget`), `BOSS_DETOUR` chuyển vào đây và xuất ra.
- [x] `systems/movement.ts`: 4 chỗ gọi `steer` truyền `purpose` ("home" cho thú đầu đàn về hang và trùm về nhà, "chase", `target ? "fight" : "follow"`); dùng `BOSS_DETOUR` từ `pathing.ts`; bỏ import thừa.
- [x] `pathing.test.ts`: câu kiểm luôn đúng thay bằng "mọi hai lần tìm cách nhau ≥ `retryMs`"; test tường dài dùng `BOSS_DETOUR`, `matches the boss table` kiểm `BOSS_DETOUR.max ≈ 648`; `describe("isNewGoal")` (6 test); `describe("PathPlanner new goals…")` (7 test: bỏ yêu cầu khi trong tầm và khi đường thông, đích nhảy xa, đổi mục đích sau lần tìm thất bại, giữ đường sau khoảng im lặng, ngân sách khi `maxNodes > tickBudget`, và T3 ở mức planner).
- [x] `pathfind.test.ts`: câu kiểm `blocked(… , 15) === false` ở test chỗ đứng hẹp (tách danh sách cây ra biến).
- [x] `GameRoom.test.ts` (describe `boss movement`): T1 (trùm đang về bị khiêu khích rồi về tiếp) và T2 (`bossReturning` tắt sau khi bị hạ và khi sinh lại).
- [x] Tài liệu: `docs/architecture.md` (dòng `ai/pathing.ts`), `docs/design/pals.md` (mục "Đi vòng cây, đá").

### Lệch kế hoạch
- T3 viết ở mức `PathPlanner` (kế hoạch cho phép), trong `pathing.test.ts`: dựng cảnh đuổi quanh cây trong phòng thật rườm; phòng chỉ chuyển `purpose` từ `movement.ts` (M8 sẽ không bị test phòng bắt, chỉ T1 gián tiếp).
- T2 không gọi `spawnBoss()` lần hai khi trùm còn sống (hàm thoát sớm nếu trùm còn).
- Tiêu chí "tỉ lệ tới đích không tụt quá 0,5 điểm" không đạt như trên; không đổi hằng số.

### Lệnh đã chạy
- typecheck ✓, `npm test` ✓ (829 test), build ✓.
- Vòng lặp 5 lần các test `boss|PathPlanner|isNewGoal|detourLimit|pathfind|wild pals|pack leader|chase|companion` (79 test): 5/5 qua.
- Đột biến nhanh (đã hoàn tác, `cmp` với bản sao lưu): M4 (bỏ so `purpose`) làm hỏng 2 test, M5 (không đặt `nextSearchAt`) 2 test, M3 (bỏ `searches > 0`) 1 test, M1 (bỏ `queue.delete` ở nhánh trong tầm) 1 test, M9 (`removePal` không tắt `bossReturning`) T2. M2, M6-M8, M10, M11 là việc của tester.
- `npm run test:e2e` ✓ (77 passed; hành vi thú nuôi các e2e không đổi; flake `boss bar (phone upright, notch)` không xảy ra).
- Không đổi `findPath`, client, schema; không đụng `multiplayer.spec.ts`, `labelLayout*`, `.claude/settings.json`; không commit; không `git stash`. Sao lưu ở `scratchpad/t41-backup/`.

## Kiểm thử vòng 1 (T41): PASS
- typecheck ✓   test ✓ (51 file, 830 test: 829 của coder + 1 test tester)   build ✓   e2e ✓ (77/77; boss bar không flake)   photo3d (không chạy)
- **Câu hỏi mở (tỉ lệ tới đích): là nhiễu, không phải hồi quy.** Chạy lại kịch bản mô phỏng của coder (`pathsim.mts`, bản HEAD là bản chép `git show HEAD:packages/server/src/ai/pathing.ts` chỉ khác đường import; seed 41 cho đúng số của coder: Emberpup 30,29%, Boulderhorn 11,82%, cỡ trùm 7,59%) trên 160 seed (100-259), HEAD và bản mới, ghép theo seed (60 seed đầu, rồi 160 seed):
  - 60 seed: Emberpup +0,31 điểm (KTC 95% [-0,09, +0,71]); Boulderhorn +0,98 [+0,62, +1,33]; cỡ trùm +0,63 [-0,33, +1,59].
  - 160 seed: Emberpup 33,11% -> 33,77%, chênh +0,66 [+0,43, +0,89]; Boulderhorn 11,43% -> 12,24%, +0,80 [+0,59, +1,02]; cỡ trùm 11,75% -> 12,69%, +0,94 [+0,40, +1,47]. Cả ba cỡ **tốt hơn HEAD có ý nghĩa thống kê**; không có cỡ nào xấu đi, nên không cần tắt từng thay đổi để tìm nguyên nhân. Mức -3,0 (Emberpup) và -0,7 (cỡ trùm) trên seed 41 nằm trong dao động giữa seed (mô phỏng hỗn loạn, cỡ trùm chỉ 145 chuyến mỗi seed).
- Ngân sách và tính tất định (160 seed, hai bản): ô mở lớn nhất mỗi tick 3000 (không vượt `tickBudget`, tick vượt = 0 ở cả hai bản; seed 41: HEAD 2000, mới 2324); lần tìm lớn nhất mỗi tick 8 (`searchesPerTick`); tổng số lần tìm trung bình mỗi seed 2038 (HEAD) so với 2014 (mới); p99 `run` mỗi tick chạy riêng từng tiến trình: 0,51-0,94 ms (HEAD) và 0,57-0,93 ms (mới) trên seed 41-46 (khi 4 tiến trình chạy song song và máy bận, lớn nhất qua các seed 3,3 ms HEAD và 4,4 ms mới, nhiễu của máy chứ không của thuật toán). Tất định: cùng seed 41 chạy ba lần ra đúng cùng kết quả (md5 giống nhau khi bỏ hai trường thời gian); `PathPlanner` không dùng `Math.random`.
- Đột biến (hoàn tác bằng bản sao, diff khớp), test bắt được: M1 -> "drops the queued search when the pal is already within reach"; M2 -> "drops the queued search when the way becomes clear"; M3 -> "always runs the first search of a tick, even when maxNodes alone is over the tick budget"; M4 -> 3 test ("searches at once for a new purpose...", "leaves a chase path at once when the same pal turns to walk home...", "is a new goal when the purpose changes..."); M5 -> 3 test (đích nhảy xa, đổi mục đích sau lần tìm thất bại, trùm về nhà); M6 -> "drops the old path and searches at once when the goal jumps..." và "is a new goal when it jumps more than goalJumpPx"; M7 -> "keeps its path after a quiet gap..." và "after a quiet gap with a path, is new when the goal left...". M9 -> "bossReturning clears when the boss is defeated...". M10 -> "a boss walking home that is provoked fights, then keeps walking home...". M11 (`BOSS_DETOUR.max` viết cứng 648): không bắt được bằng số vì bằng nhau, đúng như kế hoạch; không bắt buộc.
- **M8 lọt qua** (`movement.ts` không truyền `purpose`: 48 test trùm, đuổi, thú hoang, thú đầu đàn, thú đi theo đều qua). Đã thêm `movement tells the path planner what each walk is for: a boss walking home says home, one chasing says chase, ...` trong `GameRoom.test.ts` (dùng `vi.spyOn(room.paths, "steer")`, kiểm tham số `purpose` của trùm đang về nhà là `home`, và của trùm đuổi là `chase`; vòng chờ tối đa 40 tick vì trùm có thể đang gồng/bắt chiêu). Bỏ `"home"` hay `"chase"` khỏi `movement.ts` thì hỏng ("expected Set{ undefined } to deeply equal Set{ 'home' }", "expected [undefined, ...] to include 'chase'"); với mã thật qua 5/5 lần.
- Ràng buộc: không đổi `findPath` (`pathfind.ts`), client, schema; `multiplayer.spec.ts`, labelLayout, `.claude/`, `package-lock.json` không đụng; `git stash list` còn 2 mục; không còn tiến trình mô phỏng hay kiểm thử chạy, cổng 2567 và 5173 trống. Chỉ sửa `GameRoom.test.ts` (thêm 1 test). Không commit.
