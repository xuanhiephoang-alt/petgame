# PROGRESS: T40 Nút chạy theo `pointerdown` nhận cả chuột phải, chuột giữa

## Vòng 1: coder

### B1-B3 hỏng trên mã chưa sửa (HEAD `fc09808`, mã sản phẩm như `8ea582a`)
`tests/e2e/buttons.spec.ts` được viết và chạy trước khi đổi mã sản phẩm; cả ba hỏng đúng như kế hoạch:
- B1 (chuột máy tính): `Ăn: right, middle and Ctrl+click do nothing`, Expected 0, Received 3 (chuột phải, giữa và Ctrl+click đều ăn).
- B2 (laptop cảm ứng): `Đánh: right and middle do nothing`, Expected 0, Received 2.
- B3 (bàn phím): Enter trên `.eat-btn` đếm 0 thay vì 1 (Enter không làm gì).
Sau khi sửa cả ba qua (lặp 3 lần: 9/9).

### Mã
- [x] `packages/client/src/ui/press.ts` (mới): `PressPointer`, `isPress`, `isKeyClick`, `onPress(target: EventTarget, action)` (`pointerdown` nút chính không `preventDefault` khi bỏ qua, cộng `click` với `detail` 0; không lọc `isPrimary`). JSDoc.
- [x] `ui/hud.ts`: bỏ `onPress` cục bộ và JSDoc của nó, import từ `press.ts`. `ui/skillbar.ts`: `onPress` cho 3 ô chiêu và nút Tự động.
- [x] `ui/press.test.ts` (mới, 10 test): `isPress` (chuột, Ctrl+click, chạm, bút), `isKeyClick`, `onPress` (5 dòng của bảng, kể cả `defaultPrevented`).
- [x] `tests/e2e/buttons.spec.ts` (mới): B1, B2, B3 với helper chép (`enterLobby`, `waitForWorld`, `sendFrom`, `recordSends`) và `countPresses` (bọc `game.controls.*` và `game.skillBar.press`).
- [x] Tài liệu: `docs/design/hud.md` (ba chỗ), `docs/architecture.md` (dòng `ui/`).

### Lệch kế hoạch
- B1 không kiểm "chữ nút Bóng đổi đúng một lần": `debug:give` không cho bóng xịn nên `toggleBall` từ chối đổi; test đếm số lần gọi `toggleBall` (đúng 0 rồi đúng 1), điều lỗi thật ảnh hưởng.
- Đếm bằng bọc phương thức ở client (`controls.eat`, `toggleBall`, `attack`, `throwBall`, `dash`, `skillBar.press`) và `palAuto` qua `recordSends`, đúng như kế hoạch; phần chạm bằng `tap()` của B2 chỉ có cho nút Đánh, Bắt, 💨 (ngón thứ hai là test cũ của `multiplayer.spec.ts`).

### Lệnh đã chạy
- typecheck ✓, `npm test` ✓ (806 test), build ✓.
- `buttons.spec.ts --repeat-each=3 --workers=1` ✓ (9/9).
- `npm run test:e2e` ✓ (77 passed, gồm các test cũ bấm `.eat-btn`, `.skill-auto` và test ngón thứ hai trong `multiplayer.spec.ts` không sửa; flake `boss bar (phone upright, notch)` không xảy ra).
- Đột biến M1-M8 là việc của tester, chưa chạy. Không đổi server, giao thức, CSS; không đụng `multiplayer.spec.ts`, `labelLayout*`, `.claude/settings.json`; không commit. Bản sao lưu ở `scratchpad/t40-backup/`.

## Kiểm thử vòng 1 (T40): PASS
- typecheck ✓   test ✓ (51 file, 807 test: 806 của coder + 1 test tester)   build ✓   e2e ✓ (77/77; `buttons.spec.ts --repeat-each=5` 15/15; boss bar không flake)   photo3d (không chạy)
- B1-B3 trên mã chưa sửa (HEAD của `hud.ts` và `skillbar.ts`, `press.ts` và `press.test.ts` dời ra ngoài; khôi phục từ bản sao, diff khớp): cả ba hỏng. B1: "Ăn: right, middle and Ctrl+click do nothing" Expected 0 Received 3; B2: "Đánh: right and middle do nothing" Expected 0 Received 2; B3: Enter đếm 0 thay vì 1.
- Đột biến (hoàn tác bằng bản sao, diff khớp), test bắt được: M1 -> 5 unit (`takes the left mouse button only`, Ctrl+click, bút, nút phải, nút giữa) và B1, B2; M2 -> unit Ctrl+click và B1; M3 (lọc `isPrimary`) -> unit **không bắt được** (đúng như kế hoạch), e2e có sẵn `touch (phone upright|sideways): ... Ăn eats under a second finger` trong `multiplayer.spec.ts` **hỏng cả hai** (đã bắt); đã thêm unit `takes a second finger too: not only the primary pointer` (hỏng với M3); M4 -> 3 unit và B1, B2; M5 -> unit "runs once for a click that came from no pointer (Enter)" và B3; M6 -> unit "ignores a right-button pointerdown and leaves it to the browser"; M7 (ô chiêu giữ `pointerdown` riêng) -> B1 và B3; M8 (Tự động) -> B1 và B3.
- Kiểm tay (kịch bản Playwright, server dev có `PETGAME_DEBUG=1`): desktop: chuột phải vào Ăn: sự kiện `contextmenu` tới trang với `defaultPrevented: false` (menu trình duyệt không bị chặn; headless không vẽ menu) và 0 lần ăn; Tab từ Ăn tới được Tự động, Enter gửi đúng 1 tin `palAuto`. Điện thoại 390×844 (chạm): `tap` trên Ăn, Bóng, Đánh, Bắt, 💨, ô chiêu, Tự động đều chạy đúng 1 lần mỗi nút; nhấn giữ 0,9 s trên Ăn chỉ chạy 1 lần (không nhân đôi). Rủi ro chấp nhận (giữ Enter trên Bóng): một lần nhấn giữ đơn không lặp (1 lần), nhưng 6 `keydown` Enter lặp liên tiếp (như phím giữ lâu của hệ điều hành) đổi bóng 6 lần: đúng như kế hoạch coi là chấp nhận được (Enter giữ trên nút nào cũng lặp `click`).
- Lệch của coder: B1 đếm `toggleBall` thay vì kiểm chữ nút Bóng (`debug:give` không cho bóng xịn nên `toggleBall` từ chối đổi): hợp lý, thứ lỗi thật làm sai là số lần nút nhận lệnh; B2 `tap()` chỉ có cho Đánh, Bắt, 💨: hợp lý (ngón thứ hai là test cũ của `multiplayer.spec.ts`, và thử chạm cho Ăn, Bóng, ô chiêu, Tự động đã làm trong kiểm tay ở trên, đều 1 lần).
- Ràng buộc: `multiplayer.spec.ts`, labelLayout, `.claude/`, `package-lock.json` không đụng; không đổi server hay giao thức; `git stash list` còn 2 mục. Chỉ sửa `press.test.ts` (thêm 1 test). Không commit.

## Vòng 2: coder
Sửa lỗi chặn của reviewer: một lần chạm có thể chạy hành động hai lần nếu `click` theo sau có `detail` 0 (WebKit, VoiceOver, TalkBack, công tắc không đảm bảo `detail` >= 1).
- [x] `ui/press.ts`: `onPress` nhớ trong closure một con số `echoUntil` (không cấp phát theo sự kiện). `pointerdown` được nhận đặt `echoUntil` = bây giờ + `POINTER_HOLD_MAX_MS` (5000); `pointerup` và `pointercancel` đặt = bây giờ + `POINTER_CLICK_MS` (800); `click` với `detail` 0 chỉ chạy khi `performance.now() >= echoUntil`. Vậy `click` trước khi con trỏ nhả, hoặc trong 800 ms sau khi nhả hay bị huỷ, bị coi là của lần bấm đã chạy. Giữ nguyên: chỉ nút chính, không lọc `isPrimary`, không `preventDefault` khi bỏ qua, ngón thứ hai vẫn chạy.
- Chọn 800 ms: click của một lần chạm đến trong một hai khung sau `pointerup`; 800 ms chừa chỗ cho máy bận và công cụ hỗ trợ chậm, mà vẫn ngắn hơn nhiều so với thời gian một người nhìn nút rồi bấm Enter. Hạn 5000 ms cho con trỏ bị mất (không có `pointerup` hay `pointercancel`): quá hạn đó Enter lại chạy, nên không bao giờ bị khoá mãi.
- [x] `press.test.ts` (17 test, thêm 6): pointerdown rồi `click` `detail` 0 chạy một lần (cả trước và sau `pointerup`); nhấn không click rồi Enter sau cửa sổ chạy tổng cộng hai lần; Enter một mình một lần; pointerdown, `pointercancel`, rồi `click` `detail` 0 trong cửa sổ một lần; con trỏ mất rồi Enter sau 60 s chạy lại; `isPrimary: false` vẫn chạy. Các test dùng `vi.useFakeTimers()` cho `performance.now()`.
- Chứng minh: tạm trả nhánh `click` về bản cũ (chỉ kiểm `detail`): hai test hỏng ("runs once for a pointer press and a click with detail 0 right after it" và "ignores a detail 0 click within the window after a pointercancel"); đã hoàn tác, `cmp` với bản sao lưu giống hệt.
- [x] Tài liệu: câu "mỗi lần bấm chỉ chạy một lần" trong `hud.md` nói thêm cửa sổ 0,8 giây và lý do; dòng `press.ts` trong `architecture.md`.
- Lệnh đã chạy: typecheck ✓, `npm test` ✓ (813 test), build ✓, `buttons.spec.ts --repeat-each=3 --workers=1` ✓ (9/9), `npm run test:e2e` ✓ (77 passed; flake `boss bar (phone upright, notch)` không xảy ra). Không đụng `multiplayer.spec.ts`, `labelLayout*`, `.claude/settings.json`; không commit; đã cập nhật `scratchpad/t40-backup/`.

## Kiểm thử vòng 2 (T40): PASS
- typecheck ✓   test ✓ (51 file, 814 test: 813 của coder + 1 test tester)   build ✓   e2e ✓ (77/77; `buttons.spec.ts --repeat-each=5` 15/15; boss bar không flake)   photo3d (không chạy)
- Đột biến (hoàn tác bằng bản sao, diff khớp): bỏ hàng rào `echoUntil` -> 2 test hỏng ("runs once for a pointer press and a click with detail 0 right after it", "ignores a detail 0 click within the window after a pointercancel"); `POINTER_CLICK_MS = 0` -> cùng hai test; bỏ hạn 5000 ms (`echoUntil = Infinity`) -> "lets Enter through again once a lost pointer has been held for ages"; M1 -> 5 test; M4 -> 2 test; M5 -> 4 test (Enter, "runs twice for a press with no click...", "runs once for Enter alone", con trỏ mất).
- **Lọt qua:** đặt lại `echoUntil` ở `pointerdown` trước khi kiểm nút chính (chuột phải sẽ chặn Enter 5 s): 17 test cũ đều qua. Đã thêm unit `does not let a right-button pointerdown hold back an Enter click (only a press that ran is waited out)`: hỏng với đột biến, qua với mã thật.
- Kịch bản Playwright (server dev, `PETGAME_DEBUG=1`): `pointerdown` + `pointerup` + `click` (`detail` 0) trên Bóng và trên Tự động: mỗi nút chạy đúng 1 lần; Enter sau 1,1 s: lần thứ hai (tổng 2). Chạm thật (`tap`) trên điện thoại 390×844 `hasTouch`: Bóng 1 lần, Tự động 1 lần. Nhấp Ăn rồi Enter ngay trên Bóng: Bóng vẫn chạy 1 lần (mỗi nút một closure `echoUntil` riêng, không ảnh hưởng nhau). Enter trên Ăn sau 1 s vẫn chạy 1 lần (đường bàn phím vòng 1 còn nguyên).
- Giá trị: 800 ms đủ cho máy bận hoặc công cụ hỗ trợ chậm (click của một lần chạm đến trong 1-2 khung), và ngắn hơn nhiều thời gian người ta nhìn nút rồi bấm Enter; người bấm Enter ngay sau khi chạm *chính nút đó* trong 0,8 s sẽ mất lần Enter (chấp nhận được: giống nhấp đúp). Hạn 5000 ms cho con trỏ bị mất: Enter không bao giờ bị khoá mãi (test). Một điểm nhỏ ghi nhận, không sửa: `pointerup` của lần bấm bị bỏ qua (chuột phải) cũng đặt cửa sổ 800 ms, nên chuột phải rồi Enter trong 0,8 s trên cùng nút bị nuốt; vô hại.
- Ràng buộc: `multiplayer.spec.ts`, labelLayout, `.claude/`, `package-lock.json` không đụng; `git stash list` còn 2 mục. Chỉ sửa `press.test.ts` (thêm 1 test). Không commit.
