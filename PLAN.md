# PLAN: T90 Dọn nhỏ sau T24 (chia T90 + T90b)

Code đọc ở `53c0fbb` ("Mark T24c done and start T90"). Nguồn:
- dòng T90 trong `TASKS.md`;
- `git show 35e43ab:REVIEW.md` (review của T24), mục "Góp ý không bắt buộc";
- `git show 15b0106:REVIEW.md` (review của T24c);
- Colyseus `node_modules/@colyseus/core/build/Room.mjs`: `_onJoin` dòng 1049-1158, `allowReconnection` dòng 1180-1228, `_onLeave` dòng 1445-1484.

## Mục tiêu

Đóng các góp ý còn lại sau T24 và T24c. Người chơi thấy hai thay đổi:
- Bấm "Về sảnh" trong lúc game đang hỏi server thì về sảnh thật. Trước đây, nếu câu trả lời "có" về muộn, trang vẫn tự vào lại thế giới.
- Mất chỗ đúng lúc kết nối lại thì ít khi ra màn "Không kết nối lại được" hơn: game hỏi lại server một lần, và server nhận ra thêm một ca mất chỗ.

Phần còn lại là test, chú thích và tài liệu.

## Đối chiếu từng mục với code hiện tại

| # | Mục trong T90 | Hiện trạng ở `53c0fbb` | Kết luận |
|---|---|---|---|
| 1 | Bỏ `page.waitForTimeout(300)` ở `reconnect.spec.ts` | Vẫn còn, nay ở **dòng 32** (không còn là 145). Poll ngay trên đã chờ bản vá vị trí tới; sau đó không gì làm người chơi đi (không có input, `debug:clearPals` đã gửi). | Còn đúng: bỏ dòng (bước A5) |
| 2 | Bấm "Về sảnh" lúc đang hỏi `/resume` | Vẫn còn. `main.ts:326` chỉ gọi `location.assign`. `comeBack` (`main.ts:344-355`) sau `await canResume` vẫn ghi `AUTO_ENTER_KEY` rồi gọi `assign`. Trang chưa rời hẳn nên lệnh này đè lên lệnh về sảnh, và sảnh tự vào lại. Thêm một đường nữa: `comeBack` đã ghi khoá xong rồi người chơi mới bấm, thì sảnh vẫn đọc `AUTO_ENTER_KEY` và tự vào. | Còn đúng: bước A1, A2 |
| 3a | Socket chết "trong `onReconnect`" | Đọc lại Colyseus thì phải mô tả lại cho đúng. `onReconnect` của ta chạy đồng bộ, nên socket không thể đóng *trong lúc* nó chạy. Ca thật là: **socket của lần nối lại đã chết từ trước khi Colyseus trao chỗ cho nó**. Ví dụ, nó chờ trong `_reconnectionAttempts` (kết nối cũ chưa bị phát hiện là chết) rồi chết luôn trong lúc chờ. Khi kết nối cũ bị phát hiện, Colyseus vẫn trao chỗ: nó resolve hold, gọi `onReconnect`, rồi kiểm `readyState`, thấy không mở thì gọi `_onLeave(client, 4003)`. Lúc đó `client.state` là `RECONNECTING`, nên Colyseus gọi **`onLeave`**, không gọi `onDrop`. `onLeave` xoá người chơi mà **không ghi điểm quay lại**, nên hỏi lại `/resume` cũng vô ích. Client bị từ chối (4003) và ra "Không kết nối lại được". | Còn đúng, nhưng hỏi lại không giúp được: server phải sửa (T90b) |
| 3b | Kết nối nửa mở, server chưa thấy đóng | Vẫn còn. Có hai trường hợp nhỏ. **(b1)** Lệnh đóng của socket cũ đang trên đường tới, `/resume` tới trước vài chục ms: hỏi lại sau 1 s là được "có". **(b2)** Nửa mở thật (gói FIN bị mất): server chỉ biết nhờ ping, sau 6-9 s. Hỏi lại sau 1 s không giúp được. | (b1): hỏi lại một lần (A1). (b2): chấp nhận và ghi tài liệu (A4), lý do ở mục Thiết kế |
| 4 | Chỗ cũ bị xây đè trong 20 s | **Không còn đúng.** Lưới vật cản cố định: `obstacles = defaultWorld().grid` (`GameRoom.ts:197`), `CollisionGrid` không có hàm thêm hay bớt. Đặt trại chỉ *kiểm* `obstacles.blocked` (`camp.ts:42`), không thêm vật cản. Điểm quay lại lấy từ một vị trí hợp lệ trên lưới không đổi, nên luôn trống. Nếu sau này có công trình chặn đường, bước đi đầu tiên vẫn đẩy người chơi ra (`stepPlayer` → `obstacles.resolve`), nhưng đứng yên thì không (`tickPlayers` bỏ qua khi input bằng 0). | Không sửa code. Ghi một dòng vào `multiplayer.md` (A4) |
| 5 | JSDoc `lostReason`: SDK hết lượt thử cũng ra `refused` | Vẫn thiếu (`reconnect.ts:35-38`). | Còn đúng: A3 |
| 6 | JSDoc dài của `installRoutes` (`http.ts:10-14`) | Dòng 11 dài khoảng 160 ký tự, các dòng khác ≤ 120. | Còn đúng: A3 |
| 7 | Sau T24c: câu "mạng có lại trước khi server biết…" trong `architecture.md` | Chưa có (`architecture.md:152`). | Còn đúng: A4 |
| 8 | Sau T24c: chú thích và câu kiểm ngay sau "Đang kết nối lại" ở test 2 | `reconnect.spec.ts:271` vẫn ghi "the server still holds the old connection". Tên test 2 cũng nói sai cơ chế ("the try waits for the old connection to end"): reviewer đo được rằng lệnh đóng kết nối cũ tới server ngay khi có mạng lại. Câu ở `reconnect.spec.ts:253-254` (test 1) cũng chỉ chứng minh "chưa được bảo vệ". | Còn đúng: A5 |

## Phạm vi

**Làm:**
- **Phần A (T90, client, test, tài liệu):** mục 1, 2, 3b, 4 (chỉ tài liệu), 5, 6, 7, 8, và ghi ca 3a vào tài liệu.
- **Phần B (T90b, server):** ca 3a, cho chỗ bị mất kiểu đó thành chỗ lấy lại được.

**KHÔNG làm:**
- Không đổi schema, message, `Profile`, chỗ lưu game. Không đổi nghĩa của `POST /resume`: vẫn một bit, không có tác dụng phụ.
- Không thêm vật cản động. Không đẩy người chơi đứng yên ra khỏi vật cản (mục 4).
- Không làm (b2): không hỏi `/resume` nhiều lần trong 10 s (lý do ở dưới).
- Không đổi `RECONNECT_TRY_MS`, `AUTO_REJOIN_GAP_MS`, `DROP_SHELTER_DELAY_MS`, cách SDK thử lại.
- Không đụng `helpers.ts`, `multiplayer.spec.ts`, `CLAUDE.md`, `.claude/`.

## Thiết kế

### "Về sảnh" là lựa chọn của người chơi (mục 2)

- Bấm nút **Về sảnh** (chuột, chạm, Enter hay Space, đúng như nút hiện có) thì trang ghi cờ `leaving` và xoá `AUTO_ENTER_KEY` khỏi sessionStorage, rồi mới về sảnh như cũ.
- Từ lúc đó, việc tự vào lại (`retakePlace`, mục dưới) không ghi khoá, không gọi `location.assign`, không đổi màn che nữa.
- Nếu khoá tự vào đã được ghi trước khi bấm (màn "Đang vào lại thế giới…"), xoá khoá thì sảnh mở ra ở đúng thế giới đó nhưng **không tự vào**. Người chơi bấm vào khi muốn.
- `AUTO_REJOIN_AT_KEY` giữ nguyên, nên luật "tối đa một lần mỗi phút" vẫn tính lần đó.
- Không thêm chữ hiển thị mới.

### Hỏi lại `/resume` một lần (mục 3b)

Hằng số mới `RESUME_RETRY_MS = 1000` (`packages/client/src/net/reconnect.ts`). Luồng sau khi bị từ chối (`refused`):
1. Đã bấm "Về sảnh": dừng, không làm gì.
2. Đã tự vào lại trong vòng một phút (`mayRejoinAgain` sai): hiện "Không kết nối lại được". Không hỏi server.
3. Hỏi `/resume`. Được "có" thì vào lại (ghi hai khoá, hiện "Đang vào lại thế giới…", `assign`).
4. Được "không" (gồm cả lỗi hay hết 3 s): chờ `RESUME_RETRY_MS`, rồi hỏi **thêm đúng một lần**. Được "có" thì như bước 3, không thì hiện "Không kết nối lại được".
5. Trước khi chờ, sau khi chờ, và sau mỗi câu trả lời đều kiểm `leaving` lại. Đã bấm thì dừng ngay.

Màn che giữ "Đang kết nối lại…" (`reconnecting`) suốt các bước này, như hiện nay.

**Vì sao 1 s và chỉ một lần:**
- Đường này cũng là đường bình thường khi hết 20 s chờ của server: mọi lần rớt lâu đều đi qua nó (4003 rồi `canResume` sai). Mỗi giây chờ thêm làm *mọi* lần rớt lâu hiện màn lỗi chậm thêm một giây.
- 1 s đủ cho (b1): lệnh đóng của socket cũ chỉ chậm hơn `/resume` vài chục ms. Sau đó `onDrop` vào nhánh mất chỗ, `lostPlaces` có token, và `canResume` đúng.
- (b2) cần chờ ping của server, 6-9 s (WebSocketTransport mặc định ping mỗi 3 s, bỏ sau 2 lần không đáp). Muốn phủ (b2) phải chờ khoảng 10 s, nghĩa là mọi lần rớt lâu hiện màn lỗi chậm 10 s. Cái được thì nhỏ:
  - ở (b2), người chơi bấm Về sảnh rồi vào lại từ sảnh, mất vài giây;
  - lúc đó server thường đã biết (ping), nên `onJoin` vẫn lấy điểm quay lại: đúng chỗ, đúng máu;
  - nếu chưa biết thì `endSession` phiên cũ, người chơi vào ở giữa bản đồ với máu đầy.

  Nên chấp nhận (b2) và ghi vào "Đã cân nhắc".

### Ca 3a: lần nối lại được nhận khi socket của nó đã chết (T90b, server)

- **Hiện nay:** `onLeave` xoá người chơi và không ghi gì, nên chỗ mất hẳn.
- **Sau T90b:** `onLeave` nhận thêm mã đóng.
  - Điều kiện để coi là mất chỗ (mất chỗ do lúc xấu, như nhánh không giữ được chỗ của `onDrop`):
    - mã là `CloseCode.FAILED_TO_RECONNECT` (4003);
    - phiên không còn trong `holds` (vì `onReconnect` vừa xoá nó);
    - người chơi và `control` còn đó.
  - Khi đó, như nhánh đó: dừng ý định, ghi `lostPlaces`, mở `exposures`, hẹn `letGo` sau `shelterDelayMs`.
  - Kết quả: `canResume` đúng ngay, client tải lại vào đúng chỗ và đúng máu (luồng T24 có sẵn).
- **Vì sao có điều kiện "không còn trong `holds`":** khi hết 20 s chờ, Colyseus gọi `onLeave` với *mã đóng gốc* của lần rớt (`#_onAfterLeave`). Mã này do trình duyệt gửi. Một client có thể tự đóng socket bằng 4003; lúc đó phiên vẫn ở trong `holds` nên đi đường thường (không ghi điểm). Đây không phải đường gian lận: điểm quay lại chỉ trả lại đúng chỗ và máu cũ. Nhưng hết hạn chờ thì phải không để lại gì (luật T24).
- **Người chơi bị lộ lại 1,5 s:** `onReconnect` vừa đặt `offline = false`, rồi người chơi đứng lộ thêm 1,5 s trước `letGo`, đúng luật T25b ("lúc mất chỗ nhân vật vẫn đứng trong thế giới 1,5 giây"). Không thành đường né đòn: lâu hơn mọi đòn.

### Tiêu chí: điện thoại và bàn phím

Nút "Về sảnh" không đổi hình, cỡ chạm hay focus. Không có chữ mới. Thay đổi chỉ nằm trong luồng của nút.

## Kế hoạch triển khai

### Phần A: T90 (một vòng coder, một commit)

**A1. `packages/client/src/net/reconnect.ts`:** thêm logic tự vào lại dạng hàm có phụ thuộc truyền vào, để test được trong Node.
- `export const RESUME_RETRY_MS = 1000;`, kèm JSDoc giải thích (b1), (b2) và lý do "một lần".
- `export interface RetakeDeps`, mỗi trường có JSDoc ngắn:
  - `ask(): Promise<boolean>`: `canResume(roomId)`;
  - `leaving(): boolean`: người chơi đã bấm Về sảnh;
  - `lastRejoinAt(): number | null`;
  - `now(): number`;
  - `wait(ms: number): Promise<void>`;
  - `enter(now: number): void`: ghi hai khoá, hiện `refused`, `assign`;
  - `fail(): void`: hiện `lost/failed`.
- `export async function retakePlace(deps: RetakeDeps): Promise<"entered" | "failed" | "left">`, đúng luồng 5 bước ở mục Thiết kế.
  - Kiểm `leaving()` ở đầu hàm, sau mỗi `await ask()`, và trước lẫn sau `wait`.
  - Hỏi tối đa 2 lần, không dùng vòng lặp mở.
  - JSDoc nói rõ vì sao có cờ: lệnh `assign` muộn sẽ đè lên lệnh về sảnh.
- Sửa JSDoc của `lostReason` (mục 5), thêm ý: 4003 lúc đang nối lại cũng đến khi 20 s chờ của server đã hết, và khi SDK hết lượt thử (khoảng 53 s, nhưng `giveUp` ở `RECONNECT_TRY_MS` luôn đến trước). `retakePlace` hỏi `canResume` để phân biệt các ca này với chỗ mất do lúc xấu.

**A2. `packages/client/src/main.ts`:**
- `let leaving = false;` cạnh `keepWorld`.
- Hàm truyền cho `ConnectionOverlay` làm ba việc:
  - đặt `leaving = true`;
  - `safeStorage(() => sessionStorage.removeItem(AUTO_ENTER_KEY))`;
  - gọi `location.assign(lobbyUrl(room.roomId, keepWorld))`.

  Có chú thích ngắn: "the player chose the lobby: a late yes must not enter the world".
- Thay thân `comeBack` bằng một lời gọi `retakePlace({...})`. Cách ráp các phụ thuộc:
  - `ask: () => canResume(room.roomId)`;
  - `leaving: () => leaving`;
  - `lastRejoinAt`: giữ đúng cách đọc `AUTO_REJOIN_AT_KEY` hiện nay (`Number(...)`, hữu hạn và > 0, không thì `null`);
  - `now: Date.now`;
  - `wait: (ms) => new Promise((r) => setTimeout(r, ms))`;
  - `enter`: ba dòng hiện có (hai `setItem`, `overlay.show({ state: "lost", reason: "refused" })`, `location.assign(lobbyUrl(room.roomId, true))`);
  - `fail: () => overlay.show({ state: "lost", reason: "failed" })`.

  Giữ tên `comeBack` cho hàm cục bộ, hoặc gọi thẳng `void retakePlace(...)` trong `react`. Chú thích phía trên nói luồng mới: hỏi lại một lần sau 1 s, cờ của nút.

**A3. `packages/server/src/http.ts`:** gói lại JSDoc của `installRoutes` cho mọi dòng ≤ 120 ký tự, giữ nguyên nội dung (mục 6).

**A4. Tài liệu:**
- `docs/design/multiplayer.md`, mục "Quay lại", gạch đầu dòng về mất chỗ lúc đang kết nối lại. Thêm hai câu:
  - "Server có thể chưa kịp biết kết nối mới đã đứt lúc game hỏi: được trả lời không thì game hỏi lại một lần sau 1 giây."
  - "Bấm Về sảnh trong lúc đó (kể cả khi đã hiện 'Đang vào lại thế giới…') thì về sảnh của thế giới đó và không tự vào."
- `docs/design/multiplayer.md`, mục "Đã cân nhắc và chấp nhận". Thêm ba gạch:
  1. **Kết nối nửa mở (b2):** kết nối mới chết mà server không nhận được lệnh đóng, nên server chỉ biết nhờ ping sau 6-9 giây, và lần hỏi lại sau 1 giây vẫn được "không". Người chơi thấy "Không kết nối lại được" và bấm Về sảnh. Vào lại từ sảnh thì thường đã qua lúc server biết, nên vẫn đứng chỗ cũ với máu cũ; chưa qua thì vào giữa bản đồ, máu đầy. Không hỏi lâu hơn, vì mọi lần rớt quá 20 giây cũng đi qua bước hỏi này và sẽ phải chờ màn lỗi lâu hơn chừng ấy.
  2. **Ca 3a:** lần nối lại chờ kết nối cũ hết rồi chết luôn trong lúc chờ. Ở Phần A ghi: "chỗ bị thả hẳn, ra 'Không kết nối lại được'; T90b sửa". Phần B sửa câu này thành: "server coi như mất chỗ, tự vào lại như trên".
  3. **Chỗ cũ không thể bị xây đè:** trại và mọi thứ người chơi đặt không phải vật cản; vật cản cố định theo bản đồ. Nếu sau này có công trình chặn đường, bước đi đầu tiên đẩy người chơi ra; đứng yên thì chưa.
- `docs/architecture.md`, dòng "Cắt mạng" (152). Thêm sau phần số đo T24c: "Mạng có lại trước khi server biết (test 2): lệnh đóng của kết nối cũ tới server ngay khi có mạng lại, nên cùng người chơi quay lại sau khoảng 0,5 giây (đo 483-605 ms), không chờ ping, và quan sát viên không thấy `offline`."
- `docs/architecture.md`, dòng `net/reconnect.ts` (96): nhắc `retakePlace`, `RESUME_RETRY_MS`, cờ `leaving` của nút Về sảnh trong `main.ts`.

**A5. `tests/e2e/reconnect.spec.ts`:**
- **Test 1 (dòng 9):**
  - Bỏ dòng 32 (`waitForTimeout(300)` và chú thích của nó). Đọc `stood` ngay sau poll.
  - Thêm một route trên `page`, đặt trước `cut()` lần đầu:
    ```ts
    const asks: number[] = [];
    await page.route("**/resume", (route) => {
      asks.push(Date.now());
      return asks.length === 1
        ? route.fulfill({ status: 200, contentType: "application/json", body: '{"resume":false}' })
        : route.continue();
    });
    ```
    Chú thích: lần hỏi đầu được "không", như khi lệnh đóng chưa tới server.
  - Sau `await expect.poll(() => loads...).toBe(1)`, thêm:
    - `expect(asks).toHaveLength(2)`;
    - `expect(asks[1] - asks[0]).toBeGreaterThanOrEqual(900)`.
  - Ở cuối test, sau lần mất thứ hai (trong một phút), thêm `expect(asks).toHaveLength(2)`: không hỏi thêm lần nào.
  - Đổi tên test thành "…is taken back by the device token (asking again once after a no), where the player stood; …".
- **Test 1 T24c (dòng 247):** câu kiểm ở dòng 254 giữ nguyên. Sửa chú thích dòng 253 thành: "The page notices at once (the browser reports the loss); not sheltered yet, which would be so even if the server knew (it waits 1.5 s before it shelters). The real check is the time below."
- **Test 2 T24c (dòng 266):**
  - Bỏ dòng 271 (câu kiểm cùng chú thích sai).
  - Đổi tên thành "connection: when the line is back before the server noticed, the old connection's close goes through and the same player comes back at once".
  - Sửa chú thích chung T24c (dòng 228-230) cho khớp: test 2 không đi qua chỗ chờ ping.

**A6. Unit test `packages/client/src/net/reconnect.test.ts`:** thêm `describe("retakePlace")`.
- Dùng `ask` và `wait` dạng deferred, do test tự resolve. Không cần fake timer.
- Ghi lại số lần và tham số của `enter`, `fail`, `ask`, `wait`.
- Danh sách ca ở mục Test.

### Phần B: T90b (một vòng coder riêng, commit riêng, ngay sau T90)

**B1. `packages/server/src/rooms/GameRoom.ts`:**
- Tách thân nhánh "không giữ được chỗ" của `onDrop` (dòng 442-450) thành `private losePlace(sessionId: string, control: PlayerControl)`:
  - `stopIntents`;
  - `lostPlaces.set(sessionId, control.token)`;
  - `exposures.open`;
  - `clock.setTimeout(letGo, shelterDelayMs)`.

  `onDrop` gọi nó. JSDoc chuyển theo.
- `onLeave(client: Client, code?: number)`. Ngay sau dòng `if (this.lostPlaces.has(sessionId)) return;`, thêm:
  ```ts
  // A reconnection Colyseus took after its socket had already died (it waited for the old connection to be found
  // dead and died meanwhile): Colyseus refuses it with 4003 and calls onLeave, not onDrop. It is a place lost to a
  // bad moment, as in onDrop (T90b). A wait that ran out also calls onLeave, with the drop's own close code (which
  // the browser picks), but its session is still in `holds`.
  if (code === CloseCode.FAILED_TO_RECONNECT && !this.holds.has(sessionId)) {
    const control = this.controls.get(sessionId);
    if (this.state.players.has(sessionId) && control) return this.losePlace(sessionId, control);
  }
  ```
  `CloseCode` lấy từ chỗ test đang lấy (`colyseus` hoặc `@colyseus/shared-types`). Coder xem import có sẵn trong `GameRoom.test.ts`.
- Sửa JSDoc của `onLeave` (thêm ca này) và JSDoc của `onDrop` (ở đó, "onLeave follows at once and ignores them" vẫn đúng).

**B2. Test tích hợp `GameRoom.test.ts`:** hai test, đặt cạnh nhóm test resume T24 (sau test "a drop whose grace runs out…"). Mô tả ở mục Test.

**B3. Tài liệu:**
- `docs/design/multiplayer.md`: sửa gạch ca 3a như A4.
- `docs/architecture.md` dòng 62-63: thêm "`onLeave` với 4003 cho phiên không còn trong `holds` (lần nối lại được nhận khi socket đã chết) cũng vào `losePlace` (T90b)". Sửa "chỉ ở nhánh này" cho đúng.

## Giao thức

Không đổi `schema.ts`, `messages.ts`, `Profile` hay route `/resume`. Client vẫn gọi đúng `canResume`, tối đa thêm một lần cho mỗi lần bị từ chối. Server chỉ đổi luật nội bộ của `onLeave`.

## Test

**Unit, Phần A (`reconnect.test.ts`, `describe("retakePlace")`):**
- **R1:** chưa tự vào lần nào (`lastRejoinAt` là `null`), lần hỏi đầu được "có": `enter` được gọi một lần với `now()`, `ask` một lần, `wait` không, `fail` không. Kết quả `"entered"`.
- **R2:** hỏi đầu "không", hỏi sau "có": `wait` được gọi đúng một lần với `RESUME_RETRY_MS`, rồi `ask` lần hai. `enter` một lần, kết quả `"entered"`. Kiểm thứ tự: `ask` lần hai chỉ chạy sau khi test resolve `wait`. Cách kiểm: trước khi resolve, `ask` mới được gọi một lần.
- **R3:** cả hai lần "không": `ask` đúng 2 lần, `fail` một lần, `enter` không. Kết quả `"failed"`.
- **R4:** đã tự vào cách đây `AUTO_REJOIN_GAP_MS - 1` ms: `fail` một lần, `ask` không. Kết quả `"failed"`.
- **R5 (mục 2):** đang chờ câu trả lời đầu thì `leaving` thành đúng, rồi `ask` resolve "có": `enter`, `fail`, `wait` đều không. Kết quả `"left"`.
- **R6:** câu trả lời đầu "không", `leaving` thành đúng trong lúc `wait`, rồi resolve `wait`: `ask` không có lần hai, không `enter`, không `fail`.
- **R7:** `leaving` đúng ngay từ đầu: không gọi gì cả.
- **R8:** `RESUME_RETRY_MS` nằm trong [500, 3000]. Lý do: đủ cho lệnh đóng tới (b1), mà không làm màn lỗi chậm thêm nhiều; ghi trong chú thích của test.

**E2E, Phần A (`reconnect.spec.ts`):** test 1 với route `/resume` như A5. Cả hai test T24c vẫn qua sau khi sửa chú thích và tên.

**Tích hợp, Phần B (`GameRoom.test.ts`):**
- **G1:** "a reconnection taken after its socket already died is a lost place: the device takes the same spot and health back".
  - Dựng: `useStore(new SqliteStore(":memory:"))`, `setup(token)`, dời người chơi (+300, +200), `hp = 37`.
  - Rớt: `holdReconnect(client)`, rồi `cutConnection(room, client.sessionId)`. Chờ `player.offline` đúng.
  - Bọc `room.onReconnect` *một lần*: gọi hàm gốc, rồi `client.ref.terminate()` (socket phía server). Colyseus thấy `readyState` không mở, nên gọi `_onLeave(4003)` trong khi state còn `RECONNECTING`, tức là gọi `onLeave` với 4003.
  - Mở cổng `letGo()`.
  - Kiểm:
    - `vi.waitFor` `room.canResume(token)` đúng trong khi người chơi **vẫn còn** trong `state.players` (đứng lộ 1,5 s; dùng `shelterDelayMs` mặc định 0 của `cutConnection` cũng được, khi đó chỉ kiểm `lostPlaces`);
    - rồi `players.size` về 0;
    - `connectTo(room, { token })` lấy lại đúng x, y, và `hp` gần 37.
- **G2:** "a wait that runs out after the browser closed with 4003 itself leaves nothing to take back".
  - Như test "a drop whose grace runs out…": `reconnectGraceMs = 1000`, `client.reconnection.enabled = false`.
  - Rớt bằng cách đóng socket phía server với mã 4003: `(room.clients.find(...) as any).ref.close(4003)`. Nếu `ws` không chuyển 4003 vào `onDrop`, coder dùng cách khác để có `onLeave(client, 4003)` khi phiên còn trong `holds`, ví dụ gọi `(room as any).onLeave(client, 4003)` trực tiếp sau khi hold đã đặt. Ghi lại cách đã chọn trong PROGRESS.md.
  - Kiểm: sau khi hết chờ, `canResume(token)` sai, và vào lại thì ở giữa bản đồ (`y === WORLD_HEIGHT / 2`), máu đầy.

**Đột biến (tester chạy từng cái, phải làm test hỏng, rồi hoàn lại):**

| Mã | Đột biến | Test phải hỏng |
|---|---|---|
| MA1 | `retakePlace`: bỏ kiểm `leaving()` sau `await ask()` | R5 |
| MA2 | `retakePlace`: không hỏi lại (một lần "không" là `fail`) | R2, e2e test 1 (không tải lại, ra "Không kết nối lại được") |
| MA3 | `retakePlace`: hỏi lại tới 2 lần (tổng 3) | R3 |
| MA4 | `wait(0)` thay cho `wait(RESUME_RETRY_MS)` | R2 (tham số của `wait`), e2e test 1 (`asks[1] - asks[0] >= 900`) |
| MA5 | `retakePlace`: bỏ kiểm `leaving()` sau `wait` | R6 |
| MA6 | `main.ts`: nút không đặt `leaving` hoặc không xoá `AUTO_ENTER_KEY` | Không test tự động nào bắt được (xem Rủi ro). Reviewer kiểm bằng đọc code |
| MB1 | `onLeave`: bỏ nhánh 4003 | G1 (`canResume` sai, vào lại ở giữa bản đồ) |
| MB2 | `onLeave`: bỏ điều kiện `!this.holds.has(sessionId)` | G2 |
| MB3 | `losePlace` không hẹn `letGo` | G1 (người chơi không bao giờ bị xoá, `players.size` không về 0) |

## Lệnh

- `npm run typecheck`
- `npx vitest run packages/client/src/net/reconnect.test.ts`
- `npx vitest run packages/server/src/rooms/GameRoom.test.ts -t "resume\|lost place\|4003"`
- `npm test`
- `npm run build`
- `npx playwright test tests/e2e/reconnect.spec.ts`. Chạy lặp test 1 ít nhất 3 lần (`--repeat-each 3 -g "taken back by the device token"`).
- `npm run test:e2e`

## Tiêu chí hoàn thành

**Phần A (T90):**
- [ ] `reconnect.spec.ts` không còn `waitForTimeout(300)`. `waitForTimeout` chỉ còn ở các chỗ chờ "không có gì xảy ra" có chú thích (dòng 62, 69, 158 cũ).
- [ ] `retakePlace` và `RESUME_RETRY_MS` nằm trong `net/reconnect.ts`, có JSDoc. Hỏi tối đa 2 lần, cách nhau `RESUME_RETRY_MS`. Kiểm `leaving` ở đầu, sau mỗi câu trả lời, và trước lẫn sau khi chờ.
- [ ] `main.ts`: nút Về sảnh đặt `leaving` và xoá `AUTO_ENTER_KEY` *trước* `assign`. `comeBack` cũ được thay bằng `retakePlace`, không còn bản sao luồng cũ.
- [ ] R1-R8 qua. E2E test 1 kiểm 2 lần hỏi cách nhau ≥ 900 ms và không hỏi thêm ở lần mất thứ hai.
- [ ] JSDoc của `lostReason` nói thêm hai nguồn `refused` khác, và việc `canResume` phân biệt chúng. JSDoc của `installRoutes` không dòng nào quá 120 ký tự.
- [ ] Hai test T24c: chú thích đúng cơ chế, test 2 đổi tên và bỏ câu kiểm vô nghĩa. `architecture.md` có câu "khoảng 0,5 giây, không chờ ping".
- [ ] `multiplayer.md` có: hỏi lại sau 1 giây, Về sảnh lúc đang hỏi, và ba gạch "Đã cân nhắc" ((b2), ca 3a, chỗ cũ không bị xây đè).
- [ ] MA1-MA5 làm test hỏng như bảng.
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch.

**Phần B (T90b):**
- [ ] `losePlace` dùng chung cho `onDrop` và `onLeave`. `onLeave(client, code)` chỉ vào nhánh mất chỗ khi mã là 4003 và phiên không còn trong `holds`.
- [ ] G1 và G2 qua. MB1-MB3 làm test hỏng như bảng. Các test resume T24/T25b cũ vẫn qua, không bị nới.
- [ ] `multiplayer.md` (ca 3a) và `architecture.md` (dòng 62-63) đã sửa.
- [ ] typecheck, `npm test`, `npm run test:e2e` sạch.

## Rủi ro, câu hỏi mở

- **MA6 không có test tự động.** Muốn có e2e cho việc bấm Về sảnh lúc đang hỏi thì phải:
  - giữ request `/resume` lại;
  - bấm nút;
  - trả "có" trong lúc trang đang chuyển (fetch có thể bị huỷ khi trang chuyển, `route.fulfill` có thể ném lỗi);
  - rồi chờ một khoảng để thấy sảnh "không tự vào".

  Cách này chập chờn và phải chờ để kiểm một điều phủ định. Logic của cờ đã có R5-R7. Phần nối dây trong `main.ts` chỉ hai dòng, reviewer kiểm bằng đọc code. Chấp nhận.
- **G2:** `ws` phía server có thể không đưa đúng mã 4003 qua `close(4003)` tới `onDrop`. Đã ghi cách thay thế ở mục Test. Nếu cả hai cách đều không dựng được ca này, coder ghi lại, và MB2 chỉ được kiểm bằng đọc code. Không chặn.
- **Ca 3a hiếm**, cần mạng chập chờn đúng lúc server chờ phát hiện kết nối cũ chết. T90b nhỏ (một hàm tách ra, một nhánh, hai test) và dùng lại đường T24/T25b đã được kiểm kỹ. Nếu agent chính muốn giữ T90 thật nhỏ thì T90b có thể để ưu tiên thấp. Khi đó tài liệu của Phần A vẫn đúng ("T90b sửa").
- Không có mục nào cần "CHẶN:": không đổi giao thức hay dữ liệu đã lưu, không xoá tính năng.

## Đề xuất tách nhiệm vụ (cho agent chính cập nhật `TASKS.md`)

- **T90** (đang làm): Phần A, gồm các bước A1-A6, test R1-R8, e2e test 1, đột biến MA1-MA5. Một vòng coder, một commit.
- **T90b** (mới, ngay sau T90, cùng PLAN này): Phần B, ca 3a ở server (`onLeave` với 4003 thành `losePlace`). Gồm các bước B1-B3, test G1 và G2, đột biến MB1-MB3. Một vòng coder, commit riêng.
