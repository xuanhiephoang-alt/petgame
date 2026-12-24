PASS
# REVIEW: D3a (công cụ model, chất liệu, rig, 3 thú mẫu), vòng 3
## Kết luận
Không còn lỗi phải sửa. Phần đổi sau lượt rà trước (`gait.ts`, `rig.ts`, `index.ts`, `quad.ts`, `biped.ts`, `rig.test.ts`) đúng, gọn, có test thật; không test nào bị nới. Tester vòng 3 PASS.

## Đã tự kiểm chứng
**Vòng 3 (phần đổi)**
- `tsc` client sạch; 53/53 test trong `world3d/pals` qua.
- `Foot.join`: khung đi quá 1/4 sải thì chân đặt lại theo nhịp, nên không còn cộng dồn quãng đi vào chân. Đo riêng: chân xa chỗ đứng tối đa 0,21 chiều cao ở 7 khung/giây (trước là 0,70).
- Ở 60 và 144 khung/giây không trượt. Ở 20 khung/giây chỉ voltmouse đi rồi dừng có một lần dời 0,108 đơn vị, do đặt lại chân; khớp số đo của tester, chấp nhận được.
- Lùi: `travel` âm, `cycle` dương, `reach` đổi dấu: nhất quán. Không có phép chia cho 0 (`stride` luôn dương; các nhánh chia cho `cycle` chỉ chạy khi `cycle` > 0).
- Gồng dậm bị quên đúng lúc; đòn ngay sau gồng vẫn là cú dậm. `index.json` hỏng không còn làm `loadPalModels` reject.

**Vòng 1 (phần không đổi)**
- Dựng lại 3 GLB và `index.json` từ bản sao mã nguồn: trùng SHA-256.
- Shader chạy ở Standard và Lambert trên SwiftShader, 180 ảnh không có điểm đen kiểu NaN. Chưa thử trên GPU điện thoại.
- 4 lệnh vẽ mỗi con, tính cả bóng. Geometry dùng chung, `dispose` đúng.
- `models.html`, `models.ts` không vào bản build hay service worker.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
1. D2: `PalMotion.speed` phải hữu hạn. NaN hoặc vô cực (ví dụ quãng đường chia cho dt = 0) sẽ kẹt lại vĩnh viễn trong `s.walk`, `s.phase`. Thú bị đẩy lùi thì đưa tốc độ âm hoặc 0.
2. `rig.test.ts`, "forgets a wind-up": đã chờ 0,3 + 0,3 giây nên mốc 0,5 giây che mất nhánh `dizzy`, `asleep`. Rút thời gian chờ để canh riêng nhánh đó.
3. `rig.ts`, shader lửa: `normalize(vGlowNormal - glowUp * ...)` chia cho 0 khi pháp tuyến thẳng đứng. Chưa tái hiện được; nên chặn trước khi bật bloom.
4. `setOpacity` không làm mờ bóng đổ: D2 nên tắt bóng khi alpha thấp, và tắt bóng của thú ở xa để tiết kiệm lệnh vẽ.
5. Dung lượng: 14 con khoảng 1,53 MB, trong trần 1,6 MB đã duyệt. `models.test.ts` nếu còn ghi 1,4 MB thì đổi theo.
6. `models.ts`: `SkeletonHelper` không `dispose()` (chỉ trang phát triển).

## Nhận xét hình (GLB không đổi từ vòng 1)
- **Chung:** một phong cách, mắt có hồn, đọc được ở cỡ trong game, nhận ra ngay so với bản 2D.
- **voltmouse:** đẹp nhất. Từ sau, gốc tai có vết lõm hơi gãy. Sao choáng vàng chìm vào tai vàng.
- **bubbloon:** sạch, dễ thương. Lớp `glass` lộ một viền vàng lục mảnh. Đốm sáng nhỏ gần chạm mắt. Nhìn bên, đuôi như treo trên cuống.
- **emberpup:** yếu nhất. Lõi vàng ở chỏm lửa trán giống lòng đỏ trứng hơn ngọn lửa; tai dày như xúc xích; lông cổ phía sau như khăn quàng. Ở lod1 chóp tai bị cắt phẳng. Nên sửa lõi lửa trước khi làm xong `scorchtail`.
- **Nháy trúng đòn** trắng gần hết hình; thử giảm 0,65 xuống khoảng 0,5.
- **Bản quyền:** không thấy con nào sao chép thú có bản quyền. voltmouse gần vùng nhạy cảm nhất; giữ tai tròn lòng hồng, chỏm lông trắng, đuôi quả cầu.
