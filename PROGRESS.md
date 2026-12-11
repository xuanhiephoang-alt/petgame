# PROGRESS

## T92: coder (dọn nhỏ sau T25)
- [x] Bước 1 `packages/shared/src/skills.ts`, `combat.ts`: `skillLandsWithinMs(skill, reach = skillReach(skill))`; `attackLandsWithinMs(skills, bossSkills = BOSS.skills.map(getSkill))` tính chiêu trùm với `skillReach + BOSS.radius` (không viết `.map(skillLandsWithinMs)` vì `map` truyền chỉ số làm `reach`); hàm dời xuống sau `STOMP_KNOCKBACK` có dòng trống trước và sau, JSDoc nói lý do `BOSS.radius`.
- [x] Bước 2 `GameRoom.ts`: `endSession` kết thúc phiên cũ trong `finally` (JSDoc thêm); `removePlayer`: `try` chỉ còn `saveNow`, `finally` cất từng thú (lấy trước danh sách id theo `ownerId`, mỗi con `try/catch` riêng, lỗi thì `console.error` và `companions.delete`), rồi phần dọn cũ.
- [x] Bước 3 chú thích: `onLeave` (4003 khi đang chơi vào `onDrop`), `cap` trong `onJoin` (mục 7 chấp nhận), `closeAll` (lưới an toàn).
- [x] Bước 4 test: S1 (`skills.test.ts`); T1 thêm câu "inconclusive"; G1 thêm `room.state.pals.clear()`; E1, E2, E3 (`GameRoom.test.ts`, `Companion` import từ `@petgame/shared`; E1 cạnh test "a leave that fails half-way…", E2/E3 cùng chỗ).
- [x] Bước 5 `docs/architecture.md`: dòng T25 (chiêu trùm từ tâm) và dòng `liveSessions`/`endSession` (finally, từng thú).
- Bỏ theo PLAN: mục 2 (đã xong ở T25b), mục 7 (chỉ chú thích).

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho `combat.ts`, `GameRoom.ts`, `GameRoom.test.ts`)
| # | Đột biến | Kết quả |
|---|---|---|
| M1 | bỏ `+ BOSS.radius` | HỎNG: S1 |
| M2 | bỏ phần `bossSkills` | HỎNG: S1 |
| M3 | `endSession` bỏ `finally` | HỎNG: E1 |
| M4 | vòng cất thú về `try` sau `saveNow` | HỎNG: E3 |
| M5 | bỏ `try/catch` từng con | HỎNG: E2 |
| M6 | bỏ `companions.delete(id)` trong `catch` | HỎNG: E2 |
| M7 | wind-up 900 → 50 trong T1 | HỎNG: T1 ("inconclusive") |
| M8 | chèn `foeBeside` ngay trước `pals.clear()` | QUA như PLAN (clear() vẫn xoá nó). Nhưng bỏ `clear()` và chèn `foeBeside` trước khi dời người chơi cũng QUA (khác dự kiến của PLAN: con thú ở chỗ cũ, người chơi dời đi 300 px nên nó không kịp cắn). Chứng minh `clear()` có tác dụng bằng đột biến khác (M8c): chèn `foeBeside` sau khi dời (chỗ `clear()` canh giữ): G1 HỎNG ở câu kiểm vị trí (`[3404, 2600]` thay `[3420, 2600]`, cú cắn đẩy 16 px), không phải ở máu. |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (894 test, 55 file), build ✓, `--list`: 86 test; e2e đầy đủ 86 passed, 10 phút 49 giây; `boss bar (phone upright)` không hỏng.
- Không đổi `packages/client`, `tests/e2e`, `schema.ts`, `messages.ts`, `persistence/`.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t92-backup/`.

## Kiểm thử vòng 1 (T92): PASS
- typecheck ✓   test ✓ (894, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (86 qua, 14,5 phút, `--trace retain-on-failure`; `boss bar (phone upright)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T92.log`)   photo3d (không chạy)
- Lặp: nhóm E1-E3, G1-G2, "reconnecting after a dropped connection" (T24, T25/T25b, T24b, T90b), "away while", "keeping an empty world open": 5 lần liên tiếp, 60/60 mỗi lần; GameRoom.test.ts đầy đủ chạy thêm 1 lần, không có `stderr`, "removing pal" hay "boom" lọt ra (E1, E2 đều spy `console.error`; E3 không gọi nó).
- Đột biến (hoàn tác từ bản sao, `cmp` sạch): M1 HỎNG S1; M2 HỎNG S1; M3 (bỏ `finally` của `endSession`) HỎNG E1; M4 (cất thú chỉ khi `saveNow` thành công) HỎNG E3; M5 (bỏ try/catch từng thú) HỎNG E2; M6 (bỏ `companions.delete` trong catch) HỎNG E2; M7 (wind-up 900 -> 50) HỎNG "a quick drop and return calls off nothing" (câu "inconclusive").
- M8: cách chứng minh của coder hợp lý. Bỏ `clear()` mà không chèn thú: G1 qua 3/3 (đúng, `clear()` chỉ canh thú đứng gần). Chèn `foeBeside` SAU khi dời người chơi, không `clear()` (M8c): G1 HỎNG 5/5 lần ở câu kiểm vị trí (cú cắn đẩy lùi 16 px), ổn định, không chập chờn. Chèn `foeBeside` rồi `clear()` (M8d): G1 qua 3/3. Vậy `clear()` được canh một cách ổn định, nhưng bằng vị trí chứ không bằng máu (máu chỉ kiểm khoảng rộng nên cú cắn 16 máu không làm hỏng).
- `removePlayer`/`endSession`: E3 xác nhận `saveNow` ném thì lỗi vẫn ném ra ngoài ("boom"), thú được dọn hết, người chơi bị gỡ khỏi `state.players`; E1 xác nhận phiên cũ bị kết thúc (CLOSE_REPLACED) và lỗi vẫn đến lần vào mới, lần vào thứ ba thành công; E2 xác nhận một thú lỗi không chặn các thú khác và `removePlayer` không ném.
- `attackLandsWithinMs(SKILL_DEFS)` vẫn 1350 ms (test "is 1350 ms for the longest of all attacks today" qua, mặc định đã gồm chiêu trùm với `+ BOSS.radius`); test `DROP_SHELTER_DELAY_MS >= tối đa + 2 tick` qua. S1 có ý nghĩa: dùng chiêu bay chậm (speed 100) để thời gian bay quyết định kết quả, nên M1 (bỏ bán kính) và M2 (bỏ chiêu trùm) đều làm hỏng nó.
- Ràng buộc: không đổi schema/messages/Profile/persistence/client (git status chỉ có combat.ts, skills.ts, GameRoom.ts và test, docs); .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống. Không thêm hay sửa test ở vòng này.
