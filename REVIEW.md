PASS
# REVIEW: D3b (10 loài còn lại, trùm, chỉnh 3 con mẫu, dáng cử động mới), vòng 3
## Kết luận
Không còn lỗi phải sửa. Phần đổi từ vòng 2 đúng, gọn, có test; tester vòng 3 PASS.

## Lỗi phải sửa
Không có.

## Phần đổi ở vòng 3
- **ripplefin:** hết rách sườn khi giơ vây (`stomp`, `cheer`, `hurt`, `ko`, `jump`), bụng liền, miệng mở đúng dưới môi. Lỗi này đã có ở vòng 2 mà tôi bỏ sót vì không mở ảnh ripplefin; tester bắt được.
- **mothlume:** model không đổi; `flyer.ts` thôi nghiêng người khi gục giữa lúc bay, nên đốm râu không chìm xuống đất.
- **`eye.ts`, `glass.ts`:** `smoothstep` viết lại đúng thứ tự cận, tương đương bản cũ theo công thức. Test quét chỉ bắt được cận viết bằng số.
- **Test độ giãn da:** kiểm đủ 14 con, hai LOD, 14 trong 16 cử động (bỏ `vanish`, `pop` vì đổi cỡ cả thân), ngưỡng 0,2 chiều cao. Tester đã xác nhận model cũ làm test hỏng. Không test nào bị nới.

## Đã tự kiểm chứng (vòng 2)
- **Lặp lại:** dựng lại 14 GLB và `index.json` từ mã nguồn hiện tại, giống từng byte. Tổng GLB 1,589 MB, dưới trần 1,6 MB.
- **Test:** 277/277 qua ở `world3d/pals`, `world3d/look`, `tools/models`, `modelSheetLib`; `tsc` client và `tools/models` sạch. Chưa chạy cả bộ, e2e hay GPU thật.
- **coralcrab:** vệt bóng tròn, sạch. Đầu chân nay gán đúng xương dưới, nên hết lún khi đi rồi trúng đòn.
- **Cắt ngang cử động:** `vanish` nay cũng được nâng khỏi đất; test mới chạy đủ 14 con. `dt`, `actionT`, `windupAge` hỏng thành 0.
- **Mắt:** `rest` và `glow` mặc định bằng 0, công thức trở về như cũ, nên mắt con khác không đổi.
- **Cấp phát:** đã bỏ hàm tạm và ghép chuỗi ở `lizard`, `frog`, `spring`. Tay ếch đã được canh trượt.
- **Số đo:** đã khai việc nới độ dò IoU kèm số theo mức cũ, và sửa lý do ΔE của bụng.

## Bản quyền (so theo trí nhớ, không tra cứu)
- **voltmouse:** đạt. Không còn vằn ngang và má hồng; hai sọc dọc, lông má kem, tai tròn và quả cầu xanh tạo nét riêng.
- **boss:** đạt. Mắt hổ phách, mày đá, vương miện quặng, không còn gần Rhyhorn mắt đỏ.
- Các con khác giữ nhận định vòng 1: không con nào là bản sao.

## Nhận xét hình
- **boss:** tiến bộ lớn nhất, dữ và oai đúng vai trùm. Nhìn từ trên, mày hơi giống mảng sơn sẫm.
- **voltmouse:** gọn và đẹp hơn, lưng hết rối.
- **mothlume:** thân ra lông, cổ sau dày; hết cảm giác váy rách.
- **frostfang:** lông gáy thành lớp, hết vón cục. Đuôi vẫn còn cạnh gãy khi nhìn bên.
- **coralcrab:** sạch. Khi cắn, chân sau kéo khá dài, chấp nhận được vì rất ngắn.

## Góp ý không bắt buộc
- Lod1 của bogbloom còn vỡ mặt phẳng; đã thử một cách mà không khá hơn, để lại sau.
- Mảng kem của scorchtail bị cắt vuông dưới gốc đuôi, chỉ rõ ở góc thấp.
- Công thức `hop`, `tucked` còn lặp ở `quad`, `lizard`, `crab`, `frog`: nên đưa vào `common.ts`.
- 3D §7.4 còn ghi trùm có vương miện vàng bo tròn và voltmouse có hai sọc theo bản vẽ cũ: cập nhật cho khớp.
- **Báo D2:** chạy lại `npm run models:nature` bằng thư viện mới, rồi soi các bụi có hoa trắng. Bản dựng thử vòng 1 có một bông bị kéo thành gai.
