# PLAN: T100 Test e2e `boss bar (phone upright, notch)` chập chờn

Code đọc ở `d58f19f`. Bằng chứng gồm:
- hai trace hỏng `/tmp/claude-0/s/327752083339/scratchpad/bbfail/r1` và `/tmp/claude-0/s/327752083339/scratchpad/bbfail/r2`;
- ảnh DOM được giải từ `0-trace.trace` bằng script đọc `/tmp/claude-0/s/327752083339/scratchpad/snap.js`;
- khung hình screencast.

## Mục tiêu

Test `boss bar (...)` không còn chập chờn (0 lần hỏng trong 40 lần chạy) mà vẫn bắt được lỗi bố cục thật. Người chơi không thấy thay đổi nào: lỗi nằm ở test (xem mục Nguyên nhân). Một chỗ hở gần đó của sản phẩm được tách thành đề xuất T100b.

## Nguyên nhân

### Kiểu 1: đếm toast (`multiplayer.spec.ts:2867`, cần 2, thấy 1). Đã chứng minh bằng cả hai trace.

Diễn biến (DOM giải từ trace, giống nhau ở r1 và r2):

| Thời điểm | `.hud-left` | Thanh trùm | Máu |
|---|---|---|---|
| Sau `goNearBoss` (call@50) | `hud-left boss-near` | hiện | 100/100 |
| Sau `toHaveCount(0)` (call@52, chờ 6,3 s) | `hud-left` (mất `boss-near`) | `hidden` | 91/100 |
| Sau `pushToasts` (call@54) | `hud-left` | ẩn | |
| Lúc hỏng | | | 82/100 |

Sau `pushToasts` chỉ có toast "Hạ được trùm" hiện; "Frostfang…" nằm hàng chờ. Đến lúc hỏng, toast đầu hết giờ thì toast thứ hai mới hiện.

Chuỗi nhân quả:
1. `goNearBoss` đưa người chơi tới cách trùm 180-340 px. Thanh trùm chỉ hiện khi khoảng cách ≤ 450 px (`hudBridge.ts:204`).
2. Test chờ mọi toast tan (`toHaveCount(0)`, 6,3 s).
   - Chờ lâu vì ngoài toast vào vùng "Đến 🌋 Núi lửa" (mức thấp), còn có toast mức thường "Núi lửa: nóng quá! 🥵 …" (thấy trong khung hình).
   - Emberpup là thú hệ lửa, **không** chống nóng (`protectedFrom`: nóng cần thú hệ nước hoặc mũ). Người chơi mất 3 máu mỗi 2 s (100 → 91 → 82, `world.ts:tickClimate`).
3. Trong 6 s đó trùm đi lang thang (`stepWander`, tốc độ 45 px/s, `movement.ts:162`), ra xa hơn 450 px.
   - Khung hình cho thấy người chơi đứng yên, nên người đi xa là trùm.
   - Chú thích "it stands still when not hit" ở `multiplayer.spec.ts:2825` sai.
4. Thanh trùm ẩn, ô nhiệm vụ quay lại cột trái, nên chỗ bắt đầu toast thấp xuống. Đo trên khung hình: khoảng 214 px khi có thanh trùm, khoảng 240 px khi có ô nhiệm vụ (CSS px).
5. `pushToasts` chạy vào lúc đó.
   - `showToast` đo số chỗ (`toastRoom`). Mép trên tên mình lúc đứng yên ≈ 356 px: 422 + (16 − 56 − 6) × 0,886 − 17 − 8.
   - Với ô nhiệm vụ: 240 + 2×61 + 4 + 4 = 370 > 356, nên chỉ có 1 chỗ.
   - Toast thứ hai (cùng mức cao) không thay được toast đầu, nên phải chờ.
6. Bản **không** tai thỏ có cột cao hơn 35 px nên vẫn vừa 2 chỗ (khoảng 205 + 130 ≤ 356). Vì vậy chỉ bản tai thỏ hỏng.

**Kết luận kiểu 1: lỗi ở test.** Sản phẩm đếm đúng theo luật T62: khi ô nhiệm vụ hiện, 2 toast dài nhất sẽ chạm tên mình. Test đẩy toast mà không kiểm thanh trùm còn nằm trong cột vào đúng lúc đẩy.

**Giả thuyết "camera còn trượt" không đúng:** `restingNameTop` tính mép tên lúc đứng yên, chỉ từ chiều cao màn, độ phóng và chiều cao nhân vật. Vị trí camera không ảnh hưởng tới số chỗ.

### Kiểu 2: "The boss bar never settled" (dòng 2761). Giả thuyết, chưa có trace.

`settledBossLayout` chỉ nhận số đo khi `layout.hurt === hurtBefore`. `watchHurt` đếm mọi tin `damage` nhắm vào mình, gồm cả **sát thương nóng** mỗi 2 s (`attackerId: ""`), nên lần thử nào kéo qua một nhịp khí hậu đều bị loại.

Cộng thêm:
- trùm lang thang (thanh ẩn, phải `goNearBoss` lại);
- `prepare` đẩy toast lúc thanh trùm ẩn: được 1 chỗ, nên `accept` (`toasts.length === 2`) sai cho tới khi toast hết giờ, khoảng 5-7 s;

10 lần thử có thể hết trước khi có một khoảnh khắc yên.

### Kiểu 3: toast chồng một phần HUD (dòng 2880). Chưa rõ.

Không có trace. Lúc đo, thanh trùm phải đang hiện và camera đã yên, nên hình của cột giống lúc đẩy toast. Có hai khả năng:
- dòng trạng thái đổi số dòng giữa lúc đẩy và lúc đo;
- tên mình không ở chỗ lúc đứng yên.

Bản sửa bỏ được hai nguồn nhiễu (nóng, đẩy toast lúc thanh trùm ẩn). Nếu kiểu 3 còn xuất hiện khi đo sau sửa, ghi lại nguyên câu báo (có tên phần bị chồng và toạ độ) cùng trace, rồi mở nhiệm vụ riêng.

### Chỗ hở của sản phẩm ở gần đó: không phải nguyên nhân, đề xuất T100b

Khi hạ trùm, server gửi `notify` "Hạ được trùm" và tin lên cấp **trước** khi `removePal` xoá trùm khỏi state (`leaders.ts:defeatBoss`). Tin đi ngay, còn bản vá state đi theo nhịp.

Vì vậy client hiện 2 toast trong lúc thanh trùm còn trong cột. Khoảng 50 ms sau thanh trùm ẩn, ô nhiệm vụ quay lại, và 2 toast tụt xuống khoảng 26 px. Trên 390×844 có tai thỏ, chúng chồng lên tên mình 10-15 px trong 5-7 s.

`hud.md` (mục T31) hiện **cố ý** chấp nhận chuyện này: "Bố cục đổi mà màn hình không đổi cỡ … thì thông báo đang hiện không bị cắt". Đổi luật đó là việc thiết kế riêng. Ví dụ: tính lại số chỗ khi cột trái đổi cỡ, bằng `ResizeObserver` trên `.hud-left`, rồi `shrink`; cái giá là toast cũ chớp tắt rồi hiện lại. Nên tách ra, không gộp vào việc sửa test chập chờn. Đề xuất ở cuối.

## Phạm vi

**Làm:** chỉ sửa `tests/e2e/multiplayer.spec.ts`, phần test `boss bar (...)` và các helper riêng của nó.

**KHÔNG làm:**
- Không đổi code sản phẩm.
- Không nới ngưỡng, số lần thử, timeout hay câu kiểm nào của test.
- Không đụng test T61 `short sideways phone` (có bản `goNearBoss` riêng, chưa thấy chập chờn).

## Thiết kế của bản sửa (test)

1. **Không còn nóng:** cho người chơi thú hệ nước thay Emberpup: `debug:givePal { species: "frostfang", level: 8 }`.
   - Người chơi được chống nóng (`protectedFrom`), nên không có toast "nóng quá", không mất máu, và `watchHurt` không đếm nhịp nóng.
   - Thanh chiêu vẫn hiện (thú đi theo cấp 8, có chiêu). Chữ toast giả vẫn giữ nguyên.
   - Không dùng mũ Nón lá, vì mũ đổi chiều cao nhân vật, tức đổi chính mép tên mà test đang đo.
2. **Đẩy toast cùng lúc với việc kiểm thanh trùm (một `evaluate`):** chỉ gọi `showToast` khi `.hud-left` đang có `boss-near` và không còn toast nào. Trả về `"pushed"`, `"busy"` hay `"far"`.
   - Trong một `evaluate` không có khung hình nào chen vào, nên `showToast` đo số chỗ đúng với cột đang có thanh trùm.
   - `"far"` thì `goNearBoss` rồi thử lại.
   - Dùng hàm này cho cả lần đẩy đầu và `prepare` của `settledBossLayout`.
3. **Thứ tự chờ:** ở mỗi vòng, `toHaveCount(0)` chạy trước, rồi mới kiểm và đẩy. Không còn khoảng chờ dài nào giữa "thấy thanh trùm" và "đẩy toast".
4. **Canh chuyện nóng:** đếm riêng tin `damage` có `cause` là `"heat"` hoặc `"cold"` vào `window.__bossClimate`. Cuối phần đo, kiểm bằng 0. Nếu sau này có ai đổi thú lại, test báo ngay nguyên nhân thay vì chập chờn.
5. **Sửa chú thích sai:** "it stands still when not hit" thành "it wanders (45 px/s); the bar shows within 450 px".

## Kế hoạch triển khai (một vòng coder)

**Bước 0 (tester, trước khi sửa): đo nền.**

`npx playwright test tests/e2e/multiplayer.spec.ts -g "boss bar \(phone upright, notch\)" --repeat-each=40 --workers=1 --trace retain-on-failure`, chạy trên HEAD hiện tại.
- Ghi số lần hỏng và kiểu hỏng (dự kiến khoảng 3/40, chủ yếu kiểu 1) vào PROGRESS.md.
- Chạy một mình: cổng 2567 phải trống, không build hay shots song song. Lệnh mất khoảng 30-40 phút.

**Bước 1 (coder), `tests/e2e/multiplayer.spec.ts`:**
- Trong test `boss bar (...)` (khoảng dòng 2815):
  - đổi `debug:givePal` sang `{ species: "frostfang", level: 8 }`;
  - giữ `expect.poll(companions.size).toBe(1)` và `.skill-bar` hiện.
- `watchHurt` (dòng 2708): thêm biến đếm `w.__bossClimate`, tăng khi `m.targetId === sessionId && (m.cause === "heat" || m.cause === "cold")`. Thêm trường `climate` vào `bossLayout` (đọc `__bossClimate`). JSDoc nói rõ trường này để làm gì.
- Thay `pushToasts` (dòng 2860-2865) bằng `pushToastsNearBoss`, có JSDoc:
  ```ts
  for (let attempt = 0; attempt < 5; attempt++) {
    await expect(page.locator(".hud-toasts > .toast")).toHaveCount(0, { timeout: 20_000 });
    const result = await page.evaluate(() => {
      if (document.querySelectorAll(".hud-toasts > .toast").length > 0) return "busy";
      if (!document.querySelector(".hud-left")!.classList.contains("boss-near")) return "far";
      const { hud } = (window as any).__petgame.game;
      hud.showToast(/* hai chữ cũ, giữ nguyên */, "high");
      hud.showToast(/* … */, "high");
      return "pushed";
    });
    if (result === "pushed") return;
    if (result === "far") await goNearBoss();
  }
  throw new Error("Could not push the toasts while the boss bar was in its place");
  ```
  - Dòng 2858 (`toHaveCount(0)` đứng riêng) và 2866 đổi thành một lời gọi `await pushToastsNearBoss()`.
  - `settledBossLayout(..., pushToastsNearBoss)` thay cho `pushToasts` ở `prepare`. Ở `prepare`, nếu đang có toast thì `pushToastsNearBoss` không được chờ tới khi chúng tan, nên cần tham số `{ waitForNone: false }`: khi đang có toast thì trả về ngay, như `pushToasts` cũ.
- Sau `expectBarClear(layout, ...)` thêm `expect(layout.climate, "heat or cold hurt me: the follower must keep the climate off").toBe(0)`.
- Sửa chú thích dòng 2825 như mục Thiết kế, điểm 5.
- Không đổi ngưỡng nào: `WILD_CLEAR_PX`, `lag < 1`, số lần thử, các `expect*`.

**Bước 2 (tester): đo sau sửa và chạy đột biến** (mục Test).

## Giao thức

Không đổi.

## Test

**Đo trước và sau (bắt buộc, ghi vào PROGRESS.md):**

| Lần chạy | Lệnh | Tiêu chí |
|---|---|---|
| Nền, HEAD trước khi sửa | `-g "boss bar \(phone upright, notch\)" --repeat-each=40 --workers=1` | Ghi số lần hỏng và kiểu |
| Sau sửa | cùng lệnh | **0/40** |
| Sau sửa, mọi bản | `-g "boss bar \(" --repeat-each=10 --workers=1` (5 bản × 10) | **0/50** |
| Sau sửa | `npm run test:e2e` | Sạch |

Nếu còn hỏng: giữ trace (`--trace retain-on-failure`), ghi kiểu hỏng và nguyên câu báo. Kiểu 3 thì mở nhiệm vụ riêng, không nới test.

**Đột biến (tester chạy từng cái, test phải hỏng một cách chắc chắn, rồi hoàn lại):**

| Mã | Đột biến | Kỳ vọng |
|---|---|---|
| M1 | `toastQueue.ts` `toastRoom`: màn dọc cao luôn `return 1` | Bản `phone upright, notch` hỏng ở `toHaveCount(screen.room)`. Câu kiểm số toast vẫn bắt được lỗi đếm chỗ |
| M2 | `index.html`: bỏ luật CSS ẩn `.hud-quest` khi `.boss-near` | Hỏng ở `expectBarInColumn` ("quest hidden"), hoặc toast tụt xuống chồng tên. Thanh trùm vẫn được canh |
| M3 | `index.html`: đưa `.hud-toasts` lên trước thanh trùm trong cột (đổi `order`) | Hỏng ở `expectBarClear` hoặc `expectBarInColumn` (`bar.bottom ≤ toasts[0].top − 2`) |
| M4 | Ở phía test: đổi `frostfang` về `emberpup` | Hỏng ở câu kiểm `climate === 0`. Chứng minh câu kiểm mới có tác dụng |
| M5 | Ở phía test: bỏ điều kiện `boss-near` trong `pushToastsNearBoss`, và chèn `await page.waitForFunction(() => !document.querySelector(".hud-left")!.classList.contains("boss-near"), undefined, { timeout: 60_000 })` ngay trước lần đẩy đầu | Hỏng ở dòng đếm toast (cần 2, thấy 1), đúng kiểu 1. Chứng minh câu kiểm `boss-near` là thứ đóng chỗ hở. Phải để trùm đi xa (khoảng 6-15 s), nên test chậm hơn: chạy một lần |

## Tiêu chí hoàn thành

- [ ] Nguyên nhân kiểu 1 ghi trong PROGRESS.md đúng như PLAN, kèm số đo nền.
- [ ] Test dùng thú hệ nước. Toast chỉ được đẩy trong một `evaluate` có kiểm `boss-near` và không còn toast nào, cho cả lần đầu lẫn `prepare`. Không có `waitForTimeout` mới.
- [ ] Có câu kiểm `climate === 0`. Chú thích về trùm lang thang đã sửa.
- [ ] Không câu kiểm, ngưỡng hay số lần thử nào bị nới hay bỏ. Không đổi code sản phẩm.
- [ ] 0/40 cho bản tai thỏ, 0/50 cho cả 5 bản, `npm run test:e2e` sạch.
- [ ] M1-M5 cho kết quả như bảng.
- [ ] `npm run typecheck` sạch (spec e2e có trong typecheck).

## Rủi ro, câu hỏi mở

- **Frostfang:** nếu thú hệ nước đi theo làm nhãn hoặc thanh chiêu khác đi (cỡ thú 17, có thể bay), đó là bố cục HUD hợp lệ mà test vẫn phải qua. Nếu lộ ra chồng chéo thật thì đó là lỗi sản phẩm: ghi lại, không đổi lại thú để né.
- **Kiểu 2 và 3 chưa có trace.** Bản sửa nhắm vào các nguồn nhiễu đã thấy (nóng, đẩy toast lúc thanh trùm ẩn). Tiêu chí 0/40 và 0/50 là bằng chứng.
- **Bước đo tốn thời gian** (khoảng 1,5 giờ cho cả ba lần). Có thể chạy song song với việc đọc code, nhưng không được chạy song song với e2e khác hay build.
- Không có mục "CHẶN:".

## Đề xuất thêm nhiệm vụ (cho agent chính cập nhật `TASKS.md`)

**T100b (ưu tiên vừa): toast chồng tên mình sau khi hạ trùm, trên điện thoại dọc có tai thỏ.**
- Tin "Hạ được trùm" và tin lên cấp tới trước bản vá xoá trùm, nên 2 toast được đếm theo cột có thanh trùm. Ngay sau đó ô nhiệm vụ quay lại, và hai toast tụt xuống khoảng 26 px, chồng tên mình 10-15 px trong 5-7 s.
- Luật hiện tại ở `hud.md` mục T31 cố ý chấp nhận ("bố cục đổi … không bị cắt"), nên cần thiết kế lại. Hai hướng:
  - (a) Tính lại số chỗ khi cột trái đổi cỡ (`ResizeObserver` trên `.hud-left`, rồi `shrink` như khi đổi cỡ màn hình). Cái giá: toast cũ chớp tắt rồi hiện lại sau.
  - (b) Server xoá trùm khỏi state trước khi gửi tin, hoặc client ẩn thanh trùm ngay khi nhận `BossDefeated` và xếp toast sau. Thứ tự tin và bản vá vẫn không bảo đảm.
- Đề xuất (a), kèm e2e: đẩy 2 toast khi có thanh trùm, dịch chuyển về nhà, rồi kiểm bản tai thỏ còn 1 toast.
