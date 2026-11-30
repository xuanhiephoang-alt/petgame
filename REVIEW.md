PASS
# REVIEW: T40 Nút chạy theo `pointerdown` chỉ nhận nút chính, Enter bấm được, vòng 2

## Kết luận
Lỗi chặn của vòng 1 (một lần chạm chạy hai lần khi `click` theo sau mang `detail` 0) đã được sửa bằng một con số `echoUntil` trong closure của mỗi nút. Không tạo object theo sự kiện, không đổi giao diện của `onPress`. Tôi đã chạy lại: typecheck sạch; `press.test.ts` qua 18/18.

## Lỗi phải sửa
Không có.

## Đã kiểm ở vòng 2

### 1. Đã hết chạy hai lần trên mọi đường
- **Chạm hoặc bút:**
  1. `pointerdown` được nhận chạy hành động và đặt cửa sổ 5000 ms.
  2. `pointerup` đặt lại 800 ms.
  3. `click` tới ngay sau đó bị bỏ qua, dù `detail` là 1 hay 0.

  Với chạm, trình duyệt bắt con trỏ ngầm vào nút, nên `pointerup` luôn về đúng nút đó.
- **Công cụ giả lập** (VoiceOver, TalkBack, công tắc): nếu sinh `pointerdown` + `pointerup` + `click` `detail` 0, thì `click` nằm trong 800 ms và bị bỏ qua. Nếu sinh `pointerdown` + `click` mà không có `pointerup`, thì `click` nằm trong 5000 ms và cũng bị bỏ qua. Nếu chỉ sinh `click`, thì không có cửa sổ nào và hành động chạy một lần.
- **`pointercancel`:** đặt 800 ms giống `pointerup` (có test).
- **Con trỏ bị mất** (không có `pointerup` hay `pointercancel`): Enter bị chặn tối đa 5 s rồi chạy lại (có test). Không bao giờ bị khoá mãi.
- **Enter bình thường:** không có lần bấm con trỏ nào gần, nên chạy đúng một lần. Enter lặp khi giữ phím vẫn như đã chấp nhận.
- **Mỗi nút một closure:** bấm nút này không chặn Enter ở nút khác (tester đã kiểm bằng Playwright).

### 2. Hạn 5000 ms hợp lý
Hạn này chỉ áp khi con trỏ còn đang giữ, vì `pointerup` luôn rút cửa sổ về 800 ms. Một lần chạm giữ lâu hơn 5 s rồi nhả vẫn được bảo vệ ở lúc nhả. Trường hợp duy nhất mất bảo vệ là một công cụ gửi `pointerdown`, rồi hơn 5 s sau mới gửi `click` `detail` 0 mà không có `pointerup`: không thực tế.

### 3. Điểm nhỏ của tester
`pointerup` của một lần bấm bị bỏ qua (chuột phải) cũng mở cửa sổ 800 ms trên nút đó. Vô hại: chỉ làm mất một lần Enter nếu người dùng bấm Enter trong 0,8 s sau khi chuột phải vào chính nút đó. Sửa thì đúng một dòng, nên để góp ý (xem góp ý 1).

### 4. Không hồi quy
- Mỗi sự kiện chỉ thêm một lần gọi `performance.now()` và hai listener nhỏ mỗi nút. Các listener tạo một lần, không rò, không cấp phát.
- B1-B3 và toàn bộ e2e qua (tester: 77/77, `buttons.spec.ts` 15/15).
- Đường bàn phím của vòng 1 còn nguyên.
- Đột biến bỏ hàng rào, đặt cửa sổ = 0, bỏ hạn 5 s, và đặt cửa sổ trước khi kiểm nút chính đều bị bắt (tester thêm test cho đột biến cuối).

### 5. `hud.md`
Câu mới đúng với code: `click` trước khi nhả, hoặc trong 0,8 giây sau khi nhả hay bị huỷ, thuộc về lần bấm đã chạy, bất kể `detail`, nên mỗi lần bấm chỉ chạy một lần. Dòng `press.ts` trong `architecture.md` cũng đúng.

### Ràng buộc
- Không đổi `packages/server`, `packages/shared`, `multiplayer.spec.ts`, `labelLayout*`, `.claude/`, `package-lock.json`.
- `git stash list` còn 2 mục.

## Góp ý không bắt buộc (có thể đưa vào TASKS.md)
1. **Chỉ mở cửa sổ 800 ms sau một lần bấm đã chạy.** Trong `ends`: `if (echoUntil > performance.now()) echoUntil = performance.now() + POINTER_CLICK_MS;`. Một dòng, kèm một unit test ("chuột phải nhả, rồi Enter ngay: chạy"). Dòng này còn bỏ được trường hợp chuột bấm ở chỗ khác rồi nhả trên nút.
2. **Chuột kéo ra khỏi nút rồi nhả:** chuột không bị bắt con trỏ ngầm như chạm, nên `pointerup` rơi vào phần tử khác. Enter trên nút đó khi đó bị chặn tới 5 s. Hiếm, và không bao giờ khoá mãi. Có thể nghe thêm `lostpointercapture`, hoặc gọi `setPointerCapture` khi bấm chuột, để luôn nhận được lúc nhả.
3. **`hud.md`:** có thể nói thêm cái giá của cửa sổ: Enter ngay sau khi chạm hay nhấp *chính nút đó* (trong 0,8 s) bị bỏ qua, như một cú nhấp đúp.
4. **Từ vòng 1:**
   - kiểm tay trên iPhone (Safari, có và không có VoiceOver) và Android (Chrome, có và không có TalkBack): Bóng, Tự động, chạm giữ, ngón thứ hai, mỗi lần đúng một lần đổi;
   - (tuỳ chọn) bỏ Enter lặp khi giữ phím trên Bóng/Tự động;
   - ghi chú cho T16: `buttons.spec.ts` có thêm bản chép `enterLobby`, `waitForWorld`, `sendFrom`, `recordSends`.
   - Góp ý thêm unit test `isPrimary: false` ở mức `onPress` đã xong.
