PASS
# REVIEW: T45 Thêm cỡ laptop cảm ứng vào e2e cỡ chạm, vòng 1

## Kết luận
Đúng PLAN.md. Spec mới `tests/e2e/touchTargets.spec.ts` đo cỡ chạm ở 1280×720 có cảm ứng (không ngoại lệ) và không cảm ứng (chỉ link mời trong ô trạng thái), đi qua đủ sảnh, HUD, bảng Thú, Thả bớt, hộp xác nhận, Chế tạo và Tủ đồ 4 tab. Không đổi CSS hay code client. Tôi đã chạy lại: `npx tsc -p tests/e2e` sạch, nên spec mới được kiểm kiểu theo cấu hình T38.

## Lỗi phải sửa
Không có.

## Đã kiểm
- **Helper chép đúng với `multiplayer.spec.ts`:**
  - Tôi so bằng `diff`. `touchTargets` giống nguyên văn, chỉ khác hai điểm cần cho ngoại lệ: kiểu mảng đổi sang interface `Target`, và thêm hai trường `inStatus` (`<a>` nằm trong `.hud-status`) và `tag`. Cách đo (đi từng px từ tâm bằng `elementFromPoint`, tối đa 60 px mỗi phía; cuộn bên trong bảng và sảnh; kiểm trang không cuộn) không đổi.
  - `panelFits` giống hệt.
  - `expectTouchable` giống bản gốc, cộng `allowed?` tuỳ chọn, mặc định không có ngoại lệ, kèm JSDoc nói chỉ dùng cho ngoại lệ ghi trong `hud.md`.
  - `openPage` rút gọn (bỏ `watch`, đúng kế hoạch). `enterLobby`, `waitForWorld`, `sendFrom` giống các bản chép khác.
  - Đầu file có chú thích cho T16 ("copied because T63 holds multiplayer.spec.ts; to be gathered into one module in T16").
- **`allowed` hẹp đúng như `hud.md`:**
  - Chỉ miễn `t.tag === "a" && t.inStatus`, tức link trong `.hud-status`, và chỉ ở T2 (không cảm ứng). T1 không có ngoại lệ nào.
  - T2 còn khẳng định có đúng một `.hud-status a[href]` đang hiện. Vì vậy ngoại lệ không che một link đã biến mất, cũng không che một link thứ hai lọt vào ô trạng thái.
  - M5 (nút 🔊 nhỏ đi ở desktop) làm T2 hỏng, chứng minh ngoại lệ không lan sang chỗ khác. M7 (nới `allowed`) không bị bắt, như kế hoạch đã nói.
- **Không qua suông:**
  - T1 khẳng định HUD có đủ 12 tên của bố cục cảm ứng (`.action-btn`, `.invite-btn`…), tức đúng là bố cục laptop cảm ứng.
  - T2 khẳng định không có `.action-btn`.
  - Mỗi phạm vi kiểm `targets.length > 0`, và sảnh phải có `.style-btn`, `.swatch`, `#name`, `#join-btn`.
  - M1-M6 (CSS chỉ ở khung desktop) đều làm T1 và/hoặc T2 hỏng, còn test điện thoại vẫn qua.
- **Chờ:** không có `waitForTimeout` hay hẹn giờ cố định. Mọi chỗ chờ đều theo dấu hiệu: `#join-btn:enabled`, hình búp bê ở sảnh, `frames > 0`, `expect.poll` cho trại, bánh, bóng, số thú, và `toBeHidden` khi đóng bảng.
  - Các thao tác mở bảng, chế độ Thả bớt, hộp xác nhận và tab Tủ đồ dựng DOM đồng bộ trong trình xử lý `click`, nên đo ngay sau `tap`/`click` là an toàn.
  - Lớp nhãn có `pointer-events: none`, nên chữ bay không làm `elementFromPoint` trượt.
  - Tester chạy `--repeat-each=5` được 10/10.
- **Quy ước:** chú thích và JSDoc tiếng Anh; dùng `test.slow()` như test điện thoại; kiểm kiểu sạch dưới `strict` và `noUnusedLocals`.
- **Tài liệu:**
  - `hud.md`: dòng "E2E đo ở 390×844 và 844×390 (`multiplayer.spec.ts`), và từ T45 ở 1280×720 có và không cảm ứng (`touchTargets.spec.ts`)", cùng ghi chú ở gạch ngoại lệ.
  - `architecture.md`: thêm `touchTargets.spec.ts` vào danh sách spec.

  Cả hai đúng với code.
- **Ràng buộc:**
  - `git diff` chỉ có spec mới, `hud.md`, `architecture.md`, `PROGRESS.md`.
  - Không đổi `packages/` (không CSS, không client), `multiplayer.spec.ts`, `labelLayout*`, `.claude/`, `package-lock.json`.
  - `git stash list` còn 2 mục.

## Góp ý không bắt buộc (có thể đưa vào TASKS.md)
1. **Ngoại lệ chỉ nên miễn *cỡ*, không miễn việc bị đè:** `allowed` hiện miễn cả khi link mời bị thứ khác đè (`onTop` false, vùng chạm 0×0). Có thể đổi thành `t.tag === "a" && t.inStatus && t.onTop`, để một link mời bị che vẫn làm test hỏng.
2. **Ghi chú cho T16:** `touchTargets.spec.ts` có thêm bản chép `openPage` (rút gọn), `enterLobby`, `waitForWorld`, `sendFrom`, `touchTargets` (có thêm `inStatus`, `tag`), `expectTouchable` (có thêm `allowed`), `panelFits`. Khi gom, giữ `allowed` và hai trường mới cho bản dùng chung, và cho test điện thoại dùng cùng bản.
