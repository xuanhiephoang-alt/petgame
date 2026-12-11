# PLAN: T94 Dọn nhỏ sau T26

Code đọc ở HEAD sau `55d43cb` (T92). Nguồn:
- dòng T94 trong `TASKS.md`;
- `git show b54afd6:REVIEW.md` (T26), góp ý 1-4;
- `git show b54afd6:PROGRESS.md` (vì sao S2 không bắt được M1).

## Mục tiêu

Người chơi thấy hai thay đổi:
- Mạng rớt rồi có lại thì nút hoặc bảng HUD đang được focus lúc rớt nhận focus trở lại, theo đúng nguồn cũ (phím hay chuột).
- Một trang được trình duyệt khôi phục từ bộ nhớ đệm khi bấm Lùi/Tiến (bfcache) không còn đứng ở màn "đã rời" với hình đứng im: trang tự tải lại vào sảnh của thế giới đó.

## Đối chiếu từng mục

| # | Mục | Hiện trạng | Quyết định |
|---|---|---|---|
| 1 | Trả focus về nút HUD khi online lại | Chưa làm. `Hud.setInert` (`hud.ts:142`) chỉ đặt `root.inert`. Từ T20b-d, nguồn focus do `Keyboard` theo dõi (`keyFocused`, `refocus`, `pointerdown`), nên một `focus()` thường có thể đổi nguồn: focus do chuột thành focus do phím nếu người chơi bấm phím trong lúc rớt (luật T20b). | **Làm**, dùng `refocus` (bước 1) |
| 2 | Phím tắt mở bảng khi HUD `inert` | Vẫn vậy: Q, C, T, Escape (`party.ts:186`, `crafting.ts:50`, `wardrobe.ts:221`) và M, N (`hudBridge.ts:95-96`) đều nghe trên `window`. Bảng mở hoặc đóng phía sau màn che; `focus()` vào phần tử `inert` không có tác dụng. Online lại thì bảng vẫn mở và không có focus, nên dùng được ngay. 1, 2, 3 (chiêu) đã chặn khi không online. Tắt tiếng (M) trong lúc chờ là việc có ích. | **Vô hại: chỉ ghi lại** vào `hud.md` (bước 4) |
| 3 | bfcache: `pageshow.persisted` | Chưa làm. `watchJoined` (`main.ts:188`) rời phòng ở mọi `pagehide`, kể cả khi trang vào bfcache. Trang được khôi phục thì đứng ở "lost: left" với ticker đã dừng. | **Làm**: tải lại (bước 2), lý do và ảnh hưởng ở mục Thiết kế |
| 4 | (Tuỳ chọn) bằng chứng tích hợp cho M1 (bỏ `cancelWindup`) | Hiện chỉ S1 (gọi thẳng `calmPalsTargeting`) bắt được. S2 không bắt được, vì AI xoá tư thế ở cùng nhịp. Có cách rẻ hơn cách reviewer đề nghị: bọc `protect` để đọc `pal.windup` ngay khi nó trả về, trước khi AI chạy. | **Làm**, nhỏ (bước 3) |

## Phạm vi

**KHÔNG làm:**
- Không chặn phím tắt khi không online (mục 2).
- Không đổi luật `Keyboard`, `focusByKeyboard`, `worldKeysPaused`.
- Không thêm e2e dùng bfcache thật (lý do ở dưới).
- Không đổi server, schema, message, `Profile`.

## Thiết kế

### Trả focus (mục 1)

- **Lúc HUD chuyển sang `inert`** (từ không `inert`): nhớ `document.activeElement` nếu nó nằm trong `root`. Chỉ nhớ ở lần chuyển, để lần gọi `setInert(true)` thứ hai (ví dụ từ `reconnecting` sang `lost`) không xoá mất.
- **Lúc gỡ `inert`:**
  - gỡ thuộc tính trước;
  - rồi, nếu có phần tử đã nhớ **và** focus đang ở `body` hoặc `null` (người chơi chưa tự đặt focus đi đâu), gọi `refocus(el)`;
  - xoá phần tử đã nhớ.
- **Không cần tự kiểm phần tử còn hiện hay còn trong DOM:** `focus()` trên phần tử đã bị tách khỏi trang, bị ẩn, hay nằm trong bảng đã đóng (ví dụ người chơi bấm Q trong lúc rớt) không làm gì, và không có `focusin`.
- **Nguồn focus theo luật T20b-d:**
  - `refocus` giữ nguồn của focus cũ: `previousByKeyboard` = `keyFocused !== null`.
  - Focus cũ do phím (Tab) thì phím của thế giới vẫn tạm dừng trong bảng.
  - Focus cũ do chuột, hoặc người chơi đã nhấn chuột/chạm bất kỳ đâu trong lúc rớt (`pointerdown` xoá `keyFocused`, luật T20d), thì phím của thế giới chạy, dù người chơi có bấm phím trong lúc rớt.
- **Màn che:** đi qua HUD là đúng, vì màn che là phần tử ngang hàng, không nằm trong `root`. Mất hẳn (`lost`) thì không bao giờ online lại, nút Về sảnh vẫn nhận focus như T26.
- Không có chữ hiển thị mới.

### bfcache (mục 3)

Khi `pageshow` có `persisted` (trang được khôi phục, không phải tải mới) sau khi đã vào thế giới: `location.reload()`.
- **Địa chỉ lúc đó** đã là `lobbyUrl(roomId, keepWorld)`. `react` gọi `setAddress` khi `lost`, và `pagehide` → `watch.leave()` → `lost: left`. Vì vậy tải lại sẽ ra sảnh của đúng thế giới đó (thế giới còn mở ít nhất 60 s), giống bấm Về sảnh. Đúng luật T23: rời trang là rời chủ động, quay lại thì vào từ sảnh.
- **`AUTO_ENTER_KEY`:** sảnh đọc và xoá khoá này ngay khi chạy, nên một khoá ghi trước khi trang vào bfcache đã bị trang sảnh kế tiếp dùng hết. Có một ca biên hiếm:
  - trang vào bfcache lúc `retakePlace` đang chờ;
  - khi khôi phục, `enter` chạy sau `pageshow`, nên lệnh `assign` của nó đè lên lệnh tải lại;
  - kết quả là tự vào lại đúng thế giới vừa mất chỗ, cũng là điều trang định làm.

  Chấp nhận, không thêm code.
- **`leaving`:** là biến trong bộ nhớ, tải lại thì mất. Không sao: sảnh không tự vào khi không có khoá, và nút Về sảnh đã xoá khoá trước khi rời trang (T90).
- **`/resume`:** một câu hỏi đang dở bị bỏ khi tải lại. Sảnh không hỏi `/resume`.
- **`AUTO_REJOIN_AT_KEY`:** nằm trong sessionStorage, không đổi, nên giới hạn một lần mỗi phút vẫn tính.
- **Không tải lại khi `persisted` sai:** lần `pageshow` của lần tải đầu đã qua trước khi vào thế giới. Nhưng logic này vẫn có unit test riêng.

**Vì sao không có e2e bfcache thật:**
- Playwright 1.56.1 tự thêm `--disable-back-forward-cache` cho Chromium (`playwright-core/lib/server/chromium/chromiumSwitches.js:57`). Muốn bật lại phải có trình duyệt riêng với `ignoreDefaultArgs`.
- Kể cả khi bật, Chrome vẫn có thể không đưa trang vào bfcache: trang vừa có WebSocket, chế độ headless, hay header cache của `index.html`. Kết quả phụ thuộc phiên bản Chrome (container dùng Chrome 153 khác bản của Playwright), nên test sẽ chập chờn.
- **Cách thay:**
  - (a) unit test cho hàm nghe `pageshow`, phân biệt `persisted`;
  - (b) e2e phát sự kiện giả: `PageTransitionEvent("pagehide"/"pageshow", { persisted: true })` trên `window`. Cách này kiểm cả luồng thật của trang (rời phòng → màn "đã rời" → tải lại vào sảnh), chỉ trừ phần bộ nhớ đệm của trình duyệt.

## Kế hoạch triển khai (một vòng coder, một commit)

**1. `packages/client/src/ui/hud.ts`, `setInert`**
- Trường riêng `private focusBeforeInert: HTMLElement | null = null`, có JSDoc.
- Thân hàm:
  ```ts
  if (on && !this.root.inert) {
    const a = document.activeElement;
    this.focusBeforeInert = a instanceof HTMLElement && this.root.contains(a) ? a : null;
  }
  this.root.inert = on;
  if (!on) {
    const el = this.focusBeforeInert;
    this.focusBeforeInert = null;
    const a = document.activeElement;
    if (el && (a === null || a === document.body)) refocus(el);
  }
  ```
- Import `refocus` từ `./keyboard.ts`.
- JSDoc của `setInert` thêm: focus quay lại phần tử cũ khi online lại, giữ nguồn phím hay chuột; người chơi đã tự đặt focus nơi khác thì không lấy.

**2. bfcache**
- `packages/client/src/net/reconnect.ts`: thêm hàm:
  ```ts
  /** A page brought back from the back/forward cache left its world in pagehide: load it afresh (the lobby of that world). */
  export function reloadWhenRestored(target: EventTarget, reload: () => void): void {
    target.addEventListener("pageshow", (e) => {
      if ((e as Event & { persisted?: boolean }).persisted === true) reload();
    });
  }
  ```
  Hàm không đụng DOM, nên chạy được trong unit test Node.
- `packages/client/src/main.ts`, trong `watchJoined`, ngay sau listener `pagehide`: `reloadWhenRestored(window, () => location.reload());`. Thêm chú thích một dòng.

**3. Test tích hợp cho M1 (`GameRoom.test.ts`)**

Trong test S2 ("a pal that starts winding up during the 1.5 s after a drop is called off by the shelter…", khoảng dòng 4100), hoặc trong một test mới ngay sau nó (coder chọn cách gọn hơn):
- Bọc `protect` bằng `vi.spyOn(inner, "protect")` có implementation: gọi hàm gốc (`inner.constructor.prototype.protect.call(inner, sid)`), rồi ghi `pal2.windup` vào biến `atShelter`.
- Kiểm `expect(atShelter).toBe("")`, kèm câu báo "inconclusive" nếu `protect` chưa chạy.
- `pal2` là thú bắt đầu gồng *sau* khi rớt.
- Lý do: `protect` chạy trong hẹn giờ của đồng hồ, trước phần mô phỏng của cùng nhịp, nên đọc ngay sau nó thì AI chưa kịp xoá tư thế.

**4. Tài liệu**
- `docs/design/hud.md`, cạnh dòng 178:
  - "Online lại thì focus quay về nút hoặc bảng HUD có focus lúc rớt, giữ nguồn phím hay chuột (T94); đã tự đặt focus nơi khác hoặc phần tử không còn hiện thì thôi."
  - "Phím tắt Q, C, T, Escape, M, N vẫn chạy khi HUD `inert`: bảng mở hoặc đóng phía sau màn che, không bấm được gì trong đó; vô hại, và M (tắt tiếng) trong lúc chờ là việc có ích. Phím chiêu 1-3 bị chặn khi không online."
- `docs/design/multiplayer.md`, mục "Quay lại": "Trang được trình duyệt khôi phục khi bấm Lùi hay Tiến (bộ nhớ đệm trang): trang đã rời thế giới lúc bị rời đi, nên tự tải lại vào sảnh của thế giới đó (T94)."
- `docs/architecture.md`, dòng `net/reconnect.ts`: nhắc `reloadWhenRestored`; dòng HUD: nhắc `setInert` nhớ và trả focus bằng `refocus`.

## Test

**Unit (`packages/client/src/net/reconnect.test.ts`, `describe("reloadWhenRestored")`):**
- **U1:** dùng `new EventTarget()`. Phát `pageshow` với `persisted: false` (tạo bằng `Object.assign(new Event("pageshow"), { persisted: false })`), rồi `persisted: true`, rồi `true` lần nữa. `reload` được gọi đúng 2 lần, không lần nào với `false`.

**E2E (`tests/e2e/reconnect.spec.ts`), dùng `openWithSwitch` trên desktop:**
- **F1** "the keyboard's focus in a panel comes back to the same button when the connection is back, and the world's keys stay paused there":
  - Nhấn Q để mở bảng thú; Tab tới một nút trong bảng. Ghi lại phần tử bằng một thuộc tính đánh dấu (`data-test-mark`) qua `evaluate`.
  - Kiểm `__petgame.game.keyboard.paused()` là `true`.
  - `cut()`, chờ "Đang kết nối lại". **Câu kiểm "inconclusive":** focus không còn trong `.hud` (`!document.activeElement?.closest(".hud")`). Nếu trình duyệt vẫn để focus ở phần tử `inert`, test không chứng minh được gì.
  - `restore()`, chờ `.net-overlay` ẩn.
  - Kiểm phần tử có dấu được focus (`toBeFocused`) và `paused()` là `true`.
- **F2** "a focus the mouse gave comes back as the mouse's, even after a key pressed while away":
  - Nhấn T để mở tủ đồ; **bấm chuột** vào một nút tab của tủ đồ. Kiểm `paused()` là `false`.
  - `cut()`, chờ "Đang kết nối lại", nhấn phím `x` (không có hành động nào, nhưng là một lần nhấn phím mới).
  - `restore()`, chờ màn che ẩn.
  - Kiểm nút tab đó được focus và `paused()` là `false`.
  - F1 và F2 có thể là hai phần của cùng một test, để chỉ dựng thế giới một lần.
- **B1** "a page brought back from the back/forward cache loads afresh into the lobby of its world":
  - Dùng `join`. Có `observer` làm bạn. Đếm số lần `load`.
  - `evaluate` phát `new PageTransitionEvent("pagehide", { persisted: true })`.
  - Bạn thấy người chơi rời (`players.size` về 1). `.net-title` hiện chữ của `lost: left` (lấy từ `CONNECTION_TEXT.left` trong `ui/strings.ts`). Bước này chứng minh trạng thái reviewer mô tả.
  - `evaluate` phát `new PageTransitionEvent("pageshow", { persisted: true })`.
  - `expect.poll(loads).toBe(1)`. URL chứa `room=${roomId}`. Nút vào thế giới của sảnh hiện ra.

**Tích hợp:** câu kiểm `atShelter` ở bước 3.

## Đột biến (tester chạy từng cái, test phải hỏng, rồi hoàn lại)

| Mã | Đột biến | Test phải hỏng |
|---|---|---|
| M1 | `setInert`: bỏ phần trả focus | F1, F2 (không được focus) |
| M2 | `setInert`: `el.focus()` thay cho `refocus(el)` | F2 (phím `x` biến focus do chuột thành focus do phím, nên `paused()` là `true`) |
| M3 | `setInert`: nhớ ở *mọi* lần `setInert(true)`, không chỉ lần chuyển | Không test tự động nào bắt được: hôm nay mỗi lần rớt chỉ có một lần chuyển sang `inert`. Reviewer kiểm bằng đọc code |
| M4 | `setInert`: bỏ điều kiện "focus đang ở `body`" | Không test tự động nào bắt được: trong lúc rớt, Tab không tới được chỗ nào khác ngoài màn che, mà màn che ẩn đi khi online. Reviewer kiểm bằng đọc code |
| M5 | `main.ts`: bỏ lời gọi `reloadWhenRestored` | B1 |
| M6 | `reloadWhenRestored`: bỏ kiểm `persisted` | U1 (`reload` 3 lần) |
| M7 | `calmPalsTargeting`: bỏ `cancelWindup` (M1 của T26) | câu kiểm `atShelter` ở bước 3 (và S1 như cũ) |

## Lệnh

- `npm run typecheck`
- `npx vitest run packages/client/src/net/reconnect.test.ts`
- `npx vitest run packages/server/src/rooms/GameRoom.test.ts -t "shelter"`
- `npm test`
- `npm run build`
- `npx playwright test tests/e2e/reconnect.spec.ts`, rồi `--repeat-each 3 -g "focus"`
- `npm run test:e2e`

Không chạy `playwright install`. Không chạy build hay shots song song với e2e.

## Tiêu chí hoàn thành

- [ ] `setInert` nhớ focus trong HUD ở lần chuyển sang `inert`, và trả lại bằng `refocus` khi gỡ, chỉ khi focus đang ở `body` hoặc `null`.
- [ ] `reloadWhenRestored` nằm trong `net/reconnect.ts`, có JSDoc, được gọi trong `watchJoined`.
- [ ] U1, F1, F2, B1 và câu kiểm `atShelter` qua. F1 có câu kiểm "inconclusive".
- [ ] M1, M2, M5, M6, M7 làm test hỏng như bảng. M3, M4 được ghi rõ là chỉ kiểm bằng đọc code.
- [ ] `hud.md` (trả focus, phím tắt khi `inert`), `multiplayer.md` (bfcache) và `architecture.md` đã cập nhật.
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch. Không đổi server ngoài file test, không đổi schema, message, `Profile`.

## Rủi ro, câu hỏi mở

- **F1 với Chromium:** nếu focus không rời phần tử khi HUD thành `inert`, câu "inconclusive" sẽ hỏng. Khi đó coder ghi lại trong PROGRESS.md và thêm `blur()` vào `setInert(true)`, sau khi đã nhớ phần tử: Tab và phím không được nằm trong HUD đã khoá. Không chặn.
- **F2:** nút tab của tủ đồ phải nhận focus khi bấm chuột (`button`). Nếu lần vẽ lại của tủ đồ thay nút đó khi online lại, coder chọn một nút khác trong tủ đồ, hoặc nút "đóng" của bảng thú, miễn là bấm vào không gửi gì lên server.
- **B1:** chỉ kiểm phần của trang, không kiểm bộ nhớ đệm thật của trình duyệt (lý do ở mục Thiết kế). Nên thử tay một lần trên Safari iOS khi có dịp. Không chặn.
- Không có mục "CHẶN:". Khối lượng vừa một vòng, nên không đề xuất tách.
