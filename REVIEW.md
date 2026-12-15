PASS
# REVIEW: T94b Dọn nhỏ sau T94, vòng 1

## Kết luận
Bản sửa đúng PLAN và gọn:
- nút "Về sảnh" không làm gì khi màn che đã ẩn, cả `click` lẫn Space; Space khi đó không bị `preventDefault` nên về lại cho game;
- `pageshow` chỉ được đăng ký một lần ở cấp module, kèm cờ `joinedAWorld`;
- F3 bắt được M4 của T94, M5 và M6; B1 bắt M7 và M8; test mới của tester bắt được trường hợp tải lại vô điều kiện.

Tôi đã chạy lại typecheck (sạch) và 3 test liên quan (3/3 qua), rồi đo riêng thời gian tải lại của sảnh. Không còn lỗi phải sửa.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
- Test "a lobby that has not joined a world…" mới chờ `#lobby` hiện. Phần tử này có sẵn trong HTML trước khi `main.ts` chạy. Test vẫn đúng vì `page.goto` đợi sự kiện `load`, mà module chạy xong trước đó, và đột biến của tester đã chứng minh test hỏng khi cần. Chờ `#join-btn:enabled` (sảnh sẵn sàng, như mọi chỗ khác) thì nói rõ điều kiện này hơn.
- Cũng ở test đó: đếm `framenavigated` của khung chính thay cho `load` sẽ thấy việc tải lại sớm hơn khoảng 25 ms. Chỉ là cho chắc thêm, vì khoảng dư hiện đã lớn (xem điểm 3).

## Đã kiểm (theo 4 điểm agent chính hỏi)
1. **Logic `connection.ts`.**
   - `root.hidden` chỉ do `show()` đặt: `hidden = status.state === "online"`, và CSS `.net-overlay[hidden] { display: none }`. Vì vậy "ẩn" đúng bằng "đang online".
   - Mọi trạng thái màn che phải hiện (`reconnecting`, `lost` mọi lý do kể cả `refused`, `lost` hiện lại sau `reconnecting`) đều đặt `hidden = false` trước `lobby.focus()`. Không có đường nào màn che hiện mà nút bị coi là ẩn, hay ngược lại.
   - Enter trên nút sinh `click` mặc định, nên đi qua cùng phép kiểm. Chạm hay chuột cũng ra `click`; lúc màn che ẩn thì nút `display: none`, không chạm tới được.
   - Space khi ẩn: listener của nút thoát trước `preventDefault`. Sau đó `keyboard.ts` (`window` keydown, màn che không nằm trong `gate.panels`) coi là `attack` và `ownKey` huỷ phần kích hoạt mặc định của nút. Nút cũng không nhận `click` nào từ đó, và nếu có thì phép kiểm ở `click` vẫn chặn.
   - `goToLobby` (`main.ts:337`) giữ nguyên `leaving` và xoá `AUTO_ENTER_KEY`.
2. **`joinedAWorld` cấp module.**
   - `main.ts` không có `await` ở cấp module, nên listener được đăng ký lúc module chạy, trước mọi lần `enter()` (`main.ts:299`) và trước bất kỳ `pageshow` nào của lần khôi phục sau.
   - `watchJoined` chỉ còn đặt cờ, nên mỗi lần khôi phục chỉ có một lần `reload`.
   - "Về sảnh" dùng `location.assign`, tức tải một trang mới. Module chạy lại từ đầu với `joinedAWorld = false`, nên trang sảnh mới không tự tải lại khi được khôi phục.
   - Bấm Lùi về trang thế giới cũ (cờ `true`) thì trang đó tải lại, đúng `multiplayer.md:226`.
   - Trang vào phòng được mà `failToStart` vẫn có cờ `true`. Đúng vậy: trang đó đã rời phòng, khôi phục thì nên tải lại.
3. **Test.**
   - **F3:** Tab tới `.net-lobby` bằng bàn phím thật, không gọi `focus()` lên nút đó. Câu kiểm focus đọc ngay sau khi `inert` đã gỡ, nên không phụ thuộc thời gian Chromium dời focus. Phần "nút ẩn không làm gì" phát `keydown` Space tổng hợp lên nút (chạy đúng listener của nút) rồi gọi `.click()` (phủ cả đường Enter và chạm). Như vậy là đủ, và tất định, không phải canh khoảng 300 ms. Tester cũng thử thêm bằng phím Space thật: tin `attack` được gửi và trang không tải lại.
   - **Test sảnh của tester:** chờ 500 ms là chấp nhận được. Đây là kiểm "không có gì xảy ra", nên không có trạng thái nào để chờ, giống các chỗ có sẵn. Probe `/tmp/claude-0/s/327752083339/scratchpad/e2e/t94b.spec.ts` (5 lần) đo `location.reload()` của sảnh: `framenavigated` sau 23-44 ms, `load` sau 43-60 ms. Mốc 500 ms vì vậy dư khoảng 10 lần, không làm đột biến lọt.
4. **Tài liệu và quy ước.**
   - `architecture.md` (dòng `reconnect.ts` và dòng `connection.ts`) và `hud.md` (câu T94b) khớp code. `multiplayer.md:226` vẫn đúng.
   - Chú thích code bằng tiếng Anh. Không đổi server, schema hay message. Chỉ 5 file như báo cáo đổi; `git stash list` trống.
