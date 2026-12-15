# T100b: toast không tụt xuống đè tên khi thanh trùm ẩn (điện thoại dọc có tai thỏ)

## Vòng 1 (coder)
- [x] Bước 0: viết E1 và E2 trước, chạy trên HEAD (chưa sửa sản phẩm), cả hai hỏng:
  - E1 `toasts (upright phone, notch): beating the boss ...`: `toasts on my name after the boss bar went: gap -4.8, 2 toasts` (cần >= 2).
  - E2 `toasts (upright phone 390×844): when the column grows ...`: `expect.poll(số toast).toBe(1)` nhận 2.
- [x] Bước 1: `packages/client/index.html`: trong media query cột trái của thanh trùm, `.boss-bar` dùng `justify-self: stretch; align-self: start`; `.hud-left.boss-near > .hud-quest` đổi `display: none` thành `visibility: hidden`; hàng lưới (`.hud-health` 1, `.hud-status` 2, `.hud-quest` và `.boss-bar` cùng hàng 3, `.hud-toasts` 4).
- [x] Bước 2: `packages/client/src/ui/hud.ts`: `resized()` đổi tên `layoutChanged()`; `ResizeObserver` trên `.hud-left`; sửa JSDoc `measureSlots`.
- [x] Bước 3: `tests/e2e/multiplayer.spec.ts`: `room: 1` cho `phone upright, notch`; hằng `BOSS_TOASTS` ("Frostfang +250 XP"); `pushToastsNearBoss(page, goNear, texts, options)` và `nameAndToasts(page)` ra cấp module (T62 và boss bar gọi lại); E1, E2 mới (trước test "the catch and the quest it finishes").
- [x] Bước 4: `docs/architecture.md`: dòng `ui/hud.ts`/`toastQueue.ts` thêm `layoutChanged`, `ResizeObserver` và ô nhiệm vụ giữ chỗ.
- Lệch kế hoạch:
  - Khối CSS lưới đặt SAU quy tắc nền `.hud-left` (một `@media` thứ hai cùng điều kiện), không đặt trong khối ở dòng ~82: quy tắc nền `.hud-left { display: flex }` nằm sau và cùng độ ưu tiên nên thắng. Các quy tắc `grid-row`, `.boss-bar`, `visibility` vẫn ở khối cũ. Lần đầu đặt sai chỗ, test boss bar bắt được ngay (`bar.right` lệch 209 px).
  - Test bố cục `bossLayout`: `shown` và `questShown` tính `visibility: hidden` là ẩn (trước chỉ xét `display`), vì ô nhiệm vụ giờ ẩn bằng `visibility`. Ý nghĩa kiểm tra không đổi, không nới ngưỡng.
  - E2: `expect.poll(...)` đếm toast = 1 có `timeout: 1500` (không để 5 s mặc định). Không có thì đột biến M4 sống sót vì toast cũ tự hết giờ (bắt được ở lần chạy thử M4 đầu).
  - `ResizeObserver` không ngắt: `Hud` không có `destroy`, sống suốt đời trang như listener `resize` có sẵn.
- Đột biến (đã hoàn tác, `cmp` sạch):
  - M1 (quest về `display: none`): E1 hỏng `the boss toast blinked off`. Test `boss bar (phone upright, notch)` vẫn qua: `toHaveCount(1)` tự thử lại tới khi trùm lang thang xa nên chưa phân biệt được.
  - M2 (bỏ `ResizeObserver`): E2 hỏng (nhận 2 toast, cần 1).
  - M3 (M1 + M2): E1 hỏng ở `gap`: `toasts on my name after the boss bar went: gap -5.7, 2 toasts`.
  - M4 (`layoutChanged` bỏ `shrink`): E2 hỏng 3/3 (sau khi thêm timeout 1500).
  - M5 (`.boss-bar` thiếu `grid-row: 3`): `boss bar` desktop (1024), phone upright, phone upright notch hỏng (`bar.bottom` chạm toast / `bar over`). E1 vẫn qua (thanh ở hàng riêng không làm toast đè tên); lệch so với bảng plan, test boss bar bắt được.
- Lệnh đã chạy: typecheck ✓, `npm test` ✓ (895 test), `npm run build` ✓; E1 và E2 `--repeat-each=10` 20/20 ✓; `boss bar (` x3 15/15 ✓; `-g "boss bar|toasts|labels"` 19/19 ✓; `npm run test:e2e` đầy đủ 90 passed (8.9 phút).
- Bản vá: scratchpad `t100b-backup/t100b.patch`. Chưa commit.

## Kiểm thử vòng 1 (T100b): PASS
- typecheck ✓   test ✓ (895, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (90 qua, 12,5 phút, `--retries=0 --trace retain-on-failure`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T100b.log`)   photo3d (không chạy)
- E1/E2 trên HEAD (worktree tạm ở scratchpad, đã dọn; sản phẩm ở HEAD, chép spec mới vào): cả hai HỎNG: E1 "toasts on my name after the boss bar went: gap -5.2, 2 toasts" (cần >= 2); E2 `expect.poll` Expected 1, Received 2. Sau sửa cả hai qua.
- Lặp (sau sửa): E1+E2 `--repeat-each=10 --workers=1`: 20/20; `boss bar (` 5 biến thể x10: 50/50 (11,6 phút, chạy lại 50/50 sau khi tôi thêm kiểm tra chặt hơn bên dưới); `-g "toasts|labels" --repeat-each=3 --workers=1`: 51/51 (17 test, 10,7 phút) gồm T61/T62. Bố cục các cỡ màn khác không lệch (các test `labels`, `toasts`, `boss bar`, T61/T62 đều qua).
- Đột biến (hoàn tác từ bản sao, `cmp` sạch cho index.html, hud.ts, multiplayer.spec.ts):
  - M1 (quest về `display: none`): `boss bar (phone upright, notch)` HỎNG ở `toHaveCount(screen.room)` (nhận 2) trong lần chạy của tôi, E1 HỎNG "the boss toast blinked off". Nhưng bản gốc của coder không bắt ổn định (đúng như coder báo): `toHaveCount` thử lại 5 s nên nếu trùm đi xa trước khi hết, cột co lại và số toast về 1. **Lỗ hổng một nửa**: câu kiểm room của boss bar chỉ yếu hơn mức cần. Đã siết (xem Test đã thêm): M1 nay HỎNG 3/3 lần.
  - M2 (bỏ `ResizeObserver`): E2 HỎNG (nhận 2, cần 1). M3 (M1+M2): E1 HỎNG ở `gap -4,9`, E2 và boss bar notch HỎNG. M4 (`layoutChanged` bỏ `shrink`): E2 HỎNG ở `expect.poll` (nhận 2). M5 (`.boss-bar` thiếu `grid-row: 3`): boss bar desktop, phone upright và phone upright notch HỎNG ở `expectBarInColumn` (`bar.bottom` > `toasts[0].top - 2`); E1 vẫn QUA (E1 đo toast so với tên, không đo hàng của thanh), như coder đã nói, không phải lỗ hổng vì lỗi này thuộc phạm vi test `boss bar`.
- Đánh giá M1 và M5: M1 không là bug thật của đường E1 (E1 bắt nó) nhưng test `boss bar` thì chỉ bắt khi trùm đi kịp ra xa, nên T100 đã để trống đúng chỗ này (câu kiểm room đứng ngay sau lần đẩy đầu nhưng dùng `toHaveCount` có thử lại). M5 bị boss bar bắt; E1 không cần.
- Test đã sửa/thêm (chỉ `tests/e2e/multiplayer.spec.ts`, không nới lỏng gì): `pushToastsNearBoss` trả số toast trên màn hình ngay sau lần đẩy (đọc trong cùng `evaluate`, không thử lại); test `boss bar` thêm `expect(await pushBossToasts(), "toasts on screen right after the push").toBe(screen.room)` trước `toHaveCount` cũ (giữ nguyên). `settledBossLayout` dùng `async () => void (await pushBossToasts(...))` cho đúng kiểu. M1 trên `boss bar (phone upright, notch)`: trước chỉ bắt lúc có lúc không, sau 3/3 hỏng với "toasts on screen right after the push, Expected 1, Received 2".
- `expect.poll(..., { timeout: 1500 })` trong E2: đo `--repeat-each=20 --workers=2 --retries=0` (hai trình duyệt chạy song song, máy chậm hơn): 20/20 qua trong 1,9 phút, thêm 10/10 ở `--workers=1` và trong bộ đầy đủ; không thấy chập chờn. Độ trễ thật là một lượt `ResizeObserver` (một khung), nên 1500 ms còn dư nhiều; rủi ro chỉ khi khung hình dừng hơn 1,5 s.
- Ràng buộc: sản phẩm chỉ đổi index.html, hud.ts (và docs, test của coder); .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; worktree tạm đã dọn; không tiến trình nền; cổng 2567 trống.
