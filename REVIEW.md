PASS
# REVIEW: T20c (dọn nhỏ sau T20b), vòng 1

## Kết luận
Bỏ `lastFocused` không đổi hành vi. JSDoc và chú thích mới khớp với code. Đoạn "Reached with Tab" sau khi siết đã thực sự đi qua `refocus` theo đường phím, nên M4 không còn lọt. Không có lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không có.

## Góp ý không bắt buộc
- **`redraw()` chỉ đợi state, chưa đợi DOM** (`tests/e2e/multiplayer.spec.ts`, test "a redraw keeps how the focus got there…").
  - `redraw()` đợi XP trong state đổi. Còn bảng chỉ vẽ lại khi `hudBridge.updateHud` chạy ở khung hình kế tiếp. Với WebGL phần mềm, khoảng cách này có thể dài hơn một lần `page.evaluate`.
  - Hệ quả: các kiểm ngay sau `redraw()`, như `paused()` và `.party-action:focus` có đúng 1, có thể chạy trước khi bảng vẽ lại.
  - Với code đúng, test không thể hỏng oan, vì trước và sau khi vẽ lại kết quả như nhau. Nhưng với đột biến (M2, M4) thì có lúc lọt. Tester bắt được cả hai, nên đây không phải lỗi.
  - Cách siết: đánh dấu nút đang có focus trước khi vẽ lại, ví dụ `document.activeElement.dataset.old = "1"`. Rồi `waitForFunction` cho tới khi phần tử có focus là một nút mới (`!document.activeElement.dataset.old`). Hoặc đợi chữ XP trên thẻ đổi.
- **`blur()` trước đoạn "vanished" che một hành vi có từ T19.**
  - Hành vi: bấm chuột vào chính nút đang có focus do phím thì không có `focusin`. Do đó `keyFocused` giữ nguyên và phím thế giới vẫn dừng.
  - Điều này lệch với câu trong `docs/design/hud.md`: "Bấm chuột hay chạm vào nút trong bảng không làm tạm dừng".
  - Lỗi không do T20c gây ra. `blur` ở đây hợp lý, vì đoạn đó kiểm chuyện khác (phần tử đã mất không làm sai lần focus sau).
  - Nên ghi thành việc mới, ưu tiên thấp, trong TASKS.md. Ví dụ: `pointerdown` trên phần tử đang có focus thì đặt `keyFocused = null`. Kèm một e2e: Tab tới nút, bấm chuột vào nút đó, rồi kiểm `paused()` là `false`.

## Đã kiểm (để tham khảo)
- **Câu 1, tương đương ở mọi đường:**
  - `keyFocused` chỉ được gán ở một chỗ: trong `focusin`, bằng đích của lần đó hoặc `null`. Trước T20c, `lastFocused` luôn là đích của lần `focusin` gần nhất. Vì vậy lúc nào cũng có `keyFocused ∈ {lastFocused, null}`. Suy ra `!!lastFocused && lastFocused === keyFocused` ⇔ `keyFocused !== null`.
  - Lúc khởi động: cả hai cùng là `null`.
  - Focus về `body` và phần tử cũ bị gỡ: không có `focusin`, nên cả hai không đổi.
  - Refocus: chuỗi giữ nguồn gốc như trước.
  - `pointerdown` và Tab (từ vòng 3 của T20b): không đụng tới biến nào trong hai biến này.
  - Tôi không tìm thấy đường nào khác nhau.
- **Câu 2, chú thích:**
  - JSDoc `keyFocused` ("target of the latest focusin… else null") đúng.
  - `FocusOrigin.previousByKeyboard` ghi đúng chỗ gọi.
  - Chú thích "Only a redraw's refocus carries the origin over…" đúng với code.
  - `grep lastFocused` trong `packages/*/src`, `docs`, `tests`: rỗng.
- **Câu 3, đoạn test được siết:**
  - Có nghĩa: Tab lần hai rơi vào nút trên thẻ, là nút bị thay khi vẽ lại, nên test đi qua `refocus` với `previousByKeyboard`. Theo PROGRESS.md, M4 và M5 đều bị bắt.
  - Không giòn: thứ tự Tab ("Thả bớt", ✕, rồi nút dùng được đầu tiên của thẻ) cố định trong DOM. Tôi chạy độc lập hai test focus: 2/2 qua.
  - `blur` là cần, xem góp ý ở trên.
- **Câu 4:** `toBeFocused` trên `.confirm-keep` kiểm thật việc `openConfirm` đặt focus vào nút đó. Nó thay một lệnh `focus()` vốn không làm gì. M6 bị bắt.
- **Câu 5, ràng buộc trong CLAUDE.md:**
  - Chỉ đổi `keyboard.ts`, `multiplayer.spec.ts` và `PROGRESS.md`. `shared`, `server`, `docs`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
  - `tsc` cho client và e2e sạch. `keyboard.test.ts` cộng `party.test.ts`: 17/17.
  - Không nới test nào. Số e2e vẫn 80.
  - Lệch kế hoạch (siết test có sẵn) đã có lý do trong PROGRESS.md.
