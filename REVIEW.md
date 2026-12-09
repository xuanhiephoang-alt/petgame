PASS
# REVIEW: T98 E2E chờ bản vá state sau tin của server, vòng 1

## Kết luận
Đúng PLAN.md.
- `holdState` nhận dạng khung theo đúng cách SDK 0.18 giải mã, giữ đúng thứ tự, và tái hiện cuộc đua rương một cách tất định (3/3 hỏng trên mã cũ, 10/10 qua sau khi sửa).
- Sáu chỗ sửa đều đóng được cuộc đua của mình mà không nới câu kiểm nào.
- Không sửa gì dưới `packages/`.

Có một điểm nên làm chắc thêm cho `holdState`: đồng hồ của hẹn giờ xả và đồng hồ `Date.now()` lệch nhau, nên hiếm khi hàng đợi bị kẹt. Điểm này không ảnh hưởng test hiện có nên không chặn (góp ý 1).

## Lỗi phải sửa
Không có.

## Đã kiểm
1. **`holdState`** (`tests/e2e/helpers.ts`)
   - **Nhận dạng khung.** `message[0] & 31` khớp `#dispatchFrame` của `@colyseus/sdk` 0.18.5 (`rawByte & PROTOCOL_CODE_MASK`, `PROTOCOL_CODE_MASK = 31` trong `@colyseus/shared-types` 0.18.3). Các bit sửa đổi `TIMED`/`UNRELIABLE` nằm ở bit cao nên không làm sai mã. `FRAME` trùng `Protocol` (10/13/14/15). `ServerMessage.ChestOpened` là `"chestOpened"` (`packages/shared/src/messages.ts:115`), gửi dạng chuỗi trong `ROOM_DATA`, nên `Buffer.includes` tìm được. Nếu sau này Colyseus đổi định dạng, câu kiểm `used.held > 0` ở R1 sẽ hỏng rõ ràng (D2 chứng minh).
   - **Thứ tự.**
     - Khung khớp đi ngay.
     - Khung state vào hàng đợi khi còn trong hạn hoặc khi hàng đợi chưa rỗng. Nhờ vậy, khung đến sau hạn nhưng trước khi hẹn giờ chạy vẫn xếp sau những khung đang chờ.
     - `flush` gửi theo đúng thứ tự `splice(0)`.
     - Chỉ giữ khung state, tin vẫn đi ngay, nên state cuối cùng không sai. Patch `UNRELIABLE` vẫn đúng số thứ tự vì thứ tự được giữ.
   - **Khi socket đóng.** Khung đang chờ bị bỏ (`send` có `try/catch`). Như vậy đúng: lần nối lại nhận `ROOM_STATE` đầy đủ.
   - **Tương tác với các công tắc khác.**
     - Thứ tự xử lý là `frozen`, rồi `flap`, rồi `hold`. Socket bị treo (`hang`) không có tin nào. `flush` bỏ qua socket đã `freeze`, khớp với ý nghĩa "không gì qua được".
     - `hold` là yêu cầu một lần, dùng chung cho mọi socket của context, và được tiêu ở khung khớp đầu tiên.
     - `used.held` đếm số khung thật sự bị giữ.
   - Giữ 1,5 s không làm `ConnectionWatch` báo mất mạng, vì `PING` vẫn đi.
2. **Sáu chỗ sửa**
   - **R1** (rương):
     - Đã xác minh nguyên nhân: `openChest` xoá rương rồi `broadcast`/`notify` ngay (`world.ts:97-102`).
     - Bản sửa chờ bằng `expect.poll` tới khi `open` true, đọc lại, rồi giữ nguyên hai câu kiểm cũ; `total` đọc lại sau `open` nên là của cùng bản vá.
     - Giữ state thường trực 1,5 s sau `chestOpened`, nên nếu ai đó quay lại kiểu đọc một lần thì test hỏng ngay (D1 3/3).
   - **R2** (`partyOf` sau toast bắt/nhiệm vụ): chuyển sang `expect.poll`, cùng giá trị mong đợi; D4 tái hiện được.
   - **R3** (`friend.state.players.size` trong `rejoin.spec.ts`): đó là socket của observer, không có thứ tự chung với trang, nên `expect.poll` là đúng.
   - **W1, W2** (`stateBackAfterReconnect`):
     - SDK gọi `onReconnect` lúc nhận `JOIN_ROOM`, trước khi gửi xác nhận và trước `ROOM_STATE` (`Room.mjs:477-485`). Vì vậy `onStateChange.once` đăng ký trong `onReconnect` sẽ bắt đúng lần nhận state đầy đủ.
     - Helper được cài trước `restore()`/`freeze()`; D5, D6 chứng minh lệnh chờ là thứ làm phần đọc đứng sau state đầy đủ.
     - Phần đọc và câu kiểm giữ nguyên.
   - **W3**:
     - `onJoin` gọi `older.room.endSession` (`GameRoom.ts:291`), rồi mới thêm người chơi mới, đồng bộ, không có `await` nào ở giữa. Vì vậy người cũ ra và người mới vào nằm trong cùng một bản vá.
     - Chờ `players.has(twin)` rồi kiểm `size === 2` mới thật sự chứng minh "không nhân đôi". Trước đây số 2 có thể là số cũ.
     - D7 chứng minh lệnh chờ thật sự chạy.
   - Không câu kiểm nào bị bỏ hay nới. Câu mới duy nhất là `used.held > 0`.
3. **Rà soát đủ chưa.** Tôi đã rà lại mọi chỗ kiểm một lần trên state (`expect((await me|party|partyOf|playerCount…)())`, `friend.state.*`) và mọi lần `room.state` được đọc ngay sau một lần chờ tin hay chờ DOM:
   - 128-129, 536, 2111-2112, 2157-2158: đọc sau `waitForWorld`, tức state đầy đủ.
   - 631, 658: chờ theo thời gian và đếm; không có tin nào chạy đua.
   - 789, 1207: đọc sau `expect.poll` trên cùng một bản vá.
   - 2217: đọc sau khi nhãn đã có class `offline`, mà class này dựng từ state, nên bản vá đã tới.
   - `reconnect.spec.ts:53`: đọc sau `expect.poll(offline false)`, và thú đi theo được đặt trong cùng `onJoin`.

   Không còn chỗ "chờ tin rồi đọc một lần" nào có thể hỏng chập chờn. Các câu kiểm "không có gì xảy ra" thì xem góp ý 4.
4. **Tài liệu.** `architecture.md` có câu về thứ tự tin và bản vá (kể cả lúc nối lại), danh sách export mới, và `holdState`/`used.held` ở dòng "Cắt mạng". Nội dung khớp mã. Có hai chỗ thiếu nhỏ, xem góp ý 3.
5. **Ràng buộc.** So với `20dfa54`: `packages/`, `CLAUDE.md`, `.claude/`, `package.json`, `package-lock.json` không đổi; không thêm dependency; `git stash list` rỗng. Không giữ lại chú thích "T24" là đúng: PLAN chỉ ra rằng ghi chú trong review T16b của tôi không khớp với mã.

## Góp ý không bắt buộc
1. **Hàng đợi của `holdState` có thể kẹt vĩnh viễn trong một trường hợp hiếm.**
   - Hạn giữ là `releaseAt = Date.now() + ms` (đồng hồ tường), còn `flush` chạy theo `setTimeout(ms)` (đồng hồ vòng lặp của libuv).
   - Tôi đo bằng một script Node trong scratchpad: khoảng 3/200 lần hẹn giờ chạy sớm 1 ms so với `releaseAt`.
   - Nếu một khung state tới đúng trong khoảng 1 ms đó, sau khi `flush` đã chạy, nó vào hàng đợi. Từ đó `queue.length > 0` nên **mọi** khung state sau cũng bị giữ, và không còn hẹn giờ nào để xả. Trang mất đồng bộ âm thầm.
   - R1 không bị ảnh hưởng: bản vá xoá rương đã được xả trước, và test kết thúc ngay sau đó. Nhưng `holdState` là công cụ chung đã ghi vào tài liệu, nên nên sửa trước khi test khác dùng nó.
   - Cách sửa: dùng cờ thay cho so sánh đồng hồ:
     ```ts
     let holding = false;
     // when the match is found:
     holding = true;
     setTimeout(() => { holding = false; flush(); }, hold.ms);
     // when a state frame arrives:
     if (isState && (holding || queue.length > 0)) { /* queue it */ }
     ```
2. **JSDoc của `openWithSwitch` có chỗ cũ.**
   - Câu "`used` counts how many times `hangNext` and `flapNext` really acted" giờ thiếu `held`.
   - Nên ghi rõ `after` không được là mã khung state (`FRAME.ROOM_STATE`/`ROOM_STATE_PATCH`), vì điều kiện `!isState` khiến nó không bao giờ khớp. Hoặc ném lỗi ngay trong `holdState` khi nhận các mã đó.
3. **`architecture.md`.**
   - Dòng "Helper" nhắc `stateBackAfterReconnect` mà không nói nó là helper cục bộ của `multiplayer.spec.ts`; người đọc sẽ tìm nó trong `helpers.ts`.
   - Danh sách export chưa có `FRAME`; hiện `FRAME` chỉ được nhắc ở dòng "Cắt mạng".
4. **Câu kiểm "không có gì xảy ra" đọc state một lần** (không hỏng chập chờn, nhưng yếu):
   - `multiplayer.spec.ts:1168` (bấm Escape để huỷ thả thú, rồi kiểm `party().ids` dài 2): nếu có lỗi làm client vẫn gửi `release`, bản vá tới sau lần đọc nên câu kiểm vẫn qua. Ở đoạn này không có `sent()` để bù. Hai chỗ 1426 và 3091 thì đã kiểm `sent()`.
   - Có thể thêm `recordSends` và kiểm `not.toContain("release")` trong một việc dọn test sau. Không cần trong T98.
