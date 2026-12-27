# QUESTIONS

Câu hỏi đội agent cần người dùng trả lời. Chỉ ghi khi: yêu cầu mâu thuẫn, cần quyết định thiết kế lớn không thể đảo ngược, hoặc sau 3 vòng sửa vẫn lỗi (xem `CLAUDE.md`). Nhiệm vụ liên quan được đánh dấu `⛔` trong `TASKS.md`; đội vẫn làm tiếp các việc khác.

Trả lời: ghi ngay dưới câu hỏi (dòng `Trả lời:`), rồi đổi `⛔` trong `TASKS.md` lại thành `[ ]`.

Mẫu:

```
## Q<số> (<ngày>) · <mã nhiệm vụ>: <câu hỏi ngắn>
- Bối cảnh: ...
- Phương án: A) ... B) ...
- Đề xuất: ... vì ...
- Trả lời:
```

## Q1 (2026-11-14) · T63: cho thêm vòng sửa thứ 4 để vá luật xếp nhãn tên?
- Bối cảnh: T63 bắt đầu là việc dọn test thanh máu trùm. Khi tìm gốc test chập chờn, đội phát hiện lỗi thật trong game: nhãn thú đi theo hoặc thú đang ngắm đứng ngang bên cạnh đẩy tên mình lên 9-21 px, nên thông báo che tên. Vòng 2 sửa bằng luật "tên mình luôn xếp trước" (hai dòng trong `comesFirst`, `packages/client/src/game/labelLayout.ts`). Tester vòng 3 PASS (57/57 e2e, test thanh máu trùm có tai thỏ 60/60), nhưng reviewer vòng 3 FAIL: với luật mới, khi một nhãn ghim có thanh máu (thú đang ngắm, thú đầu đàn) lấy chỗ ngay trên tên mình, thú đi theo chưa bị thương (không có thanh máu để thu gọn) bị ép đè lên tên mình lâu dài. Quét lưới: 98/6114 vị trí với thú đang ngắm, 278/6114 với thú đầu đàn (bản trước T63: 0). Đã hết 3 vòng nên dừng theo `CLAUDE.md`.
- Phần dở dang: **đã mất** (2026-12-09, container bị thay nên `git stash` không còn). Nếu chọn A hoặc B, làm lại theo `PLAN.md` của T63 trong lịch sử git (có phần "Vòng 2") và cách sửa dưới đây; tốn thêm khoảng một vòng coder.
- Phương án:
  - A) Cho thêm một vòng: thêm một dòng vào `comesFirst` ngay sau dòng so nhãn ghim với nhãn thường: `if (pinnedA && (a.barHeight > 0) !== (b.barHeight > 0)) return a.barHeight === 0;` (nhãn ghim không có thanh máu xếp trước nhãn ghim có thanh máu). Reviewer đã thử trên bản chép: cả hai lần quét về 0/6114, 15 unit test vẫn qua. Kèm unit test cho cảnh tái hiện, siết test 13, sửa JSDoc và một câu trong `docs/design/pals.md`. Rồi tester và reviewer chạy lại.
  - B) Bỏ phần sửa sản phẩm, chỉ giữ phần dọn test (trùm đi lang thang, thú hoang gần chỗ đo, khôi phục test `toasts (...)`). Khi đó test thanh máu trùm có tai thỏ vẫn hỏng khoảng 1/40 vì lỗi tên bị đẩy lên, để cho T73.
  - C) Bỏ cả T63, giữ nguyên như hiện tại.
- Đề xuất: **A**, vì lỗi người chơi thấy được đã tìm ra gốc, cách sửa đã có và đã thử trên bản chép; phần test đã PASS và sửa đúng gốc hai lỗi chập chờn. B để lại lỗi thật và test chập chờn; C bỏ phí cả hai.
- Trả lời:

## Q2 (2026-12-26) · D4a: cho thêm vòng sửa thứ 4 để vá giày của áo giáp và quần yếm khi nhìn từ xa?
- Bối cảnh: model người chơi đã qua 3 vòng sửa. Reviewer PASS phần đổi ở vòng 3; tester vòng 4 vẫn FAIL vì một lỗi nhỏ có từ vòng 1, trước đó đo sót: ở bản model mức xa (lod1), giày rời khỏi ống chân lúc đi, chạy, đánh. Áo giáp hở tới 0,097, quần yếm 0,053 (trần 0,03), khoảng 3-5 px ở cỡ gần như trong game. Áo da và áo phao từng bị cùng lỗi, đã sửa xong. Mọi mục khác của D4a đạt; D4b (đồ vật) đạt hết. Ảnh: `shots/models/d4-giay-giap-yem.png`.
- Phần dở dang: để nguyên trong cây làm việc, chưa commit. 2 test `it.fails` trong `world3d/people/gaps.test.ts` ghi lỗi này.
- Phương án:
  - A) Cho thêm một vòng: dùng đúng cách đã sửa ở áo da và áo phao (ống giày kéo lên trong ống quần, `farShoes` với `inside` lớn hơn, ở `outfits/knight.ts:55` và `outfits/overalls.ts:59`), rồi kiểm lại hai đồ này.
  - B) Chấp nhận lỗi, commit D4a như hiện tại, ghi thành việc nhỏ làm sau.
- Đề xuất: **A**, vì gốc lỗi đã rõ, cách sửa đã chạy tốt ở hai đồ khác và chỉ đụng hai file; đồng cỏ lộ giữa chân và giày là lỗi người chơi thấy được.
- Trả lời: **A**, sửa thêm một vòng (2026-12-27).

## Q3 (2026-12-27) · D2c: cho thêm một vòng để giảm tam giác ở rừng rậm?
- Bối cảnh: thế giới 3D (cây cỏ, nét riêng từng vùng, đèn đêm) đã qua 3 vòng. Reviewer PASS; tester vòng 3 đạt mọi mục (1338 test, 111 e2e, 14 cảnh ảnh) trừ ngân sách ở một khu rừng rậm quanh (2520-2780, 2210-2580): mức `medium`, có 8 thú, camera thường 303 nghìn và camera thấp 307-343 nghìn tam giác, trần tự đặt là 300 nghìn. Không gọi thú thì 46 chỗ quét trên bản đồ không chỗ nào vượt. Bản ghép với D4 nhẹ hơn khoảng 25-35 nghìn, chưa đo ở khu này.
- Phương án: A) thêm một vòng, giảm cây hoặc số thú vẽ chi tiết ở rừng rậm, đo trên bản ghép. B) Chấp nhận, commit và ghi thành việc sau.
- Đề xuất: **A**, vì chỗ vượt nhỏ, cách giảm đã rõ và khu này gần nơi người chơi mới xuất hiện.
- Trả lời: **A**, sửa thêm một vòng (2026-12-27).
