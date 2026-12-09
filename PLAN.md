# PLAN: T99 Dọn nhỏ sau T98

Code đọc ở `4070ad7` ("Start T99 before T20 (TASKS order)"), sau commit T98 `37c700e`. Nguồn:
- dòng T99 trong `TASKS.md`;
- `REVIEW.md` của commit T98, mục "Góp ý không bắt buộc" 1-4;
- `tests/e2e/helpers.ts`: `FRAME` dòng 200, `SwitchUse` 203-208, `openWithSwitch` 210-329, hàng đợi `holdState` 253-289;
- `tests/e2e/multiplayer.spec.ts`:
  - test `party: let a pal go after confirming; a full party cannot throw` (1078-1260);
  - test mở rương R1 (472-…, dùng `holdState(1500, "chestOpened")`);
  - `stateBackAfterReconnect` (1923);
- `packages/client/src/ui/party.ts`: `closeConfirm`, `confirmRelease`, phím Escape dòng 151-153;
- `vitest.config.ts`: `include` chỉ có `packages/**/src/**/*.test.ts` và `scripts/**/*.test.mjs`;
- `playwright.config.ts`: không có `testMatch`, nên mặc định nhận cả `*.test.ts` lẫn `*.spec.ts` trong `tests/e2e`;
- `tests/e2e/tsconfig.json`: `include: ["*.ts", …]`;
- `docs/architecture.md`: dòng `npm test` 140, "Helper" 149, "Cắt mạng" 152.

## Mục tiêu

Người chơi không thấy gì khác. Đội phát triển được:
- Công cụ `holdState` không bao giờ kẹt: hết giữ là mọi khung state đã giữ đi ra, khung sau đó đi thẳng. Có unit test tất định
  chứng minh điều này, kèm đột biến cho thấy cách so `Date.now()` cũ kẹt thật.
- JSDoc và tài liệu nói đúng về `used`, `after`, `FRAME`, `stateBackAfterReconnect`.
- Test huỷ thả thú bằng Escape (và các cách huỷ khác) chứng minh thật sự không có tin `release` nào được gửi, thay vì đọc đội
  hình một lần (bản vá có thể tới sau lần đọc).

## Phạm vi

**Làm:**
1. File mới `tests/e2e/holdQueue.ts`: lớp thuần `HoldQueue`, hàm `checkHold`, hằng `FRAME` (chuyển từ `helpers.ts`).
   `helpers.ts` dùng chúng và export lại `FRAME`.
2. Unit test `tests/e2e/holdQueue.test.ts` chạy bằng Vitest:
   - `vitest.config.ts` thêm `tests/e2e/*.test.ts`;
   - `playwright.config.ts` thêm `testMatch: "**/*.spec.ts"`.
3. JSDoc `openWithSwitch` và `SwitchUse`.
4. Test thả thú: `recordSends`, kiểm không có `release` sau mỗi lần huỷ, và đúng một `release` sau lần xác nhận bằng bàn phím.
   Đoạn ghi tin viết tay ở dòng 1234-1241 được thay bằng chính bản ghi này. Lý do và ảnh hưởng tới T20 ở Thiết kế 4.
5. `docs/architecture.md`: dòng `npm test`, "Helper", "Cắt mạng".

**KHÔNG làm:**
- Không sửa mã sản phẩm (`packages/`).
- Không đổi điều các test e2e khác kiểm. R1 vẫn dùng `holdState(1500, "chestOpened")` như cũ.
- Không làm các mục khác của T20: `party()`/`send()` cục bộ của test này vẫn để nguyên.
- Không `git stash`, không sửa `CLAUDE.md`, `.claude/`, không thêm dependency.

## Thiết kế

### 1. Vì sao kẹt, và cách sửa

Mã hiện tại:
- `releaseAt = Date.now() + ms` (đồng hồ tường) và `setTimeout(flush, ms)` (đồng hồ vòng lặp của libuv);
- giữ khung state khi `queue.length > 0 || Date.now() < releaseAt`.

Hẹn giờ có thể chạy sớm 1 ms so với `Date.now()` (reviewer đo được 3/200 lần). Khi đó:
1. `flush` xả hàng đợi.
2. Một khung state tới trong khe 1 ms còn lại: `Date.now() < releaseAt` vẫn đúng, nên khung vào hàng đợi.
3. Không còn hẹn giờ nào để xả nó. Từ đó `queue.length > 0`, nên mọi khung state sau cũng bị giữ.
4. Trang mất state âm thầm.

Cách sửa: **chỉ hẹn giờ quyết định lúc hết giữ**, không so đồng hồ nào cả.
- `HoldQueue` đếm số lần giữ đang chạy (`active`). `hold(ms)` tăng `active` và hẹn một lần kết thúc. Mỗi lần kết thúc giảm
  `active`. Khi `active` về 0, nó xả hàng đợi **trong cùng một lời gọi đồng bộ**.
- JS chạy một luồng, nên không có khe nào giữa "hết giữ" và "hàng đợi rỗng". Bất biến: `!holding ⇒ hàng đợi rỗng`.
- Một khung state tới khi `holding` là false thì đi thẳng.

Các trường hợp phải quyết:

| Trường hợp | Quyết định | Lý do |
|---|---|---|
| Một khung khớp mới tới trong lúc đang giữ trên cùng socket | **Kéo dài tới hạn muộn hơn trong hai hạn (hợp hai khoảng), không bao giờ rút ngắn.** Có được nhờ đếm `active`: chỉ lần kết thúc cuối cùng mới xả | Test gọi `holdState` lần nữa nghĩa là muốn "giữ `ms` kể từ tin này". Rút ngắn một lần giữ đang chạy sẽ làm hỏng lời hứa của lần trước. Không cần đồng hồ nên không mở lại lỗi kẹt. Hiện chỉ xảy ra khi test tự gọi `holdState` hai lần, vì yêu cầu chỉ dùng một lần |
| Thứ tự xả | Đúng thứ tự tới (`splice(0)`). Khung tới sau khi xả đi thẳng, nên luôn sau những khung đã xả | Bản vá Colyseus là delta, sai thứ tự thì state sai |
| `freeze()` trong lúc giữ | Hàm gửi của `HoldQueue` trong `helpers.ts` bỏ qua socket bị `freeze`: khung đã giữ bị **bỏ** lúc xả, hàng đợi vẫn rỗng | Socket đóng băng không bao giờ chở gì nữa (định nghĩa của `freeze`). Bỏ thay vì giữ lại để hàng đợi không còn gì treo. Khung state tới sau khi đóng băng đã bị chặn từ đầu `server.onMessage`, không vào hàng đợi |
| `flapNext()` | Nhánh flap chạy **trước** việc khớp `after`. Khung đầu của socket bị flap bị bỏ và không tiêu yêu cầu `holdState`; yêu cầu đợi socket sau | Giữ nguyên hành vi T98. Socket bị flap đóng ngay, không có hàng đợi nào sống trên nó |
| Socket đóng (`onClose` hai đầu) | Gọi `drop()`: xoá hàng đợi. Hẹn giờ chạy sau đó không gửi gì | Lần nối lại nhận `ROOM_STATE` đầy đủ. Gửi vào socket đã đóng thì vô ích |
| Hàm gửi ném lỗi lúc xả (socket vừa đóng) | Bắt lỗi từng khung, xả tiếp, hàng đợi vẫn về rỗng | Giữ bất biến |
| `after` là mã khung state (14, 15) | `checkHold` **ném lỗi** ngay trong `holdState` | Điều kiện `!isState` khiến nó không bao giờ khớp: yêu cầu sẽ treo mãi mà không ai biết. Ném lỗi rõ hơn một dòng JSDoc |
| `ms` không hữu hạn hoặc âm | `checkHold` ném lỗi | Lỗi gõ nhầm phải hỏng ngay |

### 2. `tests/e2e/holdQueue.ts` (file mới, không import Playwright hay SDK)

```ts
/** Colyseus frame codes (first byte & 31, @colyseus/shared-types Protocol) that openWithSwitch tells apart. */
export const FRAME = { JOIN_ROOM: 10, ROOM_DATA: 13, ROOM_STATE: 14, ROOM_STATE_PATCH: 15 } as const;

/** Throws when a holdState request could never work: `after` a state frame code (state frames never trigger a hold), or a bad `ms`. */
export function checkHold(ms: number, after: string | number): void

/**
 * Keeps state frames back while one or more holds run, and lets them all out, in arrival order, when the last one ends.
 * The end is the timer's own call, never a clock comparison: timers may fire a millisecond before Date.now() says the
 * time is up, and a frame that came in that gap used to stay queued for ever (T99). A hold started while another runs
 * lasts until both have ended (the later end wins; a hold is never shortened).
 */
export class HoldQueue<T> {
  constructor(deliver: (frame: T) => void, schedule?: (end: () => void, ms: number) => void);
  /** Whether a hold is running (frames passed now are kept). */
  get holding(): boolean;
  /** How many frames are kept right now. */
  get waiting(): number;
  /** Starts a hold of `ms`. */
  hold(ms: number): void;
  /** A state frame from the server: delivered at once, or kept (returns true) while a hold runs. */
  pass(frame: T): boolean;
  /** The socket closed: forget what is kept (a new connection gets the full state). */
  drop(): void;
}
```

Thân hàm:
- `schedule` mặc định là `(end, ms) => void setTimeout(end, ms)`.
- `hold`: `active++`, rồi `schedule(() => this.end(), ms)`.
- `end` (private):
  - `active--`; nếu `active > 0` thì dừng;
  - còn lại thì `for (const f of queue.splice(0)) try { deliver(f) } catch { /* closed: drop it */ }`.
- `pass`:
  - không `holding`: `deliver(frame)`, trả `false`;
  - đang giữ: `queue.push(frame)`, trả `true`.
- `drop`: `queue.length = 0`. Không đụng `active`: các hẹn giờ còn lại vẫn chạy, xả hàng đợi rỗng.

`checkHold`:
- ném `Error("holdState: after must not be a state frame code (state frames never trigger a hold)")` khi `after` là
  `FRAME.ROOM_STATE` hoặc `FRAME.ROOM_STATE_PATCH`;
- ném `Error("holdState: ms must be a finite number ≥ 0")` khi `!(Number.isFinite(ms) && ms >= 0)`.

Đặt ở file riêng, không trong `helpers.ts`:
- Vitest nạp file test, mà `helpers.ts` import `@playwright/test` và `@colyseus/sdk`. Nạp `@playwright/test` ngoài trình chạy
  Playwright dễ gây lỗi khó hiểu.
- Một file thuần vừa nạp được ở cả hai nơi, vừa đúng luật "logic thuần thì có test".
- File vẫn nằm ngay `tests/e2e/`, nên `tests/e2e/tsconfig.json` (`*.ts`) kiểm kiểu nó.

### 3. Thay đổi trong `helpers.ts`

- Xoá khai báo `FRAME`. Thêm:
  - `import { FRAME, HoldQueue, checkHold } from "./holdQueue.ts";`
  - `export { FRAME } from "./holdQueue.ts";` để chỗ import cũ vẫn chạy.
- Trong route của `openWithSwitch`, thay `queue`, `releaseAt`, `flush`:
  ```ts
  // State frames kept back by holdState on this socket. A frozen socket carries nothing, so what is let out then is dropped.
  const kept = new HoldQueue<string | Buffer>((frame) => {
    if (!frozen.has(ws)) ws.send(frame);
  });
  ```
- `server.onMessage`, theo thứ tự:
  1. kiểm `frozen`;
  2. nhánh `flap` (giữ nguyên);
  3. tính `code` và `isState`;
  4. `if (isState) { if (kept.pass(message)) used.held++; return; }`;
  5. `if (hold && matches) { kept.hold(hold.ms); hold = undefined; }`, trong đó `matches` là điều kiện hiện có, bỏ `!isState`
     vì bước 4 đã `return`;
  6. `ws.send(message)`.
- `ws.onClose` và `server.onClose` gọi thêm `kept.drop()` trước khi đóng đầu kia.
- `holdState: (ms, after) => { checkHold(ms, after); hold = { ms, after }; }`.

**JSDoc `openWithSwitch`:**
- Mục `holdState` viết lại:
  "`holdState(ms, after)` keeps state frames back for `ms` after the first server frame that matches `after`, as a slow
  link would. `after` is a frame code other than a state frame (`FRAME.JOIN_ROOM`, `FRAME.ROOM_DATA`; a state code throws),
  or text inside a message. The request is used once, on the first match; a match while a hold runs on that socket makes it
  last until the later end. Messages still pass at once, and when the hold ends every kept frame goes out in order
  (HoldQueue, tests/e2e/holdQueue.ts)."
- Câu `used`: "`used` counts what the one-shot switches really did: `hung` and `flapped` (times `hangNext`/`flapNext`
  acted) and `held` (state frames `holdState` kept back), so a test can prove a switch was reached."
- Ngắt dòng ở 120 cột như phần còn lại.
- JSDoc `SwitchUse`: "What the switches of openWithSwitch really did (a test can prove it): one-shot uses and frames held."

### 4. Test thả thú (`multiplayer.spec.ts`, test bắt đầu ở 1078)

Kiểm phía gửi: `recordSends` ghi **đồng bộ** lúc client gọi `room.send`, nên "không gửi `release`" đọc ngay được, không phụ
thuộc bản vá. Đây là cách kiểm "không có gì xảy ra" mạnh hơn đọc đội hình.

1. Ngay trước khối "A second press in the same instant…" (dòng 1118, trước `const quick = …`):
   `const sent = await recordSends(page);` kèm chú thích
   "what the page sends from here on: a cancelled dialog sends no release (read at once: recordSends notes it when sent, no
   patch to wait for)".
2. Sau `expect((await party()).ids).toHaveLength(2);` ở 1132 (bấm hai lần liền không xác nhận được):
   `expect(await sent()).not.toContain("release");`.
3. Sau `expect((await party()).ids).toHaveLength(2);` ở 1168 (Giữ lại, chạm vùng tối, Escape):
   `expect(await sent()).not.toContain("release");`. Đây là mục T99 yêu cầu.
4. Trước khối "By keyboard…" (sau 1191, đã qua Q và C): `expect(await sent()).not.toContain("release");`.
5. Sau `await expect.poll(async () => (await party()).species).toEqual(["leafkit"]);` ở 1205:
   `expect((await sent()).filter((t) => t === "release")).toHaveLength(1);`.
   Câu này chứng minh bản ghi bắt được `release` thật (các câu "không có" ở trên không rỗng), và lần xác nhận gửi đúng một tin.
6. Xoá đoạn ghi tin viết tay 1234-1241 (`w.__sent = …`, `const sent = () => …`). Các câu sau dùng `sent` của bước 1:
   - `expect(await sent()).not.toContain("throw")` ở 1246;
   - `expect.poll(async () => (await sent()).includes("throw"))`.

   Không thể giữ cả hai: tên `sent` trùng, và hai lớp bọc `room.send` chồng nhau sẽ ghi mỗi tin hai lần. Mảng giờ có thêm
   các tin trước đó (`release` ×2, `debug:givePal` ×30, `debug:spawnPal`), nhưng không có `throw` nào: phím E chỉ được bấm ở
   1244. Vì vậy hai câu kiểm `throw` giữ nguyên nghĩa.
   - Đây đúng là "đoạn ghi tin gửi đi" mà T20 định gộp vào `recordSends` cho test này. Đề xuất cập nhật dòng T20 ở cuối.

## Kế hoạch triển khai

Mỗi bước kết thúc xanh.

**Bước 1.** Tạo `tests/e2e/holdQueue.ts` (Thiết kế 2) và `tests/e2e/holdQueue.test.ts` (mục Test). Cùng lúc:
- `vitest.config.ts`: `include` thêm `"tests/e2e/*.test.ts"`, kèm chú thích "pure helpers of the e2e tests; Playwright
  takes only *.spec.ts";
- `playwright.config.ts`: `testMatch: "**/*.spec.ts"`, kèm chú thích "vitest runs tests/e2e/*.test.ts (pure helpers);
  Playwright runs the specs only".

Kiểm:
- `npx vitest run tests/e2e/holdQueue.test.ts`;
- `npm run typecheck`;
- `npx playwright test --list` vẫn ra 78 test trong 8 file.

**Bước 2.** `helpers.ts` dùng `HoldQueue`/`checkHold` (Thiết kế 3), cùng JSDoc. Kiểm:
- `npm run typecheck`;
- `npx playwright test -g "exploring:" --repeat-each=3 --workers=1`: R1 vẫn qua, kể cả `used.held > 0`.

**Bước 3.** Test thả thú (Thiết kế 4). Chạy `npx playwright test -g "party: let a pal go"`.

**Bước 4.** `docs/architecture.md`:
- Dòng `npm test`: "`packages/**/src/**/*.test.ts` và `scripts/**/*.test.mjs`" → "`packages/**/src/**/*.test.ts`,
  `scripts/**/*.test.mjs` và `tests/e2e/*.test.ts` (phần thuần của công cụ e2e, như `holdQueue.test.ts`; Playwright chỉ nhận
  `*.spec.ts`, đặt bằng `testMatch`)".
- Dòng "Helper":
  - câu "hoặc chờ state tới (`stateBackAfterReconnect`)" → "hoặc chờ state tới (`stateBackAfterReconnect`, helper cục bộ của
    `multiplayer.spec.ts`, không nằm trong `helpers.ts`)";
  - danh sách "Export khác" thêm "`FRAME` (mã khung Colyseus mà `openWithSwitch` phân biệt; khai báo trong
    `tests/e2e/holdQueue.ts`, `helpers.ts` export lại)".
- Dòng "Cắt mạng", phần `holdState`: thêm "`after` không được là mã khung state (ném lỗi); một khung khớp mới trong lúc đang
  giữ kéo dài tới hạn muộn hơn; hết giữ do hẹn giờ quyết định, không so đồng hồ (`HoldQueue` trong
  `tests/e2e/holdQueue.ts`, có unit test), nên không khung nào bị bỏ lại".

**Bước 5.** `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.

## Giao thức

Không đổi schema, message, `Profile`. Không đổi mã sản phẩm.

## Test

**Unit `tests/e2e/holdQueue.test.ts`** (Vitest; `vi.useFakeTimers()` ở `beforeEach`, `vi.useRealTimers()` ở `afterEach`).
`deliver` ghi vào một mảng `out`.

| # | Tên (`it`) | Kiểm |
|---|---|---|
| U1 | passes frames at once when no hold runs | `pass("a")` trả `false`; `out` = `["a"]`; `waiting` 0 |
| U2 | keeps frames for the whole hold and lets them out in arrival order | `hold(100)`; `pass` "a", "b", "c" trả `true`. `advanceTimersByTime(99)`: `out` rỗng, `waiting` 3. +1 ms: `out` = `["a","b","c"]`, `holding` false, `waiting` 0 |
| U3 | **the end is the timer's call: a frame right after it goes straight out, even when the timer fires before the clock says the time is up** | `schedule` tiêm vào chỉ ghi lại `end`, không hẹn gì. `hold(100)`; `pass("a")`; gọi `end()` bằng tay **mà không tăng giờ** (đúng tình huống hẹn giờ chạy sớm). Rồi `pass("b")` phải trả `false`. Kết quả: `out` = `["a","b"]`, `waiting` 0. Thêm `pass("c")` → `out` có "c" ngay |
| U4 | a hold started while another runs lasts until the later end | `hold(100)` lúc 0; `advance(50)`; `hold(300)` (hết lúc 350); `pass("a")`. Lúc 100: `out` rỗng, `holding` true. Lúc 349: rỗng. Lúc 350: `["a"]` |
| U5 | a shorter hold started meanwhile never shortens the running one | `hold(300)` lúc 0; `advance(10)`; `hold(50)`; `pass("a")`. Lúc 60: rỗng. Lúc 300: `["a"]` |
| U6 | after drop() nothing kept is sent, and the end lets nothing out | `hold(100)`; `pass("a")`; `drop()`; `waiting` 0; `advance(100)`: `out` rỗng, `holding` false; `pass("b")` → `["b"]` |
| U7 | a delivery that throws does not stop the others, and nothing stays kept | `deliver` ném khi gặp "a"; `hold(10)`; `pass` "a", "b"; `advance(10)`: "b" đã gửi, `waiting` 0, không lỗi lọt ra ngoài |
| U8 | the invariant: whenever no hold runs, nothing is kept | Kịch bản trộn có seed cố định: 200 bước ngẫu nhiên (`hold(rand 0-50)`, `pass`, `advance(rand 0-20)`, `drop`), dùng một RNG nhỏ trong file (ví dụ mulberry32, seed 99). Sau **mỗi** bước: `holding \|\| waiting === 0`. Cuối cùng `advance(1000)`: `waiting` 0, và `out` chứa mọi khung đã `pass` mà không bị `drop`, đúng thứ tự `pass` |
| U9 | checkHold refuses a state frame code and a bad ms | `checkHold(1, FRAME.ROOM_STATE)` và `checkHold(1, FRAME.ROOM_STATE_PATCH)` ném lỗi. `checkHold(-1, "x")`, `checkHold(NaN, "x")` ném lỗi. `checkHold(0, FRAME.JOIN_ROOM)`, `checkHold(1500, "chestOpened")` không ném |

**E2E chạy lại:**
- `npx playwright test -g "exploring:" --repeat-each=3 --workers=1`: `holdState` mới vẫn tái hiện và qua như T98.
- `npx playwright test -g "party: let a pal go"`.
- `npm run test:e2e` đủ suite: 78 test.

**Đột biến (tester; mỗi cái hoàn tác ngay, diff về sạch; không `git stash`):**

| # | Đổi tạm | Phải hỏng | Chứng minh |
|---|---|---|---|
| M1 | **Trả về cách so cũ** trong `HoldQueue`: `hold` đặt `releaseAt = Date.now() + ms` và hẹn `end`; `pass` giữ khi `waiting > 0 \|\| Date.now() < releaseAt`; `end` chỉ xả | U3: "b" bị giữ, `waiting` 1, không bao giờ ra (kẹt). U8 cũng hỏng bất biến | Cách so đồng hồ cũ kẹt thật khi hẹn giờ chạy trước đồng hồ. U3 tái hiện tất định đúng khe 1 ms mà reviewer đo được |
| M1b | (Chỉ để ghi lại, không bắt buộc) script Node trong scratchpad: 1000 lần `const t = Date.now(); setTimeout(() => record(Date.now() - t < ms), ms)` với `ms` 1-50 | Đếm số lần hẹn giờ chạy khi `Date.now()` chưa tới hạn | Khe đó có thật trên máy này. Ghi tỉ lệ vào `PROGRESS.md` |
| M2 | `end` bỏ điều kiện `active > 0` (xả ở lần kết thúc đầu tiên) | U4, U5 | Lần giữ chồng nhau không bị rút ngắn |
| M3 | `end` xả theo thứ tự ngược (`.reverse()`) | U2, U8 | Thứ tự xả |
| M4 | `drop` không xoá hàng đợi | U6 | Socket đóng không để lại khung |
| M5 | `end` bỏ `try/catch` | U7 | Một lần gửi hỏng không chặn phần còn lại |
| M6 | `checkHold` chấp nhận mã 14 | U9 | Lỗi `after` là khung state hỏng ngay |
| M7 | Bỏ `testMatch` khỏi `playwright.config.ts` | `npx playwright test --list` nạp `holdQueue.test.ts` và báo lỗi (hoặc liệt kê nó) | `testMatch` là cần thiết |
| M8 | Bỏ `"tests/e2e/*.test.ts"` khỏi `vitest.config.ts` | `npm test` ít đi đúng số test của `holdQueue.test.ts` | Vitest thật sự chạy file này |
| M9 | Sản phẩm, tạm: `party.ts` dòng 152, Escape gọi `this.confirmRelease()` thay cho `this.closeConfirm()` | Test thả thú hỏng ở câu `not.toContain("release")` mới (bước 3 của Thiết kế 4). Ghi thêm: chỉ với câu đọc `party().ids` cũ thì dòng 1168 có hỏng không, kết quả 3 lần chạy | Câu kiểm mới bắt được việc huỷ mà vẫn gửi `release`; câu cũ có thể lọt vì bản vá tới sau lần đọc |
| M10 | Sản phẩm, tạm: `keepButton` (dòng 141) gọi `confirmRelease` | Hỏng ở câu `not.toContain("release")` sau 1168 | Như M9, cho đường "Giữ lại" |
| M11 | Trong test, đổi câu ở bước 5 của Thiết kế 4 thành `toHaveLength(0)` | Hỏng | Bản ghi thật sự thấy `release` (các câu "không có" không rỗng) |
| M12 | `helpers.ts`: route không gọi `kept.drop()` khi đóng | Không có test e2e nào hỏng. Ghi lại: `drop` chỉ dọn bộ nhớ, U6 kiểm logic của nó | Ranh giới phủ test |

## Tiêu chí hoàn thành

- [ ] `tests/e2e/holdQueue.ts` có `FRAME`, `checkHold`, `HoldQueue` đúng Thiết kế 2, không import Playwright hay SDK.
- [ ] `helpers.ts` không còn `releaseAt` hay `Date.now()` trong `openWithSwitch`. Dùng `HoldQueue` và `checkHold`; export lại
      `FRAME`; `drop()` khi đóng; thứ tự xử lý trong `server.onMessage` đúng Thiết kế 3.
- [ ] JSDoc `openWithSwitch` ghi `used` gồm `hung`, `flapped`, `held`; `after` không được là mã khung state (ném lỗi); hành vi
      khi giữ chồng nhau. JSDoc `SwitchUse` cập nhật.
- [ ] `holdQueue.test.ts` có U1-U9 và chạy trong `npm test`. `playwright.config.ts` có `testMatch: "**/*.spec.ts"`;
      `npx playwright test --list` vẫn 78 test, 8 file.
- [ ] Test thả thú có `recordSends` từ trước lần bấm đôi; 3 câu `not.toContain("release")` (sau 1132, sau 1168, trước khối
      bàn phím); đúng một `release` sau xác nhận bằng bàn phím. Đoạn ghi tin viết tay 1234-1241 đã bỏ; hai câu kiểm `throw`
      giữ nguyên.
- [ ] Ngoài các thay đổi trên, thân các test e2e không đổi (reviewer so `git diff 4070ad7`).
- [ ] M1 hỏng U3 (kẹt tái hiện tất định). M2-M11 cho đúng kết quả ở bảng. M1b, M12 ghi vào `PROGRESS.md`.
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` qua. Riêng flake đã biết `boss bar (phone upright,
      notch)` (T63) được chạy lại một lần và ghi chú.
- [ ] `docs/architecture.md` cập nhật ba dòng theo bước 4.
- [ ] Không sửa file nào trong `packages/`. Các đột biến sản phẩm M9, M10 đã hoàn tác.

## Rủi ro, câu hỏi mở

- **Vitest nạp file trong `tests/e2e`:** chỉ `*.test.ts`. Hiện chỉ có `holdQueue.test.ts`, và nó chỉ import `holdQueue.ts`
  thuần. Nếu sau này ai đặt file `*.test.ts` import `@playwright/test` ở đây, Vitest sẽ hỏng. Chú thích ở `vitest.config.ts`
  và tài liệu nói rõ: spec Playwright là `*.spec.ts`.
- **`testMatch`** chỉ đổi cách Playwright tìm file. Cả 8 spec đều tên `*.spec.ts` (đã kiểm), nên số test không đổi. Tiêu chí
  `--list` canh việc này.
- **Bản ghi tin từ sớm** trong test thả thú chứa thêm các tin trước đó. Đã kiểm không có `throw` nào trước phím E ở dòng 1244,
  nên các câu kiểm `throw` giữ nghĩa.
- Không có lỗi sản phẩm. Không có mục "CHẶN:".

## Đề xuất cho `TASKS.md` (agent chính)

- Khi xong: đánh dấu T99 `[x]` kèm mã commit.
- **T20:** bỏ mục "đoạn ghi tin gửi đi" khỏi phần "Gộp helper e2e bị chép lại", vì T99 đã thay đoạn ghi tin viết tay của test
  `party: let a pal go…` bằng `recordSends`. `party()`, `send()` của test đó vẫn là việc của T20.
