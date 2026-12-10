# PLAN: T20c Dọn nhỏ sau T20b

Code đọc ở `6e4a0ba` ("Start T20c"). Nguồn:
- dòng T20c trong `TASKS.md`;
- `REVIEW.md` và `PROGRESS.md` của commit T20b (`754bec3`).

## Mục tiêu

Dọn ba chỗ thừa hoặc sai lời mà reviewer T20b ghi, không đổi hành vi. Có cách giữ lại thông báo lỗi nếu e2e `boss bar (phone upright)` hỏng lần nữa.

## Phạm vi

- **Làm:**
  - sửa một câu chú thích trong e2e;
  - bỏ trường `lastFocused` trong `keyboard.ts`;
  - đổi một dòng `.focus()` vô tác dụng thành một câu kiểm;
  - thêm cách tester theo dõi test thanh trùm.
- **KHÔNG làm:**
  - không đổi luật focus (`focusByKeyboard`, `refocus`, `putFocus`) hay chữ ký hàm;
  - không đổi hai đoạn test "vanished" bên dưới chú thích;
  - không đổi `playwright.config.ts`;
  - không nới bất kỳ test nào, kể cả test thanh trùm;
  - không thêm hay bớt test e2e: vẫn **80 test**.

## Thiết kế

**Vì sao bỏ được `lastFocused`.** Trong `Keyboard`:
- Chỉ một chỗ ghi `keyFocused`: handler `focusin` (`keyboard.ts:83`), và nó gán `byKey ? target : null`.
- Ngay sau đó handler gán `lastFocused = target`.
- Hai trường bắt đầu cùng là `null`. Khi focus rời về `body` thì không có `focusin`, nên không trường nào đổi.

Vậy sau mọi bước, `keyFocused` hoặc bằng `lastFocused`, hoặc là `null`. Suy ra `!!lastFocused && lastFocused === keyFocused` ⇔ `keyFocused !== null`, kể cả lúc đầu (`false` ở cả hai bên) và khi phần tử cũ đã bị gỡ (cả hai bên cùng trỏ phần tử đã gỡ).

**Chữ ký không đổi.** `focusByKeyboard(s: FocusOrigin)` và `FocusOrigin { inputWasKey, refocused, previousByKeyboard }` giữ nguyên. Chỉ chỗ gọi đổi cách tính `previousByKeyboard`. `keyboard.test.ts` không cần sửa: nó thử hàm thuần với cả 4 tổ hợp có nghĩa, không biết `lastFocused`.

**Dòng `.confirm-keep.focus()`.** Dòng này nằm ở test "party: a dialog opened with the mouse…", đoạn "Enter on 'Giữ lại'", `multiplayer.spec.ts:1567`.
- `openConfirm` đã tự focus "Giữ lại", nên `focus()` không làm gì.
- Tệ hơn, nếu `openConfirm` thôi đặt focus thì dòng này che lỗi đó.
- Thay bằng `await expect(page.locator(".confirm-keep")).toBeFocused();`. Đúng ý chú thích ("focused by the dialog"), và siết thay vì chỉ xoá.

## Kế hoạch triển khai (coder)

1. **`tests/e2e/multiplayer.spec.ts` khoảng 1508-1509** (test "party: a redraw keeps how the focus got there…"). Câu chú thích:
   > The origin is carried over only from an element that is still the latest: a vanished one must not leak into a Tab or a click that comes later (Keyboard clears it on both). Three pals, so two are left after one is let go.

   đổi thành:
   > Only a redraw's refocus carries the origin over: a focus whose element then vanished must not leak into a Tab or a click that comes later (both follow the input that made them). Three pals, so two are left after one is let go.

   Không đổi dòng code nào của hai đoạn bên dưới.
2. **`tests/e2e/multiplayer.spec.ts:1567`:** `await page.locator(".confirm-keep").focus();` → `await expect(page.locator(".confirm-keep")).toBeFocused();`. Giữ chú thích ở dòng trên.
3. **`packages/client/src/ui/keyboard.ts`:**
   - xoá trường `lastFocused` và JSDoc của nó (65-66), và dòng `this.lastFocused = target;` (84);
   - dòng 81 thành `previousByKeyboard: this.keyFocused !== null,`;
   - JSDoc của `keyFocused` (63) thành: `/** The target of the latest focusin if a key press (or a refocus of a key's focus) put it there, else null: so "the focus now got it from a key" is keyFocused !== null. */`;
   - JSDoc trường `previousByKeyboard` của `FocusOrigin` (29): giữ ý, thêm "(Keyboard: keyFocused !== null)" nếu vừa dòng.

   Không đổi gì khác trong file.
4. **Tài liệu:** không cần. `docs/architecture.md` và `docs/design/hud.md` không nhắc `lastFocused`; coder kiểm lại bằng `grep -rn lastFocused docs packages`.

## Giao thức

Không đổi.

## Test

Không thêm test. Chú thích và `toBeFocused` ở bước 1-2 là sửa test có sẵn.

### Đột biến (tester áp tạm, chạy, ghi kết quả, hoàn tác; kiểm `git diff` sạch phần sản phẩm)

Lệnh chung:
```
npx playwright test -g "a redraw keeps how the focus|a dialog opened with the mouse" --workers=1
```

| # | Đột biến (trên code đã sửa) | Phải hỏng ở |
|---|---|---|
| M1 | Luật "phần tử cũ ẩn hoặc gỡ thì thừa hưởng" của vòng 2 quay lại (xem đoạn code dưới bảng) | "a dialog opened with the mouse…" ở `expect(paused()).toBe(true)` sau Escape; "a redraw keeps…" ở đoạn Tab sau cú bấm chuột có phần tử biến mất |
| M2 | `putFocus` (`ui/party.ts`) gọi `el.focus()` thay vì `refocus(el)` | "a redraw keeps…" ở `expect(paused()).toBe(false)` sau chuột, W, vẽ lại |
| M3 | `refocus` không tắt cờ (bỏ `finally`) | "a redraw keeps…", phần Tab, như vòng 3 T20b |
| M4 | Dòng mới: `previousByKeyboard: false` | "a redraw keeps…" ở "Reached with Tab, then a redraw": `paused` phải còn `true`. Chứng minh biểu thức mới được dùng |
| M5 | Dòng mới: `previousByKeyboard: true` | "a redraw keeps…" ở `expect(paused()).toBe(false)` sau chuột, W, vẽ lại |
| M6 | `openConfirm` (`ui/party.ts`) bỏ `this.keepButton.focus()` | "a dialog opened with the mouse…" ở `toBeFocused` mới (bước 2). Trước T20c, dòng `focus()` che lỗi này |

M1 cần lại biến phần tử trước mà T20c bỏ, nên tester dựng tạm trong closure của hàm dựng:
```ts
let prev: Element | null = null;
// trong focusin:
refocused: refocusing || (prev !== null && (!prev.isConnected || (prev as HTMLElement).closest("[hidden]") !== null)),
// cuối handler:
prev = target;
```

Ngoài e2e, chạy `npx vitest run packages/client/src/ui/keyboard.test.ts packages/client/src/ui/party.test.ts`: phải qua nguyên, không sửa.

### Theo dõi `boss bar (phone upright)` (tester)

- **Lần e2e đầy đủ của vòng này** chạy kèm trace khi hỏng và lưu output (không đổi config):
  ```
  npx playwright test --trace retain-on-failure --reporter=list 2>&1 | tee <scratchpad>/e2e-T20c.log
  ```
- **Rồi chạy riêng test đó 10 lần:**
  ```
  npx playwright test -g "boss bar \(phone upright\)" --repeat-each=10 --workers=1 --trace retain-on-failure --reporter=list 2>&1 | tee <scratchpad>/boss-bar.log
  ```
  Regex `\(phone upright\)` không khớp "phone upright, notch".
- **Nếu có lần hỏng**, trước khi chạy gì khác (lần chạy sau ghi đè `test-results/`):
  1. Chép **nguyên văn** khối lỗi vào `PROGRESS.md`, mục "Theo dõi boss bar":
     - tên test, lần lặp;
     - dòng `expect` hỏng, giá trị mong và nhận;
     - stack tới dòng trong spec;
     - phần "Page log" mà `cleanUpAfterEach` in.
  2. Ghi đường dẫn `test-results/<thư mục test>/trace.zip` và `error-context.md`. Chép hai file đó vào `<scratchpad>/boss-bar-fail/` để còn đọc được (`npx playwright show-trace`) khi `test-results/` bị xoá.
  3. Báo agent chính để thêm vào `TASKS.md` một việc tìm nguyên nhân, kèm trích lỗi.
  4. **Không** sửa, nới hay thêm `retries` cho test trong T20c. Lỗi này không thuộc phạm vi ba thay đổi ở trên: không có đường từ `keyboard.ts` hay chú thích tới bố cục thanh trùm.
- **Nếu không hỏng:** ghi "x/10 qua, và qua trong lần chạy đầy đủ".

## Tiêu chí hoàn thành

- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` đều qua, có "Kiểm thử vòng N: PASS" trong `PROGRESS.md`.
- [ ] `npx playwright test --list` vẫn 80 test.
- [ ] `grep -rn "lastFocused" packages docs` không ra dòng nào.
- [ ] `grep -n "Keyboard clears it on both" tests/e2e/multiplayer.spec.ts` không ra dòng nào.
- [ ] `grep -n 'confirm-keep").focus()' tests/e2e/multiplayer.spec.ts` không ra dòng nào; chỗ đó là `toBeFocused`.
- [ ] `focusByKeyboard`, `FocusOrigin`, `refocus` giữ chữ ký. `keyboard.test.ts` không đổi (`git diff --stat` không có nó).
- [ ] Chỉ đổi `packages/client/src/ui/keyboard.ts`, `tests/e2e/multiplayer.spec.ts`, cộng `PLAN.md`/`PROGRESS.md`/`REVIEW.md`.
- [ ] `PROGRESS.md` có:
  - kết quả M1-M6, mỗi cái hỏng đúng chỗ ghi ở trên;
  - mục "Theo dõi boss bar" (x/10, cộng lần chạy đầy đủ; có lỗi thì kèm trích nguyên văn và đường dẫn trace).

## Rủi ro, câu hỏi mở

- Nếu M4 hoặc M5 **lọt**, tức không test nào phân biệt được `previousByKeyboard`, thì test hiện có không phủ chỗ đó. Tester ghi lại, agent chính thêm một việc nhỏ vào `TASKS.md`. Không mở rộng T20c.
- **Không có câu hỏi CHẶN.**
