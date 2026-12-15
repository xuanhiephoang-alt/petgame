# PLAN: T94b Dọn nhỏ sau T94

Code đọc ở `9737a58`. Nguồn:
- dòng T94b trong `TASKS.md`;
- `git show e33e6ce:REVIEW.md`, phần "Góp ý không bắt buộc".

Một vòng coder, một commit. `docs/design/hud.md` đã được game-designer sửa (gạch đầu dòng "Online lại thì focus quay về…").

## Mục tiêu

- Có e2e bắt được đột biến M4 của T94 (bỏ điều kiện "focus đang ở `body` hoặc `null`" trong `Hud.setInert`).
- Nút "Về sảnh" đã ẩn không còn đưa người chơi ra sảnh khi họ bấm Space hay Enter ngay sau lúc online lại.
- `pageshow` chỉ được đăng ký một lần.

## Quyết định cho mục 3: chặn chỗ hở dưới 300 ms

**Có chặn.** Cách làm là một dòng kiểm trong listener của nút, không dùng `blur`.

**Chỗ hở:**
1. Trong lúc đang kết nối lại, người chơi Tab tới "Về sảnh" (nút mờ nhưng vẫn nhận focus).
2. Online lại thì màn che ẩn, nhưng Chromium để focus trên nút đã ẩn thêm khoảng 300 ms (reviewer đo).
3. Space là phím đánh, người chơi hay bấm liền tay. Nút có listener Space riêng (`connection.ts:41`), nên `goToLobby` chạy và người chơi bị đưa ra sảnh, rời thế giới vừa nối lại được. Enter thì bấm `click`, cũng ra sảnh.

**Vì sao không `blur` khi ẩn màn che:** `react` ẩn màn che *trước* khi `Game` gọi `setInert(false)`.
- `blur` đưa focus về `body`, nên `setInert` sẽ trả focus về nút HUD cũ.
- Như vậy là bỏ luật "đã tự đặt focus nơi khác thì thôi", và M4 lại không bắt được (mục 1).

**Cách chặn:** listener `click` và `keydown` của nút bỏ qua khi `this.root.hidden`.
- Màn che ẩn nghĩa là đang online. Lúc online, "Về sảnh" không có nghĩa gì: nút chỉ hiện khi đã mất kết nối (`multiplayer.md`).
- Focus vẫn tự về `body` sau khoảng 300 ms như trước. Trong khoảng đó Space được trả về cho game (đánh).

## Kế hoạch triển khai

**1. `packages/client/src/ui/connection.ts`**, trong constructor:
- Listener `click`: `this.lobby.addEventListener("click", () => { if (!this.root.hidden) goToLobby(); });`.
- Listener `keydown`: thêm `if (this.root.hidden) return;` ở đầu, **trước** `preventDefault()`, để Space vẫn về game.
- Chú thích (tiếng Anh): "Online again, the hidden button may keep the focus for a moment (Chromium, about 300 ms): it does nothing then, so a Space meant as an attack never leaves the world."
- JSDoc lớp thêm một câu về điều này.

**2. `packages/client/src/main.ts`**
- Ở cấp module, gần `watchJoined`:
  ```ts
  /** Whether this page has joined a world; a page restored from the back/forward cache after that reloads (T94). */
  let joinedAWorld = false;
  reloadWhenRestored(window, () => {
    if (joinedAWorld) location.reload();
  });
  ```
- Trong `watchJoined`: bỏ lời gọi `reloadWhenRestored`, thay bằng `joinedAWorld = true;`.
- Hành vi giữ nguyên:
  - chỉ tải lại khi trang đã vào thế giới (sảnh chưa vào thì không tải lại, như reviewer đã kiểm);
  - chỉ một listener, nên một lần khôi phục chỉ có một lần `reload`.
- Lệnh gọi ở cấp module phải đặt sau `import` và trước mọi `await` của module.

**3. `tests/e2e/reconnect.spec.ts`**, test "a focus in a panel comes back…" (dòng 331)

Thêm phần **(F3)** sau F2, có chú thích `// (F3) T94b: …`:
```ts
// (F3) The player moved the focus to "Về sảnh" while away: back online, the HUD does not take it back (T94's rule), and the
// hidden button, still focused for a moment, does nothing (T94b).
await page.keyboard.press("q");
await expect(page.locator(".pals-panel")).toBeVisible();
await page.locator(".party-btn").focus();
await page.keyboard.press("Tab");
await expect(page.locator(".party-release-toggle")).toBeFocused();
await page.evaluate(() => document.activeElement!.setAttribute("data-test-mark", "1"));
await away();
for (let i = 0; i < 6 && !(await page.locator(".net-lobby").evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
await expect(page.locator(".net-lobby")).toBeFocused();
restore();
await expect(page.locator(".net-overlay")).toBeHidden({ timeout: 60_000 });
await expect(page.locator(".hud")).not.toHaveAttribute("inert", /.*/); // setInert(false) has run, and with it any refocus
```
Sau đó, trong **một** `evaluate`:
- đặt `sessionStorage["petgame:autoEnter"] = "t94b"`;
- phát `keydown` Space (`new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })`) lên `.net-lobby`, rồi gọi `.click()` trên nút đó;
- đọc lại khoá (`goToLobby` xoá nó đồng bộ, trước `location.assign`), xoá khoá đi;
- trả về `{ keyKept, markFocused: !!document.activeElement?.hasAttribute("data-test-mark") }`.

Kiểm:
- `expect(keyKept, "the hidden Về sảnh button took the player to the lobby").toBe(true)`;
- `expect(markFocused, "the HUD took the focus back from Về sảnh").toBe(false)`.

Cuối cùng gỡ dấu `data-test-mark` và đóng bảng (Q), như ở F1.

Không đợi theo giờ:
- câu kiểm focus đọc ngay sau khi `inert` đã gỡ, vì phần trả focus chạy cùng lời gọi `setInert(false)`;
- câu kiểm nút đọc khoá `sessionStorage` ngay trong cùng `evaluate`.

**4. PROGRESS.md (coder):** ghi rằng M4 của T94 nay bị F3 bắt, thay cho ghi chú cũ "chỉ kiểm bằng đọc code".

**5. `docs/architecture.md`:**
- dòng 118 (`connection.ts` trong `ui/`): sau "nút Về sảnh qua `lobbyUrl`" thêm "; nút không làm gì khi màn che đã ẩn (T94b)";
- dòng 96: đổi "gọi trong `watchJoined`" thành "đăng ký một lần ở cấp module trong `main.ts`, chỉ tải lại khi trang đã vào thế giới (`watchJoined` đặt cờ; T94b)".

## Test

- **Unit:** U1 không đổi, vẫn qua.
- **E2E:**
  - F3 mới.
  - F1, F2, B1 vẫn qua.
  - Chạy `npx playwright test tests/e2e/reconnect.spec.ts -g "focus in a panel|back/forward" --repeat-each 3 --workers=1`, rồi `npm run test:e2e`.

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Test phải hỏng |
|---|---|---|
| M4 (của T94) | `hud.ts` `setInert`: bỏ điều kiện `(a === null \|\| a === document.body)` | F3, ở "the HUD took the focus back from Về sảnh" |
| M5 | `connection.ts`: bỏ kiểm `this.root.hidden` ở listener `click` | F3, ở "hidden Về sảnh button…" (khoá bị xoá, trang đi ra sảnh) |
| M6 | `connection.ts`: bỏ kiểm ở listener `keydown` (giữ ở `click`) | F3, ở câu đó: Space gọi `goToLobby` |
| M7 | `main.ts`: bỏ lời gọi `reloadWhenRestored` ở cấp module | B1 |
| M8 | `main.ts`: không đặt `joinedAWorld = true` | B1 |

- M5 và M6 phải chạy riêng từng cái, vì F3 phát cả `keydown` lẫn `click`.
- Bỏ điều kiện `joinedAWorld` (sảnh chưa vào thế giới cũng tải lại) không có test tự động nào bắt: muốn thấy "không tải lại" phải đợi theo giờ. Reviewer kiểm bằng đọc code, như ở T94.

## Tiêu chí hoàn thành

- [ ] Nút "Về sảnh" không làm gì khi màn che đã ẩn, cả `click` lẫn Space. Space khi đó không bị `preventDefault`.
- [ ] `pageshow` được đăng ký đúng một lần ở cấp module, chỉ tải lại khi đã vào thế giới.
- [ ] F3 có trong test focus. M4, M5, M6 làm F3 hỏng; M7, M8 làm B1 hỏng.
- [ ] Ghi chú M4 trong PROGRESS.md đã sửa. `architecture.md` đã cập nhật. `hud.md` đã có câu T94b, do game-designer sửa.
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch. Không đổi server, schema, message.

## Rủi ro, câu hỏi mở

- **Vòng Tab tới `.net-lobby` có thể không tới** nếu Chromium cho Tab đi vào phần tử khác ngoài màn che. Khi đó `toBeFocused` báo rõ. Coder có thể tăng số lần Tab, nhưng không được `focus()` thẳng: test phải đi bằng bàn phím như người chơi.
- **Thứ tự chạy khi online lại:** `react` ẩn màn che trước, rồi `Game` gỡ `inert`. Câu kiểm M4 đọc sau khi `inert` đã gỡ, nên không phụ thuộc thứ tự đó.
- Không có mục "CHẶN:".
