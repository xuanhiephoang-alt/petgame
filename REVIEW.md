PASS
# REVIEW: T24c (Phần B của PLAN T24b: e2e đường truyền chết thật), vòng 1

## Kết luận
- Test 1 chứng minh đúng điều PLAN muốn: server chỉ biết đường truyền chết nhờ ping (hơn 5 s, đo được 7,8-8,6 s), và người chơi quay lại vẫn là người cũ.
- Test 2 kiểm đúng kết quả PLAN đòi: cùng `sessionId`, không có người chơi trùng, không bị che. PLAN đã ghi "test chỉ kiểm kết quả".
- Cả MB1 và MB3 đều không hỏng như PLAN dự đoán, vì PLAN hình dung sai cơ chế. Việc này đã được giải thích. Giá trị `STALL_MS` có test khác canh.
- Tài liệu khớp số đo, chỉ có test và tài liệu đổi. Không có lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không có.

## Góp ý không bắt buộc
- **Test 2 không đi qua chỗ chờ ping.** Tôi chạy thử 3 lần bằng spec tạm `/tmp/claude-0/s/327752083339/scratchpad/e2e/repro.spec.ts`:
  - Sau `setOffline(false)`, cùng người chơi quay lại sau 483-605 ms.
  - Quan sát viên không lần nào thấy `offline`.
  - Nghĩa là lệnh kết thúc kết nối cũ tới server ngay khi mạng có lại. Lần thử nối lại không phải chờ ping 6-9 s trong `_reconnectionAttempts` như PLAN hình dung. Điều này cũng giải thích vì sao MB3 (giữ chỗ 3 s) không làm test 2 hỏng.
  - Đây không phải lỗi: test vẫn canh đường "mạng có lại trước khi server biết", và MB3b bắt được.
  - Nên ghi một câu vào PROGRESS.md và dòng "Cắt mạng" của `architecture.md`. Ví dụ: "mạng có lại trước khi server biết thì cùng người chơi quay lại sau khoảng 0,5 s, không chờ ping". Như vậy người đọc sau không tưởng test 2 đi qua chỗ chờ ping.
- **Hai câu `expect(seen()!.offline).toBe(false)` ngay sau khi trang hiện "Đang kết nối lại" (khoảng 0,2 s) không chứng minh được gì nhiều.**
  - Dù server đã biết, `offline` vẫn là `false` trong 1,5 s đầu, vì phải chờ hết thời gian trước khi che.
  - Câu kiểm thật sự có ý nghĩa ở test 1 là "hơn 5 s".
  - Chú thích ở test 2 "the server still holds the old connection" nói quá điều câu kiểm chứng minh. Có thể đổi thành "not sheltered yet", hoặc bỏ câu kiểm. Câu này vô hại và không gây chập chờn.
- **MB1:** chấp nhận cách tester xử lý.
  - `setOffline` làm trình duyệt đóng socket phía trang ngay, nên watchdog `STALL_MS` không nằm trên đường này.
  - Giá trị `STALL_MS` đã có e2e `multiplayer.spec.ts:2488` (dùng `freeze`) canh, cùng một unit test trong `reconnect.test.ts`. Tester đã thử đột biến và xác nhận cả hai đều hỏng.
  - Không cần sửa PLAN.md (file này sẽ bị ghi đè ở nhiệm vụ sau). Ghi chú trong PROGRESS.md là đủ.

## Đã kiểm (để tham khảo)
- **Câu 1, test 1:**
  - Ngưỡng "hơn 5 s" hợp lý:
    - nếu server biết nhờ lệnh đóng, `offline` xuất hiện sau khoảng 1,5 s;
    - nếu nhờ ping, ít nhất khoảng 7,5 s (6 s ping cộng 1,5 s chờ che);
    - số đo thật 7,8-8,6 s, nên còn dư khoảng 2,8 s mỗi phía.
  - Bước poll thưa dần chỉ làm thời gian đo dài ra, không thể làm test hỏng oan.
  - Phần quay lại kiểm đủ: thông báo "Đã kết nối lại", cùng `sessionId`, `offline` về `false`, vẫn 2 người chơi. MB2 và MB3 làm test này hỏng.
- **Câu 1, test 2:**
  - Kiểm: poll tới khi cùng `sessionId` và màn kết nối lại ẩn; số người chơi lớn nhất không quá 2; cuối cùng `offline` là `false`.
  - MB3b bắt được.
- **Câu 1, chung:**
  - Hai test không dùng `waitForTimeout`.
  - Tôi chạy độc lập test 2 hai lần và spec tạm 3 lần: đều qua. Tester chạy lặp 20/20.
- **Câu 3, tài liệu:**
  - Dòng "Cắt mạng" của `architecture.md` ghi đúng số đo: `offline` sau 7,8-8,6 s gồm 1,5 s chờ che, trang hiện "Đang kết nối lại" sau khoảng 0,2 s.
  - Câu cũ "Không dùng `context.setOffline`" đã được sửa đúng ý PLAN.
- **Câu 4, ràng buộc trong CLAUDE.md:**
  - Chỉ đổi `tests/e2e/reconnect.spec.ts`, `docs/architecture.md` và `PROGRESS.md`.
  - `packages/`, `multiplayer.spec.ts`, `helpers.ts`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
  - `tsc -p tests/e2e` sạch.
