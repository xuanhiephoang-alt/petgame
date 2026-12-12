PASS
# REVIEW: T94 (dọn nhỏ sau T26), vòng 1

## Kết luận
Thay đổi đúng PLAN.md (b23c880):
- `Hud.setInert` nhớ phần tử có focus ở lần HUD chuyển sang inert, rồi trả lại bằng `refocus` khi online lại, giữ nguồn phím hay chuột.
- `reloadWhenRestored` tải lại trang được khôi phục từ bộ nhớ đệm trang (bfcache), không gây vòng tải lại, không đụng `AUTO_ENTER_KEY`.
- S2, F1/F2, B1 và U1 kiểm hành vi thật.
- Tài liệu khớp code.

Lập luận của tester về M3 đúng. Lập luận về M4 chỉ đúng một phần (xem góp ý), nhưng hành vi hiện tại khớp luật đã ghi, nên không phải lỗi.

## Lỗi phải sửa (FAIL khi còn mục này)
Không có.

## Góp ý không bắt buộc
- **M4 không hoàn toàn tương đương trên đường thật.** Thứ tự chạy khi online lại như sau:
  - `react` của `main.ts` được đăng ký trước `Game.create` (`main.ts:371`, `375`), nên `overlay.show(online)` ẩn màn che **trước**, rồi `Game` mới gọi `setInert(false)`.
  - Chromium không đưa focus về `body` ngay lúc phần tử bị ẩn. Tôi đo bằng script tạm `/tmp/claude-0/s/327752083339/scratchpad/probe/fix.mjs` trên Chromium 158:
    - đọc ngay sau khi ẩn: focus vẫn ở nút đã ẩn;
    - sau một khung và một `setTimeout`: vẫn ở nút đó;
    - sau khoảng 300 ms: về `body` (`fix2.mjs`).
  - Hệ quả: người chơi bấm Tab tới nút "Về sảnh" của màn che trong lúc đang kết nối lại (nút đó mờ nhưng vẫn nhận focus). Khi online, code hiện tại thấy focus không ở `body` nên **không** trả focus về HUD, còn M4 thì trả. Hai bản khác nhau thật trên đường này.
  - Hành vi hiện tại đúng luật đã ghi ("đã tự đặt focus nơi khác thì thôi", `multiplayer.md` và JSDoc `setInert`), nên không phải lỗi.
  - Nên sửa ghi chú M4 trong PROGRESS.md, và có thể thêm một bước e2e vào F1 để M4 bị bắt:
    1. trong lúc đang kết nối lại, Tab tới `.net-lobby`;
    2. `restore()`;
    3. kiểm nút đã đánh dấu **không** có focus.
  - Lưu ý: trong khoảng chưa tới 300 ms ấy, focus còn ở nút "Về sảnh" đã ẩn. Bấm Space ngay lúc đó sẽ chạy `goToLobby` (nút có listener Space riêng). Chỗ hở này có từ trước T94 và cực hẹp; chỉ ghi lại để biết.
- **`reloadWhenRestored` đăng ký trong `watchJoined`,** nên một trang thử vào phòng nhiều lần (ví dụ `quietRetry`) sẽ có nhiều listener `pageshow`, và `reload()` bị gọi nhiều lần trong cùng một lần khôi phục. Vô hại, vì `reload` nhiều lần vẫn chỉ là một lần tải lại. Muốn gọn thì đăng ký một lần ở cấp module.

## Ghi chú: test `boss bar (phone upright, notch)`
Đồng ý đây không phải lỗi của T94:
- Test hỏng cả trên HEAD không có T94 (5/60); với T94 là 2/20.
- T94 không đụng gì tới thanh máu trùm, camera hay bố cục điện thoại.

Đề xuất agent chính thêm vào TASKS.md một việc điều tra riêng, ưu tiên trung bình:
- Chạy `--repeat-each=30 --workers=1 --trace retain-on-failure` cho test đó.
- Kiểm giả thuyết "camera chưa yên sau `debug:teleport`": ghi `game.camera` và hộp `.boss-bar` theo từng khung quanh lúc kiểm.
- Nếu đúng, test nên đợi camera ổn định (vị trí camera không đổi qua hai khung) trước khi đo, thay vì đo một lần.

## Đã kiểm (để tham khảo)
- **Câu 1, `setInert`:**
  - Chỉ nhớ phần tử khi `on && !this.root.inert`, tức đúng lần chuyển sang inert. Chỉ trả lại khi focus đang ở `body` hoặc `null`, và trả bằng `refocus` (giữ nguồn của focus cũ, luật T20b/T20d).
  - **M3 tương đương thật:** `ConnectionWatch` không bao giờ rời trạng thái `lost` (`reconnect.ts:216, 233, 249`). `retakePlace` thành công thì tải trang mới (`location.assign`), không quay lại `online` trên cùng trang. Vì vậy lần `setInert(true)` thứ hai (đang kết nối lại rồi `lost`) không bao giờ có lần `setInert(false)` theo sau.
  - Ngoài `Game.ts:243, 253` không chỗ nào khác đặt `inert`.
  - Lúc khởi động mà đã không online: lần `setInert(true)` đầu nhớ `null`, vì focus không nằm trong HUD mới dựng. Không có hiệu ứng phụ.
- **Câu 2, `reloadWhenRestored`:**
  - Chỉ tải lại khi `persisted === true`. Trang tải mới có `persisted` là `false`, nên không có vòng tải lại.
  - Không đăng ký ở sảnh chưa vào phòng: chỉ có trong `watchJoined`.
  - Tải lại về URL hiện tại, tức sảnh của thế giới đó. `AUTO_ENTER_KEY` đã bị đọc và xoá lúc tải đầu (`main.ts:86-87`), nên sảnh không tự vào.
  - Nếu trước đó người chơi đã bấm "Về sảnh" (`leaving`) hoặc `enter` đã điều hướng đi, trang cũ được khôi phục thì cũng chỉ tải lại vào sảnh. Không mất khoá của trang mới, vì trang mới đã dùng nó.
- **Câu 3, test:**
  - **S2:** spy `protect` rồi đọc `pal2.windup` ngay khi `protect` trả về, trước lượt AI của cùng nhịp. Có câu "inconclusive". M7 bị bắt.
  - **F1:** focus bằng Tab vào "Thả bớt", rớt rồi nối lại: đúng nút đó có focus lại, phím vẫn dừng. Có câu "inconclusive" kiểm HUD đã nhả focus.
  - **F2:** focus bằng chuột vào tab tủ đồ, bấm `x` trong lúc rớt: focus quay lại mà phím vẫn chạy. M2 bị bắt.
  - **B1:** phát `pagehide`/`pageshow` giả với `persisted: true`. PLAN đã chấp nhận vì Chromium khi test không dùng bộ nhớ đệm trang. Test kiểm rời phòng, tải lại đúng một lần, URL có `room=` và sảnh hiện ra. M5 bị bắt.
  - **U1:** `false` thì không tải lại, hai lần `true` thì tải lại hai lần. M6 bị bắt.
  - Không có `waitForTimeout` mới. Tôi chạy độc lập F1/F2 và B1: 2/2. Unit `net` và `ui` của client: 164/164. S2 qua.
- **Câu 4, tài liệu:**
  - `hud.md` và `multiplayer.md` khớp code: focus quay về, giữ nguồn, đã đặt nơi khác thì thôi; phím Q, C, T, Escape, M, N vẫn chạy; phím 1-3 bị chặn khi không online (`hudBridge.ts:98-100`); trang khôi phục từ bộ nhớ đệm trang thì tải lại vào sảnh.
  - `architecture.md` có `reloadWhenRestored` và cách `setInert` nhớ rồi trả focus.
- **Ràng buộc trong CLAUDE.md:**
  - Không đổi giao thức hay `Profile`: `shared`, `GameRoom.ts`, `systems/`, `persistence/` không đổi.
  - `multiplayer.spec.ts`, `helpers.ts`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
  - Chú thích code bằng tiếng Anh, chữ người chơi bằng tiếng Việt.
  - `tsc` cho client, server và e2e sạch.
  - Không thêm việc gì vào tick.
