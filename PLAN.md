# PLAN: T93 Né đòn bằng cách rời chủ động hoặc mở tab thứ hai

Code đọc ở `ff539c1`. Nguồn:
- dòng T93 trong `TASKS.md`;
- `git show 4823b16:PLAN.md` (kế hoạch T25b, mục "Đề xuất cho TASKS.md");
- `git show 7ef8b01:REVIEW.md` (T25b, góp ý 4 và 5).

Thiết kế đã ghi vào `docs/design/multiplayer.md`:
- mục mới "Rời rồi vào lại: không né được đòn, không hồi máu (T93)";
- bảng "Rời chủ động và rớt mạng", mục "Mỗi thiết bị một nhân vật", mục T23, T42, T79;
- các gạch "Đã cân nhắc".

Một vòng coder: chỉ server và test, cộng một e2e. Không đổi client, schema, message, `Profile` hay close code. Không có mục "CHẶN:": không lưu gì mới xuống ổ đĩa, hồ sơ cũ không bị đụng.

## Mục tiêu

Người chơi không né được đòn đang gồng, cũng không hồi đầy máu bằng cách:
- đóng tab, tải lại, chuyển trang;
- mở tab thứ hai;
- chờ được bảo vệ rồi vào lại bằng token.

Người chơi bình thường (tải lại vì lỗi, lỡ mở tab thứ hai) không bị thiệt. Họ còn được lợi: vào lại đúng chỗ, đúng máu, thay vì bị đưa về giữa bản đồ như trước.

## Các đường né còn lại ở HEAD

Đã đọc `GameRoom.ts`:

| # | Đường | Code hiện nay | Kết quả |
|---|---|---|---|
| A | Rời chủ động (4000) lúc online | `onLeave` → `removePlayer` ngay | đòn đang gồng bị huỷ (`calmPalsTargeting`); vào lại thì giữa bản đồ, đầy máu |
| B | Tab thứ hai / vào lại bằng token khi phiên cũ online | `onJoin` → `endSession(older)` ngay (không có khoảng phơi nào để chờ) | như A |
| C | Vào lại bằng token sau một lần rớt đã được bảo vệ (hold quá 1,5 s), hoặc đang vắng đã được bảo vệ | `endSession` → `removePlayer`, không ghi điểm quay lại | đầy máu ở giữa bản đồ (né được bằng: rớt, chờ 1,5 s, tải lại) |
| D | Hết 20 s chờ, hay `debug:endGrace` | `onLeave` → `removePlayer`, không ghi điểm | như C, chờ lâu hơn |
| E | Sau hạn chờ của lần vào (khoảng 3 s), phiên cũ vẫn đang phơi | `endSession` | đòn bị huỷ (góp ý 4 của T25b) |

## Thiết kế (tóm tắt; đầy đủ ở `multiplayer.md`)

**L1. Đứng 1,5 s trước khi rời.** Mọi lần rời lúc đang online và chưa được bảo vệ (A, B), nhân vật đứng phơi `shelterDelayMs` (1,5 s) rồi mới bị xoá.
- Dùng lại đúng đường mất chỗ T25b: `losePlace` → `lostPlaces` + `exposures` → hẹn `letGo`.
- Với B, tab cũ được báo `CLOSE_REPLACED` ngay, rồi lần vào mới chờ khoảng phơi như T25b đã làm cho phiên rớt.

**L2. Nhớ chỗ khi rời.** Mọi lần xoá nhân vật khỏi một thế giới (trừ khi thế giới đóng) ghi một điểm quay lại: chỗ, máu, màu, `nextEatAt`, trong `resumeMs` (20 s). Lần vào kế tiếp của cùng token vào cùng thế giới lấy lại điểm đó (`takeResume` như T24). Việc này bịt C, D, và cả A, B sau khi đứng xong.

**L3. Chỉ chỗ mất vì mạng tự đưa người chơi về.** Chỉ chỗ mất vì mạng (T24) làm `canResume` (POST `/resume`) trả có. Điểm của L2 có cờ `lost: false`, chỉ dùng khi người chơi tự vào. Nhờ vậy client không đổi hành vi: không tự vào lại sau khi đã rời hay bị thay, và "hết 20 s chờ thì không tự vào lại" vẫn đúng.

**L4. Người lạ chờ ở phòng đủ người.** Lần vào khi phòng đã đủ `MAX_PLAYERS` nhân vật chờ mọi khoảng phơi của phòng xong (cùng hạn chờ). Vì L1 làm việc đứng 1,5 s thành chuyện thường gặp, đây là cách rẻ mà reviewer T25b đã đề xuất để không bao giờ có 6 nhân vật.

**Không đổi:**
- `DROP_SHELTER_DELAY_MS` (1500, dài hơn đòn dài nhất 1350 ms cộng 2 nhịp, lý do của T25);
- `RECONNECT_GRACE_MS`/`resumeMs` (20 000);
- hạn chờ `2 * shelterDelayMs + TICK_MS`.

Không có hằng số mới.

**Vì sao không lưu máu vào `Profile`:** xem `multiplayer.md`, "Đã cân nhắc". Tóm lại:
- chỗ chỉ có nghĩa trong một thế giới;
- máu thấp theo sang ngày hôm sau là phạt vô lý;
- đường "sang thế giới khác để đầy máu" chỉ là bỏ trận.

Tính toán: tự hồi máu từ h tới đầy mất 5 + (100 − h) / 4 s (tối đa 30 s). Đường rời mất ít nhất 1,5 + 20 + tải trang ≈ 23 s và còn mất chỗ. Đường rời chỉ nhanh hơn khi h < 26, nhiều nhất khoảng 6 s. Ngất cũng cho đầy máu ở trại mà không mất gì.

**Ca E giữ nguyên, có ghi chú:** phải đứng phơi khoảng 3 s mới đạt được, và điểm quay lại vẫn được ghi (L2).

## Kế hoạch triển khai

### 1. `packages/server/src/systems/resume.ts`
- `ResumePoint` thêm trường, kèm JSDoc: `lost: boolean`. True khi chỗ mất vì mạng giật lúc đang quay vào (T24): game tự vào lại (`/resume`). False khi rời theo cách khác (T93): chỉ lần người chơi tự vào mới dùng.
- `peekResume` chỉ trả true khi `point.lost && point.until > now`. Sửa JSDoc: "Whether the device has a lost place (T24) still in time…".
- `takeResume` không đổi: lấy cả hai loại.
- Sửa chú thích đầu file: thêm câu về T93.

### 2. `packages/server/src/systems/exposure.ts`
Thêm phương thức, kèm JSDoc:
```ts
/** Resolves when no session is exposed: at once if none is, else once every open one (and any opened meanwhile) has closed. */
async allSettled(): Promise<void> {
  for (let first = this.open_.keys().next(); !first.done; first = this.open_.keys().next()) await this.settled(first.value);
}
```

### 3. `packages/server/src/rooms/GameRoom.ts`

**`lostPlaces`:** kiểu thành `Map<string, { token: string | undefined; lost: boolean }>`. JSDoc mới: "Session id -> device token of a player who still stands in the world, exposed, after their session ended while they were online and unprotected, until `letGo` removes them `shelterDelayMs` later: a place lost to a bad moment (T24, T25b, `lost`), a goodbye or a newer join of the same device (T93)."

**`losePlace(sessionId, control, lost: boolean)`:**
- thêm `this.endAway(sessionId, control)` trước `stopIntents`. Nếu không, hẹn giờ của tin vắng có thể bảo vệ họ giữa lúc đứng phơi, và đòn bị huỷ.
- `this.lostPlaces.set(sessionId, { token: control.token, lost })`.
- thêm `this.saves.saveNow(sessionId)`: lưu ngay lúc rời, như trước T93, phòng server tắt trong 1,5 s đó. `removePlayer` lưu lần nữa.
- JSDoc nói cả ba trường hợp.
- Hai chỗ gọi hiện có (`onDrop` nhánh không phải `Deferred`, `onLeave` 4003) truyền `true`.

**`standDown(sessionId)`** (phương thức công khai mới):
```ts
/**
 * A newer join of this device is coming (T93). A player online and unprotected is not removed at once, which would
 * call off a blow under way: their tab is told now that it plays elsewhere, and they stand in the world, exposed,
 * shelterDelayMs (losePlace, not a lost place). A protected player (sheltered drop, away), one already standing, or a
 * drop in its first shelterDelayMs (its exposure is open already) is left to the join's usual path.
 */
standDown(sessionId: string) {
  const player = this.state.players.get(sessionId);
  const control = this.controls.get(sessionId);
  if (!player || !control || player.offline || this.lostPlaces.has(sessionId) || this.holds.has(sessionId)) return;
  this.losePlace(sessionId, control, false);
  this.clients.find((c) => c.sessionId === sessionId)?.leave(CLOSE_REPLACED);
}
```

**`onJoin`:** thay đoạn chờ hiện có (dòng 287-296) bằng:
```ts
// A session of this device still online stands down first (T93), so a blow under way lands on it.
const live = token ? liveSessions.get(token) : undefined;
if (live) live.room.standDown(live.sessionId);
// An older session of this device still standing in a world (less than shelterDelayMs) is waited for: a blow under
// way lands first, and its spot is the one after it. So is anyone standing here when the world is full (T93): never
// six characters.
const exposed = token ? liveSessions.get(token) : undefined;
const waits: Promise<void>[] = [];
if (exposed) waits.push(exposed.room.exposures.settled(exposed.sessionId));
if (this.state.players.size >= MAX_PLAYERS) waits.push(this.exposures.allSettled());
if (waits.length > 0) {
  // (keep the two comment lines on the cap as they are)
  const cap = new Promise<void>((resolve) => this.clock.setTimeout(resolve, 2 * this.shelterDelayMs + TICK_MS));
  await Promise.race([Promise.all(waits), cap]);
}
```
- Phần còn lại giữ nguyên: `disposed`, đọc lại `older` rồi `endSession`, `takeResume`.
- Sửa JSDoc của `onJoin` theo T93.

**`onDrop`:** dòng đầu sau khi lấy `sessionId`:
```ts
if (this.lostPlaces.has(sessionId)) return; // standing down (T93): its tab was told to go; onLeave follows and ignores it too
```
Colyseus 0.18 gọi `onDrop` cho mọi mã đóng khác 4000 (`Room.mjs:1446`), kể cả `CLOSE_REPLACED` do chính server gửi. Thiếu dòng này thì `standDown` sẽ mở một lần giữ chỗ 20 s.

**`onLeave`:** sau nhánh 4003 hiện có, trước `try { removePlayer }`:
```ts
// A goodbye (a closed tab, a reload, a page going elsewhere) while online and unprotected: the player stands in the
// world shelterDelayMs before going, so leaving is no way to dodge a blow under way (T93). Protected ones go at once.
const player = this.state.players.get(sessionId);
const control = this.controls.get(sessionId);
if (code === CloseCode.CONSENTED && player && control && !player.offline && !this.holds.has(sessionId)) {
  return this.losePlace(sessionId, control, false);
}
```

**`letGo`:**
- không xoá `lostPlaces` trước `removePlayer`, vì `removePlayer` cần đọc cờ `lost`. `finally` vẫn xoá.
- bỏ đoạn `noteResume` (chuyển vào `removePlayer`).
- JSDoc: "…removes them (removePlayer notes where they stand, T24, T93)".

**`removePlayer`:** ngay đầu hàm, trước `saveNow`:
```ts
const player = this.state.players.get(sessionId);
const control = this.controls.get(sessionId);
// Wherever they go, the spot, health and eat cooldown they leave with are kept resumeMs for this device's next join of
// this world (T93): leaving and joining again heals nothing and moves nowhere. Only a lost place (T24) may be come
// back to on its own (/resume). Not when the world is closing.
if (player && control?.token && !this.disposed) {
  const now = this.clock.currentTime;
  noteResume(this.resumes, control.token, {
    x: player.x, y: player.y, hp: player.hp, color: player.color, nextEatAt: control.nextEatAt,
    lost: this.lostPlaces.get(sessionId)?.lost ?? false, until: now + this.resumeMs,
  }, now);
}
```
- `token` hiện đọc ở dòng đầu thì lấy từ `control`.
- Sửa JSDoc của `removePlayer`.

**`canResume`:** vòng lặp thành `for (const lost of this.lostPlaces.values()) if (lost.lost && lost.token === token) return true;`. Phần `peekResume` đã lọc `lost` (bước 1).

**`onDispose`:** không đổi. `disposed = true` đặt trước, nên không ghi điểm quay lại.

### 4. `docs/architecture.md`
Các dòng 62-63 (T25b, T24) thêm một gạch T93:
> T93: rời chủ động (4000) lúc online và chưa được bảo vệ cũng đi qua `losePlace(…, lost=false)` (đứng `shelterDelayMs`, lưu ngay); lần vào cùng token gọi `standDown` trên phiên cũ đang online (báo `CLOSE_REPLACED` ngay, rồi đứng như trên), `onDrop` bỏ qua phiên đang đứng; `removePlayer` ghi điểm quay lại cho mọi lần xoá (trừ khi phòng đóng), cờ `lost` của `ResumePoint` quyết định `/resume` (chỉ chỗ mất vì mạng); phòng đủ người thì lần vào chờ `exposures.allSettled()` (cùng hạn chờ).

Thêm `allSettled` vào chỗ mô tả `exposure.ts`, nếu có.

## Test

### Unit
- **`resume.test.ts`** thêm:
  - `it("a point left by a goodbye can be taken but is not a lost place (peekResume says no)")`;
  - sửa các `noteResume` có sẵn thêm `lost: true`. Câu kiểm không đổi.
- **`exposure.test.ts`** thêm:
  - `it("allSettled resolves at once when nothing is open")`;
  - `it("allSettled waits for every open session, and for one opened while waiting")`.

### Tích hợp (`GameRoom.test.ts`)
Đặt trong `describe` của phần kết nối lại, tiêu đề phụ T93. Dùng lại `steadyClock`, `untilClock`, `bossOf`, `collect`, `holdsOf`, `resumesOf`, `crowd` và mẫu dậm của test B5 (dòng 3902): trùm `provoke` rồi `windUp(boss, …, "stomp", BOSS.stompWindupMs)`, người xem thu `Damage`.

- **N1** `a goodbye mid-stomp does not call off the stomp: the player stands shelterDelayMs, then a join of the same device takes the spot and the health after it`:
  - `client.leave()` lúc trùm đang gồng;
  - `players.has(sid)` vẫn true ngay sau; không có hold (`allowReconnection` không được gọi);
  - người xem nhận `Damage` của trùm vào `sid`;
  - hết `shelterDelayMs` thì `sid` biến mất;
  - `resumesOf(room).get(token)` có `lost === false`, hp bằng máu sau đòn;
  - `room.canResume(token)` là false;
  - vào lại cùng token: đúng `x, y`, hp sau đòn, `nextEatAt` cũ.
  - **Trên HEAD hỏng** (bị xoá ngay, không có `Damage`): ghi vào PROGRESS.md.
- **N2** `a second tab mid-stomp: the first tab is told at once, the stomp lands on the old session, and the new one takes its spot and health`:
  - phiên cũ online, trùm đang gồng;
  - `connectTo(room, { token })`. Mã `onLeave` của client cũ là `CLOSE_REPLACED`, tới trước khi lần vào xong;
  - lần vào xong lúc ≥ `t + DROP_SHELTER_DELAY_MS − 50`;
  - có `Damage` vào phiên cũ;
  - `holdsOf(room).size === 0`;
  - suốt quá trình không bao giờ có 2 người chơi mang token đó. Đếm bằng một `setInterval` 10 ms đọc `players.size` (phòng chỉ có người xem và người này), tối đa 2;
  - người mới đứng đúng chỗ cũ, máu sau đòn.
  - **Trên HEAD hỏng.**
- **N3** (thay đoạn cuối của test B5, dòng 3902): sau khi chờ khoảng bảo vệ, người mới có `hp` bằng máu của phiên cũ lúc bị xoá (không phải `PLAYER_MAX_HP`) và đứng đúng chỗ cũ (ca C).
- **N4** `a protected player who says goodbye goes at once, and leaves the spot and health behind`:
  - `goAway` rồi chờ `player.away` (đã được bảo vệ);
  - `client.leave()` → bị xoá ở nhịp kế (không đứng);
  - vào lại: chỗ và máu cũ.
- **N5** `a goodbye during an away's first delay stands its own shelterDelayMs, unprotected`:
  - gửi `away`, ngay sau đó `leave()`;
  - suốt khoảng đứng `player.offline` vẫn false (hẹn giờ của tin vắng đã bị huỷ), và đòn đang gồng trúng.
- **N6** (thay test dòng 3161 "a player who leaves on purpose is gone at once…"), tiêu đề mới `a goodbye in a full world: no held place, the seat is free at once, and a newcomer waits until the leaver is gone (never six)`:
  - phòng đủ người, một người `leave()`;
  - không hold;
  - `connectTo` của người mới xong sau khi người rời biến mất;
  - `players.size` không bao giờ > `MAX_PLAYERS` (đếm như N2).
- **N7** `a spot left by a goodbye is only for this world and lasts resumeMs`:
  - `resumeMs = 300`, `leave()`, chờ xoá;
  - vào thế giới khác cùng token: giữa bản đồ, đầy máu;
  - trong thế giới cũ sau hạn: như vậy.

**Test có sẵn đổi theo luật mới.** Đây là đổi luật được thiết kế ở trên, không phải nới test. Coder ghi từng cái vào PROGRESS.md: câu kiểm cũ, câu kiểm mới, luật nào.

| Test (dòng ở `ff539c1`) | Câu kiểm cũ | Mới |
|---|---|---|
| 3161 "a player who leaves on purpose is gone at once" | xoá ngay, người mới vào thì 5 | thành N6 |
| 3225 "eating: a new session of the same device starts without a wait (and at full health…)" | phiên mới đầy máu, ăn được ngay | phiên mới máu 40, hồi chiêu Ăn còn đúng hạn cũ (L2); ăn được sau hạn đó. Đổi tiêu đề theo. |
| 3355 A1, đoạn "Another session of the device (a second tab) is a fresh start" | đầy máu, giữa bản đồ, `resumes` rỗng | tab thứ hai lấy đúng chỗ, máu của phiên A1 vừa bị thay (L1, L2) |
| 3402 "a drop whose grace runs out … leaves nothing to take back" | `canResume` false, vào lại đầy máu giữa bản đồ; "A goodbye leaves nothing either" | `canResume` vẫn false (L3), nhưng vào lại lấy chỗ và máu lúc hết chờ; goodbye cũng để lại điểm `lost: false`. Đổi tiêu đề. |
| 3460 G2 | `canResume` false, vào lại đầy máu | `canResume` false, `lostPlaces.size` 0 (giữ), vào lại lấy chỗ và máu (L2) |
| 3902 B5 | `fresh.hp ≈ PLAYER_MAX_HP`, y giữa bản đồ | N3 |
| 4166 "the test hook that ends the wait…" | `canResume` false | giữ nguyên. Thêm: `resumesOf(room).get(token)?.lost === false` |

**Test chỉ lệch thời gian** (nhân vật nay đứng thêm 1,5 s sau `leave()`): thêm `room.shelterDelayMs = 0; // the goodbye's stand (T93) is not under test here` ngay trước `leave()`. Không đổi câu kiểm nào. Đã thấy: dòng 244, 1839/1861, 4547, 4570, 4606, 4716, 4741.
- 4606 mock `removePlayer` ném: với `shelterDelayMs = 0`, lỗi tới qua `letGo`, vẫn một `console.error`. Coder kiểm lại.
- 2175, 2304 (đọc hồ sơ ngay sau `leave()`) phải qua **không sửa**, nhờ `saveNow` trong `losePlace`.

**Quy tắc cho coder:** chạy cả bộ test; mỗi test hỏng phải thuộc một trong hai nhóm trên. Hỏng khác là lỗi của code: sửa code, không sửa câu kiểm.

### E2E (`tests/e2e/rejoin.spec.ts`)
Một test mới: `rejoin: reloading the page mid-play comes back to the same spot, not the middle of the map (T93)`.
1. `enterLobby`, `waitForWorld`.
2. `sendFrom(page, "debug:teleport", { x: WORLD_WIDTH / 2 + 600, y: WORLD_HEIGHT / 2 + 300 })`, dùng số cứng trong spec kèm chú thích, vì spec không import shared. Chọn một chỗ đất liền gần giữa bản đồ; coder kiểm chỗ đó đi được. Chờ `state.players.get(me).x` đổi.
3. Ghi `x, y`, rồi `page.reload()`, `#join-btn:enabled`, Enter, `waitForWorld`.
4. Mong đợi `x, y` của người chơi mới bằng chỗ đã ghi (sai số 1 px).
5. Mong đợi `friend` (observer SDK) không bao giờ thấy 2 nhân vật tên đó: `expect.poll` có ghi `most`, như `reconnect.spec.ts:321`.
6. **Trên HEAD hỏng** ở bước 4 (y = giữa bản đồ).

### E2E có sẵn cần chạy lại
`npm run test:e2e` cả bộ: tab thứ hai (`multiplayer.spec.ts` khoảng dòng 2395, "Twin"), tải lại (`rejoin.spec.ts`, `multiplayer.spec.ts` 125, 577, 846, 1765, 1866), đóng tab. Lần vào chậm thêm tối đa 1,5 s, các `expect.poll` 5 s vẫn đủ. Nếu test nào kiểm "vào lại ở giữa bản đồ" sau khi tải lại thì đó là luật cũ: ghi vào PROGRESS.md và đổi theo L2, như bảng trên.

### Đột biến (tester chạy từng cái, rồi hoàn lại)

| Mã | Đột biến | Phải hỏng |
|---|---|---|
| M1 | `onLeave`: bỏ nhánh `CONSENTED` → `losePlace` | N1, N5 |
| M2 | `onJoin`: bỏ `standDown` | N2 |
| M3 | `standDown`: bỏ `client.leave(CLOSE_REPLACED)` | N2 (mã của tab cũ không tới trước khi lần vào xong) |
| M4 | `onDrop`: bỏ dòng `lostPlaces.has` | N2 (`holdsOf(room).size` không bằng 0, hoặc đòn bị huỷ) |
| M5 | `removePlayer`: bỏ `noteResume` | N1, N2, N3, N4, test 3402, e2e mới |
| M6 | `removePlayer`: `lost` luôn true | N1 (`canResume` true), test 4166 |
| M7 | `losePlace`: bỏ `endAway` | N5 |
| M8 | `onJoin`: bỏ chờ khi phòng đủ người | N6 (6 nhân vật) |
| M9 | `losePlace`: bỏ `saveNow` | test 2175, 2304 |
| M10 | `peekResume`: bỏ điều kiện `lost` | unit `resume.test.ts`, N1 |
| M11 | `allSettled`: chỉ chờ phiên đầu tiên | unit `exposure.test.ts` |

## Tiêu chí hoàn thành

- [ ] Rời chủ động và tab thứ hai lúc online: nhân vật đứng `shelterDelayMs`, đòn đang gồng trúng (N1, N2 hỏng trên HEAD, qua sau khi sửa; ghi vào PROGRESS.md).
- [ ] Mọi lần xoá (trừ khi phòng đóng) ghi điểm quay lại có cờ `lost`. Chỉ `lost` làm `/resume` trả có. Không đổi client.
- [ ] Không bao giờ có 2 bản cùng token (N2), không bao giờ quá `MAX_PLAYERS` nhân vật (N6).
- [ ] Unit, tích hợp, e2e mới có mặt. Test cũ đổi đúng theo bảng, có ghi trong PROGRESS.md. Test chỉ lệch thời gian chỉ thêm `shelterDelayMs = 0`.
- [ ] M1-M11 bị bắt như bảng.
- [ ] `architecture.md` cập nhật. `multiplayer.md` đã sửa (game-designer).
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch.

## Rủi ro, câu hỏi mở

- **Số test cũ phải đổi có thể nhiều hơn bảng.** Đó là các test ghi luật T3/T23 "vào lại = đầy máu, giữa bản đồ" hoặc "rời = xoá ngay". Quy tắc phân loại ở mục Test là cách kiểm soát. Nếu coder thấy hơn khoảng 15 test phải đổi luật, dừng và báo, để tách nhiệm vụ (xem đề xuất dưới).
- **Colyseus 0.18 gọi `onDrop` cho `CLOSE_REPLACED` do server gửi.** M4 và N2 canh điều này; nếu Colyseus đổi thì N2 báo.
- **Đứng 1,5 s khi đóng tab lúc chơi một mình**, rồi thế giới trống tính 60 s từ lúc xoá (không phải lúc đóng). Thêm 1,5 s, vô hại.
- **Máu không tự hồi trong 20 s vắng.** Tải lại mất vài giây hồi máu; như lúc được bảo vệ. Chấp nhận, đã ghi trong `multiplayer.md`.
- Không có mục "CHẶN:".

## Đề xuất tách (chỉ dùng nếu một vòng coder không đủ)

- **T93** (vòng này): bước 1-4, unit, tích hợp N1-N7, đổi test cũ.
- **T93b**: e2e tải lại giữ chỗ, chạy lại cả bộ e2e và sửa các test e2e ghi luật cũ.
