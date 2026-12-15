PASS
# REVIEW: T100c Dọn nhỏ sau T100b, vòng 1

## Kết luận
Bản sửa đúng PLAN:
- callback `ResizeObserver` chỉ đặt cờ `columnResized`, và `tickToasts` đếm lại ở khung sau, nên không còn đổi DOM trong lượt giao thông báo và không còn lỗi "ResizeObserver loop" trên `window`;
- listener `resize` của cửa sổ vẫn đếm lại ngay;
- chú thích, `architecture.md` và `hud.md` theo luật mới;
- hai test e2e chặt hơn.

M1-M4 đều bị bắt. Tôi đã chạy lại typecheck (sạch) và E1, E2 cùng test sảnh: 3/3 qua. Không còn lỗi phải sửa.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
- `architecture.md`: mệnh đề T100c được chèn vào giữa "`hud.ts` đếm lại chỗ … (T100b)" và "… và ghim `top`/`width` cho thông báo đang mờ". Vế "ghim" giờ đọc như thuộc về câu T100c. Đổi chỗ (để vế "ghim" lên trước mệnh đề T100c) thì dễ đọc hơn.
- Cờ đặt ở lần `observe` đầu, và mỗi lần `renderToasts` làm cột đổi cỡ, đều cho thêm một lần đếm lại ở khung sau mà không đổi gì. Đúng như PLAN đã nói và rẻ: chỉ đọc bố cục trên màn dọc ≥ 790 px. Chỉ ghi lại để biết.

## Đã kiểm (theo các điểm agent chính hỏi)
1. **Tab ẩn và ticker dừng.** `tickToasts` chỉ chạy trong `Game.frame` (ticker PixiJS, một `requestAnimationFrame`).
   - Tab ẩn thì `requestAnimationFrame` dừng, và cờ được **giữ lại** chứ không bị bỏ. Khung đầu tiên khi tab hiện lại đếm lại theo bố cục lúc đó. Trong lúc ẩn, thông báo cũng không hết giờ hay hiện thêm (cùng do `tickToasts`, như trước), nên không có số chỗ sai nào được dùng.
   - `showToast` trong lúc cờ đang chờ vẫn tự `measureSlots` theo bố cục hiện tại trước khi `push`, nên không đọc phải số chỗ cũ.
   - Khi `lost`, `halting` dừng ticker sau một khung và cờ không bao giờ được đọc. Không sao: `lost` là trạng thái cuối (trang chỉ còn màn che và nút Về sảnh), và thông báo vốn đã đứng yên từ trước T100c.
   - `reconnecting` vẫn vẽ, nên cờ vẫn được xử lý.
2. **`return` sớm không bỏ sót việc gì.** `layoutChanged(now)` gồm `measureSlots` (thay cho lần đo mỗi 250 ms), `shrink`, rồi `update(now)`. `update` (`toastQueue.ts:169`) làm cả hai việc của khung: bỏ toast hết hạn, bỏ toast chờ quá lâu, và hiện toast chờ. Sau đó `renderToasts` làm cả phần mờ (`.out`). `now` là cùng `performance.now()` đầu khung (`Game.ts:290`).
3. **Thứ tự trong khung đúng như PLAN.**
   - `tickToasts` (`Game.ts:418`) chạy trong callback `requestAnimationFrame`, trước bước bố cục.
   - Các thay đổi cột trong cùng khung (`hudBridge.updateHud`, đổi ô nhiệm vụ, ở `Game.ts:425`) và `renderToasts` được bố cục tính, rồi `ResizeObserver` giao ở lượt đầu và chỉ đặt cờ. Không có DOM nào đổi trong callback, nên không có "loop".
   - Khung sau đọc cờ và đếm lại. Lần đổi cỡ do chính `renderToasts` gây ra chỉ đặt cờ lần nữa, và lần đếm đó không đổi gì: số chỗ không phụ thuộc số thông báo (T100b, điểm 2). Hai khung là xong.
4. **Test.**
   - `watchResizeLoops` nghe `error` trên `window`, regex khớp cả hai câu báo của Chromium. M1 làm E2 hỏng, khớp probe T100b của tôi (lỗi chỉ xuất hiện trên đường E2).
   - Câu cuối E2 (`.toast:not(.out)` có chữ, `toHaveCount(1)`) bắt được M3, còn câu cũ để lọt. Đúng chỗ hở tôi đã nêu.
   - Test sảnh: chờ `#join-btn:enabled`, đếm `framenavigated` của khung chính. Tester dời lần chờ 500 ms sang phía Node, là sửa đúng: M4 nay hỏng ở đúng câu kiểm có thông điệp, không còn "Execution context was destroyed". Không nới gì.
   - Không tạo object mỗi khung: nhánh mới chỉ đọc và ghi một boolean, callback được tạo một lần.
5. **Tài liệu và quy ước.**
   - JSDoc của `columnResized`, `measureSlots`, `tickToasts`, lớp `ToastQueue` và `shrink` khớp code. `hud.md:236` khớp ("tính lại ở khung hình kế tiếp (T100c)").
   - Chú thích bằng tiếng Anh. Dòng dài tương tự phần còn lại của `hud.ts`/`toastQueue.ts`.
   - Không đổi CSS, logic `ToastQueue`, server, schema hay message. Chỉ 6 file như báo cáo đổi; `git stash list` trống.
