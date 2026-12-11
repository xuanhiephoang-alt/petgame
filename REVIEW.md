PASS
# REVIEW: T24b (Phần A của PLAN: tin `away`/`back` khi ẩn trang), vòng 2

## Kết luận
Hai lỗi của vòng 1 đã được sửa đúng:
- `init()` gọi `tellAway()` một lần, nên trang đã ẩn từ lúc tải vẫn báo vắng;
- `architecture.md` khớp code.

Hai chỗ `{ timeout: 4000 }` thừa đã bỏ. W4 rút ngắn mà không yếu đi. Các phần đã đạt ở vòng 1 không bị hồi quy. Không còn lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không còn.

## Góp ý không bắt buộc
- **Bản sao trong scratchpad.** Bản sao tôi dùng để đo thời gian ở vòng 1 vẫn còn trong scratchpad: `/tmp/claude-0/s/327752083339/scratchpad/srv2`. Nó nằm ngoài repo, không ảnh hưởng gì.
- **Ghi đè `document.hidden` trong e2e mới.** Cách này dựa vào việc trình duyệt cho đè thuộc tính đó trên chính `document`. Chromium hiện cho phép, và test có chú thích rõ. Nếu sau này Chromium đổi cách xử lý, test hỏng thẳng ở bước poll đầu tiên, nên không thể qua sai mà không ai biết.

## Đã kiểm (để tham khảo)
- **Câu 1, gọi `tellAway()` trong `init`, xét từng đường:**
  - **Trang hiện:** `awayIntent(false, true, false)` trả `undefined`, nên không có `back` lạc. `away.test.ts` có trường hợp này, và tester xác nhận lần vào phòng bình thường không gửi `back`.
  - **Trang ẩn và đang `online`:** gửi `away`. E2E mới kiểm điều này; MA9 bị bắt.
  - **Chưa `online` lúc `init`** (đang kết nối lại hoặc đã mất): không gửi gì. Khi về `online`, `onChange` gọi `tellAway()` và gửi `away` nếu trang còn ẩn.
  - **Chạy hai lần** (`init` rồi `onChange`): `toldAway` đã là `true`, nên lần sau trả `undefined`. Không gửi trùng.
- **Câu 2, e2e mới:**
  - `addInitScript` ghi đè `document.hidden` và `visibilityState` ngay từ script đầu tiên. Đó đúng là tình huống "trang ẩn trước khi game dựng xong".
  - Observer thấy `away && offline` trên server; hiện lại trang thì cả hai về `false`.
  - Không có `waitForTimeout`; chỉ đợi bằng `expect.poll`.
  - Tôi chạy độc lập hai e2e về vắng mặt: 2/2 qua.
- **Câu 3, W4 với 400 ms:** không làm yếu test.
  - Mọi bước chờ trong W4 tính theo `room.shelterDelayMs`. Các luật đang kiểm (không tạo hẹn giờ thứ hai, lưu đúng một lần, bật tắt liên tục không bao giờ bị che) không phụ thuộc độ dài trễ.
  - MA2 và MA4 vẫn bị bắt.
  - Trễ ngắn hơn chỉ có thể làm test hỏng oan nếu một loạt tin chậm hơn 400 ms. 100 tin bật tắt được gửi liền một lượt nên không gặp chuyện đó.
- **Câu 4, tài liệu:**
  - Dòng `game/Game.ts` trong `architecture.md` giờ ghi đúng: gửi `away` khi ẩn, `back` khi hiện, và `init` gọi `tellAway` một lần.
  - `multiplayer.md` khớp code.
- **Câu 5, không hồi quy:**
  - `git diff` của `GameRoom.test.ts` giờ chỉ thêm, không xoá dòng nào. Phần "keeping an empty world open" không còn bị đụng.
  - 19 test server và unit liên quan qua (W1-W8, `awayIntent`, giữ thế giới trống).
  - `tsc` cho client, server và e2e sạch.
  - `persistence/`, `Profile`, `multiplayer.spec.ts`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
- **Chống gian lận, hẹn giờ và hồ sơ lưu** như kết luận vòng 1:
  - mọi tin hành động đều qua `present()`;
  - không có đường nào được bảo vệ sớm hơn 1,5 s;
  - hẹn giờ được huỷ ở `back`, `onDrop`, `onReconnect` và `removePlayer`;
  - `Profile` không đổi.
