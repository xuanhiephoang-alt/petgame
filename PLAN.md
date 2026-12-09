# PLAN: T98 E2E mở rương chập chờn: đọc state trước khi bản vá tới

Code đọc ở `410de30` ("Mark T16b done, add and start T98 (chest e2e race)"). Nguồn:
- dòng T98 trong `TASKS.md`; `REVIEW.md` của commit T16b `9e572f5` (mục 4, góp ý 2 và 3);
- cả 8 spec và `tests/e2e/helpers.ts` (`openWithSwitch`, `SwitchUse`);
- `packages/server/src/systems/world.ts` (`openChest`, dòng 89-105);
- `packages/server/src/rooms/GameRoom.ts` (`onJoin`, dòng 276-350: mọi thứ của người vào lại đặt trong cùng một lời gọi);
- `packages/client/src/game/serverEvents.ts` (các `onMessage`, `QUEST_DELAY_MS = 2100`), `game/stateSync.ts`,
  `game/hudBridge.ts` (`updateHud`);
- SDK `@colyseus/sdk` `build/Room.mjs`:
  - dòng 436-485: `onReconnect` gọi ngay khi nhận `JOIN_ROOM`, trước state đầy đủ;
  - dòng 506-512: `ROOM_STATE`/`ROOM_STATE_PATCH` gọi `onStateChange`;
  - `core/signal.mjs`: `onStateChange.once`;
- `@colyseus/shared-types` `Protocol.mjs`: mã khung `JOIN_ROOM` 10, `ROOM_DATA` 13, `ROOM_STATE` 14, `ROOM_STATE_PATCH` 15;
  mã = byte đầu `& 31`.

## Mục tiêu

Người chơi không thấy gì khác. Đội phát triển được:
- Test mở rương hết chập chờn. Các test khác đọc state ngay sau một tin của server được sửa cùng lúc.
- Một công cụ tái hiện tất định: giữ các khung state lại một lúc sau một tin chỉ định. Nhờ đó cuộc đua cũ hỏng 100 %, còn bản
  sửa luôn qua. Test mở rương chạy thường trực với công cụ này, nên quay lại kiểu đọc một lần là hỏng ngay.
- Tài liệu ghi rõ: tin của server tới trước bản vá state của cùng tick.

## Phạm vi

**Làm:**
1. `helpers.ts`: thêm công tắc `holdState(ms, after)` vào `openWithSwitch` và trường `held` vào `SwitchUse`.
2. Sửa đúng 6 chỗ ở "Thiết kế 2" (R1-R3, W1-W3). Test mở rương (R1) mở trang bằng `openWithSwitch` và giữ state 1,5 s sau
   `chestOpened`.
3. `multiplayer.spec.ts`: helper cục bộ `stateBackAfterReconnect(page)` cho W1, W2. Chỉ spec này dùng, nên theo luật T16b
   không đưa vào `helpers.ts`.
4. `docs/architecture.md`: câu về thứ tự tin/bản vá; dòng "Helper" thêm `watch`, `sendFrom`, `playerCount`,
   `contexts`/`observers`; dòng "Cắt mạng" thêm `holdState`.

**KHÔNG làm:**
- Không sửa mã sản phẩm. Đã rà handler trong `serverEvents.ts`: không có lỗi sản phẩm. Client dựa đúng vào thứ tự này: handler
  `ChestOpened` lấy chỗ rương từ `game.chests` vì rương **còn** trong state khi tin tới; `CaptureResult` xử lý ngắm theo tin,
  không theo state.
- Không đổi điều test kiểm. Chỉ thêm chờ (`expect.poll` hoặc chờ state) trước cùng các câu kiểm. Thêm đúng một câu kiểm cho
  dụng cụ: `used.held > 0` ở R1, để công tắc giữ không chạy rỗng.
- Không đụng vùng trùm/thông báo của T63 (`settledBossLayout`, `bossLayout`, test `boss bar`, `toasts (upright…)`). Chúng đọc
  bằng vòng thử lại (`settledBossLayout` thử 10 lần), không phải đọc một lần.
- **Không dời chú thích "T24: …" của `reconnect.spec.ts`.** Đã kiểm cả 8 spec: spec nào cũng gọi `cleanUpAfterEach();` ngay
  sau import rồi mới tới chú thích mở đầu (`buttons` T40, `lobby` T44, `pwa`, `rejoin` T79, `toasts` T31, `touchTargets` T45;
  `multiplayer.spec.ts` không có chú thích mở đầu). `reconnect.spec.ts` đã cùng thứ tự đó. Ghi chú trong `REVIEW.md` của T16b
  ("các spec khác để chú thích ngay sau import") không đúng với mã, nên giữ nguyên để không phá sự đồng đều.
- Không `git stash`, không sửa `CLAUDE.md`, `.claude/`, không thêm dependency.

## Thiết kế

### 1. Vì sao đọc sớm

- Trong một tick, server đổi state rồi gọi `broadcast`/`client.send`. Tin đi ra socket **ngay**. Thay đổi state chỉ đi ở lượt
  vá kế tiếp (khoảng 50 ms), trên cùng socket nên luôn **sau** tin.
- Sau khi nối lại: SDK gọi `onReconnect` lúc nhận `JOIN_ROOM`, trả lời server, rồi mới nhận `ROOM_STATE`. Vì thế
  "✅ Đã kết nối lại" hiện khi state trong trang vẫn là bản trước lúc rớt.
- Test chờ một thứ do **tin** sinh ra (thông báo, `onMessage`, thẻ nối lại) rồi đọc state hoặc DOM dựng từ state **một lần**:
  - nếu bản vá chưa tới, câu kiểm hỏng chập chờn (R);
  - nếu state cũ trùng giá trị mong đợi, câu kiểm qua mà chưa chứng minh gì (W).
- Một kiểu cùng họ: đọc state của **client khác** (observer SDK) một lần, sau khi chờ state của trang. Hai socket không có thứ
  tự chung với nhau.

### 2. Kết quả rà soát (mọi spec, ở `410de30`)

**Phải sửa:**

| # | Chỗ | Chờ gì, rồi đọc gì | Loại | Sửa |
|---|---|---|---|---|
| R1 | `multiplayer.spec.ts` 472-498, `exploring: quest tracker, minimap and opening a treasure chest`. Đọc ở 491-497 | Thông báo "Rương báu" → `chests.has(id)`, gỗ+đá+quả, một lần | Hỏng chập chờn (đã gặp) | `expect.poll` tới khi `open` true, rồi đọc lại và giữ hai `expect` cũ. Mở bằng `openWithSwitch` và `holdState(1500, "chestOpened")` thường trực |
| R2 | `multiplayer.spec.ts` 2976-2990, `toasts: the catch and the quest it finishes show together…`. Đọc ở 2990 | Thông báo "Bắt được"/"Xong nhiệm vụ" (tin `captureResult`, `questDone`) → `partyOf(page).species` một lần | Hỏng chập chờn được (thú vào túi đi cùng bản vá) | `await expect.poll(async () => (await partyOf(page)).species).toEqual(["emberpup"]);` |
| R3 | `rejoin.spec.ts` 64-68, `rejoin: opened at / soon after playing with a friend…`. Đọc ở 68 | `playerCount(page)` = 2 (state của trang) → `friend.state.players.size` một lần. Friend đang thấy 1 vì chủ đã rời | Hỏng chập chờn được (hai socket) | `await expect.poll(() => friend.state.players.size).toBe(2);` |
| W1 | `multiplayer.spec.ts` 1967-1990, `connection: a dropped player comes back as themselves…`. Đọc ở 1970-1990 | "Đã kết nối lại" → `x`, `y`, `activePalId`, `players.size`, `game.players.size`, `game.companions.size`, một lần | Đọc trước `ROOM_STATE`: state cũ trùng mong đợi, nên "nothing doubled" chưa được kiểm thật | Trước `restore();`: `const stateBack = await stateBackAfterReconnect(page);`. Sau toast: `await expect.poll(stateBack).toBe(true);`. Phần đọc giữ nguyên |
| W2 | `multiplayer.spec.ts` 2259-2268, `connection: a connection that goes silent…`. Đọc ở 2265-2268 | "Đã kết nối lại" → `players.size` (cùng `mark`, `sessionId`), một lần | Như W1 | Cài `stateBackAfterReconnect` trước `freeze();`, chờ nó sau toast |
| W3 | `multiplayer.spec.ts` 2135-2156, `connection: one device, one player…`. Đọc ở 2155 | Tab 2 vào thế giới, tab 1 hiện thẻ → `friend.state.players.size` một lần | Friend có thể chưa nhận bản vá "Twin cũ ra, Twin mới vào", nên số 2 cũ qua mà chưa chứng minh "không nhân đôi" | Lấy `sessionId` của `second`; `await expect.poll(() => friend.state.players.has(twin)).toBe(true);` rồi giữ `expect(...size).toBe(2)`. Server thay phiên cũ ngay trong `onJoin` (`older.room.endSession`, `GameRoom.ts:290-291`), nên ra và vào nằm cùng một bản vá: không có lúc thấy 3 |

**An toàn, không sửa (lý do):**

| Chỗ | Lý do |
|---|---|
| `multiplayer.spec.ts` 128-129, 1541-1542, 1641-1642, 1818-1819, 2084-2086, 2130-2132, 2154, 2156, 528 | Đọc sau `waitForWorld`, tức state đầy đủ lúc vào. State đó gồm mọi thứ của `onJoin` (cùng một lời gọi) |
| 781 (`marks()`), 1199 (`party().active`) | Đọc sau `expect.poll` trên state cùng bản vá (`givePal`/`release` đổi mọi thứ trong một handler) |
| `reconnect.spec.ts` 50-53 | Sau `expect.poll(offline false)` của friend. `x`, `y`, thú đi theo đặt trong cùng `onJoin` nên cùng bản vá |
| 1060 (`__aimAfter`) | Cố ý đo **ngay sau tin** `captureResult`: client bỏ ngắm theo tin (`serverEvents.ts:200`), không theo state |
| 555-563 (`hit`), 683/722/724 (`skillCast`), 758/764 (`damage`) | Đọc chính dữ liệu của tin, hoặc `expect.poll` |
| 172, 225, 1237-1240, 1417-1418, 3054-3068 | Kiểm "không có gì xảy ra" sau thông báo do client tự hiện (`PARTY_FULL_TEXT`, Máu đang đầy) hoặc sau khi không gửi gì |
| 762, 1196-1198, 1425-1426, 1445-1451, 2187-2188, 2967-2970, 3003-3012 | `expect(locator)` tự thử lại, hoặc `expect.poll`, hoặc chỉ đọc DOM thông báo. Bảng thú vẽ lại mỗi lần cập nhật HUD (`hudBridge.updateHud`) |
| `toasts.spec.ts` | Thông báo do test tự đẩy (`hud.showToast`), không qua server |
| `buttons.spec.ts`, `touchTargets.spec.ts`, `lobby.spec.ts`, `pwa.spec.ts` | Không đọc state sau tin server; bộ đếm phía client đồng bộ |
| Vùng T63 (2270-2960: `toastLayout`, `bossLayout`, `settledBossLayout`) | Đọc lặp có điều kiện, hoặc chỉ đọc DOM thông báo |

Không cần helper chung mới cho phần sửa:
- R1-R3, W3 dùng lại các hàm đọc có sẵn trong `expect.poll`.
- W1, W2 dùng helper cục bộ (cùng một spec).
- Thứ dùng chung là công tắc `holdState`, đặt vào `openWithSwitch` đã có trong `helpers.ts`.

### 3. Công tắc `holdState` (tái hiện tất định)

Thêm vào `openWithSwitch` trong `helpers.ts`:
```ts
/** Colyseus frame codes (first byte & 31, @colyseus/shared-types Protocol) that the switch tells apart. */
export const FRAME = { JOIN_ROOM: 10, ROOM_DATA: 13, ROOM_STATE: 14, ROOM_STATE_PATCH: 15 } as const;

export interface SwitchUse {
  hung: number;
  flapped: number;
  /** State frames (full state or patch) that holdState kept back. */
  held: number;
}
// returned with the rest:
holdState: (ms: number, after: string | number) => void;
```

Hành vi:
- `holdState(ms, after)` đặt **một** yêu cầu chờ.
  - Yêu cầu được dùng ở khung server → trang đầu tiên khớp `after`. Khung đó vẫn đi ngay.
  - `after` là `number`: mã khung (`FRAME.JOIN_ROOM`…).
  - `after` là `string`: một khung không phải state (`typeof m !== "string"`, mã không phải 14/15) chứa chuỗi đó dạng UTF-8
    (`m.includes(after)`). Loại tin của Colyseus đi bằng chữ thường, ví dụ `"chestOpened"`, `"questDone"`.
- Khi khớp trên socket S, `S.releaseAt = Date.now() + ms`. Từ đó:
  - mọi khung **state** (mã 14 hoặc 15) tới S trước `releaseAt`, hoặc tới khi hàng đợi của S chưa rỗng, vào hàng đợi của S và
    `used.held++`;
  - khung khác (tin, `PING`, `JOIN_ROOM`) vẫn đi ngay.
- `setTimeout(flush, ms)` gửi hết hàng đợi theo đúng thứ tự (`for (const m of queue.splice(0))`), bỏ qua nếu S bị `freeze`.
  `ws.send` bọc `try/catch`: socket đã đóng thì bỏ, lần nối lại có state đầy đủ.
- Thứ tự trong `server.onMessage`:
  1. kiểm `frozen`;
  2. nhánh `flap`;
  3. kiểm có khớp yêu cầu không (khung khớp đi tiếp);
  4. giữ hay gửi.
- Giữ chỉ khung state, không giữ tin, nên chỉ có một hiệu ứng: kéo dài đúng khoảng "tin đã tới, state chưa tới" lên `ms`.
  Bản vá vẫn đúng thứ tự, nên state cuối không sai.
- JSDoc của `openWithSwitch` thêm một mục: `holdState(ms, after)` "keeps state frames back for `ms` after the first
  server frame that matches `after` (a frame code, or text inside a message), as a slow link would: a test that reads state
  once after that message sees it as it was. `used.held` counts the frames kept back."

### 4. Helper cục bộ `stateBackAfterReconnect` (`multiplayer.spec.ts`)

Đặt ngay trước test `connection: a dropped player…`:
```ts
/**
 * Notes when the page has applied its state again after a reconnection. The SDK calls onReconnect at JOIN_ROOM and the
 * full state comes only after the page answers it, so "Đã kết nối lại" can show while the state is the one from before
 * the drop. Call before the connection comes back; poll the returned function to true before reading the state.
 */
async function stateBackAfterReconnect(page: Page): Promise<() => Promise<boolean>> {
  await page.evaluate(() => {
    const w = window as any;
    const { room } = w.__petgame;
    w.__stateBack = false;
    room.onReconnect(() => room.onStateChange.once(() => (w.__stateBack = true)));
  });
  return () => page.evaluate(() => (window as any).__stateBack as boolean);
}
```

### 5. Test mở rương (R1) sau khi sửa

- `join(browser, "Explorer")` → `const { page, holdState, used } = await openWithSwitch(browser, "Explorer"); await enterLobby(page, "Explorer");`.
  Phần quest/minimap giữ nguyên.
- Ngay trước `page.evaluate` dịch chuyển tới rương: `holdState(1500, "chestOpened");` kèm chú thích "the chest's state
  change is held back 1.5 s after the message, as on a slow link: the read below must wait for it (T98)".
- Sau `toContainText("Rương báu")`:
  ```ts
  const read = () => page.evaluate((id) => { …thân cũ… }, chest);
  // Messages come before the state patch of the same tick (docs/architecture.md): wait for the patch, then check.
  await expect.poll(async () => (await read()).open, { timeout: 10_000 }).toBe(true);
  const state = await read();
  expect(state.open).toBe(true);
  expect(state.total).toBeGreaterThan(0);
  expect(used.held, "the state was really held back after chestOpened").toBeGreaterThan(0);
  ```
  Tài nguyên được cộng cùng tick với việc xoá rương (`openChest` dòng 94-97), nên `total` đọc sau `open` là của cùng bản vá.
- Tốn thêm tối đa khoảng 1,5 s cho test này.

## Kế hoạch triển khai

**Bước 1. `helpers.ts`:** thêm `FRAME`, trường `held` vào `SwitchUse`, `holdState` theo Thiết kế 3. JSDoc như trên. Kiểm bằng
`npm run typecheck`.

**Bước 2. Tái hiện trên mã cũ** (trước khi sửa phần đọc):
- Sửa R1 chỉ phần mở trang và `holdState(1500, "chestOpened")`, **giữ phần đọc một lần cũ**.
- Chạy `npx playwright test -g "exploring:" --repeat-each=3 --workers=1`: phải **hỏng cả 3** ở `expect(state.open).toBe(true)`.
- Ghi vào `PROGRESS.md`. Đây là bằng chứng cuộc đua có thật và công cụ tái hiện được.

**Bước 3. Sửa R1** theo Thiết kế 5, chạy lại lệnh bước 2: phải qua cả 3.

**Bước 4. Sửa R2, R3, W1, W2, W3** đúng như bảng ở Thiết kế 2, kèm helper Thiết kế 4. Mỗi chỗ thêm một dòng chú thích ngắn
tiếng Anh, ví dụ "messages come before the patch of the same tick" hoặc "the full state comes after JOIN_ROOM". Chạy:
- `npx playwright test -g "toasts: the catch|connection: a dropped player|connection: a connection that goes silent|connection: one device"`;
- `npx playwright test rejoin.spec.ts`.

**Bước 5. Tài liệu** (`docs/architecture.md`, mục "Kiểm thử"):
- Thêm vào dòng "Helper", sau câu về `cleanUpAfterEach()`: "**Tin server tới trước bản vá state:** server gửi tin (thông
  báo, `chestOpened`, `captureResult`…) ngay lúc gọi, còn thay đổi state của cùng tick đi ở lượt vá kế (khoảng 50 ms); sau khi
  nối lại, SDK gọi `onReconnect` lúc `JOIN_ROOM`, state đầy đủ tới sau. Test chờ một tin, thông báo hay thẻ nối lại rồi đọc
  state (hoặc DOM dựng từ state) thì dùng `expect.poll`, hoặc chờ state tới (`stateBackAfterReconnect`), không đọc một lần
  (T98). Client dựa vào thứ tự này: handler `ChestOpened` lấy chỗ rương khi rương còn trong state."
- Cũng dòng "Helper": danh sách export thêm `watch` (nhật ký trang của `openPage`/`openWithSwitch`), `sendFrom` (gửi tin như
  người chơi của trang), `playerCount`, `contexts`/`observers` (mảng dùng chung mà `cleanUpAfterEach` dọn).
- Dòng "Cắt mạng":
  - "trả `{ page, cut, restore, freeze, hangNext, flapNext, used }`" → thêm `holdState`;
  - thêm nửa câu: "`holdState(ms, after)` giữ các khung state `ms` sau khung khớp `after` (mã khung trong `FRAME`, hoặc chữ
    trong tin), tin vẫn đi ngay, `used.held` đếm số khung bị giữ; test mở rương chạy thường trực với nó".

**Bước 6.** `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (cả suite; ghi thời gian vào `PROGRESS.md`,
dự kiến chỉ thêm khoảng 1,5 s). Rồi `npx playwright test -g "exploring:" --repeat-each=10 --workers=1`.

## Giao thức

Không đổi schema, message, `Profile`. Không đổi mã sản phẩm.

## Test

- Số e2e không đổi: 78. Không đổi tên test.
- Câu kiểm mới duy nhất: `used.held > 0` ở R1 (canh dụng cụ).

**Đột biến và tái hiện (tester; mỗi cái hoàn tác ngay, diff về sạch; không `git stash`):**

| # | Đổi tạm | Kết quả phải có | Chứng minh |
|---|---|---|---|
| D1 | R1: trả phần đọc về một `page.evaluate` như ở `410de30`, giữ `holdState` | `exploring:` hỏng **3/3** (`--repeat-each=3 --workers=1`) ở `state.open` | Cuộc đua tái hiện tất định; bản sửa là thứ làm test qua |
| D2 | R1: `holdState(1500, "chestOpenedX")` | Hỏng ở `used.held … toBeGreaterThan(0)` | Câu canh bắt được công tắc giữ chạy rỗng |
| D3 | Bật cùng D1. Trong `holdState`, gửi khung state ngay thay vì xếp hàng, nhưng vẫn `used.held++` | `exploring:` (đọc một lần) qua ở hầu hết các lần (`--repeat-each=3`): hết tái hiện | Chính việc xếp hàng khung state tạo ra khoảng "tin đã tới, state chưa tới" |
| D4 | R2 tạm: mở bằng `openWithSwitch(browser, "Hiệp")` + `enterLobby`, gọi `holdState(4000, "questDone")` trước `throwingAt`. (a) đọc `partyOf` một lần như cũ; (b) bản sửa | (a) hỏng (`[]`); (b) qua. Toast "Xong nhiệm vụ" hiện sau 2,1 s (`QUEST_DELAY_MS`), state giữ tới 4 s | R2 là cuộc đua thật, bản sửa đúng. Nếu lần ném thừa trong lúc giữ sinh thông báo phụ thì chỉ ghi lại; điều cần là kết quả câu đọc party |
| D5 | W1 tạm: `holdState(3000, FRAME.JOIN_ROOM)` ngay trước `restore();`, và ngay trước phần đọc thêm `expect(await page.evaluate(() => (window as any).__stateBack)).toBe(true)`. (a) bỏ dòng `expect.poll(stateBack)`; (b) giữ | (a) hỏng (đọc trước `ROOM_STATE`); (b) qua | Lệnh chờ mới đặt phần đọc sau state đầy đủ |
| D6 | W2 tạm: như D5, `holdState` đặt trước `freeze();` | (a) hỏng; (b) qua | Như D5 |
| D7 | W3: đổi id chờ thành `"nobody"` | Hỏng ở `expect.poll(... has(...))` | Lệnh chờ thật sự chạy (friend là observer SDK trong Node, không đi qua route, nên không tái hiện bằng `holdState`) |
| D8 | R3: không có tái hiện tất định (observer SDK, không route) | (không chạy) | Sửa theo lý luận ở Thiết kế 1: hai socket không có thứ tự chung. Ghi vào `PROGRESS.md` |

## Tiêu chí hoàn thành

- [ ] `helpers.ts`: `FRAME`, `SwitchUse.held`, `holdState` đúng Thiết kế 3. JSDoc của `openWithSwitch` có mục `holdState`.
- [ ] R1: mở bằng `openWithSwitch` + `holdState(1500, "chestOpened")`; đọc bằng `expect.poll` rồi giữ hai `expect` cũ; có
      `used.held > 0`.
- [ ] R2, R3, W1, W2, W3 sửa đúng bảng; `stateBackAfterReconnect` cục bộ trong `multiplayer.spec.ts`.
- [ ] Không đổi tên test, không bỏ hay nới `expect` nào. Ngoài các thay đổi trên, thân test không đổi (reviewer so
      `git diff 410de30`).
- [ ] Bước 2 ghi trong `PROGRESS.md`: mã cũ + giữ state hỏng 3/3. D1-D7 cho đúng kết quả ở bảng.
- [ ] `exploring:` qua 10/10 với `--repeat-each=10 --workers=1`.
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` qua, 78 test. Riêng flake đã biết `boss bar (phone
      upright, notch)` (T63) được chạy lại một lần và ghi chú. Thời gian cả suite ghi vào `PROGRESS.md`.
- [ ] `docs/architecture.md`: câu về thứ tự tin/bản vá; dòng "Helper" có `watch`, `sendFrom`, `playerCount`,
      `contexts`/`observers`; dòng "Cắt mạng" có `holdState`.
- [ ] `reconnect.spec.ts` không đổi. Lý do ở mục Phạm vi.
- [ ] Không sửa file nào trong `packages/`.

## Rủi ro, câu hỏi mở

- **Định dạng khung của Colyseus** có thể đổi khi nâng SDK hoặc server (hiện 0.18). Khi đó `holdState` không giữ gì. Câu canh
  `used.held > 0` ở R1 sẽ hỏng rõ ràng, không lọt âm thầm.
- **Giữ state trong lúc chơi:** ở R1 chỉ giữ 1,5 s sau khi rương mở, lúc test không làm gì khác ngoài chờ. `PING` vẫn đi nên
  `ConnectionWatch` không tưởng mất mạng. Nếu test hỏng vì thẻ "Đang kết nối lại" thì báo lại, không tăng thời gian chờ.
- **W1, W2 nếu server không gửi `ROOM_STATE` khi nối lại** (Colyseus đổi cách làm): `onStateChange.once` sẽ chạy ở bản vá đầu
  tiên sau `JOIN_ROOM`. Đó vẫn là "state đã tới sau khi nối lại", nên lệnh chờ vẫn đúng.
- **Ghi chú của review T16b về chú thích "T24"** không khớp mã (xem Phạm vi). Đề xuất agent chính bỏ mục đó khỏi dòng T98
  khi đánh dấu xong.
- Không có lỗi sản phẩm. Không có mục "CHẶN:".

## Đề xuất cho `TASKS.md` (agent chính)

- Khi xong: đánh dấu T98 `[x]` kèm mã commit. Ghi "chú thích T24 đã đúng thứ tự như các spec khác, không đổi".
- Không có việc mới.
