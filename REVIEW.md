PASS
# REVIEW: T20 Phần A (dọn nhỏ sau T2, T4, T8, T16, T99), vòng 1

## Kết luận
Phần A đúng PLAN.md (`d037545`, bước A1-A8), không đụng Phần B.
- Server: chỉ đổi tên lối đọc con đi theo (`followerOf`) và kẹp cấp ở hook debug; hành vi không đổi.
- Test mới bắt đúng lỗi chúng nhắm tới; tôi đã chạy lại tất cả và đều qua.
- Không đổi giao thức, schema hay hồ sơ lưu.

Chú thích "Leaving (the reload) saves at once (removePlayer)" đúng về kết quả nhưng nói chưa đúng cơ chế; nên sửa chữ, không chặn (góp ý 1).

## Lỗi phải sửa
Không có.

## Đã kiểm
1. **Logic server**
   - **`followerOf` thay đủ cả 4 chỗ** (`debug.ts`, `leaders.ts`, `combat.ts`, `wild.ts`). `grep "=== …activePalId"` trên `packages/server/src` và `packages/shared/src` chỉ còn chính `followerOf`.
   - **Hành vi không đổi:**
     - `activePalId` là `""`: bản cũ `find(p.id === "")` cũng ra `undefined`, vì id thú là UUID, không bao giờ rỗng.
     - `debug:xp`: `player && followerOf(player)` ra `undefined` khi không có người chơi, giống `player?.pals.find`.
   - **Không vòng import lúc chạy:** `party.ts` chỉ import kiểu từ `GameRoom.ts`.
   - **`debug:givePal`:** `Math.min(MAX_LEVEL, …)`. Các giá trị 50, 0, `"x"`, 7.9 cho 30, 1, 1, 7; âm hay vô cực cũng nằm trong 1..30. Hook vẫn chỉ được đăng ký khi `process.env.PETGAME_DEBUG === "1"` (`GameRoom.ts:264`, không đổi).
   - **`party.test.ts`:** 3 ca. MA4 (trả `pals[0]`) hỏng 2 ca theo PROGRESS của coder; tester ghi 3.
2. **Test lưu khi thả thú**
   - **Bắt đúng lỗi thiếu `scheduleSave`:**
     - Test lưu ngay để hồ sơ có 2 con, và canh `saveScheduled` rỗng trước khi gửi `release`.
     - Sau đó nó chờ hồ sơ chỉ còn con thứ hai, và kiểm người chơi vẫn trong phòng, nên không có lần lưu nào do rời phòng.
     - MA1 (bỏ `scheduleSave`) và MA2 (sai id) đều hỏng, trong khi test cũ "stays gone after rejoining" vẫn qua. Đúng lỗ hổng T2 chỉ ra.
     - Trong khoảng 2 s đó, các chỗ khác gọi `scheduleSave` đều cần người chơi làm gì đó (hái quả, chặt cây, thú làm việc, lên cấp…). Thú hoang đã bị xoá, nên rủi ro "lưu nhờ đường khác" rất thấp.
   - **Không flake:**
     - Thời gian chờ: hẹn lưu 2 s theo đồng hồ phòng, `waitFor` tới 5 s, hạn của test 10 s. Tôi chạy lại 3 test này: qua trong khoảng 4 s.
     - Test "harder to catch" khoá `Math.random` ở 0.999, kèm câu canh `chance < 0.999`, rồi kiểm `success` false, `alpha` true, thú vẫn hoang và đội hình rỗng. Nếu `waitForMessage` ném lỗi thì `afterEach` (dòng 133) vẫn gọi `restoreAllMocks`.
   - **`vi.stubEnv`:** cả 4 test chuyển sang `stubEnv` + `unstubAllEnvs` trong `finally`; `grep process.env.PETGAME_DEBUG` không còn dòng nào. `unstubAllEnvs` trả lại giá trị gốc, kể cả khi trước đó biến chưa đặt. Trong test 3621, chỉ có đúng một env được stub, nên `unstubAll` không gỡ nhầm gì.
3. **Bỏ `waitForTimeout(2500)`: đủ.**
   - Bảo đảm thật nằm ở server: khi tải lại, cùng thiết bị vào lại, `onJoin` gọi `older.room.endSession` (`GameRoom.ts:291`), tức `removePlayer`, tức `saveNow`, **trước** `store().load(token)`. Nếu lần tải lại đi theo đường rớt kết nối, `onJoin` còn chờ `exposures.settled`, và lúc trú tạm (`shelter`, dòng 456) cũng đã `saveNow`. Vậy có hai đường độc lập cùng lưu trước khi hồ sơ được đọc. MA8 qua và MA8b (bỏ cả hai) hỏng là khớp với điều này.
   - Bảo đảm này đã có test tích hợp: "one device, one player…" (3203, 3228) và "saves a player once as they leave… the next session reads it" (4257). E2E không cần chứng minh lại đường lưu; ba test e2e chỉ cần không phụ thuộc vào việc chờ lô 2 s, và tester đã chạy `--repeat-each=5` qua 50/50.
   - Chú thích nên sửa chữ: xem góp ý 1.
4. **Thay nhầm.**
   - Sau khi coder sửa `room.sendFrom`, `grep "\.sendFrom("` toàn `tests/e2e` rỗng; vòng `givePal` ×30 trong `evaluate` dùng `room.send(` là đúng.
   - `partyOf` trả cùng ba trường như `party()` cũ (`ids`, `species`, `active`).
   - Hai `const send =` còn lại (khoảng dòng 209 và 1053) thuộc test ăn quả và test ngắm. PLAN cấm gộp hai chỗ này.
   - **`.pals-panel`:** chỉ `party.ts:83` có class này (bảng chế tạo và tủ đồ chỉ có `party-panel`), nên đúng bảng Thú.
   - **`#load-invite`:** trong `index.html:493` thẻ có sẵn `hidden`, và bộ canh tải bỏ nó khi có `?room=`; cả hai test đều mở với `?room=no-such-room`. Vì vậy câu kiểm `not.toHaveAttribute("hidden")` có nghĩa. MA7 hỏng đúng dòng mới.
   - **`wildPalsNear`:** trả object nhưng cả hai chỗ dùng đều so `toEqual([])`, nên ý nghĩa không đổi.
   - **`spawnWeakPal`:** giữ giá trị poll đã thấy, đúng góp ý T37.
5. **Tài liệu, JSDoc, `checkHold`.**
   - `architecture.md`:
     - dòng "Helper" tách rõ export của `helpers.ts` và helper cục bộ của `multiplayer.spec.ts`;
     - "tầm vũ khí (tay không 48 px)", và 95 px/s đúng bằng tốc độ lớn nhất trong `pals.json`;
     - câu `holdState` mới khớp JSDoc: "yêu cầu chỉ dùng một lần", "chữ rỗng" bị chặn;
     - `followerOf` có trong mục `systems/`.
   - JSDoc tách cho `XP_CURVE`, `XP_CURVE_POWER`, `MAX_LEVEL`; các số 13, 191, 681 khớp công thức `13 × L^1.5`.
   - `checkHold("")` ném lỗi và có test (MA6 hỏng).
6. **Ràng buộc.**
   - Không đụng `packages/client`, `schema.ts`, `messages.ts`, `persistence/`, `CLAUDE.md`, `.claude/`, `package.json`, `package-lock.json`; stash rỗng.
   - Không nới câu kiểm nào; câu cũ của "harder to catch" ("caught or not") được siết lại.
   - Bỏ `test.slow()` có số đo: test chạy 2,5 s, xa mốc 90 s.
   - E2E vẫn 78 test; thời gian cả suite 486 s, có JSON từng test làm mốc.

## Góp ý không bắt buộc
1. **Chú thích trên `page.reload()`** ở ba chỗ (`multiplayer.spec.ts`, khoảng 123, 574, 842). Câu hiện tại "Leaving (the reload) saves at once (removePlayer)" ngầm nói lúc rời trang là lưu ngay. Thực tế lần tải lại có thể đi theo đường rớt kết nối, và điều được bảo đảm là: **trước khi đọc hồ sơ**, lần vào lại kết thúc và lưu phiên cũ. Đề xuất viết lại:
   `// Coming back on this device ends the old session and saves it before the profile is read (onJoin → endSession → removePlayer; a drop also saves at its shelter): no need to wait out the 2 s batch.`
2. **Dòng quá 120 cột** so với code xung quanh:
   - chú thích hook ở `debug.ts:89`;
   - chú thích trên U10 ở `holdQueue.test.ts`;
   - chú thích ở `multiplayer.spec.ts:604`.

   Nên ngắt dòng.
3. **Test lưu khi thả thú:** nếu muốn chắc rằng chính `release` hẹn lần lưu, chứ không phải một đường khác tình cờ hẹn trong 2 s, có thể spy `inner.saves.scheduleSave` và kiểm nó được gọi với `client.sessionId` sau `Release`. Hiện câu canh `saveScheduled` và việc xoá thú hoang đã đủ, và MA1 chứng minh test bắt được lỗi.
4. **`spawnFullPal`** (`multiplayer.spec.ts`) cũng đọc lại `spawned()` sau khi poll, giống `spawnWeakPal` trước đây. Có thể sửa cùng cách khi có dịp.
