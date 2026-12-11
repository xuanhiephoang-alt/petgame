# PROGRESS

## T24b Vòng sửa 2: coder
- [x] Lỗi 1: `Game.ts` gọi `this.tellAway()` một lần ngay sau `this.watchConnection()` trong `init()` (kèm chú thích). `awayIntent(false, true, false)` trả `undefined`, nên trang đang hiện không gửi `back` lạc (đã có trong `away.test.ts`).
- [x] E2E mới trong `reconnect.spec.ts`: "a page that was already hidden when the game came up still tells the server it is away": `addInitScript` (qua tham số `before` của `join`) ghi đè `document.hidden`/`visibilityState` từ script đầu tiên; observer thấy `away` và `offline` true; cho trang hiện lại thì cả hai về `false`.
- [x] Đột biến MA9: bỏ dòng `this.tellAway();` mới: e2e mới HỎNG ở `expect.poll(() => away && offline).toBe(true)` (hết giờ); hoàn tác từ bản sao, `cmp` sạch.
- [x] Lỗi 2: `docs/architecture.md`, dòng `game/Game.ts`: "khi trang bị ẩn thì gửi `away` và server dừng nhân vật, hiện lại thì gửi `back`; `init` gọi `tellAway` một lần…".
- [x] Hai `{ timeout: 4000 }` trong "keeping an empty world open" (`GameRoom.test.ts`, các dòng `player.offline`) bỏ: chúng là sót của một lần thay hàng loạt của tôi ở vòng 1 (thay trong cả phần cuối file), không có lý do giữ. `git diff` của file giờ chỉ có phần thêm W1–W5. Các `{ timeout: 4000 }` trong W1–W5 giữ vì chờ thật 1,5 giây (độ trễ mặc định).
- [x] W4 rút ngắn: đặt `room.shelterDelayMs = 400` (luật kiểm không phụ thuộc độ dài): từ khoảng 7 giây còn 2,7 giây, bỏ `20000` ms timeout riêng. MA2 và MA4 vẫn làm W4 hỏng.
- Kiểm tra: typecheck ✓, `npm test` ✓ (878 test, 55 file), build ✓, `--list`: 83 test, e2e đầy đủ 83 passed, 9 phút 55 giây; `boss bar (phone upright)` không hỏng.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t24b-r2/`.

---

## T24b: coder (Phần A: tin "vắng mặt" khi ẩn trang; Phần B để T24c, chưa làm)
- [x] Giao thức: `ClientMessage.Away`/`Back` (`packages/shared/src/messages.ts`), `Player.away` (`schema.ts`, đặt `false` khi vào ở `onJoin`).
- [x] Server `packages/server/src/rooms/GameRoom.ts`: `PlayerControl.away?: { timer }`; `present()` bọc mọi `onMessage` của người chơi (trừ `away`/`back`; hook debug không bọc); `goAway` (dừng ngay, một hẹn giờ `shelterDelayMs`, bỏ qua lặp, không mở `exposures`), `shelterAway` (kiểm `control.away === away`), `comeBack`, `endAway`; `protect()` tách từ `shelter()` dùng chung; huỷ vắng trong `onDrop`, `onReconnect`, `removePlayer`.
- [x] Client: `net/away.ts` (`awayIntent`) + `away.test.ts`; `Game.ts`: `tellAway()` thay handler `visibilitychange` cũ, `toldAway` về `false` khi rời `online`, gửi lại `away` khi về `online` mà trang còn ẩn; `stateSync.ts` + `strings.ts`: nhãn "Tên (đang vắng)".
- [x] Test: W1–W5 trong `GameRoom.test.ts` (`describe` lồng trong "reconnecting after a dropped connection"); e2e mới trong `reconnect.spec.ts`; không đụng `multiplayer.spec.ts`.
- [x] Tài liệu: `multiplayer.md` (dòng đầu, luật trang ẩn, đoạn T25), `architecture.md` (`GameRoom.ts`, `Game.ts`).
- Chống gian lận: mọi `onMessage` trừ `away`/`back` qua `present()` (đã grep); `away` chỉ có hiệu lực bảo vệ sau `shelterDelayMs` (đòn đang gồng vẫn trúng, W1); từ `away` tới `back` mọi tin khác bị bỏ nên không thể vừa đánh vừa được bảo vệ (W3); lặp/xen kẽ không tạo thêm hẹn giờ hay lần lưu (W4).
- Lệch kế hoạch: (1) `Player.away` phải đặt `false` ở `onJoin`, nếu không client thấy `undefined`. (2) MA4 và MA5 ban đầu lọt: siết W4 (một `away` nữa khi đã được bảo vệ: không hẹn giờ mới, không lưu thêm) và W5 (cho một vắng "lạc" trong khoảng rớt, vì `onDrop` đã xoá vắng nên xoá ở `onReconnect` chỉ là lớp phòng thủ thứ hai; gọi `goAway` trực tiếp trong test).

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho GameRoom.ts, away.ts, Game.ts, stateSync.ts)
| # | Đột biến | Kết quả |
|---|---|---|
| MA1 | `away` bảo vệ ngay | HỎNG: W1, W2 |
| MA2 | `shelterAway` không kiểm `control.away !== away`, `back`/`endAway` không `clear()` | HỎNG: W2, W4 |
| MA3 | bỏ `present()` cho Attack và Input | HỎNG: W3 |
| MA4 | `away` lặp tạo hẹn giờ mới | HỎNG: W4 (sau khi siết) |
| MA5 | `onReconnect` không xoá `away` | HỎNG: W5 (sau khi siết) |
| MA6 | `awayIntent` bỏ điều kiện `online` | HỎNG: unit "says nothing without a connection" |
| MA7 | `Game.ts` không gửi `back` | HỎNG: e2e ở `expect.poll(sent).toContain("back")` |
| MA8 | nhãn luôn `offlineName` | HỎNG: e2e ở `toContainText("(đang vắng)")` |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (875 test, 55 file), build ✓, `--list`: 82 test.
- E2E đầy đủ: 82 passed, 9 phút 47 giây; `boss bar (phone upright)` không hỏng.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t24b-backup/`.

## Kiểm thử vòng 1 (T24b): PASS
- typecheck ✓   test ✓ (878, 55 file; 875 của coder + 3 mới W6–W8)   build ✓ (qua webServer e2e)   e2e ✓ (82 qua, 13.3 phút, `--trace retain-on-failure`, `boss bar (phone upright)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T24b.log`)   photo3d (không chạy)
- Lặp: `-g "sent to the background" --repeat-each=5 --workers=1` 5/5; `-g "connection:" --repeat-each=5 --workers=1` 60/60. Không chập chờn.
- Tiêu chí hoàn thành (Phần A): [x] away/back gửi khi trang ẩn/hiện  [x] chỉ được che sau 1,5 giây, trong lúc chờ mọi tin khác bị bỏ qua  [x] back huỷ hẹn giờ, mất kết nối/nối lại kết thúc kỳ vắng  [x] nhãn "(đang vắng)"  [x] Profile, multiplayer.spec.ts, .claude, CLAUDE.md, package-lock.json không đổi; schema khớp server và client
- Đột biến (đều hoàn tác từ bản sao, `cmp` sạch):
  - MA1 (che ngay, không hẹn giờ): bị bắt (W1, W2, W7, W8). MA2 (bỏ kiểm tra `away !==` đồng thời không clear timer): bắt (W2, W4). MA3 (bỏ `present()` ở Attack / Input): bắt (W3, W6, W7). MA4 (away lặp tạo timer mới): bắt (W4). MA5 (onReconnect không endAway): bắt (W5). MA6 (awayIntent bỏ điều kiện online): bắt (away.test.ts). MA7 (không gửi back): e2e fail tại reconnect.spec.ts:197. MA8 (nhãn luôn offlineName): e2e fail tại :194.
  - Riêng: bỏ `present()` ở Craft hoặc Throw: chỉ W6 (mới) bắt, W3 gốc không bắt. `comeBack` không đặt `offline=false`: bắt (W3, W4, W7).
  - Đột biến tương đương: bỏ riêng kiểm tra `shelterAway` hoặc riêng `clear()` của back: sống sót (hai lớp bảo vệ dư nhau, chỉ mất hiệu lực khi bỏ cả hai = MA2, bị bắt). Không phải lỗ hổng.
- Đường né đã thử bằng test tích hợp, không có đường nào được bảo vệ sớm hơn 1,5 s hay vừa được bảo vệ vừa hành động: away-back-away nhanh (20 lần + 100 lần của W4), back khi không vắng, away ngay sau khi vào, away rồi rớt rồi nối lại (kỳ vắng cũ bị xoá, away mới bắt đầu lại đủ độ trễ).
- W4/W5 do coder siết: có ý nghĩa (W4 kiểm `db.save` đúng một lần, W5 chứng minh onReconnect xoá kỳ vắng bằng `goAway` trong khoảng giữ chỗ; hơi white-box nhưng không dễ vỡ).
- Test đã thêm (GameRoom.test.ts, trong describe "away while the page is hidden (T24b)"): W6 (mọi loại tin tác động thế giới đều bị bỏ qua khi vắng, chạy lại sau back; có chốt đủ mọi `ClientMessage`), W7 (không thể vừa hành động vừa được che, không được che sớm hơn độ trễ sau away cuối), W8 (away ngay sau khi vào; rớt + nối lại xoá kỳ vắng). Lưu ý: `cutConnection` đặt `shelterDelayMs = 0`, W8 đặt lại 700 sau khi nối lại.
- Ghi chú: coder thêm `{ timeout: 4000 }` vào hai `vi.waitFor(... offline true)` trong "keeping an empty world open" (chỉ dài thời gian chờ, không yếu đi). Container báo 403 tới redirector.gvt1.com, vô hại.

## Kiểm thử vòng 2 (T24b): PASS
- typecheck ✓   test ✓ (878, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (83 qua, 13,2 phút, `--trace retain-on-failure`; `boss bar (phone upright)` qua; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T24b2.log`)   photo3d (không chạy)
- Lặp `--repeat-each=5 --workers=1`: hai e2e T24b ("sent to the background", "already hidden") 10/10; `connection:` 65/65 (13 test; 10,3 phút). Không chập chờn. (Một lần chạy đầu bị `timeout` cắt giữa chừng, để lại server mồ côi chiếm cổng 2567; đã tắt và chạy lại, không phải lỗi sản phẩm.)
- Đột biến (hoàn tác từ bản sao, `cmp` sạch): MA9 (bỏ `tellAway()` trong `init`): e2e "already hidden" hỏng tại reconnect.spec.ts:219; MA2 và MA4 trên W4 đã rút còn `shelterDelayMs = 400`: W4 vẫn hỏng cả hai. W4 chạy 5 lần liên tiếp đều qua.
- `back` lạc: ghi các khung client gửi (Playwright `framesent`) trong một lần vào phòng bình thường, trang hiện, chờ hơn 3 giây: chỉ có 4 khung 1 byte (ping/giữ kết nối), không có `away` hay `back`. `awayIntent(false, true, false)` cũng đã được test trong away.test.ts.
- W4 với 400 ms không yếu đi: mọi luật kiểm (back lạc, away lặp, không hẹn giờ thứ hai, lưu đúng một lần, 100 lần chớp) đều tính theo `shelterDelayMs` chứ không theo số cứng; các khoảng chờ vẫn dài hơn độ trễ (độ trễ + 4 tick); bỏ mỗi hai đột biến vẫn bắt được.
- Hai `{ timeout: 4000 }` ở "keeping an empty world open" đã bỏ (diff của file test giờ chỉ gồm test mới). Các `timeout: 4000` còn lại nằm trong test T24b mới.
- Ràng buộc: Profile/store.ts, multiplayer.spec.ts, .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống. Không thêm test mới ở vòng này.
