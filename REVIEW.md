PASS
# REVIEW: T90 (Phần A: dọn sau T24/T24c ở client, test, tài liệu), vòng 1

## Kết luận
Thay đổi đúng PLAN.md Phần A:
- `retakePlace` hỏi tối đa hai lần, cách nhau 1 s. Cờ `leaving` được kiểm ở đủ các chỗ.
- Nút "Về sảnh" đặt `leaving` và xoá `AUTO_ENTER_KEY` trước `location.assign`. Tôi đã đọc kỹ phần này.
- E2E có ý nghĩa.
- Tài liệu khớp code.

Không có lỗi phải sửa.

## Lỗi phải sửa (FAIL khi còn mục này)
Không có.

## Góp ý không bắt buộc
- **`retakePlace` không tự bắt lỗi của `ask()`.**
  - Hiện tại vô hại: `canResume` có `try/catch` bao toàn bộ (lỗi mạng, `response.json()` không phải JSON, hết `RESUME_CHECK_MS`) và trả `false`.
  - Nếu sau này ai đổi `ask` thành hàm có thể ném lỗi, `void retakePlace(...)` sẽ bị từ chối mà không ai bắt. Khi đó màn che kẹt ở "Đang kết nối lại".
  - Nên thêm một dòng JSDoc trên `RetakeDeps.ask`: "never rejects: a failure is a no". Hoặc bọc `ask` trong `retakePlace` để lỗi tính là "không".
- **Dòng xoá `AUTO_ENTER_KEY` chưa có test tự động.** PLAN và tester đã ghi lại điều này, và tôi đã đọc code: đúng (chi tiết ở dưới).
  - Nếu sau này muốn có test: dùng route giữ lần tải lại do `enter` gây ra.
  - Cách làm: cho `/resume` trả "có" ngay, chặn lần điều hướng đầu, bấm "Về sảnh", rồi kiểm sảnh không tự vào.

## Đã kiểm (để tham khảo)
- **Câu 1, `retakePlace` (`net/reconnect.ts`):**
  - **Thứ tự các bước:**
    1. Kiểm `leaving`.
    2. Kiểm `mayRejoinAgain`; không được thì `fail`.
    3. Hỏi lần 1, rồi kiểm `leaving`. Được "có" thì `enter`.
    4. Chờ `RESUME_RETRY_MS`, rồi kiểm `leaving`.
    5. Hỏi lần 2, rồi kiểm `leaving`. Được "có" thì `enter`, không thì `fail`.
  - Tối đa hai lần hỏi. Không có vòng lặp. Lần chờ là một `setTimeout` duy nhất, mất theo trang.
  - Được "không" cũng gồm lỗi mạng, JSON hỏng và hết giờ, vì `canResume` đều trả `false` cho các trường hợp đó.
  - Nối với `canResume` qua `ask`. `lostReason` chỉ đổi JSDoc (ba nguồn của mã 4003). Chỗ gọi vẫn chỉ ở nhánh `refused` của `react`.
  - Unit R1-R9 phủ: "có" ngay lần đầu, "không" rồi "có", hai lần "không" và không có lần hỏi thứ ba, giới hạn một lần mỗi phút, và bấm "Về sảnh" ở từng điểm (trước, trong khi hỏi, trong lúc chờ, lần hỏi thứ hai). Tôi chạy lại `packages/client/src/net`: 50/50 qua.
- **Câu 2, `main.ts`:**
  - Nút "Về sảnh" đặt `leaving = true`, rồi `safeStorage(() => sessionStorage.removeItem(AUTO_ENTER_KEY))`, rồi `location.assign`. Đúng thứ tự.
  - Có hai đường:
    - **"Có" tới sau cú bấm:** `retakePlace` thấy `leaving` và không gọi `enter`.
    - **`enter` đã ghi khoá và gọi `assign` trước cú bấm:** cú bấm xoá khoá rồi `assign` lần nữa, và lệnh sau đè lệnh trước. Sảnh đọc `AUTO_ENTER_KEY` lúc nạp script (`main.ts:86`), khi đó khoá đã bị xoá, nên sảnh không tự vào.
  - `comeBack` mới chỉ gói `retakePlace`, các bước như cũ: ghi `AUTO_ENTER_KEY`/`AUTO_REJOIN_AT_KEY`, hiện "refused", `assign`, còn không thì "failed". Các đường khác của `react` (`shutdown`, `lost`, `setAddress`) không đổi.
  - `mayRejoinAgain` không thành code chết: `retakePlace` vẫn gọi nó, và nó còn unit test.
- **Câu 3, E2E:**
  - **Test 1:** route `/resume` trả "không" lần đầu. Test kiểm hai lần hỏi cách nhau ít nhất 900 ms, trang tự tải lại vào đúng chỗ cũ, và sau đó không có lần hỏi thứ ba. Có ý nghĩa.
  - **Test "Về sảnh":**
    - Sảnh tải chậm 5 s, `/resume` trả "có" sau 2,5 s. Nhờ vậy trang cũ còn sống khi câu trả lời tới, nên đường lỗi có thật để bắt.
    - Cú bấm xảy ra ngay khi `/resume` được gọi, kịp trước mốc 2,5 s kể cả khi poll trễ 1 s.
    - Đếm số lần điều hướng tới `/` bắt được việc bỏ `leaving = true`.
    - Không giòn.
  - Tôi chạy độc lập hai test này: 2/2 qua.
  - `waitForTimeout` còn lại ba chỗ: 72 (5 s chờ "không tải lại"), 80 (đo "không còn khung hình") và 202 (để thời gian kể từ lúc vào vượt ngưỡng). Đều có chú thích, đúng tiêu chí PLAN. `waitForTimeout(300)` đã bỏ.
  - Hai test T24c: chú thích và tên test 2 đã đúng cơ chế, câu kiểm vô nghĩa đã bỏ (góp ý T24c).
- **Câu 4, tài liệu:**
  - `multiplayer.md` có:
    - hỏi lại sau 1 giây;
    - bấm "Về sảnh" lúc đang hỏi;
    - bốn gạch "Đã cân nhắc", ứng với ba mục PLAN đòi: nửa mở (b2), lần nối lại chết trong lúc chờ (T90b), chỗ cũ không bị xây đè.
  - Câu về (b2) khớp code:
    - Server đã biết (nhờ ping) thì `onDrop` ghi chỗ mất, `letGo` ghi `noteResume`, rồi `onJoin` lấy lại bằng `takeResume`: đúng chỗ, đúng máu.
    - Server chưa biết thì `endSession` phiên cũ: vào giữa bản đồ, máu đầy.
  - Câu "chỗ cũ không bị xây đè" khớp code: lưới vật cản cố định, và trại không phải vật cản.
  - `architecture.md` có `retakePlace`/`RESUME_RETRY_MS`, và câu T24c "khoảng 0,5 giây, không chờ ping".
- **Câu 5, ràng buộc trong CLAUDE.md:**
  - `server/http.ts` chỉ ngắt dòng JSDoc.
  - `shared`, `server/rooms`, `persistence`, `multiplayer.spec.ts`, `helpers.ts`, `CLAUDE.md`, `.claude/`, `package*.json` không đổi. Stash rỗng.
  - `tsc` cho client, server và e2e sạch.
  - Phần B (T90b, sửa server) chưa đụng tới, đúng phạm vi.
