# PLAN: T100c Dọn nhỏ sau T100b

Code đọc ở `f84fc7e`. Nguồn:
- dòng T100c trong `TASKS.md`;
- `git show 67ef400:REVIEW.md` (T100b), góp ý 1, 2, 3;
- `git show 604dbba:REVIEW.md` (T94b), hai góp ý về test sảnh.

Một vòng coder, một commit. Chỉ client và test, không đổi server, schema, message hay `ToastQueue`. `docs/design/hud.md` (đoạn "Từ T100b, cột trái đổi cỡ…") đã được game-designer sửa.

## Mục tiêu

- **Bỏ sự kiện lỗi trên `window`.** Khi cột trái đổi cỡ trong lúc có thông báo, trình duyệt không còn phát `error` "ResizeObserver loop completed with undelivered notifications". Hiện nó vô hại, nhưng sẽ thành nhiễu khi thêm báo lỗi (`window.onerror`, Sentry).
- **Chú thích khớp luật mới** (`shrink` cả khi cột trái đổi cỡ).
- **Hai test e2e chặt hơn:** câu cuối của E2, và test sảnh không tải lại.

Người chơi không thấy khác: thông báo thừa vẫn về hàng chờ, chỉ chậm hơn một khung hình.

## Phạm vi

**Làm:**
- `packages/client/src/ui/hud.ts`
- `packages/client/src/ui/toastQueue.ts` (chỉ chú thích)
- `tests/e2e/multiplayer.spec.ts` (E1, E2)
- `tests/e2e/reconnect.spec.ts` (test sảnh)
- `docs/architecture.md`

**Không làm:**
- Không đổi luật đếm chỗ (`toastRoom`), CSS hay logic `ToastQueue`.
- Không đổi listener `resize` của cửa sổ.
- Không sửa góp ý 4 của T100b (khe gấp đôi khi ô nhiệm vụ rỗng): reviewer đã ghi là không đáng sửa.

## Thiết kế

### 1. Dời việc vẽ lại khỏi callback `ResizeObserver`

**Nguyên nhân:** callback gọi `layoutChanged`, tức `measureSlots` → `shrink`/`update` → `renderToasts`. `renderToasts` sửa DOM trong `.hud-left` ngay trong lượt giao thông báo của `ResizeObserver`. Phần tử bị đổi cỡ lần nữa ở cùng lượt, nên trình duyệt hoãn thông báo đó và phát `error` trên `window`.

**Cách sửa: cờ cho `tickToasts`, không dùng `requestAnimationFrame`.**
- `ResizeObserver` chỉ đặt `this.columnResized = true`.
- `tickToasts` (gọi mỗi khung từ `Game`, `Game.ts:418`) thấy cờ thì xoá cờ, rồi làm việc `layoutChanged` vẫn làm.
- Vì sao chọn cờ:
  - Không cấp phát gì: callback là một arrow tạo một lần trong constructor, chỉ gán boolean.
  - Không thêm vòng `requestAnimationFrame` riêng: mọi thay đổi thông báo theo khung đã nằm ở `tickToasts`.
  - `tickToasts` chạy trong ticker của PixiJS (một callback `requestAnimationFrame`), tức trước bước bố cục của khung đó. Thay đổi DOM ở đó được `ResizeObserver` thấy ở lượt đầu, không thành "loop".
- Callback mới không đổi DOM, nên không còn lỗi. Lần đổi cỡ do `renderToasts` gây ra chỉ đặt cờ lần nữa. Khung sau đếm lại và không đổi gì: số chỗ không phụ thuộc số thông báo (reviewer T100b, điểm 2).

**Listener `resize` của cửa sổ vẫn gọi ngay**, vì:
- sự kiện `resize` không nằm trong lượt `ResizeObserver`, nên không gây lỗi;
- giữ nguyên các mốc 1000 ms của test xoay máy T31 (`toasts.spec.ts:95,112,114`).

Khi cửa sổ đổi cỡ mà cột cũng đổi cỡ, khung sau đếm lại một lần nữa. Vô hại: lần đó chỉ đọc bố cục trên màn dọc ≥ 790 px, và thường không đổi gì.

**Độ trễ:** thêm đúng một khung so với trước.
- Probe T100b đo khoảng 30 ms từ lúc chữ nhiệm vụ đổi tới lúc thông báo về hàng chờ.
- Dù Chromium vẽ WebGL bằng phần mềm (một khung có thể tới khoảng 100-200 ms khi 2 worker), vẫn còn dư xa so với `expect.poll` 1500 ms của E2.
- Không đổi mốc 1500 ms: mốc đó là thứ bắt M4 của T100b (đợi 5 s thì thông báo tự hết giờ).

**Tab ẩn:** khi tab ẩn, `requestAnimationFrame` dừng, nên cờ chờ tới khi tab hiện lại. Không sao: lúc đó thông báo cũng không hết giờ hay hiện thêm (cũng do `tickToasts`), và không ai nhìn.

### 2. Chú thích theo luật mới

"`shrink` chỉ khi màn hình đổi cỡ" thành "`shrink` chỉ khi màn hình hoặc cột trái đổi cỡ". Chi tiết ở bước 2 và 4 dưới đây.

### 3. Câu cuối của E2

`toContainText("Hạ được trùm")` trên `.hud-toasts` cũng khớp với phần tử `.out` đang mờ (còn trong DOM 200 ms). Câu kiểm phải nhắm thông báo đang hiện thật.

### 4. Test sảnh không tải lại

- **Chờ `#join-btn:enabled`, không chờ `#lobby` hiện.** `#lobby` có sẵn trong HTML trước khi `main.ts` chạy. Nút "Vào chơi" mở khoá thì `main.ts` đã chạy xong, nên listener `pageshow` ở cấp module chắc chắn đã gắn.
- **Đếm `framenavigated` của khung chính, không đếm `load`.** Nó thấy việc tải lại sớm hơn khoảng 25 ms (reviewer T94b đo 23-44 ms, còn `load` là 43-60 ms).
- **Chỗ cần lưu ý:** `framenavigated` cũng đếm `history.replaceState`. Sảnh ở `/` chưa bấm gì thì không gọi `setAddress` nào (`main.ts`: `setAddress` chỉ gọi từ `rememberWorld`, `dropWorldFromAddress`, nút quay lại). Vì vậy đếm này không báo nhầm.
- Nếu tester thấy nó báo nhầm, không được nới test: ghi lại `frame.url()` của lần đếm để chẩn đoán.

## Kế hoạch triển khai

**1. `packages/client/src/ui/hud.ts`**
- Thêm trường kèm JSDoc tiếng Anh:
  ```ts
  /** The left column changed size since the last frame: `tickToasts` counts the places again (T100c). */
  private columnResized = false;
  ```
- Dòng 140: `new ResizeObserver(() => { this.columnResized = true; }).observe(this.left);`.
- Sửa chú thích dòng 139 thành ý: "The column grows (a longer quest, a wrapped status): two toasts may no longer fit above my name (T100b). Only a flag here: changing the toasts inside the observer's callback resizes the column again in the same pass, and the browser reports a 'ResizeObserver loop' error on `window` (T100c)."
- `layoutChanged` nhận thời điểm: `private layoutChanged(now: number)`, bỏ dòng `const now = performance.now();`. Listener `resize` (dòng 138) gọi `this.layoutChanged(performance.now())`.
- `tickToasts`:
  ```ts
  tickToasts(now: number) {
    if (this.columnResized) {
      this.columnResized = false;
      this.layoutChanged(now);
      return;
    }
    // (two existing lines unchanged)
  }
  ```
  `layoutChanged` đã gồm `measureSlots`, `shrink` và `update`, nên `return` không bỏ sót việc gì của khung. `now` của `tickToasts` cùng đồng hồ với `performance.now()`, vì `update`/`push` của cùng hàng đợi đã dùng chung hai nguồn.
- Sửa JSDoc của `measureSlots` (dòng 301-303): "…when the screen is resized (T31) and, on the next frame, when the left column changes size (T100b, T100c)."
- Sửa JSDoc của `tickToasts`: "Call every frame: counts the places again after the left column changed size, expires toasts and shows waiting ones (does nothing when idle)."

**2. `packages/client/src/ui/toastQueue.ts`** (chỉ chú thích)
- JSDoc lớp, dòng 84: "`shrink` (the screen was resized)" thành "`shrink` (the screen or the HUD's left column changed size, so fewer fit)".
- JSDoc `shrink`, dòng 147: "The screen got smaller:" thành "Fewer toasts fit (the screen got smaller, or the left column grew):".

**3. `tests/e2e/multiplayer.spec.ts`**
- Helper cấp module, đặt cạnh `BOSS_QUEST`, có JSDoc:
  ```ts
  /**
   * Counts the "ResizeObserver loop" error events the page reports on `window` from now on (T100c). They reach neither the
   * console nor `pageerror`, so only a listener sees them. Returns a reader.
   */
  async function watchResizeLoops(page: Page): Promise<() => Promise<number>> {
    await page.evaluate(() => {
      (window as any).__resizeLoops = 0;
      window.addEventListener("error", (e) => {
        if (/ResizeObserver loop/.test(e.message)) (window as any).__resizeLoops++;
      });
    });
    return () => page.evaluate(() => (window as any).__resizeLoops as number);
  }
  ```
  `Page` đã được import trong file thì dùng, chưa có thì thêm `type Page` vào import `@playwright/test`.
- **E1** ("toasts (upright phone, notch): beating the boss…", dòng 3281):
  - ngay sau `page.waitForFunction(... frames > 0)`: `const resizeLoops = await watchResizeLoops(page);`;
  - cuối test: `expect(await resizeLoops(), "a 'ResizeObserver loop' error on window").toBe(0);`.
- **E2** ("toasts (upright phone 390×844): when the column grows…", dòng 3337):
  - gắn như E1;
  - thay câu cuối (dòng 3374) bằng:
    ```ts
    await expect(page.locator(".hud-toasts > .toast:not(.out)", { hasText: "Hạ được trùm" })).toHaveCount(1, { timeout: 10_000 });
    ```
  - rồi `expect(await resizeLoops(), "a 'ResizeObserver loop' error on window").toBe(0);`.
  - Câu kiểm lỗi đặt sau khi thông báo đã quay lại: lúc đó đã đi qua cả `shrink` lẫn `update` hiện thông báo chờ, hai lúc từng gây lỗi.

**4. `tests/e2e/reconnect.spec.ts`**, test "a lobby that has not joined a world does not reload…" (dòng 436)
- Dòng 438 thành `await page.locator("#join-btn:enabled").waitFor();`.
- Dòng 439-440 thành:
  ```ts
  // A reload shows first as a navigation of the main frame (about 25 ms before "load"). The lobby at "/" changes no address
  // by itself (no replaceState), so every navigation counted here is a reload.
  let navigations = 0;
  page.on("framenavigated", (frame) => frame === page.mainFrame() && navigations++);
  ```
- Dòng 444 thành `expect(navigations).toBe(0);`.
- Dòng 445 thành `await expect(page.locator("#join-btn")).toBeEnabled();`.
- Giữ nguyên lời chờ 500 ms và chú thích của nó: kiểm "không có gì xảy ra" thì không có trạng thái nào để chờ (reviewer T94b, điểm 3).

**5. `docs/architecture.md`**, dòng 118 (mục `toastQueue.ts`)
- "`shrink` chỉ khi màn hình đổi cỡ đưa thông báo thừa về hàng chờ" thành "`shrink` chỉ khi màn hình hoặc cột trái đổi cỡ, đưa thông báo thừa về hàng chờ".
- Ngay sau "(`layoutChanged`, `resize` và `ResizeObserver`, T100b)" thêm: "; `ResizeObserver` chỉ đặt cờ, `tickToasts` đếm lại ở khung sau, vì đổi DOM trong callback làm trình duyệt báo lỗi 'ResizeObserver loop' trên `window` (T100c)".

## Giao thức

Không đổi `schema.ts`, `messages.ts` hay `Profile`.

## Test

- **Unit:** không đổi. `ToastQueue` chỉ đổi chú thích.
- **E2E:**
  - E1, E2 có thêm câu kiểm lỗi; E2 có câu cuối chặt hơn; test sảnh dùng `framenavigated`.
  - Chạy:
    1. `npx playwright test tests/e2e/multiplayer.spec.ts -g "beating the boss while two toasts|when the column grows" --repeat-each 5 --workers=2`
    2. `npx playwright test tests/e2e/reconnect.spec.ts -g "has not joined a world"`
    3. `npx playwright test tests/e2e/toasts.spec.ts` (T31, các mốc 1000 ms của cửa sổ)
    4. `npm run test:e2e`

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Phải hỏng |
|---|---|---|
| M1 | `hud.ts`: callback `ResizeObserver` gọi lại `this.layoutChanged(performance.now())` ngay (như HEAD) | E2 ở "a 'ResizeObserver loop' error on window". Tester ghi thêm E1 có hỏng không (reviewer T100b chỉ đo trên đường E2), không bắt buộc. |
| M2 | `hud.ts`: `tickToasts` bỏ nhánh `columnResized` (cờ được đặt nhưng không ai đọc) | E2 ở `expect.poll` 1500 ms (thông báo thừa không về hàng chờ) |
| M3 | Đặt lại câu cuối của E2 về `.hud-toasts` + `toContainText`, đồng thời `shrink` không đưa thông báo về hàng chờ (`toastQueue.ts`: bỏ dòng `this.enqueue(gone.text, gone.level, now);`) | Câu mới hỏng ("Hạ được trùm" không bao giờ hiện lại). Ghi xem câu cũ có lọt không, để thấy sự khác nhau; không bắt buộc. |
| M4 | `main.ts`: bỏ điều kiện `if (joinedAWorld)` (sảnh cũng tải lại) | Test sảnh, ở `expect(navigations).toBe(0)` |

## Tiêu chí hoàn thành

- [ ] Callback `ResizeObserver` không đổi DOM, chỉ đặt cờ. `tickToasts` đếm lại ở khung sau, không tạo object mỗi khung. Listener `resize` của cửa sổ vẫn đếm ngay.
- [ ] E1 và E2 kiểm không có lỗi "ResizeObserver loop" trên `window`. M1 làm E2 hỏng, M2 làm E2 hỏng.
- [ ] Câu cuối của E2 nhắm `.hud-toasts > .toast:not(.out)` có chữ "Hạ được trùm".
- [ ] Test sảnh chờ `#join-btn:enabled` và đếm `framenavigated` của khung chính. M4 làm nó hỏng.
- [ ] JSDoc `toastQueue.ts` (lớp và `shrink`), JSDoc `hud.ts` (`measureSlots`, `tickToasts`) và `architecture.md` theo luật mới. `hud.md` đã sửa.
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch; `toasts.spec.ts` (T31) vẫn qua.

## Rủi ro, câu hỏi mở

- **Lỗi có thể không xảy ra ở E1 trên HEAD.** Khi đó câu kiểm ở E1 chỉ là canh cửa cho sau này. Vẫn giữ: rẻ, và E1 đi qua lúc thanh trùm ẩn (cột đổi chữ nhiệm vụ).
- **Một khung hình chậm.** Nếu E2 chập chờn ở `expect.poll` 1500 ms, tester ghi độ trễ đo được (từ lúc chữ nhiệm vụ đổi tới lúc còn 1 thông báo). Không nới mốc 1500 ms, vì nó là thứ bắt M2.
- Không có mục "CHẶN:".
