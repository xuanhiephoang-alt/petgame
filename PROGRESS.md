# T94b: dọn nhỏ sau T94

## Vòng 1 (coder)
- [x] Bước 1: `packages/client/src/ui/connection.ts`: listener `click` của "Về sảnh" chỉ gọi `goToLobby` khi `!this.root.hidden`; listener `keydown` thoát sớm khi `this.root.hidden`, trước `preventDefault()` (Space về lại cho game). Chú thích và JSDoc lớp đã thêm.
- [x] Bước 2: `packages/client/src/main.ts`: `reloadWhenRestored` gọi một lần ở cấp module (cờ `joinedAWorld`), `watchJoined` chỉ đặt `joinedAWorld = true`.
- [x] Bước 3: `tests/e2e/reconnect.spec.ts`: F3 thêm vào test "a focus in a panel comes back..." (Tab tới `.net-lobby` bằng bàn phím khi mất mạng, không gọi `focus()` trên nút đó; online lại, một `evaluate` phát Space và `click` lên nút ẩn, đọc khoá `petgame:autoEnter`).
- [x] Bước 4: `docs/architecture.md`: dòng `reloadWhenRestored` và dòng `connection.ts` cập nhật như plan.
- Ghi chú M4 của T94: nay bị F3 bắt (trước đây chỉ kiểm bằng đọc code).
- Đột biến (chạy riêng từng cái, đã hoàn tác, `cmp` sạch):
  - M4 (bỏ điều kiện `a === null || a === document.body` ở `setInert`): F3 hỏng, "the HUD took the focus back from Về sảnh" (nhận true, cần false).
  - M5 (bỏ kiểm `hidden` ở `click`): F3 hỏng, "the hidden Về sảnh button took the player to the lobby".
  - M6 (bỏ kiểm `hidden` ở `keydown`): F3 hỏng, cùng câu báo.
  - M7 (bỏ lời gọi `reloadWhenRestored` cấp module): B1 hỏng (loads nhận 0, cần 1).
  - M8 (không đặt `joinedAWorld = true`): B1 hỏng (cùng).
- Không lệch kế hoạch. Không đổi server, schema, message.
- Lệnh đã chạy: typecheck ✓; `npm test` ✓ (895 test); `npm run build` ✓; `reconnect.spec.ts -g "focus in a panel|back/forward" --repeat-each 3` 6/6 ✓; e2e `connection:` (reconnect + multiplayer) 18/18 ✓. Chưa chạy đủ `npm run test:e2e` (tester chạy).
- Bản vá: scratchpad `t94b-backup/t94b.patch`. Chưa commit.

## Kiểm thử vòng 1 (T94b): PASS
- typecheck ✓   test ✓ (895, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (90 qua, 12,1 phút, `--retries=0 --trace retain-on-failure`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T94b.log`)   photo3d (không chạy)
- Lặp: "a focus in a panel..." (F1-F3) + B1 `--repeat-each=10 --workers=1 --retries=0`: 20/20 (3,8 phút); `connection:|keys:` `--repeat-each=3`: 57/57 (10,3 phút). Không chập chờn.
- Đột biến chạy riêng, hoàn tác từ bản sao (`cmp` sạch hud.ts, connection.ts, main.ts): M4 (bỏ điều kiện focus ở body) HỎNG F3 "the HUD took the focus back from Về sảnh"; M5 (bỏ kiểm `hidden` ở click) HỎNG F3 "the hidden Về sảnh button took the player to the lobby"; M6 (bỏ kiểm `hidden` ở keydown) HỎNG F3 cùng câu; M7 (bỏ `reloadWhenRestored` cấp module) HỎNG B1 (loads nhận 0); M8 (không đặt `joinedAWorld`) HỎNG B1 (cùng).
- Space sau khi online: không bị nuốt. Đọc code: `keydown` của nút "Về sảnh" thoát sớm khi `root.hidden` TRƯỚC `preventDefault()`, nên Space đi tiếp tới `window` keydown của `keyboard.ts` và thành `attack` (ownKey chỉ chặn hành vi mặc định của nút). Thử bằng bàn phím thật (spec tạm ở scratchpad, đã xoá): Tab tới nút lúc mất mạng, nối lại, bấm Space: tin `attack` được gửi, không tải lại trang (loads 0), 3/3 lần. Hạn chế: ở máy này Chromium đã bỏ focus khỏi nút ẩn trước khi bấm (focus không còn ở nút), nên không dựng được cửa sổ "còn focus ~300 ms" bằng phím thật; việc nút ẩn không làm gì khi còn focus do F3 kiểm bằng sự kiện tổng hợp (M5/M6 bắt được).
- Sảnh chưa vào thế giới không tải lại khi `pageshow.persisted`: đọc code (`joinedAWorld` chỉ đặt `true` trong `watchJoined`; listener cấp module chỉ tải lại khi cờ này bật). Thêm test e2e vào `reconnect.spec.ts`: "connection: a lobby that has not joined a world does not reload when the browser restores it from the cache" (mở sảnh không vào, phát `pageshow` persisted, chờ 500 ms, `loads` 0 và `#lobby` còn hiện; chờ ngắn là cách duy nhất thấy "không có gì xảy ra", như các chỗ có sẵn). 10/10 qua; đột biến tải lại vô điều kiện (`location.reload()` không kiểm cờ) HỎNG test này (và B1 vẫn qua), hoàn tác `cmp` sạch. Cũng sửa import `openPage` ở dòng 3.
- Ràng buộc: sản phẩm chỉ đổi connection.ts, main.ts (của coder); không đổi giao thức/schema; .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống.
