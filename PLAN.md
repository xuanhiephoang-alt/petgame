# PLAN: T24b Kết nối lại: Android ẩn trang lâu (tin "vắng mặt") và e2e đường truyền chết thật (chia T24b + T24c)

Code đọc ở `efa2384` ("Start T24b"). Nguồn:
- dòng T24b trong `TASKS.md`;
- thiết kế gốc (c), (d) ở cuối `git show 323738f:PLAN.md`;
- `docs/design/multiplayer.md` (dòng 207, 229, 232, 248);
- `GameRoom.ts`: `onDrop`, `shelter`, `letGo`, `onReconnect`, `removePlayer`;
- `ui`/`game` của client: `Game.watchConnection`, `stateSync.ts`;
- Colyseus 0.18: `Room.mjs` 1049-1062 (lần nối lại khi kết nối cũ chưa rớt) và `WebSocketTransport` (ping 3 s × 2).

## Mục tiêu

- **(c) Ẩn trang trên Android.** Chuyển app trên Android thì trình duyệt giữ socket sống, nên server coi người chơi vẫn có mặt. Nhân vật đứng giữa thế giới không được bảo vệ, thú hoang cắn tới ngất (`multiplayer.md:232` ghi đây là chỗ còn hở). Trang ẩn thì client báo "vắng", và server bảo vệ như một lần rớt mạng: cùng độ trễ 1,5 s (`DROP_SHELTER_DELAY_MS`), cùng cách kiểm "đúng lần đó" như T25. Ẩn trang không thành đường né đòn mới.
- **(d) E2E đường truyền chết thật.** Chưa e2e nào đi qua đường thật của một đường truyền chết:
  - lệnh đóng của trang không tới được server;
  - server chỉ biết qua ping (6-9 s);
  - lần nối lại tới khi server còn giữ kết nối cũ, nên phải chờ trong `_reconnectionAttempts` của Colyseus.

## Phạm vi và chia việc

- **T24b (Phần A): mục (c).** Đổi giao thức (2 tin client, 1 trường schema), server, client, test tích hợp, unit, 1 e2e, tài liệu. Phải làm server và client trong cùng nhiệm vụ.
- **T24c (Phần B): mục (d).** Chỉ test: 2 e2e trong `tests/e2e/reconnect.spec.ts`. Không phụ thuộc Phần A, làm ngay sau T24b, cùng PLAN này.

Lý do chia: Phần A đã là một vòng coder đầy đủ. Phần B có bước đo thử (B0) có thể đổi cách làm, nên tách để không kéo Phần A.

**KHÔNG làm:**
- không đổi `DROP_SHELTER_DELAY_MS`, `RECONNECT_GRACE_MS`, luật T25/T25b, `exposures`, `lostPlaces`, `/resume`;
- không thêm hồi chiêu giữa hai lần vắng (lý do ở Thiết kế);
- không đóng socket (4010) khi ẩn trang;
- không đụng `multiplayer.spec.ts`;
- không đổi `Profile`.

## Thiết kế (Phần A: tin "vắng mặt")

**Vì sao không đóng socket bằng 4010 khi ẩn trang:** SDK sẽ nối lại ngay ở nền, thành vòng lặp (giữ nguyên quyết định của T24). Socket vẫn sống, chỉ thêm hai tin.

### Giao thức

- `ClientMessage.Away = "away"` và `ClientMessage.Back = "back"`, không có nội dung (server không đọc nội dung, nên nội dung lạ vô hại).
- Schema `Player`: thêm `away: t.boolean()`. Đặt `true` cùng lúc với `offline` khi bảo vệ vì vắng. Chỉ để client hiện nhãn đúng: bạn bè thấy "Tên (đang vắng)" thay vì "Tên (mất kết nối)".

### Luật server (`GameRoom`)

`PlayerControl` thêm `away?: { timer: Delayed }`. Mỗi lần vắng là một object riêng, dùng để kiểm "đúng lần đó", giống `holds.get(sid) === hold` của T25.

**Nhận `away`:**
- `control.away` đã có thì bỏ qua (lặp lại vô hại).
- Không thì `stopIntents(control)` (đứng yên ngay, như lúc rớt).
- Tạo `away = { timer }` với `timer = this.clock.setTimeout(() => this.shelterAway(sid, away), this.shelterDelayMs)`.
- **Không** mở `exposures`: lúc này người chơi vẫn online. Mở tab thứ hai lúc đang online vốn kết thúc phiên ngay; đây là chỗ hở có chủ ý của T25, ghi ở `multiplayer.md:248`.

**`shelterAway(sid, away)`:**
- `control.away !== away` (đã về, đã rớt, đã rời) thì thôi.
- Không thì gọi phần bảo vệ chung `protect(sid)`, rồi `player.away = true`.
- `protect` tách từ thân `shelter()` hiện tại: `offline = true`, `calmPalsTargeting` cho người chơi và thú đi theo, `cancelCasts` của thú đi theo, `saveNow`.
- `shelter()` đổi thành kiểm hold, `exposures.close`, rồi gọi `protect`.

**Nhận `back`:**
- Không có `control.away` thì bỏ qua.
- Có thì `timer.clear()`, `control.away = undefined`, `player.offline = false`, `player.away = false`.

**Mọi tin khác từ người đang vắng** (từ lúc gửi `away` tới lúc `back`, cả trong 1,5 s chờ) bị bỏ qua: đi, đánh, lướt, ném, ăn, chiêu, đặt trại, chế tạo, đồ, thú, ngoại hình.
- Bọc mọi handler trong `onCreate` (trừ `away`/`back`) bằng `present(handler)`: `if (this.controls.get(client.sessionId)?.away) return;`.
- Hook debug không bọc.
- Nếu không chặn, script có thể gửi `away`, chờ 1,5 s, rồi đánh trong lúc được bảo vệ.

**Rớt mạng trong lúc vắng (`onDrop`):**
- Huỷ lần vắng: `timer.clear()`, `away = undefined`, `player.away = false`.
- Đường rớt của T25 tiếp quản: hold, 1,5 s, `shelter`.
- Nếu đang được bảo vệ vì vắng thì `offline` vẫn `true`; rớt không cho thêm gì.

**Nối lại (`onReconnect`):** xoá `away` như trên, rồi `offline = false` như hiện nay. Client còn ẩn thì gửi `away` lại.

**`removePlayer`:** `control.away?.timer.clear()` trước khi xoá `controls`.

**Chống né đòn.** Giống hệt luật của lần rớt (T25):
- Bảo vệ chỉ bắt đầu sau `shelterDelayMs`, dài hơn mọi đòn đã bắt đầu; luật này đã khoá bằng test của T25.
- Trong lúc chờ, người chơi đứng yên và không làm được gì.
- Vắng rồi về trong 1,5 s thì không có gì xảy ra.

**Chống spam:**
- Mỗi phiên có tối đa một hẹn giờ vắng.
- `away` lặp, hoặc `back` khi không vắng, bị bỏ qua với chi phí O(1).
- Không thêm hồi chiêu. `multiplayer.md:248` đã chọn không có hồi chiêu cho lần rớt: nó vẫn cho né một lần mỗi N giây, và bỏ mặc người ẩn trang thật ở lần thứ hai. Vắng theo cùng luật.

### Luật client

- **Hàm thuần mới** `awayIntent(hidden: boolean, online: boolean, told: boolean): "away" | "back" | undefined`, trong `packages/client/src/net/away.ts`, có test:
  - `online && hidden && !told` → `"away"`;
  - `online && !hidden && told` → `"back"`;
  - còn lại → `undefined`.
- **`Game.watchConnection`:** handler `visibilitychange` hiện tại (gửi `Input STILL`) thay bằng: tính `awayIntent(document.hidden, this.watch.online, this.toldAway)`, gửi tin tương ứng, cập nhật `toldAway`, và giữ `this.lastSentInput = STILL` khi ẩn.
- **Trong `watch.onChange`:**
  - khi rời `online`: `toldAway = false` (server xoá vắng khi rớt);
  - khi về `online`: tính lại `awayIntent`, nên trang còn ẩn thì gửi `away` ngay.
- **Gửi ngay lúc ẩn, không chờ thêm N giây ở client.** Độ trễ chống né đòn đã ở server. Chờ thêm ở client chỉ để người chơi bị đánh không đỡ được lâu hơn. Gửi ngay cũng kịp trước khi iOS hay Android đóng băng trang.
- **Nhãn tên** (`game/stateSync.ts`, khoảng dòng 38-42): `offline` thì chữ là `player.away ? GAME_TEXT.awayName(name) : GAME_TEXT.offlineName(name)`. Theo dõi cả `away` lẫn `offline`. Chữ mới trong `ui/strings.ts`: `awayName: (name) => \`${name} (đang vắng)\``.

### Hồ sơ đã lưu

Không ảnh hưởng: `away`/`offline` không lưu, `Profile` không đổi. Client cũ còn trong cache chỉ không gửi `away`, tức như trước T24b. Schema thêm trường được client mới đọc qua reflection. Đảo ngược được, nên **không CHẶN**.

## Kế hoạch triển khai Phần A (T24b, coder)

1. **`packages/shared/src/messages.ts`:** thêm `Away: "away"`, `Back: "back"` vào `ClientMessage`, mỗi cái một JSDoc: "The page went to the background: shelter me after the drop delay; send nothing else until Back." / "The page is in front again."
2. **`packages/shared/src/schema.ts`:** `Player.away: t.boolean()`, kèm JSDoc "Sheltered because the page is hidden (T24b); offline is true too. Display only."
3. **`packages/server/src/rooms/GameRoom.ts`** (và kiểu `PlayerControl` ở nơi nó đang khai báo):
   - `away?: { timer: Delayed }`;
   - hai handler `away`/`back`;
   - `present()` bọc các handler cũ;
   - `protect()` tách từ `shelter()`;
   - `shelterAway()`;
   - xoá vắng trong `onDrop`, `onReconnect`, `removePlayer`.

   JSDoc tiếng Anh nói vì sao (T25 đã cấm né đòn, nên dùng cùng độ trễ và cùng kiểm "đúng lần đó"). Để phần tử thuộc phòng ở `GameRoom` như `shelter` hiện nay, không cần hệ thống mới.
4. **`packages/client/src/net/away.ts` + `away.test.ts`:** `awayIntent`, kèm 8 tổ hợp `(hidden, online, told)`.
5. **`packages/client/src/game/Game.ts`:** như mục Luật client, có trường `toldAway = false`.
6. **`packages/client/src/game/stateSync.ts`, `ui/strings.ts`:** nhãn "(đang vắng)".
7. **Tài liệu:**
   - **`docs/design/multiplayer.md`:**
     - dòng 232 thay bằng: "Trang bị ẩn (chuyển app, khoá màn hình): nhân vật dừng ngay, và trang báo server là đang vắng. Sau 1,5 giây như một lần rớt (đòn đang gồng vẫn trúng), nhân vật được bảo vệ như người đang chờ nối lại; bạn bè thấy 'Tên (đang vắng)'. Trong lúc vắng mọi thao tác bị bỏ qua. Hiện lại thì hết vắng ngay. Rớt mạng lúc đang vắng thì theo luật rớt; nối lại mà trang còn ẩn thì báo vắng lại (T24b).";
     - đoạn dòng 248 thêm: "Từ T24b điều này đúng cả với ẩn trang: tin vắng theo cùng độ trễ, và trong lúc vắng không làm được gì.";
     - dòng 3 thêm "ẩn trang từ T24b".
   - **`docs/architecture.md`:** dòng message/`GameRoom` thêm `away`/`back`, `present`, `protect`, `shelterAway`, `Player.away`; dòng `Game.ts` thêm `awayIntent` (`net/away.ts`).

## Test Phần A

**Tích hợp** (`GameRoom.test.ts`). Một `describe("away while the page is hidden (T24b)")` đặt **trong** `describe("reconnecting after a dropped connection")`, để dùng lại `steadyClock`, `untilClock`, `foeBeside`, `watchOffline`, `cutConnection`, `reconnected`:

| # | Test | Kiểm |
|---|---|---|
| W1 | away rồi đứng chờ: đòn đang gồng vẫn trúng, rồi được bảo vệ và lưu | `steadyClock`, `useStore(db)` có token, `foeBeside`, `windUp(...,"bite",900)`, gửi `Away`. Tới `away + shelterDelayMs - TICK_MS`: `offline` false. Máu giảm đúng một cú cắn. Sau mốc đó: `offline` true, `away` true, `wildAggro` của con đó không còn nhắm người chơi, `db.load(token)` có hồ sơ |
| W2 | away rồi back trước 1,5 s: không gì đổi | `watchOffline`: chưa bao giờ `offline`. Cú cắn trúng. `control.away` là `undefined` |
| W3 | trong lúc vắng mọi thao tác bị bỏ qua, back thì chạy lại | sau `Away` (cả lúc chờ và lúc đã bảo vệ): `Input {x:1}` thì `control.input` vẫn 0; `Attack` thì `lastAttackAt` không đổi; `Eat` thì `nextEatAt` không đổi. Sau `Back`: `Input` có tác dụng |
| W4 | lặp và lạc thì vô hại | `Back` khi không vắng thì không đổi gì. `Away` ×5 rồi qua mốc thì `offline` true đúng một lần (lưu một lần: spy `db.save` gọi 1). `Away`/`Back` xen kẽ 100 lần rồi `Back`, qua mốc thì chưa bao giờ `offline`. `client.send("away", 42)` và `{ evil: 1 }` như `Away` thường |
| W5 | rớt lúc đang vắng thì theo luật rớt; nối lại thì hết vắng | đang được bảo vệ vì vắng, `cutConnection` + `reconnected`. Sau đó `offline` false, `away` false, `control.away` `undefined` |

**Unit:** `net/away.test.ts`, 8 tổ hợp.

**E2E** (`tests/e2e/reconnect.spec.ts`). Test mới "connection: a page sent to the background is sheltered after the drop delay and back at once when shown again":
- dùng `join`, không cần công tắc mạng;
- `observer` theo dõi `players.get(sid).offline/away`;
- `recordSends` trên trang.

Giả ẩn trang:
```ts
const setHidden = (hidden: boolean) => page.evaluate((h) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
}, hidden);
```

Các bước:
- `setHidden(true)`. Rồi:
  - `sent` có `"away"`;
  - poll quan sát viên thấy `away` và `offline` true;
  - nhãn tên của mình trên trang có "(đang vắng)". Trang vẫn vẽ vì chỉ là giả ẩn.
- `setHidden(false)`. Rồi:
  - `sent` có `"back"`;
  - poll `offline` false;
  - nhãn về tên thường;
  - không có màn "Đang kết nối lại".

Thời điểm chính xác (không bảo vệ trước 1,5 s) đã kiểm ở W1/W2, e2e không đo giờ.

### Đột biến Phần A

| # | Đột biến | Phải hỏng |
|---|---|---|
| MA1 | `away` bảo vệ ngay (gọi `shelterAway` không qua hẹn giờ) | W1 (`offline` trước mốc, cú cắn không trúng), W2 |
| MA2 | `shelterAway` không kiểm `control.away !== away` và `back` không `clear()` | W2, và vế xen kẽ của W4 |
| MA3 | bỏ `present()` cho `Attack` và `Input` | W3 |
| MA4 | `away` khi đã vắng tạo hẹn giờ mới (bỏ kiểm lặp) | W4 (spy `db.save` > 1, hoặc lần bảo vệ thừa sau `Back`) |
| MA5 | `onReconnect` không xoá `away` | W5 |
| MA6 | `awayIntent` bỏ điều kiện `online` | unit |
| MA7 | `Game.ts` không gửi `back` khi hiện lại | e2e (poll `offline` false hết giờ) |
| MA8 | nhãn luôn dùng `offlineName` | e2e (không thấy "(đang vắng)") |

Lệnh:
- `npx vitest run packages/server/src/rooms/GameRoom.test.ts -t "page is hidden"`
- `npx vitest run packages/client/src/net/away.test.ts`
- `npx playwright test -g "sent to the background"`

## Kế hoạch Phần B (T24c, e2e đường truyền chết thật)

**Đối chiếu với thiết kế gốc.** Thiết kế T24 gợi ý công tắc `deadFreeze()` trong bản chép `openWithSwitch` của `reconnect.spec.ts`. Từ T16b, `openWithSwitch` nằm ở `helpers.ts`. Nó không dùng được cho đường chết thật:
- `routeWebSocket` + `connectToServer` để socket thật tới server do trình duyệt giữ, và trình duyệt tự trả pong cho ping của server. `freeze()` hay một bản không chuyển lệnh đóng đều làm server **không bao giờ** biết.
- `hangNext`/`flapNext` là chuyện của lần thử nối lại, không phải đường chết.

**Đường thật là `context.setOffline(true)`.** `architecture.md` dòng "Cắt mạng" ghi: socket đang mở để nguyên, server chỉ biết sau 6-9 s nhờ ping. Đó đúng là đường chết thật.

**B0. Đo thử trước khi viết test (tester hoặc coder, ghi vào `PROGRESS.md`).** Một spec tạm trong scratchpad:
- `join`, rồi `observer`;
- `setOffline(true)`, ghi thời điểm quan sát viên thấy `offline` true;
- mong 6-9 s (ping) cộng 1,5 s (bảo vệ), tức khoảng 7,5-11 s;
- dưới 2 s nghĩa là lệnh đóng vẫn tới server (giả định sai); không bao giờ nghĩa là pong vẫn đi.

Nếu B0 không cho kết quả khoảng 7,5-11 s thì **dừng Phần B**, ghi số đo, và agent chính đưa vào `QUESTIONS.md` hai phương án:
- công tắc trong `openWithSwitch` tự đóng phía server sau 7,5 s để giả ping hết hạn (không phải ping thật);
- hoặc bỏ (d).

**B1. Hai test mới trong `tests/e2e/reconnect.spec.ts`**, dùng `join` (không route) cộng `observer`, mỗi test `test.slow()`:

1. **"connection: a line that dies without a word: the server finds out by its ping, and the player comes back as themselves"**
   - `setOffline(true)`.
   - Trang hiện "Đang kết nối lại" do watchdog của client, trong khoảng `STALL_MS` + 2 s.
   - Quan sát viên thấy `offline` true, và không sớm hơn 5 s sau `setOffline`. Mốc 5 s chứng minh server biết nhờ ping, không nhờ lệnh đóng; lấy dưới đáy 6 s để không chập chờn.
   - `setOffline(false)`.
   - Trang hiện "Đã kết nối lại", `sessionId` như cũ, quan sát viên thấy `offline` false, `players.size` vẫn 2.
2. **"connection: when the line is back before the server noticed, the try waits for the old connection to end and the same player comes back"**
   - `setOffline(true)`, chờ tới khi trang hiện "Đang kết nối lại" (client đã đóng phía mình, server có thể chưa biết).
   - `setOffline(false)` **ngay**.
   - Mong cùng `sessionId` quay lại trong 30 s, `players.size` không bao giờ quá 2 trong suốt lúc đó (poll ghi giá trị lớn nhất).
   - Không chờ lâu ở lúc mất mạng: lần nối lại tới khi server còn giữ kết nối cũ, Colyseus giữ nó trong `_reconnectionAttempts` tới khi ping cắt kết nối cũ (`onDrop` → `allowReconnection` mở nó). `HUNG_TRY_MS` của client có thể cắt lần thử đó ở 8 s rồi thử lại; test chỉ kiểm kết quả.

`architecture.md`, dòng "Cắt mạng": sửa câu "Không dùng `context.setOffline`" thành "Không dùng `context.setOffline` để cắt mạng nhanh: …; nó là đường chết thật (server biết nhờ ping), dùng ở hai test T24c của `reconnect.spec.ts`."

### Đột biến Phần B

| # | Đột biến | Phải hỏng |
|---|---|---|
| MB1 | `STALL_MS` (`net/reconnect.ts`) thành 600_000 | test 1 ở "Đang kết nối lại" (client không tự biết) |
| MB2 | `onReconnect` không đặt `offline = false` | test 1 ở bước cuối |
| MB3 | `GameRoom` đặt `reconnectGraceMs` 3000 (tạm, ở hàm dựng) | test 2: chỗ hết trước khi lần thử được nhận, nên phiên mới hoặc "Không kết nối lại được" thay vì cùng `sessionId` |

Lệnh: `npx playwright test tests/e2e/reconnect.spec.ts -g "line" --workers=1`. Cộng `--repeat-each=3` cho hai test mới (thời gian phụ thuộc ping thật).

## Tiêu chí hoàn thành

**T24b:**
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` đều qua. E2E = 81 + 1 = **82**.
- [ ] `messages.ts` có `Away`, `Back`. `schema.ts` có `Player.away`. Server và client cùng commit.
- [ ] Mọi handler `onMessage` của `onCreate`, trừ `away`/`back`, đi qua `present()`.
- [ ] `shelter` và `shelterAway` dùng chung `protect` và `shelterDelayMs`. `shelterAway` kiểm `control.away === away`.
- [ ] `Profile`, `store.ts`, `sanitizeProfile` không đổi.
- [ ] W1-W5 và unit `away.test.ts` qua.
- [ ] `PROGRESS.md` có MA1-MA8, mỗi cái hỏng đúng chỗ.
- [ ] `multiplayer.md` và `architecture.md` có các câu ở bước 7.

**T24c:**
- [ ] B0 có số đo trong `PROGRESS.md`.
- [ ] Hai test mới qua cả `--repeat-each=3`. E2E = **84**.
- [ ] Chỉ đổi `tests/e2e/reconnect.spec.ts`, `docs/architecture.md`, các file làm việc.
- [ ] `PROGRESS.md` có MB1-MB3.

## Rủi ro, câu hỏi mở

- **Giả ẩn trang bằng `defineProperty`** không làm Chromium dừng `requestAnimationFrame`. E2E chỉ kiểm tin và state, không kiểm chuyện trang thật bị đóng băng. Android thật: trình duyệt có thể đóng băng trang sau vài phút ở nền. Tin `away` gửi ngay lúc ẩn nên đã tới server trước đó.
- **Một người vắng giữ chỗ trong phòng** tới khi socket chết hay họ quay lại, như trước T24b (khi đó họ còn bị đánh). Không đổi.
- **Phần B phụ thuộc B0.** Có đường dừng đã ghi; không CHẶN Phần A.
- **Không có câu hỏi CHẶN:**
  - đổi giao thức là thêm (2 tin, 1 trường hiển thị), không làm hỏng hồ sơ;
  - server và client đổi cùng nhiệm vụ;
  - đảo ngược được bằng một commit.

## Đề xuất cập nhật TASKS.md

- **T24b:** "Phần A của `PLAN.md` T24b: tin vắng khi ẩn trang".
- **Thêm ngay dưới:** "**T24c. E2E đường truyền chết thật** (Phần B của `PLAN.md` T24b; làm ngay sau T24b): đo B0, hai test `setOffline` trong `reconnect.spec.ts`."
