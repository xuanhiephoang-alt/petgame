# PROGRESS

## T94: coder (dọn nhỏ sau T26)
- [x] Bước 1 `packages/client/src/ui/hud.ts`: `focusBeforeInert`; `setInert` nhớ phần tử HUD đang có focus chỉ ở lần chuyển sang `inert`, và khi gỡ `inert` trả lại bằng `refocus(el)` chỉ khi focus đang ở `body`/`null`; JSDoc cập nhật. Không cần `blur()` (rủi ro của PLAN không xảy ra, xem F1 dưới).
- [x] Bước 2 `net/reconnect.ts`: `reloadWhenRestored(target, reload)`; `main.ts` gọi `reloadWhenRestored(window, () => location.reload())` trong `watchJoined`, sau listener `pagehide`.
- [x] Bước 3 `GameRoom.test.ts`, test S2: bọc `protect` (`vi.spyOn(inner, "protect")` gọi bản gốc rồi ghi `pal2.windup` vào `atShelter`), kiểm `atShelter` xác định (câu "inconclusive") và rỗng.
- [x] Bước 4 tài liệu: `hud.md` (trả focus; phím tắt khi `inert`), `multiplayer.md` (bfcache), `architecture.md` (dòng `net/reconnect.ts` và dòng HUD/`setInert`).
- [x] Test: U1 (`reconnect.test.ts`); e2e F1 + F2 trong một test "a focus in a panel comes back to the same button…" và B1 "a page brought back from the back/forward cache…" (`reconnect.spec.ts`; `--list`: 88 test, thêm 2).
  - F1 có câu "inconclusive" (focus không còn trong `.hud` khi rớt). `away()` đợi `.net-overlay` hiện trước khi đọc `.net-title`, vì tiêu đề giữ chữ cũ khi màn che ẩn: lần đầu tôi để lọt lỗi đó và câu "inconclusive" hỏng giả ở lần rớt thứ hai. Chromium tự bỏ focus khỏi phần tử vừa thành `inert`, nên không cần `blur()`.
  - F2 dùng nút tab đầu của tủ đồ (`.wardrobe-tabs button`), bấm chuột, rớt, nhấn `x`, nối lại: nút vẫn có focus và `paused()` là `false`.
  - B1 phát `PageTransitionEvent` giả `pagehide` rồi `pageshow` (cùng `persisted: true`), kiểm bạn thấy người chơi rời, màn "Bạn đã rời thế giới", rồi tải lại đúng một lần vào `?room=…` với nút vào hiện ra.

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho `hud.ts`, `main.ts`, `reconnect.ts`, `combat.ts`)
| # | Đột biến | Kết quả |
|---|---|---|
| M1 | `setInert` bỏ phần trả focus | HỎNG: F1 (`toBeFocused`, inactive) |
| M2 | `el.focus()` thay `refocus(el)` | HỎNG: F2 (`paused()` true thay vì false) |
| M5 | bỏ lời gọi `reloadWhenRestored` trong `main.ts` | HỎNG: B1 (`loads` 0) |
| M6 | bỏ kiểm `persisted` | HỎNG: U1 |
| M7 | `calmPalsTargeting` bỏ `cancelWindup` | HỎNG: S1 và S2 (câu `atShelter`) |
| M3 | nhớ ở mọi lần `setInert(true)` | KHÔNG có test bắt được (mỗi lần rớt chỉ có một lần chuyển sang inert). Reviewer đọc `hud.ts`, đoạn `if (on && !this.root.inert) { ... this.focusBeforeInert = ... }`: điều kiện `!this.root.inert` là phần M3 bỏ. |
| M4 | bỏ điều kiện "focus đang ở body" | KHÔNG có test bắt được (khi rớt, Tab không tới được chỗ nào ngoài màn che, màn che ẩn khi online). Reviewer đọc `hud.ts`, đoạn `if (el && (a === null || a === document.body)) refocus(el);` |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (895 test, 55 file), build ✓.
- e2e mới `--repeat-each=5 --workers=1` (F1+F2 và B1): 10 passed.
- E2E đầy đủ: 87 passed, 1 hỏng: `boss bar (phone upright, notch)` (`multiplayer.spec.ts:2797`), giữ nguyên thông báo lỗi: `Error: expect(locator).toHaveCount(expected) failed; Locator: locator('.hud-toasts > .toast:not(.out)'); Expected: 2; Received: 1; Timeout: 5000ms` (8 lần "resolved to 1 element"). Chạy lại riêng một lần thì qua. Không liên quan thay đổi này (thông báo trên màn hình, không đụng focus). Thời gian toàn bộ lần đầu: 10 phút 27 giây. Bản ghi đầy đủ: `/tmp/claude-0/s/327752083339/scratchpad/t94-bossbar-error.txt`.
- Không đổi server ngoài file test, schema, message, `Profile`.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t94-backup/`.

## Kiểm thử vòng 1 (T94): PASS
- typecheck ✓   test ✓ (895, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (88 qua, 15,5 phút, `--trace retain-on-failure`; lần này `boss bar (phone upright, notch)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T94.log`)   photo3d (không chạy)
- Lặp `-g "connection:|keys:|by touch alone" --repeat-each=5 --workers=1`: 100/100 qua (20 test, 16,2 phút), gồm F1/F2, B1 và nhóm reconnect, cùng các test `keys:` và "by touch alone"; các test focus T20b-T20d chạy trong e2e đầy đủ, qua.
- **`boss bar (phone upright, notch)`: KHÔNG do T94, hỏng chập chờn có từ trước.**
  - Cây T94, `--repeat-each=20 --workers=1`: 2 hỏng / 18 qua; cả hai ở `multiplayer.spec.ts:2867` (`.hud-toasts > .toast:not(.out)` cần 2, thấy 1). Chép `error-context.md` và `trace.zip` vào `/tmp/claude-0/s/327752083339/scratchpad/bbfail/r1` và `r2`. Ảnh chụp trang lúc hỏng cho thấy chỉ còn toast thứ hai ("Frostfang lên cấp 15!"), toast "Hạ được trùm!" không có, trong khi thanh trùm đang hiện.
  - HEAD không có T94 (worktree tạm ở scratchpad, đã dọn bằng `git worktree remove` + `prune`): 20 lần đầu 0 hỏng, rồi 40 lần sau 5 hỏng / 35 qua (10,1 phút). Ba kiểu hỏng khác nhau: (a) đếm toast 2 mà thấy 1 (dòng 2867, 2 lần); (b) "The boss bar never settled" (dòng 2761, 2 lần, với `lag` 0,95 và `hurt` 9-10: trùm đang đánh người chơi); (c) toast chồng thanh/phần HUD (dòng 2880, 1 lần). Tổng HEAD 5/60, cây 2/20: cùng mức, vậy T94 không liên quan.
  - Nguyên nhân gốc (giả thuyết, chưa chứng minh bằng trace): số toast cùng lúc trên điện thoại dọc lấy từ `toastRoom` (toastQueue.ts, đo ở `Hud.measureSlots`), trả 1 khi tên người chơi (`nameTop`) nằm sát dưới chỗ toast bắt đầu (`toastsTop`; thanh trùm nằm trong cột trái nên làm `toastsTop` thấp xuống, tai thỏ cộng thêm). `nameTop` đi theo camera, mà camera còn đang trượt sau lệnh `debug:teleport` đến chỗ gần trùm và trùm đang đánh/đẩy người chơi (log lỗi (b) có `lag` 0,95, `hurt` 9-10). Khi đo ra 1, `ToastQueue.shrink` đưa toast cũ nhất ("Hạ được trùm!") về hàng chờ, chỉ còn toast thứ hai hiện, nên `toHaveCount(2)` hết 5 giây. Test đẩy toast ngay sau `goNearBoss` mà chưa chờ camera yên (`settledBossLayout` chỉ chờ sau dòng 2867). Đề xuất việc điều tra riêng: chờ camera yên (lag ~ 0) và trùm không đánh trước `pushToasts`, hoặc để `pushToasts` nằm trong `settledBossLayout`; không sửa ở đây vì không thuộc T94.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch cho hud.ts, main.ts, reconnect.ts, combat.ts): M1 (bỏ trả focus) HỎNG F1 (multi `reconnect.spec.ts:362`); M2 (`el.focus()` thay `refocus`) HỎNG F2 (:379); M5 (bỏ `reloadWhenRestored`) HỎNG B1 (:400); M6 (bỏ kiểm `persisted`) HỎNG U1; M7 (`calmPalsTargeting` bỏ `cancelWindup`) HỎNG hai test của GameRoom.test.ts (calming the pals... và "a pal that starts winding up during the 1.5 s...").
- M3 (nhớ ở mọi lần `setInert(true)`) và M4 (bỏ kiểm focus đang ở body) thử bằng tay: cả hai SỐNG SÓT ở test focus. Không có cách test ổn định, đây là đột biến tương đương trên đường thật: M3 chỉ khác khi `setInert(true)` gọi hai lần liền mà không có `online` giữa, nghĩa là reconnecting rồi lost, và lost không bao giờ trở lại online, nên focus nhớ không có chỗ dùng; M4 chỉ khác khi focus đang ở chỗ không phải body lúc trở lại online, mà màn che (chỗ duy nhất Tab tới được lúc inert) bị ẩn nên Chromium đưa focus về body trước đó. Hud không có test đơn vị không DOM nên không thêm được. Ghi lại để người rà soát đọc `hud.ts`.
- Ràng buộc: không đổi giao thức/schema/Profile (git status chỉ có hud.ts, main.ts, reconnect.ts, các test và tài liệu); .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; worktree tạm đã dọn (`git worktree list` chỉ còn cây chính); không tiến trình nền; cổng 2567 trống. Không thêm hay sửa test ở vòng này.
