PASS
# REVIEW: T99 Dọn nhỏ sau T98, vòng 1

## Kết luận
Đúng PLAN.md (`f0a4d0c`). `HoldQueue` để hẹn giờ quyết định lúc hết giữ và xả hàng đợi trong cùng một lời gọi đồng bộ, nên bất biến "không giữ ⇒ hàng đợi rỗng" luôn đúng. Lỗi kẹt hàng đợi của T98 đã hết, và U3, U10 bắt được nếu ai đó quay lại cách so đồng hồ. Test thả thú giữ mọi câu kiểm cũ và có thêm câu kiểm phía gửi, kèm đối chứng dương. Không sửa gì dưới `packages/`. Không có gì trong T99 làm suite e2e chậm đi.

## Lỗi phải sửa
Không có.

## Đã kiểm
1. **Ngữ nghĩa `HoldQueue`** (`tests/e2e/holdQueue.ts`)
   - **Chỉ hẹn giờ kết thúc một lần giữ.** `hold` tăng `active` rồi hẹn `end`; `end` giảm `active`, và khi về 0 thì xả `splice(0)` ngay trong lời gọi đó. Không có chỗ nào so `Date.now()`. Vì JS chạy một luồng, không có khe nào giữa "hết giữ" và "hàng đợi rỗng".
   - **Giữ chồng nhau.** Bộ đếm làm hạn muộn hơn thắng, và một lần giữ không bao giờ bị rút ngắn (U4, U5; M2 hỏng cả hai).
   - **Thứ tự.**
     - Khung được xả theo đúng thứ tự tới.
     - Khung tới khi đã hết giữ đi thẳng, nên luôn đi sau những khung vừa xả.
     - Nếu `hold` được gọi lại ngay trong lúc đang xả, các khung đã `splice` vẫn đi hết trước, khung mới thì vào hàng đợi, nên thứ tự vẫn đúng. Trong `helpers.ts`, `hold` chỉ được gọi từ `server.onMessage`, còn `end` chạy từ hẹn giờ, tức hai macrotask khác nhau, nên hai việc này không xen nhau được.
   - **`drop` và đóng băng.** Mã khớp đúng PLAN; mô tả trong yêu cầu rà soát ("drop chỉ áp dụng khi socket đang bị đóng băng") hơi khác:
     - `drop()` được gọi khi **đóng**, ở cả hai `onClose`.
     - Với socket **đóng băng**, hàm `deliver` bỏ qua lúc xả. Khung tới sau khi đóng băng bị chặn ngay ở đầu `server.onMessage`, nên không bao giờ vào hàng đợi.
     - `drop` không đụng `active`: các hẹn giờ còn lại vẫn chạy và chỉ xả một hàng đợi rỗng (U6).
   - **Còn đường kẹt nào không?**
     - Hẹn giờ chạy sớm: không, vì không còn so đồng hồ (U3, U10).
     - Đóng giữa chừng: hàng đợi bị xoá, và `deliver` ném lỗi thì được bắt cho từng khung (U7).
     - Hẹn giờ chạy sau khi test đã đóng context: `ws.send` ném lỗi và được bắt.
     - `active` không thể âm, vì mỗi `hold` hẹn đúng một `end`.

     Không còn đường kẹt nào.
2. **`checkHold`** ném lỗi khi `after` là 14 hoặc 15, và khi `ms` là `NaN`, âm hoặc vô cực. Nó được gọi trong `holdState` trước khi gán yêu cầu (U9; M6 hỏng U9).
3. **Tách Playwright và Vitest.**
   - Playwright chỉ nhận `testMatch: "**/*.spec.ts"`; `--list` cho 78 test trong 8 file.
   - Vitest nhận `tests/e2e/*.test.ts`, hiện chỉ có `holdQueue.test.ts`. Tôi chạy lại: 10/10.
   - Không file nào chạy hai lần hay bị bỏ sót: Vitest không nhận `*.spec.ts`; Playwright không nhận `*.test.ts`. M7 cho thấy bỏ `testMatch` thì `--list` báo lỗi.
   - `holdQueue.ts` không import gì.
4. **Test thả thú.**
   - Mọi câu kiểm cũ còn nguyên.
   - `recordSends` được cài trước lần bấm đôi. Có ba câu `not.toContain("release")` (sau bấm đôi, sau Giữ lại/vùng tối/Escape, sau Q/C), và một câu "đúng một `release`" sau khi xác nhận bằng bàn phím. Câu này là đối chứng dương: M11 cho thấy bản ghi thật sự thấy `release`.
   - Bản ghi được cập nhật đồng bộ lúc trang gửi, nên đọc ngay được mà không phụ thuộc bản vá.
   - Đoạn ghi tin viết tay đã bỏ. Hai câu kiểm `throw` vẫn đúng nghĩa: từ lúc cài bản ghi tới phím E, không có `throw` nào được gửi.
   - Không thêm `waitForTimeout` nào.
5. **U10 tất định.**
   - `mulberry32(7)` có seed cố định và chạy trên đồng hồ giả. Bộ sinh số dùng chung cho cả `schedule` lẫn vòng lặp, nhưng thứ tự gọi cố định, nên lần chạy nào cũng ra cùng một dãy.
   - Đồng hồ giả làm `Date.now()` khớp với lúc hẹn giờ chạy sớm 1 ms, nên dưới M1 (so `Date.now()` cũ) U10 hỏng, còn bản thật qua. Như vậy U10 đúng là canh khe 1 ms.
6. **JSDoc và tài liệu.**
   - JSDoc của `SwitchUse` và `openWithSwitch` nói đúng về `used` (`hung`, `flapped`, `held`), về `after` (mã khung state thì ném lỗi), về giữ chồng nhau và về `HoldQueue`.
   - `architecture.md`: dòng `npm test` có `tests/e2e/*.test.ts` và `testMatch`; dòng "Helper" có `stateBackAfterReconnect` (helper cục bộ) và `FRAME` (khai báo trong `holdQueue.ts`, `helpers.ts` export lại); dòng "Cắt mạng" nói về ném lỗi, kéo dài và hẹn giờ quyết định. Tất cả khớp mã. Có một câu chưa chính xác, xem góp ý 2.
7. **Ràng buộc.**
   - `packages/`, `CLAUDE.md`, `.claude/`, `package.json`, `package-lock.json` không đổi; stash rỗng.
   - Không nới câu kiểm nào. Đột biến sản phẩm M9, M10 đã hoàn tác.
   - Tên file, JSDoc tiếng Anh, `import` có đuôi `.ts`: đúng quy ước.
8. **Thời gian e2e: T99 không làm chậm.** 584-589 s, so với 511-531 s ở T98.
   - Thứ T99 thêm vào đường chạy e2e:
     - `testMatch`: không đổi tập test;
     - `HoldQueue` thay hàng đợi cũ: chỉ test dùng `openWithSwitch` đi qua nó, và mỗi khung chỉ thêm một phép so;
     - 4 lời gọi `sent()` (mỗi lần một `evaluate`, vài ms) trong một test.

     Tổng cộng không đủ giải thích khoảng 55 s, và các phần này không chờ gì.
   - Phần chậm tăng khắp suite: tổng `duration` các test tăng từ khoảng 663-690 s lên 773 s, trải ra 78 test. Lượt chạy cây HEAD (không có T99) trên cùng VM đã chạy hơn 10 phút mà chưa xong. Cả hai điều này hợp với nhận định của tester là do máy (kernel `fc-v1422`, khác `fc-v1401` trước đây).
   - Đánh giá: không phải hồi quy của T99. Xem góp ý 3 để có bằng chứng chắc hơn.

## Góp ý không bắt buộc
1. **`tests/e2e/holdQueue.test.ts`.**
   - Thiếu một dòng trống giữa U8 và U10 (`});` rồi `it(` liền nhau).
   - Tên U10 nói "before the clock says the time is up". Dưới đồng hồ giả, "sớm" là so với hạn mà một bản so `Date.now()` sẽ tính, như M1. Nên thêm một dòng chú thích nói U10 canh việc quay lại cách so đồng hồ, để người đọc khỏi tưởng nó thử hẹn giờ thật.
2. **Câu "một khung khớp mới trong lúc đang giữ kéo dài tới hạn muộn hơn"** (`architecture.md`, dòng "Cắt mạng") có thể làm người đọc hiểu rằng khung khớp tự kéo dài lần giữ. Thực tế yêu cầu chỉ dùng một lần, nên chỉ kéo dài khi test gọi `holdState` lần nữa. JSDoc đã nói đúng ("The request is used once…"); tài liệu nên nói theo, ví dụ "gọi `holdState` lần nữa và khớp trong lúc đang giữ thì kéo dài".
3. **Bằng chứng về thời gian.** Lần đo e2e sau nên lưu JSON (`PLAYWRIGHT_JSON_OUTPUT_FILE`) như T16, T16b, rồi so từng test với `b-after.json` của T16b. Nếu mọi test chậm đều khoảng 10 %, đó là do máy; nếu chỉ vài test (ví dụ `party: let a pal go`) chậm thì cần xem lại. Không cần làm lại cho T99.
4. **`checkHold` cho phép `after === ""`**, mà chuỗi rỗng sẽ khớp với khung đầu tiên không phải state (`includes("")` luôn đúng). Có thể ném lỗi luôn cho trường hợp này. Hiện chưa test nào gọi như vậy.
