PASS
# REVIEW: T95 Dọn nhỏ sau T31, vòng 1

## Kết luận
Bản sửa đúng PLAN:
- `nameTop` đọc cỡ hiện tại của `#game` qua `Stage.liveHeight`/`liveZoom`, cùng nguồn và cùng công thức với PixiJS, nên lần đếm chỗ ngay trong sự kiện `resize` đã dùng cỡ mới;
- unit hàng chờ đầy, test server tách đôi và E3 đều có ý nghĩa. M1-M5 bị bắt, E3 hỏng trên code cũ;
- chỉ một lệch kế hoạch (bước 4 của E3), và lệch đó cần thiết.

Tôi đã chạy lại typecheck (sạch), 13 unit liên quan và E3: đều qua. Không còn lỗi phải sửa.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
- E3 dựa vào việc 2 thông báo vừa ở 390×915 với dư khoảng 6 px. Nếu sau này cỡ chữ, tóc/mũ hay ô nhiệm vụ đổi vài px, test sẽ hỏng ở câu "two fit at 390×915". Câu báo đó nói rõ nguyên nhân, không phải chập chờn ngầm. Khi đó chỉ cần nâng chiều cao bắt đầu như PLAN đã nói, giữ 844 ở điểm cuối.

## Đã kiểm (theo các điểm agent chính hỏi)
1. **`liveZoom`/`liveHeight` tính đúng như PixiJS.**
   - `ResizePlugin` (`pixi.js/lib/app/ResizePlugin.mjs`) với `resizeTo: parent` đọc đúng `clientWidth`/`clientHeight` của `#game` rồi gọi `renderer.resize(w, h)`. `app.screen` là CSS px; `resolution` (devicePixelRatio) chỉ đổi bộ đệm vẽ, không đổi `screen`.
   - `Stage.resize()` (gắn với `renderer.on("resize")`, `Game.ts:236`) đặt `height = screen.height` và `zoom = zoomFor(screen.width, screen.height)`. `liveHeight`/`liveZoom` dùng cùng hai số nguyên `clientHeight`/`clientWidth` và cùng `Stage.zoomFor`, không làm tròn khác.
   - `camera.zoom` không bị gán ở chỗ nào khác (đã grep). Vì vậy sau lần vẽ kế tiếp, vị trí tên tính được khớp đúng khung vẽ.
2. **`liveHeight` có thể lệch `stage.height` lâu dài không: không.**
   - Hai số chỉ khác nhau trong khoảng một khung, giữa sự kiện `resize` của cửa sổ và `requestAnimationFrame` của PixiJS, ở mọi cỡ màn (desktop, ngang, dọc).
   - Chỉ lệch lâu nếu `#game` đổi cỡ mà cửa sổ không phát `resize`, nhưng khi đó chính PixiJS cũng không đổi cỡ, và không có gì trong client làm vậy.
   - Ở màn ngang và desktop, `toastRoom` không gọi `fit`, nên hai hàm này không chạy.
   - Hai hàm chỉ được gọi từ `toastFit`, nên không chạy mỗi khung (`restingNameTop` chỉ có một chỗ gọi). Lúc đó bố cục vừa bị ép bởi `getBoundingClientRect` trong cùng lượt.
3. **Lệch kế hoạch ở bước 4 của E3: cần thiết và vẫn đúng ý.**
   - `.hud-left` chứa cả toast. Với bản sửa, toast thừa đã về hàng chờ ngay trong sự kiện `resize`, trước câu `column()`, nên đo cả cột thì test luôn hỏng.
   - Đo bề rộng cột và chiều cao tới đáy ô nhiệm vụ là đúng phần có thể bật cờ T100c mà không do toast gây ra.
   - Bằng chứng tách được đường `resize`: M2 (bỏ listener `resize`) làm E3 hỏng, trong khi test xoay máy T31 vẫn qua vì cờ T100c che ở đó. Dưới M1/M3 cột không đổi cỡ, không có lần đo nào khác (hàng chờ rỗng), nên E3 kẹt ở 2. Đúng ca E3 cần phân biệt.
4. **Test server tách đôi: không đổi câu kiểm nào.**
   - Thân `defeat`, `bossItems`, `sums` và hai `expect(...).toBe(...)` giữ nguyên từng ký tự. Chỉ phần ngoài đổi: helper lên cấp `describe` kèm JSDoc, hai `it` có tên riêng.
   - `afterEach` chung (`GameRoom.test.ts:135`) gọi `colyseus.cleanup()`, nên bỏ lời gọi tay là đúng.
   - M5 cho thấy hai `it` độc lập.
5. **Unit mới khớp `hud.md`.**
   - `maxWaiting` = 4. `shrink` đưa A về với `at = now`, hàng chờ thành 5 cái, và luật tràn bỏ cái yếu nhất (cùng mức thì `at` nhỏ nhất), tức C. Kết quả là chờ `[D, E, F, A]`, A có `at` 100, đúng đoạn "Ca hiếm, hàng chờ đã đầy 4 cái".
   - M4 (`gone.shownAt`) làm A thành cái cũ nhất nên A bị bỏ: unit hỏng.
6. **Tài liệu và quy ước.**
   - `hud.md` (đọc cỡ khung game ngay lúc tính; "ngay trong sự kiện đổi cỡ, với cỡ mới (T95)"; câu "mờ tại chỗ" đã dời) và `architecture.md` khớp code: vế "ghim `top`/`width`" giờ đứng trước mệnh đề T100c, có câu T95, mục `stage.ts` có `liveHeight`/`liveZoom`.
   - JSDoc và chú thích bằng tiếng Anh. Không đổi `toastRoom`, `ToastQueue`, CSS, server, schema hay message.
   - Chỉ 8 file như báo cáo đổi; `git stash list` trống.
