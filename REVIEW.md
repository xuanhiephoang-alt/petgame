PASS
# REVIEW: T90b (Phần B của PLAN T90: ca 3a phía server), vòng 1

## Kết luận
`onLeave(client, code)` coi là mất chỗ khi và chỉ khi gặp đúng ca 3a: mã 4003, phiên đã bị `onReconnect` lấy khỏi `holds`, và người chơi cùng `control` còn đó. Ngoài ra:
- không tìm thấy đường nào khác dẫn tới nhánh này;
- client không lợi dụng được để né đòn;
- `losePlace` giữ nguyên hành vi cũ của `onDrop`;
- G1 và G2 tái hiện đúng đường của Colyseus.

Không có lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không có.

## Góp ý không bắt buộc
- **G1 không xoá thú hoang.** Trong 1,5 s đứng lộ, một con thú hoang ở gần chỗ mới (+300, +200) có thể cắn, làm `hp` dưới 37 và test hỏng oan.
  - Các test cũ cùng mẫu (A3, `hp = 37`) cũng không xoá, và tester chạy lặp 8/8. Rủi ro thấp.
  - Thêm `room.state.pals.clear()` trước khi cắt kết nối thì hết rủi ro, không làm yếu câu kiểm.
- **JSDoc của `onLeave` có thể thêm một câu:** một client đang chơi tự đóng socket bằng mã 4003 thì vẫn đi vào `onDrop`, không vào đây, vì Colyseus chỉ gọi `onLeave` trực tiếp khi mã là `CONSENTED` hoặc phiên đang ở trạng thái `RECONNECTING`. Điều này giúp người đọc sau khỏi phải tra mã Colyseus lại.

## Đã kiểm (để tham khảo)
- **Câu 1, những đường đưa mã 4003 tới `onLeave`.** Đọc `@colyseus/core` `Room.mjs` 1075-1092 và 1445-1480:
  - **Ca 3a:** lần nối lại đã được nhận, `onReconnect` chạy rồi thấy socket không còn mở. Colyseus gọi `_onLeave(client, 4003)` khi phiên đang `RECONNECTING`, nên chạy thẳng `onLeave`. Lúc đó `onReconnect` đã xoá phiên khỏi `holds`. Đây đúng là nhánh mới. Socket đóng trong khoảng đó không thể vào bằng đường khác, vì `onleave` của client mới chỉ được gắn sau khối này (dòng 1145).
  - **Client tự đóng bằng 4003 khi đang chơi:** phiên ở `JOINED`, nên `_onLeave` gọi `onDrop` (giữ chỗ bình thường). Khi hết thời gian chờ, `onLeave(client, 4003)` được gọi nhưng phiên vẫn còn trong `holds`, nên đi vào `removePlayer` như cũ. G2 kiểm đúng đường này.
  - **`endSession` và `debug:endGrace`:**
    - `endSession` gọi `removePlayer` (xoá `holds` và người chơi) trước khi từ chối lời giữ chỗ. `onLeave` sau đó gặp `players.has` là `false` nên không vào nhánh mới.
    - `debug:endGrace` chỉ từ chối lời giữ chỗ, không xoá `holds`, nên phiên vẫn còn trong `holds` và `onLeave` đi vào `removePlayer`.
  - **`onReconnect` gặp người chơi không còn:** đóng bằng `CLOSE_REPLACED`, rồi `onLeave(4003)` gặp `players.has` là `false`, đi vào `removePlayer`. Đúng.
  - **Né đòn (luật T25):** dù có vào nhánh này, `losePlace` vẫn để người chơi đứng lộ `shelterDelayMs` (mở `exposures`, `stopIntents`). `letGo` ghi điểm quay lại theo máu sau khoảng đó, nên không né được gì. Điểm quay lại dùng một lần (`takeResume`; G1 kiểm `canResume` về `false` sau khi dùng).
  - **Vắng mặt (T24b):** `onReconnect` đã gọi `endAway` trước khi Colyseus thấy socket chết, nên không còn hẹn giờ vắng nào. `removePlayer` (từ `letGo`) cũng xoá nó.
  - **Lưu game:** `letGo` gọi `removePlayer`, trong đó có `saveNow`.
- **Câu 2, `losePlace`:** bốn dòng của nhánh mất chỗ trong `onDrop` (`stopIntents`, `lostPlaces.set`, `exposures.open`, hẹn `letGo`) được chuyển nguyên vào hàm mới. `onDrop` gọi nó ở đúng chỗ cũ. Hành vi không đổi.
- **Câu 3, test:**
  - **G1:** `terminate()` socket mới ngay trong `onReconnect`, đúng ca thật: Colyseus kiểm `readyState` rồi từ chối với 4003. Test kiểm:
    - `lostPlaces` và `canResume` khi người chơi còn đứng trong thế giới;
    - người chơi bị xoá sau đó;
    - vào lại thì đúng chỗ cũ;
    - máu nằm giữa 37 và `PLAYER_MAX_HP − 20` (có hồi một ít trong 1,5 s đứng lộ). Khoảng này đủ để phân biệt với máu đầy.
  - **G2:** đóng phía server bằng 4003 nên đi qua `onDrop` rồi hết thời gian chờ. Test kiểm không có `lostPlaces` hay điểm quay lại, và lần vào sau có máu đầy ở giữa bản đồ. Đột biến bỏ điều kiện `!holds.has` bị G2 bắt.
- **Câu 4, client:** `askOrNo` biến lỗi thành "không", đúng góp ý T90. JSDoc của `RetakeDeps.ask` ghi "A throw counts as no". R10 kiểm: lỗi thì vẫn hỏi lại một lần, rồi hiện "failed", không vào lại.
- **Câu 5, tài liệu:**
  - `architecture.md` mô tả `losePlace` dùng chung, và điều kiện 4003 với phiên không còn trong `holds` (hết thời gian chờ không tính).
  - `multiplayer.md` đổi dòng "chỗ bị thả hẳn" thành "server coi như mất chỗ, tự vào lại". Khớp code.
- **Câu 6, ràng buộc trong CLAUDE.md:**
  - Chỉ đổi `GameRoom.ts`, `GameRoom.test.ts`, `net/reconnect.ts`, `reconnect.test.ts`, tài liệu và `PROGRESS.md`.
  - `shared`, `systems/`, `persistence/`, `tests/e2e`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
  - `tsc` cho server và client sạch. 14 test liên quan (G1, G2, R10, resume, `retakePlace`) qua.
  - Không thêm việc gì vào tick.
