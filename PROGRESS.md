# PROGRESS

## T24c: coder (Phần B: e2e đường truyền chết thật)
### B0: đo thử (`context.setOffline(true)`, spec tạm ở `/tmp/claude-0/s/327752083339/scratchpad/t24c-b0/`)
Bốn lần đo: quan sát viên thấy `offline` sau **8582, 8431, 7956, 7847 ms**, nằm trong khoảng 7,5-11 s của PLAN (ping 6-9 s cộng 1,5 s bảo vệ). Trang hiện "Đang kết nối lại" sau **khoảng 200-270 ms** (trình duyệt báo mất mạng, không phải watchdog `STALL_MS`). `players.size` vẫn 2. B0 đúng, làm tiếp.

### B1: hai test mới trong `tests/e2e/reconnect.spec.ts` (không đụng `multiplayer.spec.ts`, không đổi code sản phẩm)
- Hàm chung `playerAndObserver` (trang + observer, `seen()`).
- "a line that dies without a word…": `setOffline(true)`; trang hiện "Đang kết nối lại"; lúc đó observer chưa thấy `offline`; sau đó thấy `offline` và đã qua hơn 5 s (chứng minh server biết nhờ ping); `setOffline(false)`; toast "Đã kết nối lại", cùng `sessionId`, observer thấy `offline` false, `players.size` 2.
- "when the line is back before the server noticed…": `setOffline(true)`, đợi màn "Đang kết nối lại", `setOffline(false)` ngay; trong 30 s cùng `sessionId` quay lại và màn nối lại ẩn; `players.size` không quá 2 trong lúc poll; cuối còn 2, `offline` false.
- `docs/architecture.md`, dòng "Cắt mạng": sửa câu về `context.setOffline` theo PLAN, kèm số đo B0.

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho `reconnect.ts`, `GameRoom.ts`)
| # | Đột biến | Kết quả |
|---|---|---|
| MB1 | `STALL_MS` = 600_000 | **KHÔNG hỏng** (cả hai test qua). Lý do: trên đường `setOffline` trình duyệt báo mất mạng và đóng socket phía trang ngay (màn nối lại hiện sau ~0,2 s), nên watchdog `STALL_MS` không nằm trên đường này; nó chỉ chạy khi socket im lặng mà không đóng. Giả định của PLAN sai ở điểm này; không tìm cách làm test hỏng giả tạo. |
| MB2 | `onReconnect` bỏ `offline = false` | HỎNG: test 1 ở bước cuối (`offline` không về false) |
| MB3 | `reconnectGraceMs` = 3000 (như PLAN) | HỎNG: test 1 (người chơi bị thả sau 3 s, trước khi nối lại); test 2 QUA (lần thử được nhận trong dưới 3 s) |
| MB3b (thêm) | `reconnectGraceMs` = 1 | HỎNG: test 2 hết 30 s ở poll cùng `sessionId`. Cho thấy test 2 nhạy với việc giữ chỗ |

### Kiểm tra
- `--repeat-each=5 --workers=1` cho hai test mới: 10 passed (1,7 phút).
- typecheck ✓, `npm test` ✓ (878 test, 55 file), build ✓, `--list`: 85 test; e2e đầy đủ 85 passed, 10 phút 25 giây; `boss bar (phone upright)` không hỏng.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t24c-backup/`.

## Kiểm thử vòng 1 (T24c): PASS
- typecheck ✓   test ✓ (878, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (85 qua, 13,3 phút, `--trace retain-on-failure`; `boss bar (phone upright)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T24c.log`)   photo3d (không chạy)
- Lặp `--repeat-each=10 --workers=1` hai test mới: 20/20 qua (3,2 phút). Test 1 mất 11,3-16,3 s, test 2 mất 3,4-3,8 s. Đo riêng thời gian server thấy `offline` sau `setOffline(true)` (probe tạm ở scratchpad, đã xoá), 10 lần: 8217-8595 ms (ngưỡng của test là hơn 5000 ms nên còn dư hơn 3 s). Không chập chờn.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch): MB2 (onReconnect bỏ `offline = false`): test 1 hỏng tại reconnect.spec.ts:262, test 2 qua. MB3 (`reconnectGraceMs` = 3000): test 1 hỏng tại :260 (không bao giờ thấy "Đã kết nối lại"), test 2 qua. MB3b (= 1): cả hai hỏng (:255 và :274). Khớp báo cáo của coder.
- MB1 (`STALL_MS` = 600_000): hai test mới KHÔNG bắt được, đúng như coder nói: `setOffline` khiến trình duyệt đóng socket ngay (màn nối lại hiện sau ~0,2 s), nên watchdog không nằm trên đường này. Nhưng giá trị `STALL_MS` đã có test canh: e2e `multiplayer.spec.ts:2488` "connection: a connection that goes silent without closing is noticed, and the player comes back" (dùng `freeze()` của openWithSwitch: socket mở mà không có gì qua) HỎNG sau 45 s khi `STALL_MS` = 600_000; unit "is closed once, after HUNG_TRY_MS, when its socket is open..." trong reconnect.test.ts cũng hỏng. Unit "pings while online and treats a silent connection as dropped" tính theo hằng số nên không canh giá trị. Vì vậy không cần test mới; hai test T24c canh nhánh server (ping thấy đường chết, giữ chỗ), còn watchdog phía trang do test sẵn có canh.
- Ràng buộc: không đổi code sản phẩm (git status chỉ có PROGRESS.md, architecture.md, reconnect.spec.ts), multiplayer.spec.ts, .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống. Không thêm test mới ở vòng này.
