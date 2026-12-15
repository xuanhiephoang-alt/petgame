# T97: dọn nhỏ sau T40

## Vòng 1 (coder)
- [x] Bước 0: viết test trước, chạy trên `press.ts` chưa sửa: unit U1, U3, U4, U5 hỏng (4 failed, 19 passed; U2 qua vì HEAD đã bảo vệ ca giữ quá 5 s, đúng như plan nói); e2e hỏng ở (a): "a middle click held back Enter" (nhận 0, cần 1). (b) và (c) không tới được trên HEAD vì (a) hỏng trước; chúng được kiểm bằng M3 và M4 bên dưới (bỏ riêng từng cơ chế).
- [x] Bước 1: `packages/client/src/ui/press.ts`: cờ `held`; `ends` chỉ làm việc khi `held`; nghe thêm `pointerleave`; `keydown` chặn (`preventDefault`) Enter có `repeat`; JSDoc `onPress` và `POINTER_HOLD_MAX_MS` cập nhật. Không đụng `keyboard.ts`.
- [x] Bước 2: `press.test.ts`: U1 (chuột phải và chuột giữa), U2, U3 (hai ca), U4, U5; mở rộng helper `event` với `key`, `repeat`. Test cũ giữ nguyên.
- [x] Bước 3: `tests/e2e/buttons.spec.ts`: test T97 (a) chuột giữa rồi Enter, (b) kéo ra `.hud-status` rồi nhả, chờ 1 s, Enter, (c) giữ Enter 3 lần keydown. `.hud-status` không có hành động khi bấm, nên dùng được.
- [x] Bước 4: `docs/architecture.md` dòng `press.ts` thêm vế T97.
- Lệch kế hoạch: không.
- Đột biến (đã hoàn tác, `cmp` sạch):
  - M1 (bỏ `if (!held) return`): U1, U4 hỏng; e2e (a) hỏng.
  - M2 (dòng của reviewer thay `held`): U2 hỏng.
  - M3 (bỏ `pointerleave`): U3 hỏng; e2e (b) hỏng "Enter after a drag-off was held back".
  - M4 (bỏ `keydown`): U5 hỏng; e2e (c) hỏng "Enter held pressed Bóng more than once".
  - M5 (chặn cả Enter không lặp): U5 hỏng; e2e "buttons (keyboard): Enter on a focused button..." hỏng, và T97 (a) cũng hỏng.
  - M6 (bỏ `held = true`): U2, U3 và test cũ "runs twice for a press with no click..." hỏng; e2e (b) hỏng.
- Lệnh đã chạy: typecheck ✓; `npm test` ✓ (903); `npm run build` ✓; `buttons.spec.ts --repeat-each 3` 12/12 ✓; e2e `keys:` 1/1 ✓. Chưa chạy đủ `npm run test:e2e` và `touchTargets.spec.ts` (tester chạy).
- Thời gian thực của phần (b): không đo riêng; chờ cố định 1 s như plan.
- Bản vá: scratchpad `t97-backup/t97.patch`. Chưa commit.

## Kiểm thử vòng 1 (T97): PASS
- typecheck ✓   test ✓ (903, 57 file)   build ✓ (qua webServer e2e)   e2e ✓ (93 qua, 11,5 phút, `--retries=0 --trace retain-on-failure`, gồm `touchTargets.spec.ts`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T97.log`)   photo3d (không chạy)
- Lặp: `buttons.spec.ts` x10 `--workers=1 --retries=0`: 40/40 (8,9 phút); cùng lệnh `--workers=2` (máy chậm hơn): 40/40 (5,1 phút); `-g "keys:|by touch alone|click" --repeat-each=3`: 15/15 (3,2 phút). Phần (b) chờ 1 s (800 + 200 ms) theo giờ: khoảng 0,8 s (cửa sổ của press đã kết thúc) tới 5 s (press còn giữ) rộng nên không chập chờn trong cả hai mức song song.
- Từng phần trên code cũ (press.ts ở HEAD, spec tách ba test (a), (b), (c) trong scratchpad, đã xoá): cả ba HỎNG riêng: (a) "a middle click held back Enter"; (b) "Enter after a drag-off was held back"; (c) "Enter held pressed Bóng more than once". Vậy (b) và (c) có bảo vệ độc lập, không chỉ nhờ (a) hỏng trước. Hoàn tác `cmp` sạch.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch press.ts): M1 (bỏ `if (!held) return`) HỎNG 2 unit và e2e (a); M2 (điều kiện theo `echoUntil` thay `held`) HỎNG unit "covers its own click when a press held past POINTER_HOLD_MAX_MS ends"; M3 (bỏ `pointerleave`) HỎNG unit và e2e (b); M4 (bỏ `keydown`) HỎNG unit và e2e (c); M5 (chặn cả Enter không lặp) HỎNG unit, test "buttons (keyboard): Enter on a focused button presses it once..." và e2e T97; M6 (bỏ `held = true`) HỎNG 3 unit và e2e (b).
- Cảm ứng (CDP `Input.dispatchTouchEvent` trên context `hasTouch`/`isMobile` 390x844, spec tạm đã xoá, 3/3 lần): chạm giữ nút Bóng, kéo ngón ra `.hud-status` rồi nhả: hành động chạy đúng một lần (đếm 1 lúc đang giữ, 1 sau khi nhả, không chạy lại lúc ngón rời nút vì cảm ứng được bắt vào nút nên không có `pointerleave` lúc kéo); sau 1 s Enter trên nút đang focus vẫn bấm (đếm 2), tức không bị chặn sai. `tap()` rồi Enter sau 1 s cũng cho 1 rồi 2. Đọc code: `pointerleave` của cảm ứng đến sau `pointerup`, lúc đó `held` đã `false` nên `ends` thoát sớm, không kéo dài cửa sổ 800 ms.
- Ràng buộc: sản phẩm chỉ đổi `press.ts` (và test, docs); không đổi giao thức/schema/keyboard.ts; .claude, CLAUDE.md, package-lock.json không đổi; không worktree, không `git stash`, không tiến trình nền, cổng 2567 trống. Không thêm hay sửa test ở vòng này.
