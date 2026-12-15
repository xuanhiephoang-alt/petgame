PASS
# REVIEW: T100b Toast tụt xuống đè tên mình khi vừa hạ trùm, vòng 1

## Kết luận
Bản sửa làm đúng PLAN với hướng (c) cộng (a):
- (c): ô nhiệm vụ giữ chỗ dưới thanh trùm bằng lưới CSS và `visibility: hidden`;
- (a): `ResizeObserver` trên `.hud-left` gọi `layoutChanged`.

Không đổi server, `ToastQueue`, schema hay message. E1 và E2 hỏng trên HEAD và qua sau khi sửa. Câu kiểm duy nhất bị đổi là số toast mong đợi của bản tai thỏ (2 thành 1), đúng theo luật mới trong `hud.md`, không phải nới test. Tôi đã chạy lại E1 và E2: 2/2 qua. Tôi cũng chạy một probe riêng, kết quả ở dưới. Không còn lỗi phải sửa.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
1. **`ResizeObserver` gây sự kiện lỗi trên `window` (đã đo).** Probe `/tmp/claude-0/s/327752083339/scratchpad/e2e/t100b.spec.ts` đi đúng đường của E2 và bắt được `window` error `"ResizeObserver loop completed with undelivered notifications."`.
   - Không có trong console, cũng không có `pageerror`. Không có vòng lặp thật: thông báo bị hoãn chỉ tới ở khung sau, và lần gọi đó không đổi gì.
   - Nguyên nhân: `layoutChanged` gọi `renderToasts` ngay trong callback (`shrink` cất một toast, hoặc `update` hiện toast đang chờ), làm chính `.hud-left` đổi cỡ trong cùng lượt.
   - Hiện game không nghe `error` nên vô hại. Nhưng nếu sau này thêm báo lỗi (Sentry, `window.onerror`), sự kiện này sẽ thành nhiễu, và nó xảy ra mỗi lần một toast chờ được hiện từ callback.
   - Cách gọn: trong callback chỉ đặt cờ, hoặc chỉ `measureSlots`; để `tickToasts` ở khung kế làm `shrink`/`update`. Cũng có thể gói vào `requestAnimationFrame`.
2. **Câu chữ cũ còn sót.**
   - `docs/architecture.md` vẫn ghi "`shrink` chỉ khi màn hình đổi cỡ", ngay trước câu mới "đếm lại chỗ … khi cửa sổ hoặc cột trái đổi cỡ". Hai câu trái nhau.
   - JSDoc lớp `ToastQueue` (`toastQueue.ts:84`) cũng ghi "`shrink` (the screen was resized)".
   - Nên sửa thành "khi màn hình hoặc cột trái đổi cỡ". Đây chỉ là chú thích, không đổi logic `ToastQueue`.
3. **Câu cuối của E2 có thể qua nhờ toast đang mờ.** `toContainText("Hạ được trùm")` trên `.hud-toasts` cũng khớp với phần tử `.out` còn trong DOM 200 ms. Nếu camera đã yên sẵn, câu kiểm có thể qua trước khi toast thật quay lại. Dùng `.hud-toasts > .toast:not(.out)` thì chặt hơn.
4. **Khi ô nhiệm vụ rỗng, khe giữa các ô thành gấp đôi.** Lưới vẫn giữ khe quanh hàng 3 khi hàng này trống (ô nhiệm vụ rỗng bị `:empty` ẩn, không có thanh trùm), nên toast thấp xuống thêm một khe. Ô nhiệm vụ chỉ rỗng trước lần `update` đầu (sau đó luôn có chữ, kể cả `allDone`), nên không đáng sửa. Ghi lại để biết.
5. E1 báo "inconclusive" bằng một câu `expect` (hỏng) chứ không bỏ qua test. Hợp lý: đo trễ thì không được qua suông. Thời gian sống của toast "Hạ được trùm" khoảng 6 s (1000 + 55 × số ký tự, trần 7000), nên mốc 4800 ms còn dư.

## Đã kiểm (theo 7 điểm agent chính hỏi)
1. **CSS.**
   - Khối lưới thứ hai nằm sau quy tắc nền `.hud-left { display: flex }`, cùng điều kiện media với khối thanh trùm trong cột. Nó cần ở đó vì cùng độ ưu tiên, quy tắc sau thắng.
   - Không quy tắc nào sau nó đặt lại `display` cho `.hud-left`: `@media (max-width: 600px)` chỉ đổi `max-width`/`gap`, mà `gap` dùng chung cho lưới.
   - Ngoài điều kiện media (≥ 1248 px, và màn ngang thấp `max-height: 520px` từ 601 px rộng của T61), cột vẫn là flex như cũ và thanh vẫn ở giữa trên. `order` chỉ còn tác dụng ở flex, còn trong lưới mọi con đều có `grid-row` rõ ràng.
   - Ô nhiệm vụ không có nút hay phần tử nhận focus (chỉ `strong`/`span`/`small`). `visibility: hidden` ra khỏi thứ tự Tab và cây trợ năng, giống `display: none` trước đây, và không nhận chạm hay nhấp. Chỗ trống dưới thanh vẫn cho chạm xuyên xuống joystick. Câu kiểm `overJoystick` vẫn chạy.
2. **`ResizeObserver`.**
   - Không có vòng lặp thật. Số chỗ chỉ phụ thuộc chỗ bắt đầu toast (đỉnh `.hud-toasts`, hoặc đáy cột cộng khe khi không có toast) và tên mình, không phụ thuộc số toast. Lần gọi thứ hai sau `renderToasts` vì vậy không đổi gì.
   - `shrink` chỉ bớt, còn `update` chỉ thêm khi có chỗ.
   - Probe đo được: toast thừa về hàng chờ khoảng 30 ms sau khi chữ nhiệm vụ đổi.
   - Chi phí: callback chạy khi cột đổi cỡ (toast hiện hay mờ, số tài nguyên đổi, máu đổi độ rộng chữ), không phải mỗi khung. Nó chỉ đọc bố cục trên màn dọc ≥ 790 px (`toastRoom`), mà lúc đó bố cục vừa tính xong.
   - Observer không ngắt: chấp nhận được, vì `Hud` sống cả đời trang như listener `resize` có sẵn. `nameTop` mặc định `() => undefined`, nên lần gọi đầu khi `observe` không lỗi.
3. **`shown`/`questShown` trong `bossLayout`.** Chỉ có `.hud-quest` dùng `visibility` (đã grep CSS và client), nên đổi này chỉ coi ô nhiệm vụ ẩn bằng `visibility` là ẩn, đúng như mắt thấy. Test không kém chặt hơn:
   - `expectBarInColumn` vẫn đòi `questShown === false` trong cột và `true` ở giữa trên;
   - M2 của T100 (bỏ luật ẩn) vẫn sẽ hỏng;
   - M5 (thanh mất `grid-row: 3`) hỏng ở `bar.bottom ≤ toasts[0].top − 2`.
4. **E1 đại diện đúng đường thật.**
   - Ở phía client, trùm bị xoá và đi ra ngoài 450 px đi cùng một nhánh: `hudBridge.ts:204` gọi `setBoss(undefined)`, thanh ẩn và `boss-near` tắt.
   - E1 đẩy 2 toast lúc thanh trong cột, rồi đổi nhiệm vụ (15 sang 16, có kiểm chữ) và làm thanh ẩn trong lúc toast còn chạy. Đó đúng là điều client thấy khi thông báo tới trước bản vá xoá trùm. Khoảng cách 50 ms hay vài trăm ms không đổi kết quả, vì HEAD không bao giờ đếm lại.
   - Trên HEAD, E1 hỏng ở `gap −4,8 … −5,7` với 2 toast, khớp số trong PLAN.
5. **Lệch đột biến so với PLAN: ổn.**
   - M5 không làm E1 hỏng vì E1 đo toast so với tên, không đo hàng của thanh. Lỗi đó đã có test `boss bar` (3 biến thể) bắt.
   - M1 trước đây sống sót ở test boss bar, vì `toHaveCount` thử lại 5 s và trùm đi xa thì cột co lại. Câu kiểm mới đọc số toast ngay trong `evaluate` đẩy (`showToast` hiện toast đồng bộ), không có thử lại. Đây là siết chặt hơn, `toHaveCount` cũ vẫn giữ. M1 nay hỏng 3/3 lần.
6. **`expect.poll` 1500 ms trong E2.** Mốc này cần thiết: thả 5 s thì M4 sống sót, vì toast cũ tự hết giờ. Độ trễ thật là một lượt `ResizeObserver`: probe đo khoảng 30 ms sau khi chữ nhiệm vụ đổi, còn câu `toContainText` đã chờ chữ đổi rồi mới bắt đầu poll. Tester đo 20/20 với 2 worker song song. Nguy cơ chập chờn thấp.
7. **Tài liệu và quy ước.**
   - `hud.md` khớp code: chỗ cao bằng cái cao hơn, `align-self: start` để trống phần dưới thanh, đếm lại khi cột đổi cỡ, bản tai thỏ còn 1 chỗ.
   - Chú thích CSS, TS và test bằng tiếng Anh; chữ toast giả bằng tiếng Việt.
   - Không có điều khiển mới, nên chạm và phím không đổi. Không động tới sprite.
   - Helper `pushToastsNearBoss`, `nameAndToasts`, `BOSS_TOASTS` ra cấp module có JSDoc, không trùng lặp. T62 gọi lại `nameAndToasts(page)` y như cũ.
   - Chỉ 5 file như báo cáo đổi; `git stash list` trống.
