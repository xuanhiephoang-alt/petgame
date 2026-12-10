# PLAN: T20d Bấm chuột vào nút đang có focus do phím vẫn dừng phím thế giới

Code đọc ở `823a8b6` ("Start T20d"). Nguồn:
- dòng T20d trong `TASKS.md`;
- `REVIEW.md` của commit T20c (`f16d29b`), mục "Góp ý không bắt buộc".

## Mục tiêu

`docs/design/hud.md` ghi "Bấm chuột hay chạm vào nút trong bảng không làm tạm dừng". Hiện câu này sai ở một chỗ, có từ T19:
- Người chơi Tab tới một nút trong bảng, nên phím thế giới dừng.
- Rồi họ bấm chuột hoặc chạm vào **chính nút đó**.
- Nút đã có focus nên không có `focusin`, `keyFocused` giữ nguyên, và phím thế giới vẫn dừng.

Ví dụ: Space không đánh mà bấm lại nút, W không đi. Người chơi đã chuyển sang chuột, nên phím phải chạy lại.

Kèm theo: `redraw()` của test "a redraw keeps how the focus got there…" phải đợi bảng vẽ lại thật, để đột biến không lọt.

## Phạm vi

- **Làm:**
  - một dòng trong `Keyboard` (`ui/keyboard.ts`);
  - một e2e mới;
  - siết `redraw()` và bỏ `blur` thừa trong test có sẵn;
  - tài liệu.
- **KHÔNG làm:**
  - không đổi `focusByKeyboard`, `FocusOrigin`, `refocus`, `worldKeysPaused`, `party.ts`;
  - không đổi luật hộp xác nhận (`dialogOpen` dừng phím bất kể focus);
  - không đổi `press.ts`.

## Thiết kế

**Luật mới.** Mọi `pointerdown` (chuột, chạm, bút; nút nào của chuột cũng vậy; ở đâu cũng vậy: trong bảng, nút HUD, thế giới) làm **focus hiện tại thôi tính là do phím**. Phím thế giới chạy lại, cho tới khi một phím đưa focus tới chỗ mới: Tab, hoặc Escape/Enter làm bảng trả focus.

Trong code: listener `pointerdown` có sẵn (`keyboard.ts:76`, đang đặt `lastInputKey = false`) đặt thêm `keyFocused = null`.

**Từng trường hợp:**

| Trường hợp | Trước | Sau |
|---|---|---|
| Tab tới nút X, bấm chuột hoặc chạm vào X | dừng (lỗi) | chạy |
| Tab tới X, bấm chuột vào nút Y khác trong bảng | chạy (có `focusin` với `lastInputKey = false`) | chạy (không đổi) |
| Tab tới X, bấm vào thế giới (canvas, không nhận focus) | chạy (focus về `body`) | chạy (không đổi) |
| Tab tới X, chạm nút HUD dùng `onPress` (Đánh, Bắt…). `press.ts` gọi `preventDefault` ở `pointerdown`, nên trình duyệt có thể không dời focus | có thể vẫn dừng | chạy, dù focus có dời hay không |
| Hộp xác nhận đang mở | dừng (`dialogOpen`) | dừng (không đổi) |
| Bấm chuột vào X rồi Tab | dừng (Tab có `focusin` do phím) | dừng (không đổi) |

**Quan hệ với luật T19.** Đây là cách làm đúng câu T19 đã viết: focus chỉ "do phím" khi thao tác gần nhất đưa nó tới đó là phím. Một cú bấm chuột sau đó là thao tác mới, dù focus không dời.

**Quan hệ với luật `refocus` (T20b/T20c).**
- `refocus` thừa hưởng `previousByKeyboard = keyFocused !== null`.
- Sau cú bấm, `keyFocused` là `null`, nên lần vẽ lại kế tiếp giữ nguồn gốc "chuột": phím vẫn chạy.
- Trước đây lỗi này còn lan: Tab, rồi bấm chuột vào cùng nút, rồi vẽ lại, thì phím vẫn dừng mãi.
- Không cần đổi `focusByKeyboard`: hàm đó quyết định ở `focusin`. Luật mới xảy ra ở `pointerdown`, không có nhánh nào để quyết.

**Không thêm hàm thuần.** Thay đổi là một phép gán, không có nhánh. Bọc nó vào một hàm thuần thì unit test chẳng thử được gì. Lớp `Keyboard` cần DOM, mà project không có môi trường DOM cho Vitest. Vì vậy kiểm bằng e2e trên trình duyệt thật, cả chuột lẫn chạm, cộng đột biến.

**Chuột phải** cũng tính như cũ (`lastInputKey` đã thế): người chơi đang cầm chuột. Ngoài ra không có ngoại lệ nào khác.

## Kế hoạch triển khai (coder)

1. **`packages/client/src/ui/keyboard.ts:76`:** listener `pointerdown` thành:
   ```ts
   // A press of any pointer is a new input: even on the element the keyboard focused (no focusin then), the focus is
   // no longer the keyboard's, so the world's keys run again (T20d).
   window.addEventListener("pointerdown", () => {
     this.lastInputKey = false;
     this.keyFocused = null;
   }, true);
   ```
   Sửa JSDoc của `keyFocused`: "…else null; a pointerdown anywhere also clears it".
2. **`tests/e2e/multiplayer.spec.ts`, test "a redraw keeps how the focus got there…" (1463):**
   - **Siết `redraw()`:**
     ```ts
     // Marks the focused card button, then waits for a focused card button without the mark: the panel was drawn again.
     const redraw = async () => {
       expect(await page.evaluate(() => !!document.activeElement?.closest(".pals-panel .party-card"))).toBe(true);
       await page.evaluate(() => ((document.activeElement as HTMLElement).dataset.old = "1"));
       await sendFrom(page, "debug:xp", { amount: 1 });
       await page.waitForFunction(() => {
         const a = document.activeElement as HTMLElement | null;
         return !!a?.closest(".pals-panel .party-card") && a.dataset.old === undefined;
       });
     };
     ```
     - Xoá `xps()` nếu không còn dùng.
     - Cả ba lần gọi `redraw()` đều diễn ra khi focus ở một nút trên thẻ. Câu `expect` đầu hàm canh điều đó.
   - **Bỏ đoạn `blur` T20c thêm** (chú thích "Leave nothing focused, so a click below lands on a button that did not have the focus already." và dòng `evaluate(... blur())` sau nó). Với luật mới, cú bấm là của chuột dù nút có focus sẵn hay không, nên không cần né nữa.
   - **Giữ** hai `await blur();` trong hai đoạn "vanished". Chúng cần để nút biến mất mà không có `refocus` đặt nút thay thế, vì focus không còn trong bảng. Đó là điều hai đoạn này kiểm.
3. **E2E mới**, đặt ngay sau test trên: "party: a click or a tap on the button the keyboard focused gives the world's keys back".
   - Một trang desktop có cả chuột lẫn chạm: `join(browser, "Pointer", "/", { viewport: { width: 1280, height: 720 }, hasTouch: true })`.
   - Chuẩn bị:
     - `waitForWorld`, chờ `frames > 0`;
     - `givePal` leafkit và emberpup, poll `partyOf` có 2 con;
     - `sent = await recordSends(page)`;
     - `paused()` như test trên;
     - mở bảng bằng `.party-btn` (tap).
   - `byKey` đưa focus tới "Thả bớt" bằng phím thật, rồi poll `paused()` là `true`:
     ```ts
     const byKey = async () => {
       await page.locator(".party-btn").focus();
       await page.keyboard.press("Tab");
       await expect(toggle).toBeFocused();
       await expect.poll(paused).toBe(true);
     };
     ```
     `.party-btn` đứng ngay trước bảng trong DOM (`parent.append(button, panel, confirm)`). Nếu thứ tự thật khác thì sửa số lần Tab và ghi lý do, không thay bằng `focus()` lên chính nút cần kiểm.
   - Các đoạn:
     - **(A) Chuột vào đúng nút đó.** `byKey()`, rồi `toggle.click()`: chế độ thả bật, nút vẫn có focus (`toBeFocused`), `paused()` là `false`. Bấm `toggle.click()` lần nữa để tắt.
     - **(B) Chạm vào đúng nút đó.** `byKey()`, rồi `toggle.tap()`, rồi `paused()` là `false`. Lại `tap()` để tắt.
     - **(C) Cùng nút rồi bảng vẽ lại.**
       - Tab thêm hai lần từ "Thả bớt" (✕, rồi nút dùng được đầu tiên của thẻ đầu), poll `paused()` là `true`.
       - Bấm chuột vào chính nút đang có focus: `page.locator(".pals-panel .party-card .party-action:focus").click()`.
       - Hành động của nút đổi việc của con đó, nên bảng vẽ lại. Đợi bảng vẽ lại bằng cách đánh dấu như `redraw()` (đánh dấu trước khi bấm).
       - Rồi `paused()` là `false`, và `page.keyboard.press(" ")` làm `sent` có `"attack"`.
     - **(D) Chạm nút HUD ngoài bảng.** `byKey()`, rồi `page.locator(".btn-attack").tap()`, rồi `paused()` là `false`. Lớp `touch` đã bật sau các lần `tap`. Nếu `.btn-attack` không hiện ở 1280×720 có cảm ứng, dùng `.btn-capture` hoặc bỏ đoạn D và ghi lý do. D là kiểm hồi quy, không phải chứng cứ chính.
4. **Tài liệu:**
   - **`docs/design/hud.md`**, mục "Bàn phím khi hộp thoại hoặc bảng giữ focus", sau gạch đầu dòng "Bấm chuột hay chạm vào nút trong bảng không làm tạm dừng", thêm:
     > - Kể cả bấm hay chạm vào đúng nút đang có focus do phím (T20d): mọi lần nhấn chuột, chạm hay bút, ở đâu cũng vậy, làm focus hiện tại thôi tính là do phím, nên phím thế giới chạy lại. Muốn bảng giữ phím lần nữa thì Tab (hoặc một phím làm bảng trả focus). Lần vẽ lại sau đó giữ nguồn gốc "chuột" như mọi focus do chuột.
   - **`docs/architecture.md`**, dòng `keyboard.ts`: thêm "; `pointerdown` ở bất kỳ đâu xoá focus do phím (T20d)".

## Giao thức

Không đổi.

## Test

- **E2E mới:** 1 test, nên **80 → 81**.
- **E2E siết:** `redraw()` và bỏ một `blur` trong "a redraw keeps…".
- **Unit:** không thêm (lý do ở phần Thiết kế). `keyboard.test.ts` và `party.test.ts` phải qua mà không sửa.

### Đột biến (tester áp tạm, chạy, ghi kết quả, hoàn tác; `git diff` phần sản phẩm sạch)

Lệnh:
```
npx playwright test -g "gives the world's keys back|a redraw keeps how the focus" --workers=1
```

| # | Đột biến | Phải hỏng ở |
|---|---|---|
| MD1 | Bỏ `this.keyFocused = null;` mới (tức code T20c) | test mới ở (A) `paused()` là `false`; cả (B), (C) cũng hỏng nếu chạy riêng |
| MD2 | Chỉ xoá khi chuột: `(e) => { this.lastInputKey = false; if (e.pointerType === "mouse") this.keyFocused = null; }` | test mới ở (B) (chạm). Chứng minh đường chạm được kiểm |
| MD3 | `putFocus` (`ui/party.ts`) gọi `el.focus()` thay `refocus(el)` (M2 của T20c), chạy `--repeat-each=5` | "a redraw keeps…" hỏng **5/5** ở `paused()` là `false` sau chuột, W, `redraw()`. Trước khi siết `redraw()`, đột biến này có lúc lọt |
| MD4 | `previousByKeyboard: false` (M4 của T20c), `--repeat-each=5` | "a redraw keeps…" hỏng 5/5 ở "Reached with Tab, then a redraw" |
| MD5 | `render()` bỏ gọi `putFocus` | "a redraw keeps…" hỏng ở `waitForFunction` của `redraw()` (hết giờ): `redraw()` chỉ qua khi bảng thật sự đặt lại focus vào nút mới |

Ngoài e2e: `npx vitest run packages/client/src/ui/keyboard.test.ts packages/client/src/ui/party.test.ts` qua, không sửa.

## Tiêu chí hoàn thành

- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` đều qua, có "Kiểm thử vòng N: PASS" trong `PROGRESS.md`.
- [ ] `npx playwright test --list` báo **81 test**.
- [ ] `keyboard.ts`: listener `pointerdown` đặt cả `lastInputKey = false` lẫn `keyFocused = null`. `focusByKeyboard`, `FocusOrigin`, `refocus` giữ chữ ký; `keyboard.test.ts` không đổi.
- [ ] `redraw()` đợi nút có focus mới (không còn chỉ đợi XP). Đoạn "Leave nothing focused…" đã bỏ; hai `blur()` trong đoạn "vanished" còn.
- [ ] Test mới có (A) chuột và (B) chạm vào đúng nút do phím, và (C) cùng nút rồi vẽ lại. (D) có, hoặc có lý do bỏ.
- [ ] `hud.md` và `architecture.md` có các câu ở bước 4.
- [ ] `PROGRESS.md` có kết quả MD1-MD5, mỗi cái hỏng đúng chỗ.
- [ ] Chỉ đổi `ui/keyboard.ts`, `tests/e2e/multiplayer.spec.ts`, `docs/design/hud.md`, `docs/architecture.md` và các file làm việc.

## Rủi ro, câu hỏi mở

- **Thứ tự Tab giả định** `.party-btn` → "Thả bớt" → ✕ → nút đầu của thẻ. Sai thì sửa số lần Tab, ghi lý do; không thay bằng `focus()` lên nút cần kiểm.
- **Không có câu hỏi CHẶN.**
