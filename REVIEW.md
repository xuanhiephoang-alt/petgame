PASS
# REVIEW: D2a Tách phần vẽ thành `WorldView`, vòng 1

## Kết luận
Tách đúng PLAN.md và 3D §5. Đọc từng chỗ sửa so với bản cũ, tôi không thấy thay đổi nào người chơi nhận ra. Giao diện đủ để D2b làm tiếp mà không phải sửa lớn. Không có lỗi phải sửa. E2E và build chờ kết quả vòng này của tester.

## Lỗi phải sửa
(không có)

## Góp ý không bắt buộc
- **Nên làm trước hoặc trong D2b: `leaveTrail()` có thể bị gọi trên nhân vật đã `destroy()`** (`game/Game.ts:299-304`, `game/stateSync.ts:265`).
  - Bản cũ bỏ vệt lướt khi `actor.root.parent` mất; bản mới chỉ xét thời gian. Ví dụ: thú đang lao thì bị xoá, tới hết `travelMs + 120` ms vẫn bị gọi.
  - Bản 2D không sao vì `ghost()` tự kiểm `root.parent`. Bản 3D sẽ đụng geometry đã `dispose` nếu người viết không biết.
  - Cách sửa: thêm `this.game.trails.delete(entity.actor)` vào `removeActor`.
- **`view/types.ts:61` `fade`:** nên ghi rõ phạm vi. 3D §5.2 nói mờ cả thân, bóng và vòng, còn thú 2D chỉ mờ thân. Chọn một nghĩa cho bản 3D rồi ghi vào chú thích.
- **`view/types.ts:17` `FrameLoop`:** nên ghi rằng `stop()` gọi trong lúc đang chạy một khung thì khung đó vẫn được vẽ. `halting` dựa vào điều này (3D §5.3).
- **`docs/architecture.md` đã cũ:** còn mô tả `liveHeight`/`liveZoom`, `lights()`, `ghost`, chưa có `view/` và `view2d.ts`. Coder đã báo; agent chính nên cập nhật cùng commit D2a.

## Đã kiểm
1. **Độ cao.** Mọi `y - lift` ở file luật đã thành tham số `lift` cùng giá trị: va chạm 0,5 chiều cao, lá 30, đồ rơi 0 và 6, sét 0,5, đèn 20/4/30/16, nhãn. Tìm lại trong file luật chỉ còn `CAMERA_LEAD_PX`, và 3D §3.1 cố ý giữ.
2. **Hướng.** `heading` khớp bảng `ahead` cũ ở cả bốn hướng; góc vung và góc mũi tên bản đồ nhỏ ra đúng số cũ.
3. **Thứ tự vẽ.** Lớp, `zIndex` và thứ tự thêm vào lớp như cũ. Vương miện nay thêm trước vòng của trùm, nhưng hai thứ ở hai container khác nhau. Thời tiết và ánh sáng chạy trước ba lời gọi HUD thay vì sau, không phụ thuộc nhau.
4. **Ẩn, mờ, rời đi.** Thú trong bóng, thú rời đi (bóng dưới đất ở lại), thú mới bắt chờ trong bóng và người mất kết nối đều giữ hành vi cũ.
5. **Dọn dẹp.** Trại, rương, nhân vật huỷ đủ và rời khỏi `Set`. `view.destroy()` làm đúng việc của `abandon()` cũ, an toàn khi `init` dở dang. `WorldView` chỉ tạo một lần mỗi trang; vào game hỏng thì chỉ còn nút Tải lại, nên không dùng lại bản đã huỷ.
6. **Cấp phát.** Không tăng; đèn của luật và `FrameContext` nay dùng lại object.
7. **Import động.** Chunk hỏng đi qua `failToStart`, sảnh không báo lỗi thừa. `setArtScale` chạy muộn hơn nhưng vẫn trước mọi hình phụ thuộc nó (búp bê ở sảnh không dùng). `?3d=1` còn nguyên khi địa chỉ được ghi lại.
8. **Giao diện cho 3D.** Có `yaw`, `dt` cho camera, `lift` riêng, `toScreen` trả false, `heading` liên tục, `FrameLoop`. Phần thiếu là `keys` của `init`, hoãn sang D2b có lý do và chỉ là thêm tham số.
9. **Lệch kế hoạch.** `restingNameTop` ở lại `labelLayout.ts`: chấp nhận, tránh nạp PixiJS trong test Node.
10. **Tên cho e2e và shots.** Các tên mà spec và script chụp đang đọc vẫn còn; không spec hay script chụp nào bị sửa.
11. **Đã chạy.** `tsc -p packages/client` sạch; test trong `view/` và `game/` 49/49 qua. Test canh bắt cả import kiểu lẫn import động.
