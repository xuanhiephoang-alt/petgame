# PLAN: T100b Toast tụt xuống đè tên mình khi vừa hạ trùm (điện thoại dọc có tai thỏ)

Code đọc ở `087691e`. Luật thiết kế đã được game-designer sửa sẵn trong `docs/design/hud.md`:
- mục "Thanh máu trùm" → "Trong cột trái";
- mục "Thông báo" → "Bao nhiêu cái cùng lúc";
- mục "Thông báo và tên mình khi cầm dọc".

## Mục tiêu

Hạ trùm trên điện thoại dọc có tai thỏ (390×844, tai thỏ 47): thông báo "Hạ được trùm" và thông báo lên cấp không còn tụt xuống đè tên mình. Từ giờ thông báo cũng không nhảy lên xuống khi người chơi đến gần hay rời trùm.

## Nguyên nhân (từ T100)

- `defeatBoss` gửi `notify` (đi ngay) trước `removePal`, mà `removePal` chỉ tới client ở bản cập nhật state kế tiếp. Vì vậy client đếm chỗ cho toast khi thanh trùm còn trong cột.
- Thanh trùm thấp hơn ô nhiệm vụ, nên với cột như vậy có 2 chỗ.
- Khoảng 50 ms sau thanh ẩn, ô nhiệm vụ quay lại (CSS `display: none` được gỡ), và cột cao thêm khoảng 26 px.
- `Hud` chỉ đếm lại chỗ khi có toast mới, khi có toast chờ, và khi cửa sổ đổi cỡ. Nên 2 toast cứ ở yên mà tụt xuống, đè tên mình.
- Nhiệm vụ "Hạ Vua Đá Boulderhorn" cũng xong đúng lúc đó, nên ô nhiệm vụ quay lại có thể là nhiệm vụ kế ("Hạ hoặc bắt một thú đầu đàn") với chiều cao khác.

## Chọn hướng: (c) làm bằng CSS, cộng (a) làm lưới an toàn

1. **(c) Giữ chỗ của ô nhiệm vụ.** Khi thanh trùm ở trong cột, ô nhiệm vụ chuyển thành `visibility: hidden` thay vì `display: none`, và thanh nằm chồng lên đúng ô lưới đó.
   - Chỗ đó cao bằng cái cao hơn. Thanh hiện hay ẩn không làm cột đổi cỡ, nên toast không nhảy lên xuống và không chớp tắt.
   - Chiều cao lấy từ ô nhiệm vụ đang có (kể cả nội dung đổi trong lúc nó ẩn), không phải số nhớ lại, vì ô ẩn bằng `visibility` vẫn được trình duyệt tính bố cục.
   - `toastFit` không phải sửa: nó đo chỗ bắt đầu toast thật trên màn.
2. **(a) Đếm lại chỗ khi cột trái đổi cỡ** (`ResizeObserver` trên `.hud-left`), dùng cùng đường với lúc cửa sổ đổi cỡ (`measureSlots`, `shrink`, `update`, `renderToasts`).
   - Lưới này chỉ có việc khi cột cao thêm thật, ví dụ nhiệm vụ mới dài hơn đúng lúc đang có 2 toast. Lúc đó toast thừa về hàng chờ (chớp tắt hiếm khi), thay vì đè tên.

**Vì sao không chỉ (a):** lúc hạ trùm, toast thừa phải về hàng chờ lại chính là "Hạ được trùm" (cùng mức cao, cũ nhất, theo luật `shrink` của T31). Nó chớp tắt khoảng 50 ms sau khi hiện, rồi vài giây sau mới quay lại. Tin quan trọng nhất của trận đánh lại là tin bị chớp.

**Vì sao không chỉ (c):** khi hạ trùm, nhiệm vụ cũng chuyển sang nhiệm vụ kế, mà ô mới có thể cao hơn ô cũ (đang được giữ chỗ). Không có (a) thì toast vẫn tụt, chỉ ít hơn.

**Cái giá, đã ghi vào `hud.md`:** ở gần trùm trên 390×844 có tai thỏ chỉ còn 1 toast, giống lúc có ô nhiệm vụ. Test `boss bar (phone upright, notch)` vì vậy đổi `room` từ 2 thành 1.

**Đã loại:**
- (b) Đổi thứ tự tin ở server: tin và bản cập nhật state đi hai đường, không bảo đảm thứ tự.
- (d) Giữ thanh trùm (máu 0) tới khi hết toast: thanh sai khi người chơi đã ở xa hơn 450 px, HUD phải giữ thêm trạng thái, mà chỉ được thêm một chỗ toast ở gần trùm.

**Bố cục của thanh trong ô:** `align-self: start`. Thanh giữ đúng chiều cao cũ, phần còn trống bên dưới để trống. Không kéo dãn thanh, để thanh trông như cũ.

## Phạm vi

**Làm:**
- CSS cột trái ở chế độ thanh trùm nằm trong cột (`index.html`).
- `ResizeObserver` trong `Hud`.
- Hai e2e mới, sửa test boss bar.

**KHÔNG làm:**
- Không đổi `ToastQueue`, `toastRoom`, `TOAST`, server, schema, message.
- Không đổi bố cục thanh trùm ở giữa trên (màn rộng ≥ 1248 px, điện thoại ngang).
- Không đổi luật `shrink`: vẫn là thấp nhất, cùng mức thì cũ nhất.

## Kế hoạch triển khai (một vòng coder)

**1. `packages/client/index.html`**, trong `@media (max-width: 600px), (max-width: 1247px) and (min-height: 521px)` (khoảng dòng 82-87):
- `.hud-left` đổi sang lưới một cột:
  ```css
  .hud-left { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: start; align-items: start; }
  .hud-health { grid-row: 1; } .hud-status { grid-row: 2; }
  .hud-quest, .boss-bar { grid-row: 3; grid-column: 1; }
  .hud-toasts { grid-row: 4; }
  ```
  Giữ `gap` hiện có (lưới dùng chung `gap`). Giữ `max-width` của `.hud-left` ở các media query khác.
- `.boss-bar`: `align-self: stretch` của flex đổi thành `justify-self: stretch; align-self: start;`.
- `.hud-left.boss-near > .hud-quest { display: none; }` đổi thành `{ visibility: hidden; }`.
- Chú thích CSS, viết bằng tiếng Anh như các chú thích CSS có sẵn: "the quest keeps its place under the bar (T100b): the column does not change height as the bar comes and goes, so shown toasts never slide onto my name".
- Kiểm `.hud-quest:empty { display: none }`: không có ô nhiệm vụ thì ô lưới chỉ có thanh. Đúng như mong muốn.
- **Phương án dự phòng,** chỉ dùng khi lưới làm hỏng e2e bố cục có sẵn mà không sửa được trong vòng: `Hud.setBoss` đặt `bossBar.style.minHeight` bằng chiều cao ô nhiệm vụ đo ngay trước khi ẩn nó. Cách này kém hơn, vì nhiệm vụ đổi trong lúc ẩn thì số đo cũ; nhưng lưới an toàn (a) vẫn đỡ được. Nếu dùng, ghi lý do vào PROGRESS.md.

**2. `packages/client/src/ui/hud.ts`**
- Đổi tên `resized()` thành `layoutChanged()`. JSDoc: "The screen or the left column changed size: count the places again; extra toasts go back to wait." Thân hàm giữ nguyên.
- Listener `resize` của `window` gọi `layoutChanged`.
- Trong constructor, sau `parent.append(this.root)`:
  ```ts
  // The column grows (a longer quest, a wrapped status): two toasts may no longer fit above my name (T100b).
  new ResizeObserver(() => this.layoutChanged()).observe(this.left);
  ```
  Một observer cho cả vòng đời trang, như HUD.
- Không cần so sánh trước khi tính lại:
  - `layoutChanged` lặp lại thì không đổi gì (`shrink` chỉ chạy khi số toast vượt số chỗ);
  - toast được thêm làm cột cao lên, nhưng không đổi chỗ bắt đầu toast;
  - màn ngang và desktop thì `toastRoom` trả số ngay mà không đọc bố cục.
- JSDoc của `measureSlots` thêm "and when the left column changes size (T100b)".

**3. `tests/e2e/multiplayer.spec.ts`**
- **Test `boss bar (...)`:**
  - `BOSS_SCREENS` (khoảng dòng 2779): `phone upright, notch` đổi `room: 2` thành `room: 1`, kèm chú thích "the quest's place is kept under the bar (T100b)".
  - Đổi chữ toast giả ở `pushToastsNearBoss` (khoảng dòng 2881): `Emberpup +250 XP` thành `Frostfang +250 XP` (thú đi theo của test này là Frostfang).
  - Không sửa `LONGEST_TOASTS` trong `helpers.ts`, vì test T62 vẫn dùng Emberpup.
- **Tách helper:**
  - `pushToastsNearBoss` ra cấp module, dạng `pushToastsNearBoss(page, goNear, texts, { waitForNone })`. Hành vi giữ nguyên.
  - `nameAndToasts` của test T62 (khoảng dòng 3190) ra cấp module, có JSDoc.
  - Test cũ gọi lại đúng như trước.
- **E2E mới E1, đặt sau các test `boss bar`:** `toasts (upright phone, notch): beating the boss while two toasts show: they neither slide onto my name nor blink`. Các bước:
  1. `join` 390×844, `hasTouch`, `isMobile`, `safeArea({ top: 47, bottom: 34 })`. `waitForWorld`, đợi `frames > 0`.
  2. `debug:givePal { species: "frostfang", level: 8 }` (chống nóng ở núi lửa, xem T100). `debug:wardrobe`, `setLook { hair: "curly" }`, poll tới khi tóc đổi (trường hợp xấu nhất, như T62).
  3. `debug:quest { index: <chỉ số nhiệm vụ "boss"> }`, rồi đợi `.hud-quest` chứa "Hạ Vua Đá Boulderhorn". e2e không import shared, nên dùng số 15 kèm chú thích, và kiểm chữ để bắt lệch.
  4. `nearBoss(page)`, rồi `debug:clearPals` (xoá thú hoang quanh đó, không xoá trùm).
  5. `pushToastsNearBoss(page, () => nearBoss(page), BOSS_TOASTS)`. `BOSS_TOASTS` là hằng mới ở cấp module, gồm hai chữ của test boss bar ("… Frostfang +250 XP" và "Frostfang lên cấp 15! …"), dùng chung cho test boss bar và E1. Ngay sau đó, trong một `evaluate`:
     - đánh dấu toast đang hiện đầu tiên: `el.dataset.mark = "first"`;
     - ghi `pushed = số .toast:not(.out)`.
  6. Giả lập hạ trùm ở phía client: thanh ẩn và nhiệm vụ chuyển cùng lúc.
     - Gửi liên tiếp `debug:quest { index: 16 }` ("Hạ hoặc bắt một thú đầu đàn") và `debug:teleport` tới điểm trên đường thẳng từ trùm qua người chơi, cách trùm 520 px.
     - Đi ngắn để camera yên nhanh, trong khi toast còn sống khoảng 5 s.
  7. Đợi theo trạng thái, không đợi theo giờ:
     - `.boss-bar` ẩn;
     - `.hud-quest` chứa "thú đầu đàn";
     - `waitForFunction`: camera yên (`lag < 1`, cùng công thức `bossLayout`) và không còn hoạt ảnh toast nào đang chạy.
  8. Đo bằng `nameAndToasts` (mép tên mình khi bị thương), rồi kiểm theo thứ tự:
     - `gap = hurt − max(toast.bottom) ≥ 2`, câu báo `"toasts on my name after the boss bar went"`. **HEAD hỏng ở đây.** Dự kiến 2 toast, đè khoảng −5 đến −34 tuỳ chiều cao ô nhiệm vụ mới.
     - `.toast[data-mark="first"]:not(.out)` vẫn còn, câu báo `"the boss toast blinked off"`. Chỉ có (a) mà thiếu (c) thì hỏng ở đây.
     - `pushed === 1`: chỗ ô nhiệm vụ được giữ.
     - Nếu toast đánh dấu đã hết giờ tự nhiên trước lúc đo (đo chậm hơn khoảng 4,8 s), báo "inconclusive: measured too late", không qua suông. So `performance.now()` với lúc đẩy, ghi trong `evaluate` ở bước 5.
- **E2E mới E2, lưới an toàn (a):** `toasts (upright phone 390×844): when the column grows under two toasts, the one that no longer fits goes back to wait`.
  - Dựng như ca `390×844` của T62: không tai thỏ, tóc xoăn, `wizardhat`, nhiệm vụ 0. Bảng T62 cho ca này 2 chỗ, cách tên +18.
  - Đẩy `LONGEST_TOASTS`, rồi kiểm có 2 toast.
  - `debug:quest { index: 3 }` (ô 86 px, cao thêm 29 px; bảng T62 cho 1 chỗ, −11 nếu giữ 2).
  - Kiểm:
    - `expect.poll(số .toast:not(.out)).toBe(1)` (**HEAD hỏng ở đây**);
    - đợi camera yên, rồi `gap ≥ 2`;
    - cuối cùng `.hud-toasts` sẽ chứa lại chữ của toast đã về hàng chờ (toast không bị mất), timeout 10 s, như T62.

**4. Tài liệu**
- `docs/design/hud.md`: đã sửa, coder không phải sửa.
- `docs/architecture.md`: ở dòng của `ui/hud.ts`, thêm "đếm lại chỗ toast khi cửa sổ hoặc cột trái đổi cỡ (`layoutChanged`, `ResizeObserver`, T100b)". Ở dòng CSS cột trái nếu có, thêm "ô nhiệm vụ giữ chỗ dưới thanh trùm".

## Giao thức

Không đổi.

## Test

- **Unit:** không có logic thuần mới. `ToastQueue.shrink` và `toastRoom` không đổi và đã có test. Phần mới là CSS và lời gọi DOM, nên e2e phủ.
- **Bước 0 (tester, trước khi sửa code):** viết E1 và E2 trước, chạy trên HEAD. **Cả hai phải hỏng**: E1 ở câu `gap`, E2 ở câu đếm. Ghi câu báo vào PROGRESS.md, đó là bằng chứng lỗi có thật.
- **Sau sửa:**
  - E1 và E2 qua 10/10 (`--repeat-each=10 --workers=1`);
  - `-g "boss bar \("` qua 5×10;
  - các test T62 `toasts (upright phone` và `TOAST_SCREENS` qua;
  - `npm run test:e2e` sạch.

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Test phải hỏng |
|---|---|---|
| M1 | CSS: trả `.hud-left.boss-near > .hud-quest` về `display: none` (bỏ (c), còn (a)) | E1 ở "the boss toast blinked off" (2 chỗ lúc đẩy, rồi (a) cất toast cũ nhất); `boss bar (phone upright, notch)` (thấy 2, cần 1) |
| M2 | `hud.ts`: bỏ `ResizeObserver` (bỏ (a), còn (c)) | E2 (vẫn 2 toast, `gap` âm) |
| M3 | Cả M1 và M2 (như HEAD) | E1 ở `gap` |
| M4 | `layoutChanged` chỉ gọi `measureSlots`, bỏ `shrink` | E2 |
| M5 | CSS: `.boss-bar` thiếu `grid-row: 3` (thanh rơi xuống một hàng riêng) | `boss bar (...)` (`expectBarInColumn` hoặc thanh nằm dưới toast) và E1 (`pushed` hay `gap`) |

## Tiêu chí hoàn thành

- [ ] Thanh trùm trong cột nằm chồng lên ô nhiệm vụ đang `visibility: hidden`. Cột không đổi chiều cao khi thanh hiện hay ẩn, trừ khi thanh cao hơn ô nhiệm vụ.
- [ ] `Hud.layoutChanged` chạy khi cửa sổ đổi cỡ và khi `.hud-left` đổi cỡ (`ResizeObserver`).
- [ ] E1 và E2 hỏng trên HEAD (có câu báo trong PROGRESS.md), qua sau sửa (10/10).
- [ ] Test boss bar có `room: 1` cho `phone upright, notch` và chữ toast "Frostfang +250 XP". Không ngưỡng hay câu kiểm nào khác bị nới.
- [ ] M1-M5 làm test hỏng như bảng.
- [ ] `docs/architecture.md` đã cập nhật. `hud.md` khớp với code.
- [ ] typecheck, `npm test`, build, `npm run test:e2e` sạch. Không đổi server, `toastQueue.ts`, schema, message.

## Rủi ro, câu hỏi mở

- **Lưới thay cho flex có thể lệch vài px** ở các e2e bố cục (`TOAST_SCREENS`, T62, `touchTargets`, boss bar ở 1024×768), ví dụ bề rộng cột hay bề rộng toast (`max-width: min(100%, 420px)` tính theo ô lưới).
  - Nếu lệch: sửa CSS cho khớp bố cục cũ, không nới test.
  - Không sửa được trong vòng: dùng phương án dự phòng `minHeight`.
- **E1 dùng `debug:teleport` để giả lập trùm biến mất**, vì không có hook xoá trùm. Phía client thì giống hệt: thanh ẩn trong khi toast đang hiện, ô nhiệm vụ đổi cùng lúc. Thứ tự tin ở server không phải đối tượng của test.
- **Chỉ số nhiệm vụ 15 và 16 viết cứng trong e2e,** có kiểm chữ. Thêm nhiệm vụ mới làm lệch chỉ số thì test báo ngay.
- Không có mục "CHẶN:". Quyết định UI nhỏ, đảo ngược được, đã ghi lý do vào `hud.md`.
