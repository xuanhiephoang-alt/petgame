# PROGRESS

## T90b: coder (Phần B: server, ca 3a)
- [x] B1 `packages/server/src/rooms/GameRoom.ts`: `losePlace(sessionId, control)` tách từ nhánh "không giữ được chỗ" của `onDrop` (dừng ý định, `lostPlaces`, `exposures.open`, hẹn `letGo`), `onDrop` gọi nó. `onLeave(client, code?)`: sau kiểm `lostPlaces`, nếu `code === CloseCode.FAILED_TO_RECONNECT` và phiên không còn trong `holds` và người chơi cùng `control` còn đó thì `losePlace` rồi thoát. `CloseCode` import từ `colyseus` (như test). JSDoc `onLeave` ghi ca này và vì sao hết hạn chờ không bị tính (phiên còn trong `holds`).
- [x] B2 `GameRoom.test.ts` (cạnh nhóm test resume T24): G1 (bọc `room.onReconnect` một lần rồi `ref.terminate()` sau bản gốc, nên Colyseus gọi `onLeave(…, 4003)` khi state còn RECONNECTING; kiểm `canResume` đúng trong lúc người chơi vẫn đứng trong thế giới, rồi `players.size` về 0 sau `letGo`, vào lại đúng x, y và máu, dùng một lần; dùng `realDelay` để thấy 1,5 s đứng lộ; máu kiểm `>= 37` và dưới `PLAYER_MAX_HP - 20` vì có hồi một ít trong 1,5 s) và G2 (`ref.close(4003)` phía server làm `onDrop` nhận 4003 thật qua `ws`, không cần cách thay thế; hết `reconnectGraceMs` thì `canResume` sai, `lostPlaces` rỗng, vào lại ở giữa bản đồ máu đầy).
- [x] B3 Tài liệu: `docs/design/multiplayer.md` (gạch ca 3a: "server coi như mất chỗ, tự vào lại như trên (T90b)"), `docs/architecture.md` (dòng T25b nhắc `losePlace` và nhánh 4003; dòng T24 "chỉ ở nhánh mất chỗ (`losePlace`)").
- [x] Góp ý REVIEW T90 #1: `retakePlace` bọc `ask` bằng `askOrNo` (ném lỗi coi là "không"), JSDoc `RetakeDeps.ask` ghi rõ; unit R9 (`reconnect.test.ts`). `canResume` thật đã nuốt lỗi nên trên trang không đổi hành vi.
- [ ] Góp ý REVIEW T90 #2 (e2e cho dòng xoá `AUTO_ENTER_KEY`): đã thử, không ổn định nên bỏ, không để lại test. Cách thử: giữ request tải lại do `enter` gây ra bằng `page.route` trên URL `/?room=…`, rồi bấm "Về sảnh". Màn "Đang vào lại thế giới…" hiện và request bị giữ đúng (`held.length` = 1), nhưng khi đó các lệnh của Playwright lên trang cũ (`textContent`, `evaluate`, `click`) bị treo hoặc lỗi vì khung đang ở trạng thái chuyển trang; lần chờ `toContainText` trước đó còn báo "Đang kết nối lại…" dù màn đã đổi. Không có cách giữ trang cũ sống ổn định để bấm nút. Phần logic của cờ đã có R5–R7; dòng `removeItem` để reviewer đọc (`main.ts`, hàm truyền cho `ConnectionOverlay`).

### Kiểm tra luật T25/T25b/T24b không hỏng
Toàn bộ test cũ liên quan vẫn qua, không nới: nhóm "reconnecting after a dropped connection" (chỗ trú sau 1,5 s, `exposures`, giữ chỗ dùng một lần, test resume T24, `away` T24b W1–W5) trong 890 test của `npm test`. G1 kiểm người chơi vẫn đứng lộ (`players.has`) tới `letGo`, đúng luật T25b; G2 kiểm hết hạn chờ không để lại gì dù mã là 4003. `endAway` đã chạy trong `onReconnect` trước khi `losePlace` nên một lần vắng không sống sót qua đường này.

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho `GameRoom.ts`)
| # | Đột biến | Kết quả |
|---|---|---|
| MB1 | bỏ nhánh 4003 trong `onLeave` | HỎNG: G1 |
| MB2 | bỏ điều kiện `!this.holds.has(sessionId)` | HỎNG: G2 |
| MB3 | `losePlace` không hẹn `letGo` | HỎNG: G1 (`players.size` không về 0) |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (890 test, 55 file), build ✓, `--list`: 86 test (không đổi so với HEAD, `reconnect.spec.ts` không sửa); e2e đầy đủ 86 passed, 10 phút 18 giây; `boss bar (phone upright)` không hỏng.
- G1/G2 lặp 3 lần liên tiếp đều qua.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t90b-backup/`.

## Kiểm thử vòng 1 (T90b): PASS
- typecheck ✓   test ✓ (890, 55 file; GameRoom.test.ts chạy 3 lần liên tiếp, 190/190 mỗi lần)   build ✓ (qua webServer e2e)   e2e ✓ (86 qua, 14,2 phút, `--trace retain-on-failure`; `boss bar (phone upright)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T90b.log`)   photo3d (không chạy)
- Lặp: `-g "connection:" --repeat-each=5 --workers=1`: 80/80 qua (16 test, 12,7 phút, gồm toàn bộ reconnect.spec.ts). G1, G2 chạy riêng 8 lần liên tiếp: 8/8 qua; không chập chờn.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch): MB1 (bỏ nhánh 4003) HỎNG G1; MB2 (bỏ `!this.holds.has`) HỎNG G2; MB3 (`losePlace` không hẹn `letGo`) HỎNG G1; thêm: bỏ `askOrNo` (gọi thẳng `ask`) HỎNG unit mới (cùng lỗi Unhandled Rejection).
- Trùng tên: có. Coder đặt "R9" cho unit mới trong khi vòng T90 đã có R9 (bấm Về sảnh lúc câu hỏi thứ hai). Đã đổi tên unit của coder thành "R10" (chỉ đổi tên, `reconnect.test.ts` dòng 494).
- Không hồi quy: toàn bộ nhóm "reconnecting after a dropped connection" (T24, T25/T25b chỗ trú, `exposures`, giữ chỗ dùng một lần, T24b W1-W8) qua trong 890 test, không nới. G1 kiểm máu trong khoảng và đứng lộ tới `letGo` (T25b).
- Ràng buộc: không đổi schema/giao thức (`git diff` không đụng packages/shared), Profile/persistence không đổi, .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống.
