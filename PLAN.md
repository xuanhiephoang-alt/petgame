# PLAN: T92 Dọn nhỏ sau T25

Code đọc ở `bf185b6` ("Mark T90b done and start T92"). Nguồn:
- dòng T92 trong `TASKS.md`;
- `git show 29344e0:REVIEW.md` (T25), góp ý 2-5;
- `git show 7ef8b01:REVIEW.md` (T25b), góp ý 1-3 và mục `closeAll`;
- `git show 031f4d6:REVIEW.md` (T90b).

## Mục tiêu

Không có thay đổi người chơi thấy được. Nhiệm vụ này làm ba việc:
- chắc test khoá 1,5 s vẫn đúng khi trùm có chiêu bay sau này;
- dọn hai đường lỗi hiếm của server: phiên cũ không bị đuổi, và thú đi theo mồ côi;
- siết vài test và chú thích.

## Đối chiếu từng mục

| # | Mục | Hiện trạng ở `bf185b6` | Quyết định |
|---|---|---|---|
| 1 | `attackLandsWithinMs` tính chiêu của trùm từ tâm trùm (tầm + `BOSS.radius`) | Chưa làm (`combat.ts:89`). `wildSkill` xét tầm bằng `distance - BOSS.radius` (`skills.ts:343`), nên quãng bay thật dài hơn tầm 40 px. Kết quả hôm nay không đổi, vì `horn_charge` và `rock_spikes` không bay theo tốc độ. | **Làm** (bước 1) |
| 2 | `cutConnection(..., { realDelay: true })` đặt lại rõ `shelterDelayMs` | **Đã xong ở T25b.** `GameRoom.test.ts:2972` đặt cả hai chiều: `realDelay ? DROP_SHELTER_DELAY_MS : 0`. | **Bỏ** |
| 3 | T1 kiểm việc nối lại xong trước khi cú cắn trúng | Chưa làm. Test "a quick drop and return calls off nothing…" (khoảng dòng 3568) có `await back` nhưng không có câu kiểm thời gian. | **Làm** (bước 4) |
| 4 | Dời `attackLandsWithinMs` xuống sau các hằng số cắn, thêm dòng trống | Chưa làm: hàm vẫn chen giữa `WILD_WINDUP_MS` và `WILD_BITE_REACH`, và không có dòng trống phía sau. | **Làm** (cùng bước 1) |
| 5 | `endSession` đuổi client cũ trong `finally` | Chưa làm (`GameRoom.ts:638-643`). `removePlayer` ném lỗi thì `hold.reject` và `leave(CLOSE_REPLACED)` không chạy: phiên cũ giữ socket mà không còn `Player`. | **Làm** (bước 2) |
| 6 | `despawnCompanion` ném giữa chừng thì các thú đi theo còn lại mồ côi | Chưa làm, và **nặng hơn góp ý**. `removePlayer` (`GameRoom.ts:610-616`) đặt vòng cất thú *trong* `try`, ngay sau `saveNow`. Nên chỉ cần `saveNow` ném là *mọi* thú đi theo của người đó nằm lại trong state. | **Làm** (bước 2) |
| 7 | Hạn chờ của `onJoin` dùng đồng hồ của phòng đang vào | Vẫn như cũ (`GameRoom.ts:291`). Muốn `onJoin` treo thì phải có cùng lúc hai điều. (a) Phòng đang vào bị `disconnect()` trong lúc chờ. Phòng có client đang vào không bao giờ "trống" (`isEmpty` đếm `clients`, và client đang vào đã nằm trong đó), nên chỉ có tắt server hay test mới gây ra (a). (b) Phiên ở phòng khác không bao giờ xong, tức là có lỗi khác. Hậu quả chỉ là rò một promise lúc server đang tắt. | **Bỏ**, ghi lý do này vào chú thích cạnh `cap` (bước 3) |
| 8 | `closeAll` trong `onDispose` không với tới được | Đúng: mọi đường mở khoảng phơi đều đóng nó trong `removePlayer`, và Colyseus từ chối hold khi đóng phòng. Reviewer T25b đồng ý giữ làm lưới an toàn. | **Giữ code**, sửa chú thích cho nói rõ (bước 3) |
| 9 | G1 thêm `room.state.pals.clear()` | Chưa làm (`GameRoom.test.ts:3421`). | **Làm** (bước 4) |
| 10 | JSDoc `onLeave`: client đang chơi tự đóng bằng 4003 vẫn vào `onDrop` | Chưa có. JSDoc hiện chỉ nói về đường hết hạn chờ (`GameRoom.ts:563-566`). | **Làm** (bước 3) |

## Phạm vi

**Làm:** mục 1, 3, 4, 5, 6, 9, 10, và chú thích cho mục 7, 8.

**KHÔNG làm:**
- Không đổi `DROP_SHELTER_DELAY_MS`, dữ liệu chiêu, `BOSS`.
- Không đổi schema, message, `Profile`, client, e2e.
- Không đổi cách hạn chờ của `onJoin` chạy (mục 7).
- Không đụng T93 (rời chủ động, tab thứ hai).

## Thiết kế

- **Mục 1:** thời gian một chiêu của trùm từ lúc bắt đầu tới lúc trúng, tính ở quãng bay xa nhất: `castMs + skillTravelMs(skill, skillReach(skill) + BOSS.radius)`. Thú thường và thú đầu đàn giữ nguyên `skillReach(skill)`. Hôm nay kết quả vẫn là 1350 ms (`blizzard`), nên 1,5 s vẫn đủ.
- **Mục 5:** phiên cũ *luôn* bị kết thúc phía Colyseus (hold bị từ chối, hoặc socket bị đóng bằng `CLOSE_REPLACED`), kể cả khi lưu hay xoá lỗi. Lỗi vẫn ném ra như hôm nay, nên lần vào mới thất bại. Lần vào sau đó gặp `liveSessions` đã được dọn trong `finally` của `removePlayer`, nên vào được.
- **Mục 6:** cất thú đi theo là phần "dọn dẹp bắt buộc", chuyển vào `finally` của `removePlayer`:
  - mỗi con có `try/catch` riêng;
  - lỗi của từng con được ghi `console.error` rồi xoá cứng con đó khỏi `state.companions`, không ném lại;
  - lỗi của `saveNow` vẫn ném ra như cũ.

  Thứ tự "lưu trước, rồi cất thú" giữ nguyên.

## Kế hoạch triển khai (một vòng coder, một commit)

**1. `packages/shared/src/skills.ts` và `combat.ts`**
- `skillLandsWithinMs(skill: SkillDef, reach = skillReach(skill))`, trả về `skill.castMs + skillTravelMs(skill, reach)`. Sửa JSDoc: "at `reach` (its full reach unless told)".
- `combat.ts`:
  - Dời `attackLandsWithinMs` cùng JSDoc xuống ngay sau `STOMP_KNOCKBACK`, có dòng trống trước và sau.
  - Chữ ký mới: `attackLandsWithinMs(skills: readonly SkillDef[], bossSkills: readonly SkillDef[] = BOSS.skills.map(getSkill))`. Trả về max của các wind-up cũ, `skills.map((s) => skillLandsWithinMs(s))`, và `bossSkills.map((s) => skillLandsWithinMs(s, skillReach(s) + BOSS.radius))`.
  - Lưu ý: không viết `skills.map(skillLandsWithinMs)`, vì `map` truyền chỉ số vào tham số thứ hai.
  - JSDoc nói: trùm tung chiêu khi mép thân trong tầm (`wildSkill` trừ `BOSS.radius`), nên quãng bay tính từ tâm dài thêm `BOSS.radius`.
  - `getSkill` và `skillReach` import từ `./skills.ts` (đã import file này; không tạo vòng import).

**2. `packages/server/src/rooms/GameRoom.ts`**
- `endSession`: `try { this.removePlayer(sessionId); } finally { if (hold) hold.reject(false); else ...leave(CLOSE_REPLACED); }`. JSDoc thêm: "the old session is ended even when saving or removing it fails; the failure still reaches the join".
- `removePlayer`:
  - `try` chỉ còn `this.saves.saveNow(sessionId)`.
  - Đầu `finally` cất thú. Lấy trước danh sách id các thú có `ownerId === sessionId`, rồi với từng id:
    ```ts
    try { this.party.despawnCompanion(id); }
    catch (err) { console.error(`GameRoom ${this.roomId}: removing pal ${id} of ${sessionId} failed`, err); this.state.companions.delete(id); }
    ```
  - Sau đó là phần dọn dẹp hiện có.
  - Giữ chú thích "By owner, never by pal id".

**3. Chú thích trong `GameRoom.ts`**
- `onLeave` JSDoc (mục 10), thêm sau câu về 4003: "A client that is playing and closes with 4003 itself goes to onDrop, not here: Colyseus calls onLeave directly only for CONSENTED or a session still RECONNECTING."
- Cạnh `cap` trong `onJoin` (mục 7): "It runs on this room's clock: if this room is disconnected mid-wait (only a shutdown: a room with a joining client is never empty) and the other session never settles either, the join is left pending. Accepted."
- Cạnh `closeAll` (mục 8): "Unreachable today (every exposure is closed by removePlayer, and Colyseus rejects every hold on close); a safety net for a new path that forgets to."

**4. Test**
- `packages/shared/src/skills.test.ts`, trong `describe("how long an attack takes to land (T25)")`, thêm **S1** "a boss skill is timed from the boss's centre":
  ```ts
  const bolt = { ...getSkill("ember"), speed: 100 };
  expect(attackLandsWithinMs([], [bolt])).toBe(bolt.castMs + Math.round(((skillReach(bolt) + BOSS.radius) / 100) * 1000));
  ```
  Kết quả lớn hơn mọi wind-up. Hai test cũ (1350, và `≥ attackLandsWithinMs + 2 nhịp`) giữ nguyên.
- `GameRoom.test.ts`:
  - **T1** (sau `await back;`): thêm `expect(room.clock.currentTime, "the player was back only after the bite landed: inconclusive").toBeLessThan(landsAt);`.
  - **G1**: thêm `room.state.pals.clear();` ngay sau `setup`, trước khi dời người chơi.
  - **E1** (mới, đặt cạnh test "a leave that fails half-way is logged…", khoảng dòng 4526): "a device joining again ends its old session even when saving it fails".
    - Client A vào với token.
    - `vi.spyOn((room as any).saves, "saveNow").mockImplementationOnce(() => { throw new Error("boom"); })`.
    - Ghi `A.onLeave` vào một promise.
    - `connectTo` client B cùng token: kỳ vọng reject, bắt bằng `.then(() => "joined", () => "refused")`.
    - Kiểm: A rời với mã `CLOSE_REPLACED` (`vi.waitFor`); `state.players.has(A.sessionId)` sai; lần `connectTo` thứ ba cùng token vào được.
  - **E2** (mới): "a pal that fails to be put away does not stop the rest, and nothing of the player is left behind".
    - Người chơi có thú đi theo (`capture`), thêm một `Companion` thứ hai có `ownerId` là người đó vào `state.companions`.
    - `vi.spyOn((room as any).party, "despawnCompanion").mockImplementationOnce(() => { throw new Error("boom"); })`.
    - `vi.spyOn(console, "error").mockImplementation(() => {})`.
    - Gọi `(room as any).removePlayer(sid)`: không ném.
    - Kiểm: không còn companion nào có `ownerId === sid`; `console.error` được gọi đúng 1 lần.
  - **E3** (mới): "saving a leaving player fails: still none of their pals is left behind".
    - `saveNow` ném một lần, và `removePlayer` ném lỗi đó ra (`expect(() => ...).toThrow("boom")`).
    - Kiểm: không còn companion nào của người chơi, `players.has(sid)` sai.

**5. Tài liệu `docs/architecture.md`**
- Dòng 61 (T25): "`attackLandsWithinMs` tính chiêu của trùm từ tâm (tầm + `BOSS.radius`)".
- Dòng 65 (`liveSessions`): "`endSession` kết thúc phiên cũ trong `finally`; `removePlayer` cất từng thú đi theo trong `finally` với `try` riêng".

## Đột biến (tester chạy từng cái, test phải hỏng, rồi hoàn lại)

| Mã | Đột biến | Test phải hỏng |
|---|---|---|
| M1 | `attackLandsWithinMs`: bỏ `+ BOSS.radius` | S1 |
| M2 | `attackLandsWithinMs`: bỏ hẳn phần `bossSkills` | S1 |
| M3 | `endSession`: bỏ `finally` (trở lại như cũ) | E1 (A không bao giờ nhận `CLOSE_REPLACED`) |
| M4 | `removePlayer`: vòng cất thú trở lại trong `try` sau `saveNow` | E3 |
| M5 | `removePlayer`: bỏ `try/catch` riêng từng con | E2 (ném lỗi, con thứ hai còn lại) |
| M6 | `removePlayer`: trong `catch` bỏ `state.companions.delete(id)` | E2 (con bị lỗi còn lại) |
| M7 | Đột biến ở phía test, cho câu kiểm mới của T1: đổi wind-up `900` thành `50` | T1 hỏng ở câu "inconclusive". Trước bước 4, T1 vẫn qua một cách vô nghĩa |
| M8 | Đột biến ở phía test, cho G1: chèn `foeBeside(room, player, client.sessionId)` ngay *trước* dòng `pals.clear()` mới | G1 vẫn qua. Bỏ dòng `clear()` thì G1 hỏng ở câu kiểm máu (cú cắn làm máu xuống dưới 37). Chứng minh dòng `clear()` có tác dụng |

## Lệnh

- `npm run typecheck`
- `npx vitest run packages/shared/src/skills.test.ts`
- `npx vitest run packages/server/src/rooms/GameRoom.test.ts`
- `npm test`
- Không cần e2e: không đổi client hay giao thức. Tester vẫn chạy `npm run test:e2e` một lần theo CI.

## Tiêu chí hoàn thành

- [ ] `attackLandsWithinMs` nằm sau `STOMP_KNOCKBACK`, có dòng trống trước và sau, và tính chiêu trùm với `skillReach + BOSS.radius`. Test "1350" và test chốt 1,5 s không đổi và vẫn qua.
- [ ] `endSession` từ chối hold hoặc đóng client trong `finally`.
- [ ] `removePlayer` cất từng thú trong `finally`, mỗi con có `try/catch` riêng, ghi lỗi và xoá cứng. Lỗi `saveNow` vẫn ném ra.
- [ ] Chú thích cho `onLeave` (4003 khi đang chơi vào `onDrop`), `cap` (mục 7, đã chấp nhận) và `closeAll` (lưới an toàn).
- [ ] T1 có câu kiểm "inconclusive"; G1 xoá thú hoang.
- [ ] S1, E1, E2, E3 qua. M1-M6 bị bắt, M7 và M8 cho kết quả như bảng.
- [ ] `docs/architecture.md` dòng 61 và 65 đã cập nhật.
- [ ] typecheck, `npm test`, build sạch. Không đổi `packages/client`, `tests/e2e`, `schema.ts`, `messages.ts`, `persistence/`.

## Rủi ro, câu hỏi mở

- **E1:** lỗi trong `onJoin` của client B được Colyseus in ra console, nên test có thể cần `vi.spyOn(console, "error")` để log gọn. Không chặn.
- **E2:** dựng `Companion` thứ hai bằng tay có thể thiếu trường. Chỉ cần `ownerId` và id cho vòng cất. Coder dùng cách tạo companion có sẵn trong test nếu có.
- Không có mục "CHẶN:". Khối lượng vừa một vòng, nên không đề xuất tách.
