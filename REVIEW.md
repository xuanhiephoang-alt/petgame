PASS
# REVIEW: T20d (một lần nhấn chuột hoặc chạm kết thúc focus do phím), vòng 1

## Kết luận
Thay đổi nhỏ và đúng PLAN.md: `pointerdown` (capture, trên `window`) đặt `keyFocused = null`. Luật này khớp với luật T19 và luật `refocus`. Test mới A-D và `redraw()` có ý nghĩa; bỏ `blur` của T20c là hợp lý. Tài liệu khớp code. Không có lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không có.

## Góp ý không bắt buộc
- **Chuột phải cũng xoá focus do phím**, vì nó cũng bắn `pointerdown`. Điều này đúng với câu "mọi lần nhấn chuột" trong `docs/design/hud.md`, nên tôi không coi là lỗi.
  - Nếu sau này muốn chuột phải (mở menu chuột phải) không trả phím cho thế giới, có thể chỉ xoá khi `e.button === 0` hoặc `pointerType !== "mouse"`.
  - Nếu đổi như vậy thì ghi lại vào hud.md.
- **Đoạn (D)** (chạm `.btn-attack`) chỉ chứng minh được luật mới khi cú chạm không chuyển focus. Lý do: `onPress` gọi `preventDefault` trong `press.ts:51`; nếu focus vẫn chuyển sang nút Đánh thì luật cũ cũng đã cho `paused() === false`.
  - Muốn đoạn này chặt hơn: kiểm thêm `await expect(toggle).toBeFocused()` sau cú chạm (focus vẫn ở "Thả bớt" mà phím chạy lại), nếu đúng là trình duyệt giữ focus ở đó.
  - Nếu không giữ thì đổi chú thích thành "smoke check".

## Đã kiểm (để tham khảo)
- **Câu 1, các đường của luật mới:**
  - **Nhấn trong bảng:** lên một nút khác thì có `focusin`, và `lastInputKey = false` nên không do phím. Lên chính nút đang có focus do phím thì không có `focusin`, nhưng `keyFocused` đã là `null`, nên phím chạy lại (A, B, C).
  - **Ngoài bảng, lên thế giới:** focus rời về `body`, hoặc ở lại nút trong bảng nếu `mousedown` bị chặn. Cả hai trường hợp phím đều chạy lại. Nếu focus còn ở nút, Space vẫn là đánh, vì `ownKey` chặn hành vi mặc định trên `BUTTON`.
  - **Nút HUD có `preventDefault`:** như trên.
  - **Trong hộp xác nhận:** `dialogOpen` dừng phím dù focus ở đâu, nên luật mới không ảnh hưởng khi hộp đang mở. Đóng hộp bằng chuột thì "Thả bớt" nhận focus theo chuột, đúng như tester đã thăm dò.
  - **Chạm và bút:** cùng đường `pointerdown`. MD2 xác nhận chạm được xử lý.
  - **Bàn phím có bị bật lại sai không:** không tìm thấy đường nào. Client không có chỗ nào tự `dispatchEvent` một `pointerdown`. Muốn phím chạy lại, người chơi phải nhấn chuột, chạm hoặc dùng bút thật. Cuộn bằng bánh xe chuột không bắn `pointerdown`.
- **Câu 2, tương tác với luật cũ:**
  - **T19:** Escape hoặc Enter vẫn đặt `lastInputKey = true` trước khi `closeConfirm` trả focus, nên phím vẫn dừng. Test "a dialog opened with the mouse…" vẫn qua.
  - **`refocus`:** sau một lần nhấn, `keyFocused` là `null`, nên lần vẽ lại kế tiếp mang nguồn gốc "chuột" (C). Đúng với câu mới trong hud.md.
- **Câu 3, test:**
  - `redraw()` mới đợi một nút thẻ có focus mà không còn `data-old`. Như vậy là đợi chính lần vẽ lại trong DOM, không chỉ đợi state đổi. Góp ý của REVIEW T20c đã được làm.
  - Câu kiểm đầu `redraw()` (focus phải ở nút thẻ) là điều kiện trước hợp lý. MD5 bị bắt ở đó là ổn: đột biến vẫn làm test hỏng, chỉ là sớm hơn dự kiến.
  - Bỏ `blur` của T20c là đúng. Trường hợp nó từng che (bấm chuột vào chính nút có focus do phím) giờ chính là hành vi được kiểm ở A và C.
  - Thứ tự Tab (`.party-btn` → "Thả bớt" → ✕ → nút thẻ) cố định trong DOM.
  - Tôi chạy độc lập hai test liên quan: 2/2 qua. Tester chạy lặp: 10/10.
- **Câu 4, tài liệu:**
  - Gạch đầu dòng T20d trong hud.md mô tả đúng: mọi lần nhấn, ở đâu cũng vậy; muốn dừng phím lại thì Tab; lần vẽ lại sau đó giữ "chuột".
  - Dòng `keyboard.ts` trong `architecture.md` đúng.
  - JSDoc của `keyFocused` và chú thích ở listener khớp code.
- **Câu 5, ràng buộc trong CLAUDE.md:**
  - Chỉ đổi `keyboard.ts`, `multiplayer.spec.ts`, `hud.md`, `architecture.md` và `PROGRESS.md`.
  - `party.ts`, `shared`, `server`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
  - `tsc` cho client và e2e sạch.
  - Không nới test nào. E2E thành 81 test, do thêm một test.
