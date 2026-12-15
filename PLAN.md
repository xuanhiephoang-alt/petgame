# PLAN: T97 Dọn nhỏ sau T40

Code đọc ở `6947f15`. Nguồn:
- dòng T97 trong `TASKS.md`;
- `git show 53b60eb:REVIEW.md` (T40, vòng 2): điểm 3, góp ý 1-4.

Một vòng coder, một commit. `docs/design/hud.md` đã được game-designer sửa: bốn gạch con dưới "Chuột trái vẫn bấm được…", mục "Cần điều khiển và nút cảm ứng".

## Mục tiêu

Nút chạy theo `pointerdown` (Đánh, Bắt, 💨, ô chiêu, Tự động/Theo lệnh, 🫐 Ăn, Bóng) không còn nuốt Enter oan, và giữ Enter không bấm lặp.
- Chuột phải hay chuột giữa trên nút không mở khoảng chặn 0,8 s.
- Kéo chuột ra khỏi nút rồi nhả không chặn Enter tới 5 s.
- Giữ Enter trên nút chỉ bấm một lần.

## Đối chiếu từng mục với code hiện tại

`packages/client/src/ui/press.ts` và `press.test.ts` **không đổi từ T40** (`git log 53b60eb..HEAD` không có commit nào chạm hai file). Các thay đổi focus T20b-T20d và T94b nằm ở `keyboard.ts` (`refocus`, `keyFocused`, listener `pointerdown` trên `window`), `hud.ts` (`setInert`) và `connection.ts`; không đổi `onPress`. Vì vậy mọi mục của T97 còn nguyên:

| Mục | Còn đúng? | Xử lý |
|---|---|---|
| 1. `pointerup` của lần bấm bị bỏ qua (chuột phải) cũng mở khoảng 0,8 s | Còn: `ends` (`press.ts:45-47`) luôn đặt `echoUntil` | Bước 1 |
| 2. Kéo chuột ra ngoài nút rồi nhả thì Enter trên nút bị hoãn tới 5 s | Còn: chỉ nghe `pointerup`/`pointercancel` trên nút | Bước 1 |
| 3. `hud.md` ghi cái giá: Enter trong 0,8 s sau khi chạm chính nút đó bị bỏ | Chưa có | **Đã làm** (game-designer) |
| 4. (Tuỳ chọn) Bỏ Enter lặp khi giữ phím trên Bóng, Tự động | Còn: Enter giữ lặp thì mỗi lần lặp sinh một `click` `detail` 0 | **Làm**, cho mọi nút `onPress` (bước 1); lý do dưới đây |
| Góp ý 4 khác: kiểm tay trên iPhone/Android | Việc kiểm tay riêng đã có trong TASKS (commit 2219f66 "add … a phone check") | Không thuộc T97 |
| Ghi chú T16 (bản chép helper trong `buttons.spec.ts`) | Việc của T16 | Không thuộc T97 |

### Ranh giới với T47

T47 ghi chú: "chỉ xoá `keyFocused` khi nhấn nút chuột chính, hiện chuột phải cũng trả phím cho thế giới". Chỗ đó là listener `pointerdown` trên `window` trong `keyboard.ts:78-80`.

T97 **không chạm** `keyboard.ts`, `keyFocused`, `refocus` hay luật "mọi lần nhấn con trỏ trả phím cho thế giới" (`hud.md` mục focus, T20d). T97 chỉ sửa listener gắn trên từng nút trong `onPress` (`press.ts`). Chuột phải trên nút vẫn xoá `keyFocused` như hôm nay. Đổi điều đó là quyết định của T47.

## Thiết kế

### Mục 1 và 2: chỉ lần bấm đã chạy mới mở khoảng 0,8 s, và lần bấm kết thúc cả khi con trỏ rời nút

Thêm một biến `held` (boolean) trong closure:
- `pointerdown` được nhận (`isPress`) thì `held = true`, như hôm nay đặt `echoUntil = now + POINTER_HOLD_MAX_MS`.
- `ends` chỉ làm việc khi `held`: đặt `held = false` và `echoUntil = now + POINTER_CLICK_MS`.
- `ends` nghe `pointerup`, `pointercancel` và **`pointerleave`**.

**Vì sao `held`, không dùng dòng một-dòng của reviewer** (`if (echoUntil > performance.now())`):
- Dòng đó coi "khoảng 5 s đã hết" là "không có lần bấm".
- Một lần chạm giữ quá 5 s rồi nhả sẽ không còn khoảng 0,8 s, nên `click` `detail` 0 theo sau (WebKit, VoiceOver) chạy lần hai. Reviewer T40 (điểm 2) đã ghi là hôm nay ca này được bảo vệ.
- `held` giữ được bảo vệ đó: `held` vẫn đúng tới lúc nhả, dù đã quá 5 s. Unit U2 chốt điều này.

**Vì sao `pointerleave`, không dùng `setPointerCapture`/`lostpointercapture`:**
- Chuột không bị giữ vào nút. Nhấn trên nút, kéo ra rồi nhả thì `pointerup` rơi vào phần tử khác, nhưng `pointerleave` luôn tới nút ngay khi chuột rời đi.
- Ngón tay và bút bị trình duyệt giữ vào nút, nên `pointerleave` chỉ tới sau `pointerup`, lúc `held` đã tắt: không làm gì.
- `lostpointercapture` chỉ tới khi đã có giữ con trỏ, mà chuột không có, nên không giải được ca này.
- `setPointerCapture` thì đổi đường đi của sự kiện. Trong lúc giữ, canvas và phần tử khác không nhận `pointermove` của chuột đó. Nó cũng ném `NotFoundError` với sự kiện tổng hợp, nên phải bọc `try`.
- Với chuột, lần bấm kết thúc lúc rời nút là đúng: thả ở ngoài thì `click` (nếu có) thuộc tổ tiên chung, không phải nút. Kéo vào lại rồi nhả trên nút thì `click` có `detail` ≥ 1 và bị `isKeyClick` bỏ.
- Khoảng 0,8 s vẫn che `click` `detail` 0 của một công cụ hỗ trợ lỡ phát `pointerleave` giữa `pointerdown` và `click`.

### Mục 4: giữ Enter chỉ bấm một lần

Thêm listener `keydown` trên nút: `Enter` có `repeat` thì `preventDefault()`. Trình duyệt kích hoạt nút bằng Enter ở `keydown`, nên chặn mặc định của lần lặp là không có `click`.

**Áp cho mọi nút `onPress`, không chỉ Bóng và Tự động:**
- Cùng một luật cho mọi nút: giữ ngón, chuột hay Enter đều là một lần bấm.
- Với Ăn và ô chiêu, lặp cũng chỉ gửi tin thừa: server và nút đã có hồi chiêu.
- Phím tắt thế giới đã bỏ phím lặp (`keyboard.ts:103`).
- Không chặn Enter đầu tiên, và không đụng Space (Space là Đánh, do `keyboard.ts` lo).

## Kế hoạch triển khai

**1. `packages/client/src/ui/press.ts`**, hàm `onPress`:
```ts
export function onPress(target: EventTarget, action: () => void): void {
  /** Until when (performance.now) a click with no pointer is taken as the echo of a pointer press. */
  let echoUntil = 0;
  /** A press that ran has not ended yet: no pointerup, pointercancel or pointerleave since its pointerdown. */
  let held = false;
  // Only a press that ran opens the window (a right click's pointerup does not, T97); held, not "echoUntil not passed
  // yet", so a press held past POINTER_HOLD_MAX_MS still covers its own click when it ends.
  const ends = () => {
    if (!held) return;
    held = false;
    echoUntil = performance.now() + POINTER_CLICK_MS;
  };
  target.addEventListener("pointerdown", (e) => {
    if (!isPress(e as PointerEvent)) return;
    held = true;
    echoUntil = performance.now() + POINTER_HOLD_MAX_MS;
    e.preventDefault();
    action();
  });
  target.addEventListener("pointerup", ends);
  target.addEventListener("pointercancel", ends);
  // A mouse is not captured by the button: dragged off and let go elsewhere, the button never sees the pointerup (T97).
  target.addEventListener("pointerleave", ends);
  // Enter held down: the browser clicks again on each repeat; one press is one action, as for a finger (T97).
  target.addEventListener("keydown", (e) => {
    const k = e as KeyboardEvent;
    if (k.key === "Enter" && k.repeat) k.preventDefault();
  });
  target.addEventListener("click", (e) => {
    if (isKeyClick(e as MouseEvent) && performance.now() >= echoUntil) action();
  });
}
```
- JSDoc `onPress`:
  - "The state is one number in the closure" thành "The state is a number and a flag in the closure".
  - Thêm câu: "Only a press that ran opens the window, and it ends on pointerup, pointercancel or the pointer leaving the button. Enter held down presses once."
- JSDoc `POINTER_HOLD_MAX_MS`: thêm "(a lost pointer: no pointerup, pointercancel or pointerleave)".

**2. `packages/client/src/ui/press.test.ts`**, trong `describe("onPress")`
- Mở rộng kiểu `extra` của helper `event` thêm `key?: string; repeat?: boolean`, mặc định `key: ""`, `repeat: false`.
- Thêm:
  - **U1** `it("does not let a right-button press that is let go hold back an Enter click right after (only a press that ran opens the window)")`: `pointerdown {button: 2}`, `pointerup`, `click {detail: 0}` → `runs()` 1. Thêm biến thể chuột giữa (`button: 1`) trong cùng `it`, với `pressable()` mới.
  - **U2** `it("covers its own click when a press held past POINTER_HOLD_MAX_MS ends")`: `pointerdown {button: 0}`, `advanceTimersByTime(POINTER_HOLD_MAX_MS + 1000)`, `pointerup`, `click {detail: 0}` → 1.
  - **U3** `it("ends a press when the pointer leaves the button: an Enter click after the window runs")`: `pointerdown {button: 0}`, `pointerleave`, `advanceTimersByTime(POINTER_CLICK_MS + 1)`, `click {detail: 0}` → 2. Thêm trong cùng `it`, với `pressable()` mới: `pointerdown`, `pointerleave`, `advanceTimersByTime(100)`, `click {detail: 0}` → 1 (vẫn trong khoảng 0,8 s).
  - **U4** `it("does not open the window for a pointer let go on the button after a press elsewhere")`: chỉ `pointerup` rồi `click {detail: 0}` → 1.
  - **U5** `it("stops the click of a held Enter's repeats, not of the first Enter nor of Space")`: `keydown {key: "Enter", repeat: true}` → `defaultPrevented` true; `{key: "Enter", repeat: false}` → false; `{key: " ", repeat: true}` → false.
- Test cũ "lets Enter through again once a lost pointer has been held for ages" vẫn đúng và giữ nguyên: không có `pointerup` nào, `echoUntil` hết hạn.

**3. `tests/e2e/buttons.spec.ts`**: một test mới, đặt sau test "buttons (keyboard)…":
```
test("buttons (desktop mouse and keyboard): a press that ran is the only one that holds back Enter, a press dragged off ends there, and Enter held presses once (T97)", …)
```
Dùng `openWorld(browser, "Keys mouse", { viewport: { width: 1280, height: 720 } })` và `count("toggleBall")` trên `.ball-btn`. Ba phần, mỗi phần có thông điệp `expect` riêng.

- **(a) Chuột giữa rồi Enter ngay:**
  - `ball.click({ button: "middle" })`, rồi `ball.focus()` và `keyboard.press("Enter")`.
  - Mong đợi `count` 1, với thông điệp "a middle click held back Enter".
  - Dùng chuột giữa, không dùng chuột phải, để không mở menu chuột phải.
  - Trên HEAD hỏng: `pointerup` của chuột giữa mở khoảng 0,8 s.
- **(b) Kéo ra ngoài:**
  - Lấy `boundingBox()` của `.ball-btn`.
  - `mouse.move` vào tâm nút, `mouse.down()`, rồi `mouse.move` tới tâm `.hud-status` (ô chữ, không có hành động). Nếu không có thì một điểm trong `.hud-left` ngoài mọi nút.
  - `mouse.up()`. Mong đợi `count` 2: `pointerdown` đã chạy, lúc nhả không chạy gì.
  - `await page.waitForTimeout(POINTER_CLICK_MS + 200)`, với hằng `POINTER_CLICK_MS = 800` chép trong spec kèm chú thích nguồn `press.ts`.
    - Luật đang kiểm *là* một khoảng thời gian, nên không có trạng thái nào để chờ thay.
    - Ghi lý do trong chú thích: "1 s sits between the 0.8 s window of a press that ended and the 5 s of one still held".
  - `ball.focus()`, `keyboard.press("Enter")`, mong đợi `count` 3, thông điệp "Enter after a drag-off was held back".
  - Trên HEAD hỏng: lần bấm chưa kết thúc, nên `echoUntil` vẫn là +5 s.
  - Máy chậm chỉ làm khoảng 1 s dài hơn. Nếu tới 5 s thì HEAD sẽ qua oan, chứ mã đã sửa không hỏng. Tester ghi thời gian thực tế của phần (b) (`performance.now()` trước `mouse.down` và sau Enter).
- **(c) Giữ Enter:**
  - `ball.focus()`, `keyboard.down("Enter")` ba lần (lần 2, 3 Playwright gửi `repeat: true`), `keyboard.up("Enter")`.
  - Mong đợi `count` 4, thông điệp "Enter held pressed Bóng more than once".
  - Trên HEAD: 6.

**4. `docs/architecture.md`**: dòng `press.ts` (T40) thêm vào sau "(một lần bấm, một hành động)":

> ; chỉ lần bấm đã chạy mới mở khoảng đó, lần bấm kết thúc ở `pointerup`, `pointercancel` hoặc `pointerleave` (chuột kéo ra khỏi nút), và Enter lặp khi giữ phím bị bỏ (T97)

## Giao thức

Không đổi `schema.ts`, `messages.ts` hay `Profile`. Chỉ client.

## Test

**Lệnh:**
- `npx vitest run packages/client/src/ui/press.test.ts`
- `npx playwright test tests/e2e/buttons.spec.ts --repeat-each 3`
- `npx playwright test tests/e2e/touchTargets.spec.ts` (nút cảm ứng, không đổi)
- typecheck, `npm test`, build, `npm run test:e2e`

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Phải hỏng |
|---|---|---|
| M1 | `ends` bỏ dòng `if (!held) return;` (như HEAD) | U1, U4, e2e (a) |
| M2 | Thay `held` bằng dòng của reviewer: `if (echoUntil <= performance.now()) return;` | U2 (chạy 2 lần) |
| M3 | Bỏ listener `pointerleave` | U3, e2e (b) |
| M4 | Bỏ listener `keydown` | U5, e2e (c) |
| M5 | `keydown` chặn cả Enter không lặp (bỏ `&& k.repeat`) | U5, và e2e "buttons (keyboard): Enter on a focused button presses it once" |
| M6 | `pointerdown` quên `held = true` | Lần bấm không bao giờ kết thúc, nên Enter bị chặn tới 5 s. Hỏng: U2, U3 phần đầu, test cũ "runs twice for a press with no click and, after the window, an Enter click" |

## Tiêu chí hoàn thành

- [ ] `onPress`: cờ `held`; `ends` chỉ làm việc khi `held`; nghe thêm `pointerleave`; `keydown` chặn Enter lặp. Không cấp phát theo sự kiện, không đổi chữ ký `onPress`.
- [ ] U1-U5 có mặt và qua. Test cũ của `press.test.ts` qua mà không sửa câu kiểm.
- [ ] E2E T97 (a), (b), (c) qua; trên code cũ (a), (b), (c) đều hỏng (ghi vào PROGRESS.md). Test `buttons.spec.ts` cũ qua.
- [ ] M1-M6 bị bắt như bảng.
- [ ] `architecture.md` dòng `press.ts` cập nhật. `hud.md` đã sửa.
- [ ] Không chạm `keyboard.ts` (ranh giới T47).
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch.

## Rủi ro, câu hỏi mở

- **E2E (b) có chờ theo giờ** (khoảng 1 s). Đây là ngoại lệ có lý do: luật là một khoảng thời gian. Chiều sai duy nhất khi máy chậm là HEAD qua oan, không phải mã đúng hỏng.
- **`.hud-status` có thể là chỗ thả có hành động** (bấm vào mở gì đó). Coder kiểm. Nếu có thì chọn điểm khác trong `.hud-left` không có nút, và ghi lại.
- **`keyboard.down` lặp của Playwright 1.56** gửi `repeat: true` (theo tài liệu). Nếu tester thấy không, thì phần (c) phải dựa vào U5. Ghi lại, không bỏ U5.
- Không có mục "CHẶN:".
