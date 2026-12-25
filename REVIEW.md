PASS
# REVIEW: D2b, thế giới 3D chơi được bằng `?3d=1`, vòng 2
## Kết luận
Hai lỗi của vòng 1 đã sửa đúng và có test. Thay đổi hướng mặt không làm sai hướng đánh, ném hay lướt gửi lên server ở bản 2D. Không còn lỗi phải sửa. Kết luận dựa trên đọc code và unit test: tôi chưa chạy lại hai lỗi trên trình duyệt, và e2e do tester quyết định.

## Lỗi phải sửa
Không còn.

## Đã kiểm ở vòng 2
- **Thẻ "Mất hình"** (`world3d/pictureWatch.ts`, `ui/connection.ts`): trạng thái mạng và cờ mất hình giữ riêng, mỗi lần đổi đều tính lại thẻ từ cả hai.
  - Mạng nối lại khi hình còn mất: thẻ chuyển sang "Mất hình". Hình trở lại khi mạng còn đứt: thẻ mạng vẫn ở lại.
  - Chỉ đếm 5 giây khi trang đang hiện, đếm lại từ đầu khi quay về trang, không báo hai lần. `destroy()` gỡ hẹn giờ và listener.
- **Quả lơ lửng** (`scenery3d.ts`): quả hiện khi bụi được vẽ và đã chín, đặt ở cả `choose()` và `setRipe()`. Test đi gần rồi đi xa.
- **Hướng mặt** (`game/facing.ts`, `Game.ts`, `entities.ts`, `actors/motion.ts`):
  - Đánh: tin `Attack` không mang hướng. `me.heading` chỉ dùng cho vệt chém và đường đạn vẽ ở client.
  - Ném: tin `Throw` chỉ gửi `palId` và loại bóng, không phụ thuộc hướng mặt.
  - Lướt: đang giữ phím thì hướng gửi lên lấy từ input như trước. Đứng yên thì lấy `me.heading`, nay là hướng đi cuối cùng thay vì hướng bị kéo ngược về phía server, nên đúng hơn trước.
  - Người chơi khác và thú vẫn quay theo chuyển động như cũ.
- **Việc nhỏ:** không còn `smoothstep` cận ngược trong file D2b; hạ mức thì cây đá đổi vật liệu và bản đồ bóng cũ được giải phóng; phím camera nhường Ctrl/Meta; `effects.dispose()` đã được gọi; `hang` và `shareDetail` hết `splice`, thứ tự gần xa vẫn đúng.
- **Tự chạy:** `tsc -p packages/client` sạch; 215 test liên quan đạt (`game`, `ui`, `view`, `actors`, `pictureWatch`, `scenery3d`, `lights`).
- **Chưa kiểm:** chạy lại trên trình duyệt (lệnh bị từ chối quyền, tôi không thử cách khác), e2e, GPU và điện thoại thật, ảnh chụp mới.

## Góp ý không bắt buộc
- Đòn đánh khi đứng yên sau khi đi chưa có test riêng cho hướng vệt chém (coder đã ghi).
- Còn từ vòng 1, đã đưa vào việc theo sau:
  - chia nhỏ việc dựng đất trời lúc vào game;
  - thêm chỗ ghi `petgame:quality`;
  - ngưỡng 22 ms hạ nhầm máy khoá 30 khung/giây;
  - `docs/design/3d.md` §2.2, §4.1 lệch code.
- Cho D2c: `sky-low` mức vừa ở vòng 1 đã 292 nghìn tam giác, trần 300 nghìn.

## Nhận xét hình (từ vòng 1, `shots/d2b-4`, mức vừa)
- **Đẹp:** nước, bờ biển, đường mòn, lửa trại, dung nham, sa mạc; `sky-low` thuyết phục nhất.
- **Tán cây còn thô:** khối đa giác lớn, giống đá sơn xanh hơn là lá.
- **Chấm lưới khi cây che người** trông như lỗi màn hình; ở `swamp`, `swamp-night`, `desert` còn phủ lên đầu nhân vật.
- **`swamp`** chật, đường đi bị che; `swamp-night` quá tối ngoài vùng đèn.
- `volcano-night`: sườn núi trơn, chiếm một phần ba khung; rêu xanh trên đá núi lửa sai vùng (việc D2c).
