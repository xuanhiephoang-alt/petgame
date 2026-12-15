PASS
# REVIEW: T97 Dọn nhỏ sau T40, vòng 1

## Kết luận
Bản sửa đúng PLAN và gọn:
- `ends` chỉ mở khoảng 0,8 s cho lần bấm đã chạy (cờ `held`);
- lần bấm kết thúc cả ở `pointerleave`;
- Enter lặp khi giữ bị `preventDefault`, và chỉ trên các nút dùng `onPress`;
- `keyboard.ts` không đổi.

U1-U5 và e2e (a), (b), (c) đều hỏng trên code cũ, và M1-M6 bị bắt. Tôi đã chạy lại typecheck (sạch), `press.test.ts` (23/23) và test e2e T97 (qua). Tôi cũng chạy thêm một probe kéo chuột ra rồi quay lại nút. Không còn lỗi phải sửa.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
- **Kéo ra rồi quay lại nút với chuột:** `pointerleave` kết thúc lần bấm, nên `pointerup` sau đó trên nút không gia hạn khoảng 0,8 s (`held` đã `false`). Cú click cuối do chuột sinh ra có `detail` 1, nên vẫn bị bỏ (đã đo, xem dưới). Chỉ một trình duyệt sinh click `detail` 0 cho cú nhả chuột mới làm hành động chạy lần hai, sau khi giữ quá 0,8 s ngoài nút. Tôi không biết trình duyệt nào làm vậy với chuột; danh sách lo ngại trong JSDoc là cho chạm và công cụ hỗ trợ. Nếu muốn kín hẳn: ở `pointerup`/`pointercancel`, gia hạn khoảng đó cả khi `held` sai nhưng `performance.now() < echoUntil` (lần bấm vừa kết thúc vì rời nút). Không bắt buộc.
- JSDoc của `onPress` có một dòng dài hơn các dòng khác (khoảng 150 ký tự); có thể ngắt cho đều. Chỉ là hình thức.

## Đã kiểm (theo các điểm agent chính hỏi)
1. **Chuột giữ, rời nút, quay lại và thả trên nút.**
   - Probe `/tmp/claude-0/s/327752083339/scratchpad/e2e/t97.spec.ts` ở desktop 1280×720: nhấn trên Bóng, kéo ra `.hud-status`, giữ 1,2 s (quá khoảng 0,8 s), kéo về, thả trên nút.
   - Kết quả: hành động chạy **đúng 1 lần** (lúc nhấn). Trình duyệt vẫn gửi `click` với `detail` `[1]`, và `isKeyClick` bỏ nó. Enter 1 s sau đó vẫn bấm (đếm 2). Không chạy hai lần.
2. **Bút và cảm ứng nhiều ngón.**
   - Ngón tay và bút bị trình duyệt tự giữ vào nút (implicit capture), nên không có `pointerleave` trong lúc giữ. `pointerleave` chỉ tới sau `pointerup`, lúc `held` đã `false`, nên không làm gì. Tester đã thử bằng CDP: kéo ngón ra ngoài vẫn chỉ chạy 1 lần, và Enter sau 1 s vẫn bấm.
   - Bút lướt ngang (hover) hay chuột đi ngang qua nút mà không nhấn: `held` sai nên không mở khoảng 0,8 s.
   - Nút bên hông của bút hay nút tẩy không phải `isPress`, nên không đặt `held`.
   - Nhiều ngón trên **các nút khác nhau**: mỗi nút có trạng thái riêng trong closure. Hai ngón trên **cùng một nút** dùng chung `held`, nên ngón nhả sau không gia hạn khoảng 0,8 s. Ca này hiếm, và điện thoại không sinh click cho ngón thứ hai; chấp nhận được.
3. **Chặn Enter lặp: phạm vi.**
   - Listener `keydown` gắn trên chính phần tử được truyền vào `onPress`. Các chỗ gọi là `skillbar.ts:52,58` và `hud.ts:80,131,392`, tất cả là `<button>`.
   - Ô nhập văn bản (tên ở sảnh, v.v.) và các nút không dùng `onPress` (bảng Thú, chế tạo, tủ đồ, Về sảnh) không bị ảnh hưởng.
   - Enter đầu tiên không bị chặn (U5, và M5 làm test "Enter on a focused button presses it once" hỏng).
4. **Space lặp không cần xử lý.**
   - Nút chỉ được kích hoạt bằng Space ở `keyup`, nên giữ Space không sinh thêm click.
   - Hơn nữa, `keyboard.ts` (`ownKey`) đã huỷ phần kích hoạt mặc định của Space trên `BUTTON`, vì Space là phím đánh của game. U5 cũng kiểm là Space không bị `onPress` chặn.
5. **Ranh giới với T47:** `git diff` chỉ đổi `press.ts`; `keyboard.ts` và `keyFocused` nguyên vẹn.
6. **Chờ 1 s ở phần (b): chấp nhận được.**
   - Luật đo bằng thời gian (0,8 s sau khi lần bấm kết thúc, 5 s khi còn giữ), nên không có trạng thái nào để chờ.
   - Hướng "qua" không thể chập chờn: lần chờ bắt đầu sau `mouse.up`, tức hơn 1 s sau `pointerleave`.
   - Hướng "bắt lỗi" có dư khoảng 4 s trước mốc 5 s. Tester chạy 40/40 với 1 worker và 40/40 với 2 worker.
   - `page.clock` sẽ làm lệch cả vòng lặp game, nên không đáng đổi.
7. **Tài liệu và quy ước.**
   - `hud.md` (ba gạch đầu dòng T97) và `architecture.md` (dòng `press.ts`) khớp code.
   - JSDoc của `POINTER_HOLD_MAX_MS` và `onPress` đã cập nhật. Chú thích bằng tiếng Anh. Không cấp phát gì mỗi sự kiện (một số và một cờ trong closure).
   - Không đổi server, schema hay message. Chỉ các file như báo cáo đổi; `git stash list` trống.
