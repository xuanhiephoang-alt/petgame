# PROGRESS

## T90: coder (Phần A: client, test, tài liệu; Phần B / T90b chưa làm)
- [x] A1 `packages/client/src/net/reconnect.ts`: `RESUME_RETRY_MS` = 1000, `RetakeDeps`, `retakePlace(deps)` (hỏi tối đa 2 lần; kiểm `leaving()` ở đầu, sau mỗi câu trả lời, trước và sau `wait`); JSDoc `lostReason` nói thêm hai nguồn `refused` khác và vai trò `canResume`.
- [x] A2 `packages/client/src/main.ts`: cờ `leaving`; nút Về sảnh đặt cờ và xoá `AUTO_ENTER_KEY` trước `location.assign`; `comeBack` cũ thay bằng `retakePlace({...})` (import `mayRejoinAgain` bỏ).
- [x] A3 `packages/server/src/http.ts`: JSDoc `installRoutes` ngắt dòng ≤ 120 ký tự.
- [x] A4 Tài liệu: `docs/design/multiplayer.md` (hỏi lại sau 1 giây; Về sảnh lúc đang hỏi; ba gạch "Đã cân nhắc": nửa mở (b2), ca 3a "T90b sửa", chỗ cũ không bị xây đè), `docs/architecture.md` (dòng "Cắt mạng" thêm câu test 2 ~0,5 giây; dòng `net/reconnect.ts` nhắc `retakePlace`, `RESUME_RETRY_MS`, `leaving`).
- [x] A5 `tests/e2e/reconnect.spec.ts`: bỏ `waitForTimeout(300)`; test 1 đổi tên, route `/resume` trả "không" lần đầu, kiểm đúng 2 lần hỏi cách nhau ≥ 900 ms và không hỏi thêm ở lần mất thứ hai; sửa chú thích chung T24c và chú thích test 1 T24c; test 2 đổi tên ("the old connection's close goes through and the same player comes back at once") và bỏ câu kiểm vô nghĩa.
- [x] A6 `reconnect.test.ts`: `describe("retakePlace")` R1–R8 (deferred, không fake timer).

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho `reconnect.ts`)
| # | Đột biến | Kết quả |
|---|---|---|
| MA1 | bỏ kiểm `leaving()` sau `await ask()` | HỎNG: R5 |
| MA2 | không hỏi lại | HỎNG: R2, R3, R6; e2e test 1 (không tải lại, hết 60 s ở `loads` = 1) |
| MA3 | hỏi tới lần thứ 3 | HỎNG: R3 |
| MA4 | `wait(0)` | HỎNG: R2; e2e test 1 (`asks[1] - asks[0]` = 76 ms < 900) |
| MA5 | bỏ kiểm `leaving()` sau `wait` | HỎNG: R6 |
| MA6 | `main.ts`: nút không đặt `leaving`/không xoá `AUTO_ENTER_KEY` | Không có test tự động. Hai dòng nối cho reviewer đọc: `packages/client/src/main.ts` trong hàm truyền cho `ConnectionOverlay` (khoảng dòng 328-333): `leaving = true;` và `safeStorage(() => sessionStorage.removeItem(AUTO_ENTER_KEY));`, đứng trước `location.assign(...)`; và `leaving: () => leaving` trong `retakePlace({...})` của `comeBack` (khoảng dòng 352-356). |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (886 test, 55 file), build ✓, `--list`: 85 test.
- E2E test 1 lặp 3 lần (`--repeat-each 3 --workers=1`): 3 passed. E2E đầy đủ: 85 passed, 9 phút 46 giây; `boss bar (phone upright)` không hỏng.
- Không lệch kế hoạch. `waitForTimeout` chỉ còn ở ba chỗ chờ "không có gì xảy ra" (dòng 72, 80, 169) đều có chú thích hoặc nằm trong khối đó.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t90-backup/`.

## Kiểm thử vòng 1 (T90): PASS
- typecheck ✓   test ✓ (887: 886 của coder + R9 mới, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (86 qua, 14,0 phút, `--trace retain-on-failure`; `boss bar (phone upright)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T90.log`)   photo3d (không chạy)
- Lặp `--repeat-each=5 --workers=1` cho test 1 T24 (đã sửa), hai test T24c (đã sửa tên/chú thích) và test mới: 20/20 qua (4,0 phút). Test 1 mất 17,7-18,4 s, test mới 9,9-10,5 s. Khoảng cách giữa hai lần hỏi `/resume` kiểm ≥ 900 ms trong khi hẹn giờ là 1000 ms nên không chập chờn.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch): MA1 bắt bởi R5; MA2 bởi R2, R3, R6; MA3 bởi R3; MA4 bởi R2; MA5 (bỏ kiểm `leaving` sau `wait`) bởi R6. Thêm: bỏ kiểm `leaving` đầu hàm bắt bởi R7; bỏ kiểm trước `wait` bắt bởi R6; **bỏ kiểm `leaving` sau câu hỏi thứ hai SỐNG SÓT** (R1-R8 không có ca bấm Về sảnh lúc câu hỏi thứ hai đang chờ) -> thêm R9 (bấm lúc câu hỏi thứ hai, trả lời có hoặc không đều không làm gì); R9 bắt đột biến này.
- MA6 (main.ts): thử bằng tay, có cách test ổn định cho một nửa. Thêm e2e mới trong `reconnect.spec.ts`: "connection: pressing Về sảnh while the server is asked whether the place can be taken back ends in the lobby, not in the world". Cách làm: route `/resume` trả "có" sau 2,5 s, route lần tải sảnh đầu tiên (do nút Về sảnh khởi động) chậm 5 s để trang cũ còn sống lúc câu trả lời đến (nếu không, câu hỏi chết cùng trang và không thể sai); bấm nút, chờ `#lobby` hiện, kiểm không vào thế giới và chỉ tải sảnh một lần. Đột biến bỏ `leaving = true;` trong main.ts: HỎNG (loads != 1); đột biến `leaving: () => false`: HỎNG. Hoàn tác, `cmp` sạch.
- Nửa còn lại của MA6 (bỏ dòng xoá `AUTO_ENTER_KEY`) KHÔNG test được ổn định: cần giữ lần tải "đang vào lại" lơ lửng để bấm Về sảnh giữa lúc đã ghi khoá và chưa chuyển trang; thử hai cách (route chậm lần tải đó), trang cũ vẫn bị huỷ ngữ cảnh trong vòng khoảng nửa giây dù route trễ 5 s, nên không có cửa sổ ổn định. Ghi lại như hạn chế đã biết, người rà soát đọc hai dòng trong main.ts (xoá khoá trước `location.assign`).
- `waitForTimeout` còn lại (dòng 72, 80, 169 cũ): cả ba có từ trước T90 (62, 69, 158 ở bản cũ; chỉ bỏ cái 300 ms) và là kiểu chờ "không có gì xảy ra" (không tải lại, không vẽ thêm khung, không...), hợp lý.
- Tiêu chí hoàn thành Phần A: [x] `retakePlace`, `RESUME_RETRY_MS` = 1000, hỏi tối đa 2 lần  [x] cờ `leaving` + xoá `AUTO_ENTER_KEY` trong main.ts  [x] R1-R8 (+R9)  [x] e2e test 1 kiểm 2 lần hỏi cách nhau ≥ 900 ms, không hỏi thêm ở lần mất thứ hai  [x] bỏ `waitForTimeout(300)`  [x] JSDoc `lostReason`, `http.ts` ngắt dòng, tài liệu.
- Ràng buộc: không đổi giao thức/schema (http.ts chỉ ngắt dòng JSDoc); multiplayer.spec.ts, .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống.
