PASS
# REVIEW: T41 Tinh chỉnh tìm đường sau T9, vòng 1

## Kết luận
Đủ các mục T41 của PLAN.md (1, 2+7, 3, 5, 6, 9, 10); mục 4 và 11 tách sang T41b có lý do. Thú không còn đi theo đường cũ tới một đích đã đổi; yêu cầu thừa bị bỏ khỏi hàng; tick vẫn trong ngân sách. Tôi đã chạy lại: typecheck sạch; `pathing.test.ts` và `pathfind.test.ts` qua 45/45; describe `boss movement` qua 7/7.

## Lỗi phải sửa
Không có.

## Đã kiểm

### 1. `isNewGoal` và `purpose`
- **`goalJumpPx` 96:** lớn hơn bước nhanh nhất của mọi đích (lướt 26 px mỗi tick, 52 px nếu tick trễ gấp đôi; cú dậm đẩy 44 px). Nếu một lần máy khựng làm đích nhảy hơn 96 px, cái giá chỉ là bỏ đường và tìm lại một lần. JSDoc nói rõ ràng buộc.
- **Luật khoảng im lặng:** chỉ bỏ đường khi *đồng thời* im quá `staleMs`, có đường, và đích đã rời `pathGoal` hơn `repathPx`. Thú bị choáng hay đang gồng thì giữ đường nếu đích còn gần (có test).
- **Lần tìm ngay của đích mới không làm đói thú khác:**
  - Đích mới thì `queue.delete` rồi `queue.add` lại, nên đứng **cuối** hàng (Set giữ thứ tự thêm vào).
  - `run` vẫn giới hạn bằng `searchesPerTick` và `tickBudget`.
  - Một thú đổi mục đích liên tục chỉ tự đẩy mình xuống cuối hàng, không chen trước thú khác.
- **Tương tác với các hằng số:**
  - Đích mới đặt `nextSearchAt = now`, tức cố ý bỏ qua `retryMs` và `failRetryMs` cho câu hỏi *mới* (có test sau lần tìm thất bại).
  - `BOSS_DETOUR` vẫn được tính lại theo khoảng cách hiện tại ở mỗi lời gọi, không phụ thuộc `isNewGoal`.
- **Thú đi theo:** `target ? "fight" : "follow"`. Đổi giữa hai mục tiêu cùng loại thì đi qua `goalJumpPx`, hoặc qua `repathPx` của `needs`.
- **Không cấp phát:** `lastGoal` là object của track, chỉ ghi đè toạ độ. `isNewGoal` nhận một object literal mỗi lời gọi. Chỉ là server và rẻ, nhưng có thể bỏ (góp ý 3).

### 2. Không rò
- Không thêm `Map` nào; `Track` chỉ thêm hai trường.
- Hai nhánh trả sớm nay `queue.delete`.
- `forget(key)` (gọi từ `wild.ts` `removePal` và `party.ts` khi thú đi theo bị cất) xoá cả track lẫn yêu cầu trong hàng.
- Yêu cầu cũ vẫn bị `run` bỏ theo `staleMs`.

### 3. Hiệu năng
- Mỗi lần gọi `steer` chỉ thêm vài phép so.
- Trường hợp xấu nhất mỗi tick:
  - Lần tìm đầu luôn chạy, và tự giới hạn ở `maxNodes`.
  - Các lần sau chỉ chạy khi `expanded + maxNodes ≤ tickBudget`.
  - Vậy số ô mở mỗi tick ≤ max(`maxNodes`, `tickBudget`): 3000 với bảng thật, và tối đa `searchesPerTick` (8) lần làm mượt đường.
- Tester đo: tối đa ≤ 3000 ô mỗi tick, p99 dưới 1 ms khi chạy riêng, tất định. Tỉ lệ tới đích tăng có ý nghĩa thống kê cho cả ba cỡ thân.

### 4. Test
- **Unit:** bảng `isNewGoal` có cả hai biên (96 và 97 px). Thêm các test: bỏ yêu cầu khi trong tầm và khi đường thông; đích nhảy xa; đổi mục đích sau lần tìm thất bại; khoảng im lặng mà đích còn gần; `maxNodes > tickBudget`. Mỗi test kiểm cả `searches` lẫn điểm mốc, và bắt đúng đột biến của nó (M1-M7).
- **Câu kiểm luôn đúng** đã được thay bằng kiểm có ít nhất 2 lần tìm và mọi hai lần liền nhau cách ≥ `retryMs`.
- **Câu kiểm chỗ đứng** trong `pathfind.test.ts`: `CollisionGrid(trees).blocked(...) === false`.
- **T1 (trùm về nhà bị khiêu khích):** có cả phần "trong vùng xích nhưng ngoài vòng nhà" (M10).
- **T2 (`bossReturning` tắt khi bị hạ và khi xuất hiện lại):** bắt M9.
- **T3:** viết ở mức planner, có ghi lý do.
- **Test spy của tester** (`steer` nhận `"home"` rồi `"chase"`): không qua suông, vì thiếu `purpose` thì `c[5]` là `undefined`.
- M11 không bắt được bằng số, như kế hoạch đã nói.

### 5. Tài liệu
- `architecture.md` (dòng `ai/pathing.ts`) và câu mới trong `pals.md` "Đi vòng cây, đá" đúng với code.
- `BOSS_DETOUR` nay nằm ở `pathing.ts`, dựng từ bảng, và có JSDoc.

### 6. Ràng buộc
- Không đổi `findPath`/`pathfind.ts`, client, `tests/e2e`, `.claude/`, `package-lock.json`.
- `git stash list` còn 2 mục.

## Góp ý không bắt buộc (có thể đưa vào TASKS.md)
1. **Test spy trong `GameRoom.test.ts` không kiểm phần thú đi theo:** tên test có "a follower says follow", nhưng thân test chỉ kiểm trùm (`"home"`, `"chase"`). Nên thêm phần thú đi theo (`c:<id>` nhận `"follow"`, rồi `"fight"` khi có mục tiêu), hoặc sửa tên test.
2. **`pals.md` ghi "nhảy xa hơn 96 px giữa hai tick":** chính xác hơn là "giữa hai lần thú hỏi đường". Thú bị choáng không hỏi; khi đó áp dụng luật khoảng im lặng.
3. **(Nhỏ) Bỏ object tạm trong `steer`:** `isNewGoal` nhận một object `GoalMemory` mới ở mỗi lời gọi `steer` (khoảng 100 thú × 20 tick mỗi giây). Có thể cho `Track` tự thoả `GoalMemory`, hoặc dùng lại một object, cho hợp tinh thần "không cấp phát trên đường nóng".
4. **T41b theo PLAN.md:**
   - đo hốc hẹp (bao nhiêu lần tìm trả `none` khi ô đầu chật hơn thân), rồi mới quyết có đổi `findPath` không;
   - đo `detourLimit` có giúp thú thường không.
