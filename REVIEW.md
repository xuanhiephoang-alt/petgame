PASS
# REVIEW: T100 Test e2e `boss bar (phone upright, notch)` chập chờn, vòng 1

## Kết luận
Bản sửa chỉ đụng tới test `boss bar (...)` và các helper riêng của nó. Nó đóng đúng chỗ hở đã chứng minh ở kiểu 1: toast được đẩy lúc thanh trùm đã rời cột. Nó cũng bỏ được nguồn nhiễu "nóng". Không câu kiểm, ngưỡng hay số lần thử nào bị nới, và có thêm một câu kiểm mới. Chẩn đoán khớp với code. Tôi đã chạy lại typecheck và 2 bản tai thỏ: đều sạch.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
- Toast giả vẫn ghi "Emberpup +250 XP" trong khi thú đi theo giờ là Frostfang. Chữ này chỉ để có độ dài toast dài nhất, nên không ảnh hưởng gì. Nếu muốn đọc cho khỏi lạ thì đổi tên nhưng giữ nguyên độ dài.
- Câu kiểm `climate === 0` chỉ đúng chừng nào chỗ đứng quanh trùm còn là vùng núi lửa. Tôi đo bằng `biomeAt` quanh chỗ trùm xuất hiện mặc định (trùm đi xa tối đa `leash` 256 px, người chơi đứng cách trùm tối đa 340 px): 100% là `volcano`, vùng chỉ có nóng, ngày hay đêm như nhau, và thú hệ nước chống được. Chỉ khi chỗ mặc định bị chặn, trùm mới xuất hiện ngẫu nhiên xa núi hơn, và mép ngoài cùng của vòng đó có vài điểm `desert`/`snow` (lạnh về đêm, thú nước không chống). Rủi ro này rất nhỏ, và nếu xảy ra thì câu báo nói rõ nguyên nhân chứ không gây chập chờn khó hiểu. Không cần sửa.
- Phần "Vì sao coder thấy M5 sống sót" trong PROGRESS.md: tester giải thích hợp lý (M5 chỉ hỏng khi trùm thật sự đi ra xa trước lần đẩy đầu). Không phải lỗ hổng của test.

## Đã kiểm (theo 7 điểm agent chính hỏi)
1. **Chẩn đoán khớp code.**
   - Thanh trùm chỉ hiện trong 450 px (`hudBridge.ts:204`). `setBoss` bật/tắt `boss-near` cùng lúc với `hidden` của thanh (`hud.ts:204-207`).
   - Trùm sinh ở chân núi lửa (`leaders.ts:spawnBoss`) và lang thang được.
   - `protectedFrom`: nóng chỉ được chống bởi thú hệ nước hoặc mũ (`climate.ts:30-33`), nên Emberpup (lửa) không chống được.
   - `tickClimate` gửi `damage` với `cause: climate.hazard` (`world.ts:222`; kiểu `cause?: "cold" | "heat"` ở `messages.ts:233`), và `watchHurt` cũ đếm cả các tin này. Vì vậy chuỗi "nóng → chờ toast lâu → trùm đi xa → ô nhiệm vụ quay lại → chỉ 1 chỗ" và nguồn nhiễu của kiểu 2 (`hurt` đổi trong lúc chờ) đều đúng.
   - Frostfang có `element: "water"` (`pals.json`).
2. **`pushToastsNearBoss`:**
   - Kiểm "không còn toast", kiểm `boss-near` và hai lần `showToast` nằm trong cùng một `page.evaluate` đồng bộ, nên không có khung hình hay bản vá state nào chen vào giữa kiểm và đẩy.
   - `boss-near` cũng được bật ở các màn đặt thanh trùm trên cùng (desktop, ngang), nên điều kiện "far" đúng ở cả 5 bản.
   - Vòng thử lại có giới hạn: 5 lần × (chờ hết toast tối đa 20 s, rồi `goNearBoss` khi "far"). Hết lần thì ném lỗi rõ ràng.
   - Vòng này không nới gì. Bản cũ trả về im lặng khi còn toast; nó không che lỗi thật, vì kiểm đếm `toHaveCount(screen.room)` vẫn chạy ngay sau lần đẩy đầu. Tester cho thấy M1 và M5 hỏng đúng ở dòng đó, trước khi vòng settle bắt đầu.
3. **`prepare` với `waitForNone: false`:**
   - Hàm chạy một lần rồi trả về, dù kết quả là "busy" hay "far". Như vậy giữ đúng nghĩa của `pushToasts` cũ (chỉ đẩy lại khi toast đã hết), chỉ thêm điều kiện thanh trùm đang ở chỗ.
   - Vòng `settledBossLayout` vẫn giữ 10 lần thử, `accept` (`toasts.length === screen.room`), mọi điều kiện yên và lỗi "never settled". Khi "far", lần đo đó bị loại vì `barShown` sai, và lần sau `goNearBoss`.
   - Kiểm chồng HUD vẫn đo trong một `evaluate` lúc đã yên. M3 vẫn hỏng.
4. **`climate === 0`:**
   - Đếm đúng tin `damage` nhắm vào mình có `cause` là heat hoặc cold.
   - `watchHurt` được gắn trước `givePal`, nhưng người chơi ở nhà (đồng cỏ) không chịu khí hậu, còn dịch chuyển tới trùm chỉ xảy ra sau khi `companions.size === 1`.
   - Vùng quanh trùm toàn núi lửa (xem góp ý), nên không phụ thuộc màn hình: ngang và desktop đứng cùng chỗ. Tester đo 50/50 trên 5 bản. M4 hỏng với số đo 3-4.
5. **`emberpup` → `frostfang`:**
   - Test chỉ cần một thú đi theo để có thanh chiêu (`.skill-bar` vẫn được kiểm) và `companions.size === 1`. Không chỗ nào khác của test dựa vào loài hay hệ của thú.
   - Không dùng mũ, nên chiều cao nhân vật (mép tên) không đổi.
6. **Quy ước:**
   - Không đổi `WILD_CLEAR_PX`, `lag < 1`, số lần thử 10/2 hay câu `expect*` nào. Không có `waitForTimeout` mới.
   - Chú thích bằng tiếng Anh. Chú thích sai "stands still" đã sửa.
   - Code sản phẩm, `.claude`, CLAUDE.md và `package-lock.json` không đổi; `git stash list` trống.
   - Tôi chạy lại: `npm run typecheck` sạch; `boss bar (phone upright|sideways, notch)` 2/2 qua (21,7 s).
7. **Đề xuất T100b:**
   - **Nên thành việc riêng, ưu tiên thấp đến vừa.** Lỗi có thật nhưng ngắn: chồng tên 10-15 px trong 5-7 s, chỉ sau khi hạ trùm, chỉ trên điện thoại dọc có tai thỏ. Nó cũng đang được `hud.md` (mục T31) cố ý chấp nhận, nên cần game-designer đổi luật trước.
   - Hướng (b) (đổi thứ tự tin/bản vá ở server) không bảo đảm được, đồng ý loại.
   - Ngoài hướng (a) (`ResizeObserver` rồi `shrink`, cái giá là toast chớp tắt), nên cân nhắc hướng (c): khi đang có thanh trùm trong cột, `toastRoom` tính theo cột cao hơn trong hai cách xếp (thanh trùm hoặc ô nhiệm vụ). Toast không bao giờ phải tụt xuống, và không chớp. Cái giá là bớt một chỗ toast lúc đứng gần trùm, trên màn thấp.
   - Nếu chọn (c), câu kiểm `toHaveCount(screen.room)` của test này phải đổi theo luật mới (bản tai thỏ còn 1). Đó là đổi luật, không phải nới test.
