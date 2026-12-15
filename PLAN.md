# PLAN: T95 Dọn nhỏ sau T31

Code đọc ở `b7e5a1a`. Nguồn:
- dòng T95 trong `TASKS.md`;
- `git show e101d4d:REVIEW.md` (T31), góp ý 1-4;
- `git show 067edfd:REVIEW.md` (T100c), góp ý về `architecture.md`.

Một vòng coder, một commit. `docs/design/hud.md` đã được game-designer sửa cho cả 3 mục thiết kế (xem "Đối chiếu").

## Mục tiêu

- **Đếm đúng ngay lúc đổi cỡ.** Màn dọc thấp đi mà cột trái không đổi cỡ (thanh địa chỉ hiện ra, cửa sổ thấp đi) thì số chỗ thông báo được tính bằng cỡ mới ngay lúc đổi cỡ. Không còn thông báo thứ hai đè tên mình tới khi hết giờ.
- **Dọn còn lại:** tài liệu đọc dễ hơn, ca tràn hàng chờ được ghi rõ, test server tách đôi.

## Đối chiếu từng mục với code hiện tại

### (1) Đo lại sau `resize`: còn đúng, và cờ T100c không giải quyết được

**Nguồn trễ thật.** `toastRoom` trên màn dọc ≥ 790 px đọc hai thứ:
- **Chỗ bắt đầu thông báo:** đo DOM, nên luôn mới. Thanh trùm từ T100b chỉ còn do CSS đặt chỗ, không có `fit` tính bằng JS.
- **Mép trên tên mình:** `restingNameTop(stage.height, stage.camera.zoom, …)` (`hudBridge.ts:56-58`). Hai số này chỉ đổi trong `Stage.resize()`, chạy từ sự kiện `resize` của renderer PixiJS. `ResizePlugin` của PixiJS 8.22 nghe `resize` của cửa sổ rồi mới đổi cỡ trong một `requestAnimationFrame` (`node_modules/pixi.js/lib/app/ResizePlugin.mjs:29-34`). Vì vậy, trong listener `resize` của `Hud`, `stage.height` và `zoom` vẫn là cỡ cũ.

**Vì sao cờ `columnResized` của T100c không đủ:**
- Cờ chỉ được đặt khi `.hud-left` đổi cỡ. Cột neo trên, rộng theo `100vw`, không có gì theo chiều cao. Đổi cỡ chỉ theo chiều cao (thanh địa chỉ, bàn phím ảo, kéo cửa sổ) không làm cột đổi cỡ, nên cờ không bao giờ được đặt.
- Khi xoay máy, cột thường đổi rộng nên cờ có được đặt. Đó là lý do lỗi này chỉ còn ở ca đổi chiều cao.

**Vì sao "đặt cờ trong listener `resize`" cũng không đủ.** Thứ tự trong khung N, khi sự kiện `resize` tới:
1. Listener `resize` chạy (đặt cờ).
2. Các callback `requestAnimationFrame` chạy theo thứ tự đăng ký. Ticker PixiJS đã đăng ký từ khung trước (`Ticker.mjs:128`), nên chạy trước: `tickToasts` đọc cờ ngay lúc này, vẫn với `stage.height` cũ.
3. Sau đó mới tới `ResizePlugin.resize()` vừa xếp hàng.

Cờ bị tiêu ở khung N với cỡ cũ. Muốn dùng cờ thì phải đặt nó trong sự kiện `resize` của renderer, tức thêm một đường nữa. Bố cục và chỗ thông báo không phụ thuộc lớp vẽ, nên đường đó là thừa.

**Lỗi thấy được** (ví dụ 390 px rộng, ô nhiệm vụ 3 dòng, tóc xoăn và mũ phù thủy):
- Ở 390×915, 2 thông báo vừa (dư khoảng 6 px trở lên).
- Thanh địa chỉ hiện ra, màn còn 390×844: chỉ 1 vừa (E2 của T100b chứng minh 844 với ô 3 dòng là 1).
- Lần đo lúc `resize` dùng `nameTop` của 915, cao hơn khoảng 35 px, nên vẫn cho 2. Không có gì đo lại: hàng chờ rỗng nên không có lần đo mỗi 250 ms, cột không đổi cỡ, và thông báo mới thì chưa có. Thông báo thứ hai đè tên mình khoảng 6 s, tới khi hết giờ.

**Chiều ngược lại** (cao lên, dùng cỡ cũ nên đo thiếu) không cắt oan:
- Cỡ cũ đã vừa với số thông báo đang hiện, nên `shrink` không bớt gì.
- Chỉ chậm hiện cái đang chờ, và lần đo mỗi 250 ms (có hàng chờ) đã sửa việc đó.

**Quyết định: đọc cỡ khung game ngay lúc tính, không đo lại ở khung sau.**
- `nameTop` dùng `clientHeight`/`clientWidth` của phần tử cha của canvas (`#game`). Đó chính là thứ `ResizePlugin` sẽ đọc (`resizeTo: parent`), cùng `Stage.zoomFor`.
- Lần đo trong listener `resize` có sẵn (T31) thành đúng ngay. Không cần cờ hay khung sau, và mọi lần đo khác (`showToast`, mỗi 250 ms) cũng hết lệch.
- Chi phí: `toastFit` đã ép bố cục bằng `getBoundingClientRect`, nên đọc thêm `clientHeight` không tốn thêm lần bố cục nào. Không gọi mỗi khung.
- Khoảng một khung, lúc tên mình còn vẽ theo cỡ cũ, thì số chỗ đã tính theo cỡ mới. Đúng ý: luật là "lúc đứng yên ở cỡ màn hiện tại".
- **Đã cân nhắc:**
  - (a) Đặt cờ trong `resize` của cửa sổ: không đủ (xem trên).
  - (b) Đặt cờ trong `resize` của renderer, đếm ở khung sau: được, nhưng lần đo ngay lúc `resize` vẫn sai trong một khung, và thêm một đường gọi từ `Game` sang `Hud`.

### (2) `hud.md`: ca hàng chờ đầy — đã ghi, và sửa lại cách hiểu

Tôi chạy thử `ToastQueue` bằng `tsx`:
- 6 thông báo mức cao: hiện `[A, B]`, chờ `[C, D, E, F]`.
- `shrink` xuống 1 chỗ: hiện `[B]`, chờ `[D, E, F, A]`.

Cái **vừa về chờ (A) được giữ**, vì giờ chờ của nó tính từ lúc này. Cái bị bỏ là **C, cái chờ lâu nhất**. Cái vừa về chỉ bị bỏ khi nó yếu hơn mọi cái đang chờ, mà điều đó không xảy ra: thông báo mạnh hơn không phải chờ khi còn một cái yếu hơn đang hiện. `hud.md` (đoạn "Màn hình đổi cỡ…") đã ghi đúng như vậy.

Bước 3 thêm một unit test giữ hành vi này.

### (3) Câu "mờ tại chỗ": đã chuyển

Câu này đã được chuyển xuống cuối đoạn **Chỗ hiện** trong `hud.md`.

### (4) Tách test server chữ phần thưởng trùm: còn nguyên

Test ở `packages/server/src/rooms/GameRoom.test.ts:2082`. Bước 4.

### (5) `architecture.md`, vế "ghim `top`/`width`" sau mệnh đề T100c: còn nguyên

Bước 5.

### Góp ý 5 của T31

"`toasts.spec.ts` có bản chép helper" là việc của T16, không thuộc T95.

## Phạm vi

**Làm:**
- `packages/client/src/game/stage.ts`, `packages/client/src/game/hudBridge.ts`
- `packages/client/src/ui/hud.ts` (chỉ chú thích)
- `packages/client/src/ui/toastQueue.test.ts`
- `packages/server/src/rooms/GameRoom.test.ts`
- `tests/e2e/multiplayer.spec.ts`
- `docs/architecture.md`

**Không làm:**
- Không đổi `toastRoom`, `ToastQueue`, CSS, server, schema hay message.
- Không đổi cờ `columnResized` hay listener `resize` (cả hai vẫn cần).

## Kế hoạch triển khai

**1. `packages/client/src/game/stage.ts`**
- Lưu phần tử cha trong `init`: `this.parent = parent;`, với trường `private parent: HTMLElement | undefined;` kèm JSDoc.
- Thêm hai phương thức, JSDoc tiếng Anh:
  ```ts
  /**
   * The screen height (CSS px) the stage has now or takes at its next resize: its parent's, read now. `height` lags a
   * window resize by up to a frame (PixiJS resizes in a requestAnimationFrame), which is too late for a layout rule
   * checked in the resize event itself (the toast places, T95). Reads layout: not for every frame.
   */
  liveHeight(): number {
    return this.parent ? this.parent.clientHeight : this.height;
  }

  /** The camera zoom for `liveHeight` and the parent's width now (see `liveHeight`). Reads layout: not for every frame. */
  liveZoom(): number {
    return this.parent ? Stage.zoomFor(this.parent.clientWidth, this.parent.clientHeight) : this.camera.zoom;
  }
  ```
- Không đổi `resize()`, `width`/`height` hay `camera.zoom`: vẽ vẫn theo PixiJS.

**2. `packages/client/src/game/hudBridge.ts`**, dòng 56-58:
```ts
return me ? restingNameTop(this.game.stage.liveHeight(), this.game.stage.liveZoom(), me.height) : undefined;
```
- Chú thích dòng 55 thêm ý: "the screen's size as it is now, not as the stage last drew it: in a resize event the stage still has the old one (T95)".
- `hud.ts`: chú thích dòng 139 (listener `resize`) thêm "(with the new size at once: the name's place reads the game's box, not the stage, T95)". Code không đổi.

**3. `packages/client/src/ui/toastQueue.test.ts`**, trong `describe("shrink")` thêm:
```ts
it("with the waiting line full, the toast sent back is kept and the one waiting longest is dropped (T95)", ...)
```
- `places = { room: 2 }`; đẩy 6 cái mức cao `A`…`F` ở `0, 10, …, 50`.
- Kiểm: hiện `["A", "B"]`, chờ `C D E F`.
- `places.room = 1`, `shrink(100)`.
- Kiểm: hiện `["B"]`, `waiting.map((w) => w.text)` là `["D", "E", "F", "A"]`, và `A` có `at` 100.

**4. `packages/server/src/rooms/GameRoom.test.ts`** (`describe("boss")`, dòng 2082)
- Đưa `bossItems`, `sums` và `defeat` lên cấp `describe("boss")`, đặt ngay trước hai `it` mới. Thêm JSDoc cho `defeat`: "Beats the boss with these boss wearables already owned; returns the reward notice's text, checked for kind and no-break spaces."
- Tách thành:
  - `it("the boss reward notice says the resources, each icon held to its number by a no-break space, when nothing is left to win", …)`: câu kiểm hiện ở dòng 2106.
  - `it("the boss reward notice names the one item left to win after the resources", …)`: câu kiểm ở dòng 2109-2110.
- Bỏ `await colyseus.cleanup();` giữa hai trường hợp: `afterEach` chung (dòng 135) đã dọn.
- Không đổi câu kiểm nào.

**5. `docs/architecture.md`**, dòng 118 (mục `toastQueue.ts`)
- Đưa "và ghim `top`/`width` cho thông báo đang mờ" lên ngay sau "(`layoutChanged`, `resize` và `ResizeObserver`, T100b)", rồi mới tới mệnh đề T100c. Đoạn thành:
  > `hud.ts` đếm lại chỗ thông báo khi cửa sổ hoặc cột trái đổi cỡ (`layoutChanged`, `resize` và `ResizeObserver`, T100b) và ghim `top`/`width` cho thông báo đang mờ; `ResizeObserver` chỉ đặt cờ, `tickToasts` đếm lại ở khung sau, vì đổi DOM trong callback làm trình duyệt báo lỗi "ResizeObserver loop" trên `window` (T100c); mép trên tên mình đọc cỡ khung game ngay lúc tính (`Stage.liveHeight`/`liveZoom`), vì PixiJS chỉ đổi cỡ lớp vẽ ở khung sau (T95); …
- Nếu `architecture.md` có mục `stage.ts`, thêm `liveHeight`/`liveZoom` vào đó.

**6. `tests/e2e/multiplayer.spec.ts`**, test mới **E3**, đặt ngay sau E2 ("…when the column grows under two toasts…", dòng 3337):

```
test("toasts (upright phone): when the screen gets shorter and the column does not change, the toast that no longer fits goes back to wait at once", …)
```

1. `test.slow()`. `join(browser, "Hiệp", "/", { viewport: { width: 390, height: 915 }, hasTouch: true, isMobile: true })`, `waitForWorld`, chờ `frames > 0`.
2. Chuẩn bị như E2: `debug:givePal emberpup 8` (chờ `companions.size` 1), `debug:wardrobe`, `setLook curly`, `equip wizardhat`, rồi `expect.poll` ra `"curly wizardhat"`.
3. `debug:quest { index: 3 }`, chờ `.hud-quest` có "Hái 3 bụi quả". Chờ `.hud-toasts > .toast` về 0 (hạn 20 s).
4. Ghi cỡ cột: `const column = () => page.locator(".hud-left").evaluate((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });` và `const before = await column();`.
5. Đẩy `LONGEST_TOASTS` mức cao như E2. `expect(.toast:not(.out)).toHaveCount(2)`, kèm thông điệp "two fit at 390×915". Nếu không vừa thì test này không còn đo đúng ca; tester chọn chiều cao khác, xem Rủi ro.
6. `await page.setViewportSize({ width: 390, height: 844 });`
7. Kiểm `expect(await column(), "the column changed size: the test no longer isolates the resize path").toEqual(before)`. Nếu cột đổi cỡ thì cờ T100c đã che lỗi và test không chứng minh gì.
8. `await expect.poll(() => page.locator(".hud-toasts > .toast:not(.out)").count(), { timeout: 1500 }).toBe(1);`
   - Mốc 1500 ms giống E2: thông báo dài sống khoảng 6 s. Đợi 5 s thì "hết giờ tự nhiên" sẽ làm đột biến lọt.
9. Chờ camera yên (như E2), `nameAndToasts`, rồi `gap ≥ 2` với thông điệp "toast on my name after the screen got shorter".
10. Cái về chờ quay lại: `expect(page.locator(".hud-toasts > .toast:not(.out)", { hasText: "Hạ được trùm" })).toHaveCount(1, { timeout: 10_000 })`.

**Trước khi sửa:** coder hoặc tester chạy E3 trên code cũ (chưa làm bước 1-2) và ghi vào PROGRESS.md rằng nó hỏng ở bước 8 (còn 2 thông báo).

## Giao thức

Không đổi `schema.ts`, `messages.ts` hay `Profile`.

## Test

**Lệnh:**
- `npx vitest run packages/client/src/ui/toastQueue.test.ts packages/server/src/rooms/GameRoom.test.ts -t "shrink|boss reward"`
- `npx playwright test tests/e2e/multiplayer.spec.ts -g "screen gets shorter|column grows|beating the boss while two" --repeat-each 5 --workers=2`
- `npx playwright test tests/e2e/toasts.spec.ts` (T31 xoay máy, mốc 1000 ms)
- typecheck, `npm test`, build, `npm run test:e2e`

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Phải hỏng |
|---|---|---|
| M1 | `hudBridge.ts`: quay về `stage.height`/`stage.camera.zoom` | E3 bước 8 (còn 2 thông báo) |
| M2 | `hud.ts`: bỏ listener `resize` của cửa sổ | E3 bước 8 (không ai đếm lại). Test xoay máy T31 cũng có thể hỏng; ghi lại. |
| M3 | `stage.ts`: `liveHeight` trả `this.height` (giữ `liveZoom`) | E3 bước 8 (zoom không đổi khi chỉ chiều cao đổi, nên chỉ chiều cao quyết định) |
| M4 | `toastQueue.ts` `shrink`: `this.enqueue(gone.text, gone.level, gone.shownAt)` thay cho `now` | Unit T95 ("A" bị bỏ thay cho "C") |
| M5 | `GameRoom.test.ts`: trong trường hợp "nothing left", đổi `sums` mong đợi (ví dụ bỏ `\xa0` đầu) | Chỉ `it` đó hỏng, `it` "one item left" vẫn chạy và qua: chứng minh đã tách |

## Tiêu chí hoàn thành

- [ ] `nameTop` đọc cỡ `#game` ngay lúc tính (`Stage.liveHeight`/`liveZoom`). Vẽ không đổi.
- [ ] E3 hỏng trên code cũ (ghi trong PROGRESS.md) và qua sau khi sửa. Cột không đổi cỡ trong E3. M1, M2, M3 làm E3 hỏng.
- [ ] Unit T95 về hàng chờ đầy có mặt, M4 làm nó hỏng.
- [ ] Test chữ phần thưởng trùm thành hai `it`, câu kiểm không đổi, không còn `cleanup` tay. M5 cho thấy hai `it` độc lập.
- [ ] `architecture.md`: vế "ghim" đứng trước mệnh đề T100c, có câu T95. `hud.md` đã sửa: câu "mờ tại chỗ" ở cuối đoạn, có ca hàng chờ đầy, `nameTop` đọc cỡ hiện tại.
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch; `toasts.spec.ts` vẫn qua.

## Rủi ro, câu hỏi mở

- **Số đo của E3 là ước tính.** Dư khoảng 6 px ở 390×915 suy từ E2: 844 với ô 2 dòng thì 2 vừa; ô 3 dòng cao thêm 29 px; `nameTop` tăng `(915 − 844) / 2` = 35,5 px.
  - Nếu ở 915 chỉ 1 vừa, tester đổi chiều cao bắt đầu (ví dụ 390×932, 390×960) rồi ghi số đo.
  - Không đổi điểm cuối 844, vì E2 đã chứng minh ở đó chỉ 1 vừa.
  - Không nới mốc 1500 ms.
- **`#game` là phần tử cha của canvas** (`Game.ts:219`, `stage.init(container, …)`), cỡ `100vw × 100dvh`. Nếu sau này canvas không còn phủ cả `#game`, `liveHeight` vẫn đúng, vì nó đọc đúng thứ PixiJS đọc.
- Không có mục "CHẶN:".
