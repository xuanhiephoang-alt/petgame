# PLAN: T20 Dọn nhỏ sau T2 và T4 (chia T20 + T20b)

Code đọc ở `bcb98ea` ("Mark T99 done and start T20"), sau commit T99 `f686a38`. Nguồn:
- dòng T20 trong `TASKS.md`, gồm mọi mục "Chuyển từ T44", "Sau T4/T37/T8/T18/T16/T16b/T99";
- `REVIEW.md` của commit T44 (`80139fb`).

Lịch sử git là bản nông (64 commit). `REVIEW.md` của T37 (`54fe64c`), T8, T4, T2 không đọc được ở máy này (xem mục A2).

## Mục tiêu

- **Người chơi dùng bàn phím** không mất chỗ đang đứng trong bảng 🐾 Thú khi danh sách vẽ lại. Danh sách vẽ lại mỗi lần XP, cấp hay việc của một con đổi, tức liên tục trong lúc đánh nhau. Thả con cuối cùng xong, focus cũng không rơi về `body`.
- **Thú đã cấp 30 (tối đa):**
  - không còn hiện "+N XP" mà chẳng được gì;
  - không ăn mất bánh mà không lên được gì.
- **Test bắt được lỗi thật:**
  - thiếu lưu sau khi thả thú;
  - `CaptureResultMessage.alpha` khi thú đầu đàn thoát (trước đây phụ thuộc may rủi);
  - bộ canh tải sảnh chưa chạy mà test đã thao tác.
- **Dọn test và tài liệu:**
  - helper e2e chép lại, selector cũ, chờ thừa;
  - `test.slow()` không có lý do;
  - biến môi trường bị `delete` thay vì trả lại;
  - các câu sai trong `docs/architecture.md`.

## Đối chiếu từng mục của T20 với code hiện tại

| # | Mục (nguồn) | Trạng thái ở `bcb98ea` | Làm ở |
|---|---|---|---|
| 1 | Bỏ `test.slow()` ngoài kế hoạch trong `lobby: a script that cannot load or breaks while starting…` (T44) | Còn, `multiplayer.spec.ts:1711` | A1 |
| 2 | Siết `lobby: nothing is sent…` và `lobby: on a slow network…` (trước `fastForward` đầu) bằng `#load-invite` (T44) | Chưa có (dòng 1478-1483 và 1882-1885) | A1 |
| 3 | `#load-invite` dùng `LOBBY_SCRIPT` chung (T16) | **Đã xong** (T16): cả hai test dùng `LOBBY_SCRIPT` từ `helpers.ts` | bỏ |
| 4 | Gộp `party()`, `send()` vào `partyOf`, `sendFrom` (T2) | Còn: `multiplayer.spec.ts:1084-1095`, dùng 16 chỗ trong test thả thú | A1 |
| 5 | Đoạn ghi tin gửi đi thay bằng `recordSends` (T2) | **Đã xong** (T99) | bỏ |
| 6 | Test bắt thiếu `scheduleSave` trong `release()` (T2) | Chưa có. Test "a released pal stays gone after rejoining" rời phòng, `onLeave` → `removePlayer` → `saveNow`, nên không phát hiện | A3 |
| 7 | Test `debug:givePal` trả lại `PETGAME_DEBUG` cũ thay vì `delete` (T2) | Còn: `GameRoom.test.ts:2834/2844`; cùng kiểu ở 4012/4028, 4240/4254; tự lưu, trả tay ở 3583-3598 | A3 |
| 8 | Giữ focus sau khi thả con cuối và khi danh sách thú vẽ lại (T2) | Chưa có: `render()` gọi `list.replaceChildren()`, `releaseToggle.hidden = true` khi hết thú | **B1-B2, B5** |
| 9 | Dòng "Helper" của `architecture.md` (T2, T16/T16b) | T16b đã viết lại, nhưng còn liệt kê `labelOverlaps`, `toastLayout`, `spawnWeakPal`, `spawnFullPal`, `throwingAt`, `fingers` như export của `helpers.ts`, trong khi chúng nằm trong `multiplayer.spec.ts` | A7 |
| 10 | `debug:givePal` cho cấp tới 50, kẹp về `MAX_LEVEL` 30 (T4) | Còn: `systems/debug.ts:101` `Math.min(50, …)` | A4 |
| 11 | `followerOf(player)` thay 4 chỗ `player.pals.find(…activePalId)` (T4) | Còn: `debug.ts:111`, `leaders.ts:94`, `combat.ts:140`, `wild.ts:94` | A4 |
| 12 | JSDoc riêng cho `XP_CURVE_POWER` (T4) | Còn: một JSDoc chung đặt trên `XP_CURVE` (`progression.ts:13-18`) | A5 |
| 13 | Không hiện "+XP" khi thú đã cấp 30 (T4) | Còn. Chữ "+N XP" chỉ có ở hai câu server: thưởng trùm (`leaders.ts:97`) và cho ăn (`NOTICES.fed`). Client không vẽ "+XP" nào | **B3-B4** |
| 14 | `architecture.md`: "trong tầm vũ khí (tay không 48 px)", nửa câu về 95 px/s (T37) | Còn: dòng 149 ghi "trong 48 px" và "trong 100 px" không có lý do | A7 |
| 15 | Hai sửa nhỏ trong `multiplayer.spec.ts` mà reviewer T37 ghi | Không đọc được `REVIEW.md` của `54fe64c` | A2 (có điều kiện) |
| 16 | Bỏ `waitForTimeout(2500)` thừa trong e2e ★ (T8) | Còn: `multiplayer.spec.ts:840`. Cùng câu sai "saves are batched every 2 s" ở 123 và 574 | A1 |
| 17 | Một lần ném trượt chắc chắn để kiểm `CaptureResultMessage.alpha` khi thú đầu đàn thoát (T8) | Còn: `GameRoom.test.ts` "is harder to catch than its kind" (khoảng dòng 1657) ném không khoá `Math.random`, nên lúc bắt được lúc trượt | A3 |
| 18 | `.party-panel:has(.party-release-toggle)` → `.pals-panel` (T18) | Còn ở **ba** chỗ (task ghi hai): 1108, 1343, 3101 | A1 |
| 19 | `sendFrom`/`recordSends` ở `helpers.ts` (T16/T16b) | **Đã xong** | bỏ |
| 20 | Dòng trống giữa U8 và U10, kèm chú thích U10 (T99) | Còn: `holdQueue.test.ts:141-143` không có dòng trống | A6 |
| 21 | Sửa câu "một khung khớp mới trong lúc đang giữ kéo dài…" (T99) | Còn: `architecture.md:152`. JSDoc `openWithSwitch` cũng có câu này ("a match while a hold runs…") | A6, A7 |
| 22 | `checkHold` chặn `after === ""` (T99) | Còn. `message.includes("")` khớp mọi tin, nên `""` khớp tin đầu tiên bất kỳ | A6 |
| 23 | Lần đo thời gian e2e sau lưu JSON từng test để so với T16b (T99) | Chưa | A8 (tester) |

## Phạm vi

**Chia làm hai vòng coder, cùng PLAN này**, giống T10/T10b:
- **T20 (Phần A).** Test, tài liệu, và server nhỏ không đổi gì người chơi thấy: kẹp cấp ở hook debug, `followerOf`, JSDoc. Mục 1, 2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 17, 18, 20-23.
- **T20b (Phần B).** Hành vi người chơi thấy, ở client và server, kèm tài liệu thiết kế: mục 8 (focus) và 13 (cấp 30).

Làm Phần A, commit, rồi mới làm Phần B.

**KHÔNG làm:**
- Không gộp hai bản ghi tin trong một `evaluate` ở `multiplayer.spec.ts:206-222` (test ăn quả mọng) và `1047-1056` (test ngắm). Chúng cần ghi **đồng bộ trong cùng một tác vụ**, hoặc ghi **cả nội dung tin** (`[type, message]`). `recordSends` chỉ ghi loại tin, và cần một vòng `evaluate` riêng.
- Không gộp `companions` (dòng 99, 1093), `me()` hay `marks()` cục bộ. Mỗi cái đọc khác nhau và chỉ dùng trong test của nó.
- Không đưa `partyOf` sang `helpers.ts`. Chỉ `multiplayer.spec.ts` dùng, nên theo luật "helper một spec dùng thì ở lại spec đó".
- Không đổi `SAVE_DELAY_MS`, không thêm hook debug mới, không đổi giao thức (`schema.ts`, `messages.ts`), không đổi `Profile`.
- Không đổi luật XP: `addXp` vẫn bỏ XP thừa ở cấp 30.
- Không đổi chỗ "+XP" của client, vì không có chỗ nào.
- Không thêm hay bớt test e2e: vẫn **78 test trong 8 file**. Chỉ siết test có sẵn.

## Thiết kế

### Focus trong bảng 🐾 Thú khi danh sách vẽ lại (T20b)

**Vấn đề hiện tại.** `PartyPanel.render()` (`packages/client/src/ui/party.ts`) xoá và dựng lại mọi thẻ mỗi lần `update()` thấy khoá đổi. Khoá gồm id, cấp, XP, việc của từng con, nên trong lúc đánh nhau mỗi đòn trúng đều vẽ lại. Có ba trường hợp mất focus:
1. **Nút trên thẻ bị xoá.** Người chơi Tab tới "Đi theo" rồi Enter. Bản vá đổi việc của con đó, thẻ vẽ lại, nút có focus bị xoá, focus rơi về `body`. Tab kế tiếp bắt đầu lại từ đầu trang, và phím thế giới chạy lại vì focus không còn trong bảng.
2. **Thả con cuối (cả hai chế độ).** `closeConfirm` trả focus về "🕊️ Thả bớt". Bản vá tới, túi rỗng, `releaseToggle.hidden = true`, nên focus nằm trên một nút ẩn, trình duyệt đưa về `body`.
3. **Con đang có focus biến mất**, do thả từ thiết bị khác hoặc gửi tin `release`. Thẻ của nó mất, focus về `body`.

**Luật mới.** Áp dụng mỗi lần bảng vẽ lại, chỉ khi focus đang ở trong bảng ngay trước lúc vẽ. Không bao giờ kéo focus từ ngoài vào: chuột ở thế giới hay ô khác thì để nguyên.

| Trước khi vẽ, focus ở | Sau khi vẽ, focus về |
|---|---|
| "🕊️ Thả bớt" | chính nó nếu còn hiện; nếu bị ẩn (hết thú) thì nút ✕ của bảng |
| ✕ | ✕ (không đổi) |
| một nút trên thẻ của con P (hành động H) | 1) nút H trên thẻ P nếu còn và không bị khoá; 2) không thì nút đầu tiên không bị khoá trên thẻ P; 3) P không còn (hoặc thẻ của P không có nút nào dùng được) thì nút đầu tiên dùng được của thẻ ở **cùng vị trí** trong danh sách, xét tới cuối danh sách rồi lùi về đầu; 4) không thẻ nào có nút dùng được thì "🕊️ Thả bớt" nếu còn hiện, không thì ✕ |
| chỗ khác trong bảng (không có nút nào khác có focus được) | không làm gì |

Lý do từng lựa chọn:
- **Cùng con, cùng việc trước tiên.** Đây là thứ người chơi vừa nhắm. XP đổi thì nút vẫn còn, nên focus đứng yên, không ai thấy gì.
- **Cùng con, nút đầu tiên khi hành động của nút cũ biến mất.** Bấm "Đi theo" thì nút đó thành "Cho về". Ở lại thẻ của con vừa ra lệnh là tự nhiên nhất, và Enter lần nữa làm ngược lại.
- **Thẻ cùng vị trí khi con biến mất.** Giống danh sách thư hay tệp: xoá một mục thì focus sang mục kế, mục cuối thì lùi về mục trước.
- **✕ khi hết thú.** Bảng vẫn mở với dòng "Chưa có thú". ✕ là nút duy nhất còn lại, Enter đóng bảng. Focus vẫn ở trong bảng nên phím thế giới vẫn tạm dừng, như trước lúc thả.
- **Không kéo focus vào bảng.** Theo `docs/design/hud.md`: mở bảng bằng phím không đưa focus vào bảng, bấm chuột không làm dừng phím.

**Tương tác với `KeyGate` (`ui/keyboard.ts`).**
- `focus()` bằng code bắn `focusin`, và `Keyboard` ghi `keyFocused` theo thao tác gần nhất.
- Thao tác gần nhất là phím (Enter trên "Đi theo"): nút mới được coi là focus do bàn phím, phím thế giới vẫn dừng như trước khi vẽ lại.
- Thao tác gần nhất là chuột hay chạm: không dừng, như trước.

Không cần đổi `keyboard.ts`.

**Cách làm: hàm thuần có test cộng nối dây DOM.**
- Hàm thuần `focusAfterDraw(was, cards, toggleShown)` export từ `ui/party.ts`. Unit test chạy trong Node, không cần DOM (giống `worldKeysPaused`).
- Phần DOM:
  - `focusSpot()` đọc chỗ focus **trước** khi vẽ;
  - `putFocus()` đặt lại **sau** khi vẽ;
  - mỗi nút trên thẻ có `data-action`.

**Kiểm:**
- unit F1-F10 (bảng dưới);
- e2e ở hai test party có sẵn: phím thật Tab/Enter, gửi `release` từ ngoài, thả con cuối, và một ca chứng minh không kéo focus vào;
- đột biến MB1-MB4.

### Thú cấp 30 (`MAX_LEVEL`) (T20b)

- **Thưởng trùm.** Phần ` · <Loài> +250 XP` chỉ hiện khi thú đi theo **dưới** `MAX_LEVEL`. Thú cấp 30 thì câu dừng sau phần thưởng, giống người không có thú. `grantXp` vẫn gọi được (không làm gì vì `addXp` bỏ XP).
- **Cho ăn.**
  - Client không vẽ nút "Cho ăn 🥧" trên thẻ của thú cấp ≥ `MAX_LEVEL`.
  - Server (`Party.feed`) từ chối, không trừ bánh, báo `NOTICES.palMaxLevel`. Server vẫn phải kiểm, vì client cũ hoặc script vẫn có thể gửi `feed`.
  - Kiểm cấp **trước** kiểm hết bánh: thú cấp 30 không ăn được dù có bánh hay không, nên báo đúng lý do.
  - Câu mới (shared `notices.ts`, mục `// systems/party.ts`): `palMaxLevel: (name: string, level: number): NoticeMessage => ({ kind: "refused", text: \`${name} đã đạt cấp tối đa (${level}), không cần ăn thêm\` })`. Hiển thị: "Emberpup đã đạt cấp tối đa (30), không cần ăn thêm", loại `refused` như "Hết 🥧 Bánh quả mọng".
  - Lý do không để ăn mà chỉ bỏ "+XP": bánh tốn 8 quả mọng, ăn mà không được gì là phí đồ của người chơi.
- Bắt hay hạ thú hoang không có chữ XP, nên không cần đổi.

## Kế hoạch triển khai

### Phần A (T20): coder

**A1. `tests/e2e/multiplayer.spec.ts`**

1. **Test `lobby: nothing is sent before the lobby script is ready…` (1462).** Ngay sau `page.goto(...)` (1478), trước dòng `toBeDisabled` đầu tiên, thêm:
   ```ts
   // The load watchdog has run (it shows the invite line; its card is still hidden): the presses below meet the page a player sees.
   await expect(page.locator("#load-invite")).not.toHaveAttribute("hidden", /.*/);
   ```
2. **Test `lobby: on a slow network…` (1866).** Sau `toHaveText("Đang tải...")` (1883), **trước** `fastForward(LOBBY_SLOW_MS - 1000)`, thêm cùng dòng `expect` với chú thích: `// The watchdog has run and set its 15 s timer under the paused clock: only then may the clock move.` Lý do: nếu bộ canh tải chạy sau `fastForward` đầu, hẹn 15 s bắt đầu muộn 14 s. Khi đó bước "ẩn ở 14 s" qua mà không chứng minh gì, và bước "hiện ở 15 s" hỏng ngẫu nhiên.
3. **Test `lobby: a script that cannot load…` (1710).** Xoá `test.slow();` (1711) và dòng trống sau nó.
   - Test chỉ vào thế giới một lần (Phần 2), trong hạn 180 s như `movement is synced…` (59) và `5 players…` (29), vốn không có `test.slow()`.
   - Tester ghi thời gian chạy của test này từ JSON ở A8.
   - Nếu trên 90 s (nửa hạn), đặt lại `test.slow()` kèm chú thích ghi số đo, và ghi vào `PROGRESS.md`.
4. **Test `party: let a pal go…` (1078).**
   - Xoá `const party = () => …` (1084-1092) và `const send = …` (1094-1095).
   - Mọi `party()` → `partyOf(page)` (12 chỗ: 1100, 1135, 1172, 1211, 1214, 1224, 1235, 1246, 1250, 1252…).
   - Mọi `send(` → `sendFrom(page, ` (1098, 1099, 1251).
   - Giữ `companions` và vòng 30 `givePal` trong một `evaluate` (1231-1234).
   - `partyOf` khai báo ở 1260 bằng `const` sau test. Gọi lúc test chạy nên không vướng TDZ, giống các test khác đang dùng.
5. **`.party-panel:has(.party-release-toggle)` → `.pals-panel`** ở 1108, 1343, 3101. Xoá chú thích "// the crafting and wardrobe panels share the class" ở 1108 và 1343, vì `.pals-panel` chỉ bảng Thú có (`party.ts:83`).
6. **Bỏ ba `await page.waitForTimeout(2500); // saves are batched every 2 s`** (123, 574, 840).
   - Câu chú thích sai: tải lại trang là rời phòng, và `onLeave` → `removePlayer` lưu ngay (`saveNow`, `GameRoom.ts` khoảng 518).
   - Tin rời trong `pagehide` có mất thì lần vào lại cùng thiết bị cũng kết thúc phiên cũ, cũng qua `removePlayer` (test tích hợp "one device, one player…").
   - Thay bằng một dòng chú thích ngay trên `page.reload()`: `// Leaving (the reload) saves at once (removePlayer): no need to wait out the 2 s batch.`
   - T8 chỉ ghi dòng 840. Hai dòng kia cùng lý do, cùng câu sai, nên làm luôn.

**A2. Hai sửa nhỏ của reviewer T37 (có điều kiện)**

- **Bước của agent chính, trước khi gọi coder:**
  - lấy thêm lịch sử (`git fetch --deepen=300 origin claude/clever-galileo-23g43e`, hoặc `--unshallow`);
  - đọc `git show 54fe64c:REVIEW.md`;
  - chép hai mục về `multiplayer.spec.ts` cho coder.
- **Đọc được:** coder làm đúng hai mục đó.
- **Không đọc được** (lệnh không được phép, hoặc không có mạng):
  - coder chỉ làm phần chắc chắn khớp với mục tài liệu của T37: chú thích `multiplayer.spec.ts:604` "within reach (48 px)" → "within its weapon's reach (48 px bare-handed)", và chú thích 661 "within reach" → "within its weapon's reach";
  - ghi vào `PROGRESS.md` rằng hai mục gốc chưa xác định được;
  - agent chính thêm một dòng ngắn vào `TASKS.md` (ưu tiên thấp) để đọc lại `REVIEW.md` của `54fe64c` khi có lịch sử đầy đủ. **Không CHẶN.**

**A3. `packages/server/src/rooms/GameRoom.test.ts`**

1. **Test mới**, trong `describe("releasing pals and a full party")`, ngay sau "a released pal stays gone after rejoining" (khoảng 2765). Kèm chú thích: test cũ rời phòng nên `onLeave` lưu, không bắt được thiếu `scheduleSave`; test này ở lại.
   ```ts
   // Waits SAVE_DELAY_MS (2 s) for real: the batched save, not the one made on leaving. About 2.3 s in all.
   it("a release is saved within the batch delay while the player stays in the world", { timeout: 10_000 }, async () => {
     const db = new SqliteStore(":memory:");
     useStore(db);
     const token = "release-save-token-0123456789";
     const { room, client, player } = await setup(token);
     room.state.pals.clear(); // no wild pal to fight or catch: only the release asks for a save
     const [a, b] = addPals(player, 2);
     const inner = room as any;
     inner.saves.saveNow(client.sessionId); // the saved profile has both
     expect(db.load(token)!.pals.map((p) => p.id)).toEqual([a.id, b.id]);
     expect(inner.controls.get(client.sessionId).saveScheduled).toBeFalsy(); // guard: no other save is on its way
     client.send(ClientMessage.Release, { palId: a.id });
     await vi.waitFor(() => expect(player.pals.map((p) => p.id)).toEqual([b.id]));
     await vi.waitFor(() => expect(db.load(token)!.pals.map((p) => p.id)).toEqual([b.id]), { timeout: 5000, interval: 100 });
     expect(room.state.players.has(client.sessionId)).toBe(true); // still in the world: no leave saved it
     expect(room.clients).toHaveLength(1);
   });
   ```
   - Không cần sửa `Saves` hay thêm cửa thử nghiệm.
   - Dùng `saves.saveNow` (đã có cửa `// Test access` cho `saveNow` ở `GameRoom.ts:630`, hoặc `(room as any).saves.saveNow` theo luật "test mới gọi `(room as any).<hệ thống>.<phương thức>`").
   - Dùng `(room as any).saves`, **không** thêm cửa mới.
2. **Trả lại `PETGAME_DEBUG`.** Bốn test đặt tay `process.env.PETGAME_DEBUG`:
   - **Ba test đặt `"1"` rồi `delete`:**
     - "the test hook that gives a pal says why when the party is full" (2833);
     - "the test hook that ends the wait lets a dropped player go at once" (4011);
     - "the test hook shortens the hold of the sender's world…" (4239).
   - **Một test tự lưu rồi trả tay:** đoạn "The test hook that ends the wait, before the delay is up" (3583-3598).

   Đổi cả bốn sang `vi.stubEnv("PETGAME_DEBUG", "1")` và `vi.unstubAllEnvs()` trong `finally`, như mọi test khác của file (319, 2849…). `unstubAllEnvs` trả lại đúng giá trị có trước, kể cả khi chưa đặt. Sau bước này `grep -n "process.env.PETGAME_DEBUG" GameRoom.test.ts` không còn dòng nào.
3. **Kẹp cấp ở hook `debug:givePal`.** Test mới, đặt cạnh "the test hook that gives a pal makes a caught pack leader…" (2848): "the test hook that gives a pal keeps its level within 1..MAX_LEVEL".
   - `vi.stubEnv` / `unstubAllEnvs` như trên;
   - gửi lần lượt `{ species: "leafkit", level: 50 }`, `{ level: 0 }`, `{ level: "x" }`, `{ level: 7.9 }` (đều `leafkit`), mỗi lần `ticks(room, 3)`;
   - mong `player.pals.map((p) => p.level)` = `[MAX_LEVEL, 1, 1, 7]`;
   - thêm `MAX_LEVEL` vào import từ `@petgame/shared`.
4. **Ném trượt chắc chắn vào thú đầu đàn.** Sửa test "is harder to catch than its kind" (khoảng 1657): khoá `Math.random` để trượt chắc chắn.
   ```ts
   vi.spyOn(Math, "random").mockReturnValue(0.999); // always above the chance: it breaks out
   client.send(ClientMessage.Throw, { palId: id });
   const result: CaptureResultMessage = await client.waitForMessage(ServerMessage.CaptureResult, 2000);
   vi.restoreAllMocks();
   expect(result.chance).toBeCloseTo(expected, 6);
   expect(result.chance).toBeLessThan(0.999); // guard: the roll above can only miss
   expect(result.success).toBe(false);
   expect(result.alpha).toBe(true); // the escape is named "… đầu đàn" too
   expect(room.state.pals.get(id)?.alpha).toBe(true); // still wild, still a leader
   expect(player.pals).toHaveLength(0);
   ```
   - Đổi tên thành "is harder to catch than its kind, and a ball it breaks out of still says it is a leader".
   - Tính `expected` trước lúc ném, như hiện nay.
   - Đường bắt được đã có `result.alpha` ở test "caught, it stays a pack leader…" (1807).

**A4. Server**

1. **`systems/debug.ts:101`:** `Math.min(50, …)` → `Math.min(MAX_LEVEL, …)`, import `MAX_LEVEL` từ `@petgame/shared`. Chú thích của hook (nếu có) ghi "1..MAX_LEVEL".
2. **`followerOf`.** Trong `systems/party.ts`, export hàm tự do (không phải phương thức: thuần, test được không cần phòng):
   ```ts
   /** The pal of the player's party that follows them (activePalId), if any; undefined for "" or an id no longer in the party. */
   export function followerOf(player: Pick<Player, "pals" | "activePalId">): OwnedPal | undefined {
     return player.activePalId ? player.pals.find((p) => p.id === player.activePalId) : undefined;
   }
   ```
   - Import thêm `Player` từ shared, dạng `type Player` nếu chỉ dùng làm kiểu.
   - Thay 4 chỗ:
     - `debug.ts:111` → `const follower = player && followerOf(player);`
     - `leaders.ts:94`, `combat.ts:140`, `wild.ts:94` → `const follower = followerOf(player);`
   - Import bằng `import { followerOf } from "./party.ts";`.
   - `party.ts` chỉ import kiểu từ `GameRoom.ts`, nên không có vòng import lúc chạy.
   - Không đổi `hudBridge.ts:118` (client, đọc từ biến khác).
3. **Test mới `packages/server/src/systems/party.test.ts`** (cạnh `exposure.test.ts`). Một `describe("followerOf")`, dựng `new Player()` và `OwnedPal` của shared:
   - `activePalId` `""` → `undefined`;
   - id trỏ con **giữa** danh sách → đúng con đó (không phải con đầu);
   - id không còn trong túi → `undefined`.

**A5. `packages/shared/src/progression.ts`**

Tách JSDoc. Trên `XP_CURVE`:
```ts
/** XP from level L to L+1 = XP_CURVE × L^XP_CURVE_POWER, rounded (xpToNext): 13 at level 1, 191 at 6, 681 at 14. */
```
Trên `XP_CURVE_POWER`:
```ts
/** How fast the XP per level grows (see XP_CURVE): 1.5 keeps the first levels quick (level 2 within the first fight) and level 20+ a long-term goal. */
```
Thêm `/** The highest level a pal reaches; XP over it is dropped (addXp). */` cho `MAX_LEVEL`. Không đổi số nào.

**A6. `tests/e2e/holdQueue.ts`, `holdQueue.test.ts`, `helpers.ts`**

1. **`checkHold`:** thêm `if (after === "") throw new Error("holdState: after must not be empty (it would match the first message, whatever it is)");` và sửa JSDoc của hàm cho khớp.
2. **`holdQueue.test.ts`:**
   - thêm dòng trống giữa test U8 ("the invariant: whenever no hold runs…") và U10 ("…up to 1 ms before…");
   - ngay trên U10 thêm chú thích: `// Guards against a return to a clock comparison (Date.now() against a deadline): fake timers that fire early stand in for real ones; this is not a test of real timers.`;
   - trong test `checkHold` thêm `expect(() => checkHold(1, "")).toThrow();`.
3. **`helpers.ts`, JSDoc `openWithSwitch`:** câu "The request is used once, on the first match; a match while a hold runs on that socket makes it last until the later end." → "The request is used once, on the first match. Only a new request (holdState again) can lengthen a hold: if its match comes while a hold runs on that socket, the hold lasts until the later end." Và "or text inside a message" → "or non-empty text inside a message".

**A7. `docs/architecture.md`**

1. **Dòng "Helper" (149).** Bỏ khỏi danh sách export các helper chỉ `multiplayer.spec.ts` có: `labelOverlaps`, `toastLayout`, `spawnWeakPal`, `spawnFullPal`, `throwingAt`, `fingers`. Thêm một câu: "Helper cục bộ của `multiplayer.spec.ts` (chỉ spec này dùng, không nằm trong `helpers.ts`): `partyOf` (đội hình của người chơi trên trang: id, loài, con đi theo), `stateBackAfterReconnect`, `labelOverlaps`, `toastLayout`, `spawnWeakPal`, `spawnFullPal`, `throwingAt`, `fingers`." Giữ nguyên phần mô tả từng hàm, chỉ dời chỗ. Câu `stateBackAfterReconnect` đang có thì gộp vào câu mới.
2. **Cùng dòng, đoạn "Thú hoang trong e2e":**
   - "server đánh con gần nhất trong 48 px" → "server đánh con gần nhất trong tầm vũ khí (tay không 48 px)";
   - "thì chỉ bấm khi không thú hoang nào trong 100 px (test `gameplay:`)" → "thì chỉ bấm khi không thú hoang nào trong 100 px (test `gameplay:`; thú lang thang đi tối đa 95 px/s, nên không con nào kịp bước vào tầm trước khi phím tới)".
3. **Dòng "Cắt mạng" (152):** "một khung khớp mới trong lúc đang giữ kéo dài tới hạn muộn hơn" → "yêu cầu chỉ dùng một lần; chỉ khi test gọi `holdState` lần nữa và tin khớp tới lúc đang giữ thì lần giữ kéo dài tới hạn muộn hơn"; và "`after` không được là mã khung state (ném lỗi)" → "`after` không được là mã khung state hay chữ rỗng (ném lỗi)".
4. **Mục `server/systems`** (nếu có câu liệt kê `party.ts`): thêm "`followerOf` (con đi theo của người chơi, có test `party.test.ts`)". Không có chỗ hợp thì bỏ qua.

**A8. Tester: đo thời gian e2e, lưu JSON từng test**

Lần chạy e2e đầy đủ của vòng này (không chạy thêm lần riêng):
```
PLAYWRIGHT_JSON_OUTPUT_FILE=<scratchpad>/e2e-T20.json npx playwright test --reporter=list,json
```
Rồi rút gọn:
```
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]));const o=[];const w=(s)=>{(s.suites||[]).forEach(w);(s.specs||[]).forEach((sp)=>sp.tests.forEach((t)=>t.results.forEach((x)=>o.push({s:Math.round(x.duration/100)/10,st:x.status,t:sp.file+" › "+sp.title}))))};r.suites.forEach(w);o.sort((a,b)=>b.s-a.s);console.log(JSON.stringify({total:Math.round(r.stats.duration/1000),tests:o}))' <scratchpad>/e2e-T20.json
```
- Dán kết quả (một khối JSON, mỗi test một mục) vào `PROGRESS.md`, mục "Thời gian e2e T20".
- Ghi tổng so với T16b (511-531 s) và T99 (585 s).
- T16b không có JSON từng test, nên lần này làm mốc cho lần sau. `PROGRESS.md` vào commit T20, nên mốc nằm trong lịch sử.
- Không commit file JSON gốc.

### Phần B (T20b): coder, sau khi T20 đã commit

**B1. `packages/client/src/ui/party.ts`**

1. **Kiểu và hàm thuần**, export ở đầu file, sau `skillValue`:
   ```ts
   /** What a card's button does; written on the button as data-action. */
   export type PartyAction = "summon" | "work" | "rest" | "feed" | "release";
   /** Where the focus was in the panel before it was drawn again. `index` is the card's place in the list. */
   export type PartyFocus = { kind: "card"; palId: string; action: PartyAction; index: number } | { kind: "toggle" } | { kind: "close" };
   /** A card as drawn: its pal and the actions of its buttons that can take the focus (not disabled), in order. */
   export interface DrawnCard { palId: string; actions: readonly PartyAction[] }
   export type FocusTarget = { kind: "card"; palId: string; action: PartyAction } | { kind: "toggle" } | { kind: "close" };
   /**
    * Where the focus goes after the party panel is drawn again (docs/design/hud.md, "Bảng Thú vẽ lại"): the same button
    * of the same pal; else that pal's first usable button; else the first usable button of the card now at its place
    * (then the ones after it, then before); else "Thả bớt" if shown; else the close button.
    */
   export function focusAfterDraw(was: PartyFocus, cards: readonly DrawnCard[], toggleShown: boolean): FocusTarget
   ```
   Thứ tự xét:
   - `was.kind === "close"` → close.
   - `was.kind === "toggle"` → `toggleShown ? toggle : close`.
   - `was.kind === "card"`:
     1. tìm thẻ `palId`: có `actions.includes(action)` → nút đó; có `actions.length > 0` → `actions[0]`;
     2. `start = Math.min(was.index, cards.length - 1)`; xét `start, start+1, …, cuối`, rồi `start-1, …, 0`; thẻ đầu tiên có `actions.length > 0` (trừ thẻ `palId` đã xét) → `actions[0]` của nó;
     3. `toggleShown ? toggle : close`.
   - Không cấp phát gì đáng kể: chỉ chạy khi vẽ lại, không chạy mỗi khung.
2. **`data-action`.** Đổi `add` trong `card()` thành `add(action: PartyAction, label, onClick, disabled = false)`:
   - giữ **đúng** class cũ: `party-action` cộng `work`/`rest`/`feed`/`release`; `summon` không thêm class, như hiện nay class rỗng;
   - đặt `b.dataset.action = action`.
   - Năm lời gọi đổi theo.
   - Nút "Cho ăn": `if (canFeed && entry.level < MAX_LEVEL) add("feed", …)`, import `MAX_LEVEL` từ shared.
3. **Trường `private closeButton: HTMLButtonElement`.** Gán nút ✕ đang tạo ở dòng 94.
4. **Tách `render()`.**
   - Đổi tên thân hiện tại thành `private draw()`, không đổi gì bên trong.
   - `render()` mới:
     ```ts
     private render() {
       const was = this.focusSpot(); // before the list and the toggle change
       this.draw();
       this.putFocus(was);
     }
     ```
   - `focusSpot(): PartyFocus | null`:
     - `document.activeElement` không nằm trong `this.panel` → `null`;
     - là `releaseToggle` → toggle; là `closeButton` → close;
     - là nút có `dataset.action` trong một `.party-card` → `{ kind: "card", palId: card.dataset.palId, action, index }`, với `index` là vị trí của thẻ trong `this.list.querySelectorAll(".party-card")`;
     - còn lại → `null`.
   - `putFocus(was)`:
     - `!was || !this.open` → thôi;
     - dựng `DrawnCard[]` từ các `.party-card` của `this.list`, lấy các `.party-action` không `disabled`, đọc `dataset.action`;
     - gọi `focusAfterDraw(was, cards, !this.releaseToggle.hidden)`;
     - đổi đích ra phần tử: thẻ thì tìm trong `this.list` nút có `data-action` đúng trên thẻ có `data-pal-id` đúng (so `dataset`, không ghép chuỗi selector);
     - `if (el && document.activeElement !== el) el.focus()`.
5. **JSDoc của `closeConfirm`.** Thêm ý: khi bản vá tiếp theo ẩn "Thả bớt" (hết thú), `render` chuyển focus sang ✕.

**B2. `packages/client/src/ui/party.test.ts` (mới)**

`describe("focusAfterDraw")`, ở `toggleShown = true` trừ khi ghi khác:

| Ca | `was` | `cards` | Mong |
|---|---|---|---|
| F1 | toggle | 2 thẻ | toggle |
| F2 | toggle, `toggleShown = false` | [] | close |
| F3 | close | 2 thẻ | close |
| F4 | card A/"summon"/0 | A: [summon], B: [summon] | A/summon (XP đổi, nút còn) |
| F5 | card A/"summon"/0 | A: [rest], B: [summon] | A/rest (cùng con, nút đầu) |
| F6 | card A/"rest"/0 | B: [summon], C: [rest] (A mất) | B/summon (thẻ ở cùng vị trí) |
| F7 | card C/"release"/2 | A: [release], B: [release] (C cuối mất) | B/release (lùi về trước) |
| F8 | card A/"rest"/0 | A: [] , B: [rest] | B/rest (thẻ của A không có nút dùng được) |
| F9 | card A/"release"/0 | [], `toggleShown = false` | close (hết thú) |
| F10 | card A/"work"/1 | A: [summon] (ở vị trí 0), B: [] | A/summon (tìm theo id trước, không theo vị trí) |

**B3. Server và shared**

1. **`packages/shared/src/notices.ts`, mục `// systems/party.ts`:** thêm `palMaxLevel` như phần Thiết kế, đặt sau `fed`.
2. **`systems/party.ts` `feed()`:** sau `if (!player || !owned) return;` thêm:
   ```ts
   // At MAX_LEVEL a snack gives nothing: refused before it is used (the panel offers no button for it).
   if (owned.level >= MAX_LEVEL) return this.room.notify(client, NOTICES.palMaxLevel(getSpecies(owned.speciesId).name, MAX_LEVEL));
   ```
   Kiểm cấp trước kiểm bánh.
3. **`systems/leaders.ts:97`:** `const xpText = follower && follower.level < MAX_LEVEL ? … : "";`. Giữ `grantXp` như cũ.

**B4. `packages/server/src/rooms/GameRoom.test.ts`**

1. **Trong `describe("progression")`**, cạnh "feeding a snack tells of the meal first…" (khoảng 300), thêm test "a pal at MAX_LEVEL is not fed: no snack is used and the notice says why":
   - `giveCompanion(room, client, player, "emberpup", MAX_LEVEL)`, `owned.xp = 0`, `player.snacks = 1`, `player.palAuto = false`;
   - gửi `Feed`, rồi `ticks(room, 3)`;
   - mong `player.snacks` = 1, `[owned.level, owned.xp]` = `[MAX_LEVEL, 0]`;
   - thông báo cuối là `NOTICES.palMaxLevel("Emberpup", MAX_LEVEL)` (so `text` và `kind`), không chứa "XP";
   - không có `LevelUp`.
2. **Trong `describe("boss")`**, sau "the pal of everyone who helped learns BOSS.xp…" (khoảng 1990), thêm test "a pal already at MAX_LEVEL is promised no XP in the boss reward":
   - dựng như test trên đó (`hat = "nonla"`, xoá thú khác, đứng cạnh trùm, `boss.hp = 5`), nhưng thú `emberpup` cấp `MAX_LEVEL`;
   - mong câu "Hạ được trùm…" không chứa "XP", không có `LevelUp`, và `[owned.level, owned.xp]` = `[MAX_LEVEL, 0]`.

**B5. `tests/e2e/multiplayer.spec.ts`**

1. **Test `party: the dialog hands the focus back…` (1333).** Sau đoạn cuối (Q mở lại bảng thường, 1396-1398), thêm đoạn có chú thích: `// The list drawn again keeps the keyboard where it was: the same pal's card, or the next card when that pal is gone, or ✕ once none is left.` Lúc này đội hình là Leafkit (đi theo) rồi Bubbloon (nghỉ), chưa có trại:
   ```ts
   const action = (palId: string, act: string) => page.locator(`.party-card[data-pal-id="${palId}"] .party-action[data-action="${act}"]`);
   const [, bubbloon] = (await partyOf(page)).ids; // leaf is ids[0]
   // Not in the panel: a redraw does not pull the focus in.
   await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
   await sendFrom(page, "summon", { palId: bubbloon });
   await expect(action(bubbloon, "rest")).toBeVisible(); // drawn again
   expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
   await sendFrom(page, "summon", { palId: leaf }); // back as it was: Leafkit follows, Bubbloon rests
   await expect(action(leaf, "rest")).toBeVisible();
   // By keys: from "Thả bớt", Tab past ✕ to the Leafkit's first usable button, "Cho về" ("Làm việc" is locked: no camp).
   await toggle.focus();
   await page.keyboard.press("Tab");
   await page.keyboard.press("Tab");
   await expect(action(leaf, "rest")).toBeFocused();
   await page.keyboard.press("Enter"); // sent back: its card is drawn again, "Đi theo" in place of "Cho về"
   await expect(action(leaf, "summon")).toBeFocused();
   // Its pal let go from elsewhere: the card now first (the Bubbloon's) takes the focus.
   await sendFrom(page, "release", { palId: leaf });
   await expect(action(bubbloon, "summon")).toBeFocused();
   // The last one goes too: the panel says it is empty and ✕ has the focus.
   await sendFrom(page, "release", { palId: bubbloon });
   await expect(page.locator(".party-empty")).toBeVisible();
   await expect(page.locator(".pals-panel .party-close")).toBeFocused();
   ```
   - `leaf` đã khai báo ở 1373.
   - Nếu thứ tự Tab thật khác (ví dụ có phần tử focus được chen giữa), dùng một `Tab` rồi kiểm `.pals-panel .party-close` có focus trước, để lỗi chỉ rõ chỗ. Không thay bằng `focus()` trực tiếp, vì cần phím thật.
2. **Test `party: let a pal go…` (1078).** Sau `await expect(toggle).toBeHidden();` (1226), thêm:
   ```ts
   await expect(page.locator(".pals-panel .party-close")).toBeFocused(); // "Thả bớt" had it and is gone: ✕ takes it, not the page
   ```
3. **Test `levels: a big XP gain…` (1439).** Sau đoạn cuối (bảng đang mở), thêm đoạn cho ăn ở cấp 30:
   - `sendFrom(page, "debug:give")` hai lần, `placeBase`, poll `hasBase`;
   - `craft { recipeId: "berry_snack" }`, poll `snacks >= 1`. Cách đọc như test cỡ chạm, 377-383: trại đặt ngay chỗ vào game được, test cỡ chạm đã làm vậy;
   - `debug:givePal { species: "leafkit", level: 30 }`, poll `partyOf` có 2 con;
   - với `[ember, leaf] = (await partyOf(page)).ids`: mong `.party-card[data-pal-id="${ember}"] .party-action.feed` có 1, và của `leaf` có 0.

**B6. Tài liệu**

1. **`docs/design/hud.md`**, mục "Bàn phím khi hộp thoại hoặc bảng giữ focus": thêm sau đoạn "Bảng đóng (bằng bất kỳ cách nào)…":
   > **Bảng Thú vẽ lại (T20b).** Danh sách thú vẽ lại mỗi khi XP, cấp hay việc của một con đổi (trong lúc đánh nhau là liên tục). Nếu focus đang ở trong bảng thì nó ở lại chỗ tương ứng:
   > - "🕊️ Thả bớt" vẫn ở "🕊️ Thả bớt"; hết thú thì nút này ẩn và focus sang ✕;
   > - nút trên thẻ một con: cùng nút của con đó, không còn thì nút đầu tiên dùng được của con đó (bấm "Đi theo" thì focus sang "Cho về");
   > - con đó không còn (thả, kể cả từ thiết bị khác) thì sang thẻ ở cùng vị trí (thẻ cuối thì lùi về thẻ trước); không còn thẻ nào thì "🕊️ Thả bớt" hoặc ✕.
   > Focus ở ngoài bảng thì không bị kéo vào. Focus do phím vẫn tính là do phím (phím thế giới vẫn dừng), focus sau cú bấm chuột vẫn không dừng phím. Luật ở hàm thuần `focusAfterDraw` (`ui/party.ts`, có test).
2. **`docs/design/pals.md`:**
   - bảng nguồn XP, dòng "Bánh quả mọng 🥧": thêm "; thú cấp 30 không ăn (không có nút, server từ chối mà không trừ bánh)";
   - mục cấp (dòng 133, "tối đa cấp 30"): thêm câu "Thú cấp 30 không nhận thêm kinh nghiệm: thưởng trùm không ghi '+XP' cho nó, cho ăn bị từ chối (T20b)."
3. **`docs/architecture.md`**, mục `ui/`: `party.ts (bảng thú; chế độ 🕊️ Thả bớt và hộp xác nhận)` → `party.ts (bảng thú; chế độ 🕊️ Thả bớt và hộp xác nhận; focus khi vẽ lại theo hàm thuần focusAfterDraw, có test party.test.ts; mỗi nút thẻ có data-action)`.

## Giao thức

- Không đổi `schema.ts`, `messages.ts`, `Profile`, `sanitizeProfile`.
- **Phần B** thêm một câu vào `NOTICES` (shared). Đây là dữ liệu của tin `Notice` có sẵn, không đổi giao thức. Client cũ nhận câu mới như mọi thông báo `refused`.
- `data-action` là thuộc tính DOM mới, chỉ client và e2e đọc.

## Test

**Phần A:**
- **Tích hợp** (`GameRoom.test.ts`):
  - mới: "a release is saved within the batch delay…", "the test hook that gives a pal keeps its level within 1..MAX_LEVEL";
  - siết: "is harder to catch than its kind…" (trượt chắc chắn);
  - 4 test đổi sang `vi.stubEnv`.
- **Unit:**
  - `systems/party.test.ts` mới (`followerOf`, 3 ca);
  - `holdQueue.test.ts` thêm ca `""`.
- **E2E**, không thêm test, chỉ siết:
  - 2 test sảnh (`#load-invite`);
  - test thả thú (`partyOf`/`sendFrom`);
  - 3 selector `.pals-panel`;
  - 3 test bỏ chờ 2,5 s;
  - 1 test bỏ `test.slow()`.

**Phần B:**
- **Unit:** `ui/party.test.ts` F1-F10.
- **Tích hợp:** 2 test mới (cho ăn ở cấp 30, thưởng trùm ở cấp 30).
- **E2E:** siết 3 test có sẵn (focus khi vẽ lại; ✕ sau con cuối; nút cho ăn ở cấp 30).

### Đột biến (tester chạy, ghi kết quả, rồi trả lại code)

**Phần A:**

| # | Đột biến | Lệnh | Phải |
|---|---|---|---|
| MA1 | Xoá `this.room.saves.scheduleSave(client.sessionId);` trong `Party.release` (`systems/party.ts:99`) | `npx vitest run packages/server/src/rooms/GameRoom.test.ts -t "releas"` | test mới **hỏng** (hết `waitFor` 5 s, hồ sơ vẫn 2 con); "a released pal stays gone after rejoining" vẫn **qua**: chứng minh test cũ không bắt được |
| MA2 | Như MA1 nhưng thay bằng `this.room.saves.scheduleSave(ownedId)` (sai id) | như trên | test mới hỏng |
| MA3 | `debug.ts:101` trả lại `Math.min(50, …)` | `… -t "within 1..MAX_LEVEL"` | hỏng (50 ≠ 30) |
| MA4 | `followerOf` trả `player.pals[0]` | `npx vitest run packages/server/src/systems/party.test.ts` | hỏng (ca con giữa, ca id cũ) |
| MA5 | `wild.ts` khoảng 117: `...(alpha ? { alpha } : {})` → `...(alpha && success ? { alpha } : {})` | `… GameRoom.test.ts -t "harder to catch"` | hỏng (`alpha` undefined khi trượt). Trước khi siết, test này chỉ hỏng khi lần ném tình cờ trượt |
| MA6 | Bỏ dòng chặn `""` trong `checkHold` | `npx vitest run tests/e2e/holdQueue.test.ts` | hỏng |
| MA7 | `packages/client/index.html` khoảng 528: `invite.hidden = !invited;` → `invite.hidden = true;` | `npx playwright test -g "nothing is sent before"` và `-g "on a slow network"` | cả hai **hỏng ở dòng `#load-invite` mới** (trước mọi kiểm cũ của chúng) |
| MA8 (tuỳ chọn) | Xoá `this.saves.saveNow(sessionId);` trong `removePlayer` (`GameRoom.ts` khoảng 518) | `npx playwright test -g "caught leader keeps its"` | hỏng sau khi tải lại (★ mất hoặc túi rỗng). Chứng minh bỏ chờ 2,5 s là dựa vào lưu khi rời, không dựa vào may |

- Đột biến e2e: `npm run test:e2e` tự build lại client, nên đột biến ở `index.html` có hiệu lực. Nhớ build lại sau khi trả code.
- Không đột biến cho các thay đổi cơ học. Kiểm bằng lệnh ở "Tiêu chí hoàn thành": `vi.stubEnv`, `.pals-panel`, gộp `partyOf`/`sendFrom`, JSDoc, tài liệu.

**Phần B:**

| # | Đột biến | Lệnh | Phải |
|---|---|---|---|
| MB1 | `render()` không gọi `this.putFocus(was)` | `npx playwright test -g "hands the focus back"` và `-g "let a pal go after confirming"` | hỏng ở `toBeFocused` của "Đi theo" mới, và của ✕ |
| MB2 | Trong `focusAfterDraw`, nhánh con đã mất trả `toggle` thay vì thẻ cùng vị trí | `npx vitest run packages/client/src/ui/party.test.ts` | F6, F7 hỏng; e2e "hands the focus back" hỏng ở Bubbloon |
| MB3 | Nhánh `toggle` trả `toggle` cả khi `toggleShown` là false | unit | F2 hỏng; e2e "let a pal go…" hỏng ở ✕ |
| MB4 | `putFocus` không thoát khi `was` là `null` mà focus thẻ đầu tiên (kéo focus vào) | `-g "hands the focus back"` | hỏng ở kiểm `document.activeElement === document.body` |
| MB5 | Bỏ dòng kiểm `MAX_LEVEL` trong `Party.feed` | `… GameRoom.test.ts -t "MAX_LEVEL is not fed"` | hỏng (bánh bị trừ, câu "+40 XP") |
| MB6 | Bỏ `follower.level < MAX_LEVEL` ở `leaders.ts` | `… -t "promised no XP"` | hỏng |
| MB7 | Bỏ `entry.level < MAX_LEVEL` ở nút "Cho ăn" | `npx playwright test -g "levels: a big XP gain"` | hỏng (thẻ Leafkit cấp 30 có nút cho ăn) |

## Tiêu chí hoàn thành

**Phần A (T20):**
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` đều qua. Có ghi "Kiểm thử vòng N: PASS" trong `PROGRESS.md`.
- [ ] `npx playwright test --list` vẫn báo **78 test trong 8 file**.
- [ ] `grep -n "process.env.PETGAME_DEBUG" packages/server/src/rooms/GameRoom.test.ts` không ra dòng nào.
- [ ] `grep -c "party-panel:has" tests/e2e/multiplayer.spec.ts` ra `0`.
- [ ] `grep -n "saves are batched every 2 s\|waitForTimeout(2500)" tests/e2e/multiplayer.spec.ts` không ra dòng nào.
- [ ] Trong test `party: let a pal go…` không còn `const party =` hay `const send =`. Các chỗ đọc và gửi dùng `partyOf(page)` / `sendFrom(page, …)`.
- [ ] Hai test sảnh có `#load-invite` … `not.toHaveAttribute("hidden"` đứng trước kiểm `#join-btn` đầu tiên (test 1), và trước `fastForward` đầu (test 2).
- [ ] Test `lobby: a script that cannot load…` không còn `test.slow()`, hoặc có lại kèm chú thích ghi số đo > 90 s.
- [ ] `grep -rn "activePalId)" packages/server/src/systems/{debug,leaders,combat,wild}.ts` không còn `pals.find`. `followerOf` có test.
- [ ] `debug.ts` dùng `MAX_LEVEL`, có test kẹp.
- [ ] `XP_CURVE_POWER` có JSDoc riêng.
- [ ] `checkHold(1, "")` ném lỗi, có test. `holdQueue.test.ts` có dòng trống và chú thích trên U10.
- [ ] `architecture.md`:
  - "Helper" tách rõ export của `helpers.ts` và helper cục bộ của `multiplayer.spec.ts`;
  - có "trong tầm vũ khí (tay không 48 px)" và câu 95 px/s;
  - câu `holdState` không còn nói một khung khớp tự kéo dài.
- [ ] `PROGRESS.md`:
  - kết quả MA1-MA7 (MA8 nếu chạy);
  - khối JSON thời gian từng test và tổng so với T16b/T99;
  - ghi A2 đã làm theo nhánh nào.
- [ ] Ngoài các file sau, không file nào khác đổi:
  - `systems/debug.ts`, `party.ts`, `leaders.ts`, `combat.ts`, `wild.ts`;
  - `systems/party.test.ts` (mới);
  - `shared/src/progression.ts`;
  - test và tài liệu đã liệt kê.

**Phần B (T20b):**
- [ ] Bốn lệnh kiểm như trên đều qua; e2e vẫn 78 test.
- [ ] `ui/party.test.ts` có F1-F10 và qua.
- [ ] Mỗi `.party-action` có `data-action`. Class cũ giữ nguyên: e2e cũ dùng `.party-action.release`, `.rest`, `.feed` vẫn qua.
- [ ] Bằng phím: Enter trên "Cho về" để focus ở "Đi theo" của cùng con. Thả con có focus từ ngoài thì focus sang thẻ kế. Hết thú thì focus ở ✕, không ở `body`. Focus ngoài bảng không bị kéo vào.
- [ ] Thú cấp 30:
  - không có nút "Cho ăn";
  - server từ chối `feed` mà không trừ bánh, báo "… đã đạt cấp tối đa (30), không cần ăn thêm";
  - thưởng trùm không ghi "+XP" cho nó.
- [ ] `hud.md`, `pals.md`, `architecture.md` có các câu ở B6.
- [ ] `PROGRESS.md` có kết quả MB1-MB7.
- [ ] Không đổi `keyboard.ts`, `schema.ts`, `messages.ts`, `store.ts`.

## Rủi ro, câu hỏi mở

- **Bỏ chờ 2,5 s trước khi tải lại.** Dựa vào lưu khi rời (`removePlayer`), và lưu khi vào lại cùng thiết bị nếu tin rời mất. MA8 chứng minh đúng chỗ dựa. Nếu một trong ba test bắt đầu chập chờn ở bước sau khi tải lại: ghi lại, đặt lại đúng test đó với chú thích đúng lý do (không phải "saves are batched"). Không nới các test khác.
- **Test lưu sau khi thả chờ thật khoảng 2 s.** `SAVE_DELAY_MS` không export, và đẩy đồng hồ phòng nhảy 2 s trong một tick sẽ cho `tickWild`/`tickClimate` một `dt` 2 s. Chờ thật giống test có sẵn ở dòng 4218.
- **Thứ tự Tab trong bảng Thú (B5).** Kế hoạch giả định "Thả bớt" → ✕ → nút đầu của thẻ đầu. Thẻ chỉ có `<span>`, `<small>`, `<p>` và nút. Sai thì sửa số lần Tab và ghi lý do, không thay bằng `focus()`.
- **Mục A2.** Phụ thuộc việc lấy được lịch sử. Không CHẶN; nhánh dự phòng đã ghi.
- **Không có câu hỏi CHẶN.**

## Đề xuất cập nhật TASKS.md (cho agent chính)

- **T20:** sửa mô tả thành "Phần A của `PLAN.md` T20". Khi xong, ghi các mục đã bỏ vì xong từ trước: 3, 5, 19.
- **Thêm ngay dưới T20:** "**T20b. Bảng Thú giữ focus khi vẽ lại; thú cấp 30 không hứa XP** (Phần B của `PLAN.md` T20; làm ngay sau T20, cùng PLAN): `focusAfterDraw` + `data-action` trong `ui/party.ts`, unit `party.test.ts`; server từ chối cho ăn ở `MAX_LEVEL` (`NOTICES.palMaxLevel`), thưởng trùm bỏ '+XP' cho thú cấp 30, client ẩn nút Cho ăn; e2e siết 3 test party/levels; `hud.md`, `pals.md`."
- **Nếu A2 rơi vào nhánh dự phòng:** thêm một dòng ưu tiên thấp: "Đọc `REVIEW.md` của commit T37 (`54fe64c`) khi có lịch sử đầy đủ; làm hai sửa nhỏ trong `multiplayer.spec.ts` nếu chưa trùng với T20."
