PASS
# REVIEW: T20b (Phần B của T20: focus bảng Thú khi vẽ lại, thú cấp 30), vòng 3

## Kết luận
Lỗi vòng 2 đã được sửa đúng chỗ. Chỉ khi bảng tự đặt lại focus lúc vẽ lại (`putFocus` → `refocus`) thì focus mới giữ nguồn gốc cũ; mọi lần đổi focus khác, kể cả hộp xác nhận đóng, vẫn theo phím vừa bấm như luật T19. Tôi đã kiểm lại trên bản build cả lỗi vòng 1, lỗi vòng 2 và các đường mới. Không còn lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không còn.

## Góp ý không bắt buộc
- **`tests/e2e/multiplayer.spec.ts:1508-1509`:** chú thích còn nói "(Keyboard clears it on both)", nhưng vòng 3 đã bỏ việc xoá `lastFocused` khi Tab hoặc `pointerdown`.
  - Hai đoạn bên dưới vẫn đúng và vẫn có ích: chúng canh rằng một phần tử đã mất không làm sai lần Tab hay cú bấm sau đó.
  - Chỉ cần sửa lại lý do, ví dụ: "only a redraw's `refocus` carries the origin over".
- **`packages/client/src/ui/keyboard.ts`, `lastFocused` thừa:** `keyFocused` luôn hoặc bằng đích của lần `focusin` gần nhất, hoặc là `null`. Vì vậy `!!lastFocused && lastFocused === keyFocused` tương đương `keyFocused !== null`.
  - Có thể bỏ `lastFocused` và dùng `previousByKeyboard: this.keyFocused !== null`.
  - Nếu giữ lại thì nó chỉ giữ một nút đã gỡ cho đến lần đổi focus kế tiếp: một cây DOM nhỏ, không tích luỹ, không phải rò bộ nhớ.
- **`multiplayer.spec.ts:1567`:** `.confirm-keep.focus()` không làm gì, vì `openConfirm` đã đặt focus vào nút đó. Có thể bỏ, hoặc ghi chú rằng nó chỉ để chắc chắn.
- **Sau khi commit:** khi có thời gian, theo dõi `boss bar (phone upright)`. Coder thấy nó hỏng một lần mà không giữ thông báo lỗi; tester chạy lại 10/10 qua. Nếu hỏng lại thì ghi lỗi vào TASKS.md.

## Đã kiểm (để tham khảo)
- **Câu 1, các đường của cờ `refocus`:**
  - Spec tạm `/tmp/claude-0/s/327752083339/scratchpad/e2e/repro.spec.ts`, chạy trên bản build:
    - hộp mở bằng chuột rồi Escape, hoặc Enter trên "Giữ lại": `paused: true`;
    - bấm chuột "Thả bớt", bấm W, rồi 3 lần vẽ lại liên tiếp: `paused: false`;
    - thả hết thú từ chỗ khác theo đường chuột: focus ở ✕, `paused: false`;
    - cùng việc đó theo đường Tab: focus ở ✕, `paused: true`.
  - Chạm trên điện thoại: `pointerdown` đặt `lastInputKey = false`, nên đường chạm không bao giờ thành "do phím".
  - `focus()` không bắn `focusin`:
    - `putFocus` đã bỏ qua khi phần tử đã có focus;
    - khi trang không có focus, `focusin` (nếu có) đến sau lúc cờ đã tắt, nên theo `lastInputKey`. Giá trị này là `false` sau `blur`, khớp luật "focus trả lại khi quay về không do phím".
  - `focusin` lồng nhau lúc cờ bật: client không có listener `focus`, `focusout` hay `blur` nào đổi focus. Cờ được tắt trong `finally`.
- **Câu 3, tài liệu:**
  - Đoạn T19 (điểm 2: "Escape đóng hộp xác nhận thì focus về 'Thả bớt'" thì phím dừng) và đoạn mới về `refocus` trong `docs/design/hud.md` khớp nhau và khớp code.
  - Dòng `keyboard.ts` trong `docs/architecture.md` đúng.
- **Câu 4, không hồi quy:**
  - Server: `feed` ở `MAX_LEVEL` bị từ chối trước khi trừ bánh; thưởng trùm bỏ "+XP".
  - Client: ẩn nút Cho ăn cho thú cấp 30.
  - `focusAfterDraw` qua F1-F10. Bốn góp ý T20 vẫn giữ.
  - `npm run typecheck` sạch. Unit client `ui/` và `notices.test.ts`: 121/121. Bốn test server liên quan: qua.
  - `schema.ts`, `messages.ts`, `persistence/`, `package*.json`, `CLAUDE.md`, `.claude/` không đổi. Stash rỗng.
  - E2E thành 80 test (PLAN ghi 78), vì thêm 2 test cho hai lỗi đã sửa. Đây là lệch hợp lý.
- **Lệch kế hoạch:** việc đổi `keyboard.ts` đã có lý do trong PROGRESS.md (Vòng sửa 2, 3). Đột biến M1, M2 và đột biến quên tắt cờ đều bị test bắt.
