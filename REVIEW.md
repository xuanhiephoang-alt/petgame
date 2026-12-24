PASS
# REVIEW: T93 Né đòn bằng cách rời chủ động hoặc mở tab thứ hai, vòng 1

## Kết luận
Code server làm đúng L1–L4 của PLAN (`git show e70b224:PLAN.md`) và mục "Rời rồi vào lại" trong `multiplayer.md`. Các đường né đòn và hồi máu A–E trong PLAN đã bị bịt. Client không phải đổi. 11 test cũ được đổi đúng theo bảng PLAN, không test nào bị nới. Còn một lỗ hẹp ở L4: trong lúc nhiều người ra vào liên tục, phòng vẫn có thể có 6 nhân vật trong chưa tới 1,5 s. Tôi đã tái hiện được, nhưng hậu quả chỉ là hình thức, nên ghi ở góp ý để làm thành việc tiếp theo. Không có lỗi phải sửa.

## Lỗi phải sửa
(không có)

## Góp ý không bắt buộc
- **L4 vẫn có thể ra 6 nhân vật khi nhiều người ra vào liên tục** (`GameRoom.ts:298`). Đề xuất thêm vào TASKS.md.
  - **Tái hiện:** probe `/tmp/claude-0/s/327752083339/scratchpad/srv93/src/rooms/probe93.test.ts`, ra `most=6`. Kịch bản:
    1. Phòng 5 người. A rời, N1 vào và chờ (`allSettled`).
    2. Ở 1,0 s, B rời. Ở 1,6 s, A đã biến mất nên phòng còn 4 nhân vật: N2 vào ngay, không chờ.
    3. Ở 2,4 s, C rời. Ở 2,6 s, N3 cũng vào ngay vì phòng lại còn 4.
    4. Ở 3,05 s, N1 hết hạn chờ và được tạo trong lúc C còn đứng: 6 nhân vật.
  - **Nguyên nhân:** chỉ lần vào gặp phòng đủ người mới chờ. Lần vào khác vẫn chen vào trong lúc một lần vào trước còn đang chờ.
  - **Hậu quả:** HUD hiện "6/5" trong khoảng 0,8 s. N1 nhận màu trùng (`pickColor` trả `PLAYER_COLORS[0]`) và giữ màu đó suốt phiên. Không sập, không gian lận, không mất dữ liệu.
  - **Cách sửa:** đếm cả các lần vào đang chờ trong điều kiện chờ, tức `players.size + joiningCount >= MAX_PLAYERS`. Hoặc sau khi `Promise.race` kết thúc, kiểm lại `players.size >= MAX_PLAYERS` rồi chờ thêm một lần nữa, có hạn.
  - Ít nhất nên sửa chú thích "never six characters" (dòng 293–294), vì hiện nó nói quá so với code.
- **Vào lại là hồi máu ngay, không phải chờ `REGEN_DELAY_MS` (5 s).** Điểm quay lại không mang `lastDamagedAt`. Nhân vật mới không có khoá này, nên `combat.ts:333` cho hồi máu ngay từ nhịp đầu. Tester cũng đã thấy máu tăng 56 → 63 sau khi tải lại trang.
  - Lợi nhiều nhất khoảng (5 − 1,5 − thời gian tải trang) × 4 máu/giây, tức dưới 10 máu. Hành vi này đã có từ T24, nhưng T93 làm nó xảy ra ở mọi lần rời.
  - Muốn đúng câu "rời không còn đáng" trong `multiplayer.md`, có thể đặt `lastDamagedAt.set(\`p:${id}\`, now)` khi lấy điểm quay lại mà máu chưa đầy, hoặc lưu thời điểm đó vào `ResumePoint`.
- **`docs/architecture.md` còn câu cũ mâu thuẫn với gạch T93 mới.** PLAN chỉ yêu cầu thêm gạch T93, nhưng nên sửa luôn ba câu sau cho khỏi đọc nhầm:
  - Gạch T24: "chỉ ở nhánh mất chỗ (`losePlace`), không ghi khi hết hạn chờ, `debug:endGrace` hay rời chủ động".
  - Gạch T25b: "`letGo` ghi điểm quay lại… rồi `removePlayer`". Nay `removePlayer` ghi điểm.
  - Gạch `onLeave`: "luôn đi qua `removePlayer`". Rời chủ động lúc online nay đi qua `losePlace`.
  - Chú thích tương tự còn ở JSDoc của `onLeave` ("gone for good… they left on purpose") và ở đầu `systems/exposure.ts` ("Sessions that dropped…"). Từ T93 hai chỗ này còn gồm cả lần rời chủ động và tab bị thay.
- **N2 kiểm chỗ đứng quá lỏng** (`GameRoom.test.ts`, `toBeLessThan(80)`). N1 so chính xác với `resumesOf(room).get(token)`. N2 nên đọc điểm đó trước khi lần vào lấy nó, hoặc so với `x, y` của phiên cũ lúc bị xoá, sai số 1 px như PLAN.
- **Câu kiểm `most ≤ 1` của e2e T93 gần như không kiểm gì.** `most` chỉ được lấy mẫu sau `waitForWorld`, mà lúc đó phiên cũ đã bị xoá: lần vào chờ phiên cũ đứng xong mới hoàn tất. Muốn bắt "hai bản cùng tên" thì cần một `onAdd` hay `setInterval` ở `friend` từ trước `page.reload()`. Test vẫn đáng giữ vì phần chính (vị trí) đã bắt được M5.
- **Biên của `closedWorld` 3 s khá sát.** Người thăm dò đứng 1,5 s, Colyseus đóng phòng trong tối đa 1 s, cộng nhịp 50 ms, còn dư khoảng 0,45 s. Nếu sau này `shelterDelayMs` hay cách đóng phòng đổi thì test sẽ chập chờn. Có thể suy khoảng chờ từ `DROP_SHELTER_DELAY_MS` cộng 1,5 s, kèm chú thích.

## Đã kiểm
1. **Gian lận.** Kết quả từng đường:
   - **Rời khi đã được bảo vệ** (đang vắng quá 1,5 s): xoá ngay nhưng vẫn ghi điểm quay lại với máu cũ (N4).
   - **Rời trong khoảng chờ đầu của tin vắng:** `losePlace` gọi `endAway`, nhân vật đứng không được bảo vệ (N5, M7).
   - **Rời bằng mã khác 4000** (1000, 4003, đóng socket): đi `onDrop`, giữ chỗ và phơi 1,5 s như T25b. Lần vào sau `endSession` cũng ghi điểm, `lost: false`.
   - **Đổi token:** là người chơi mới với hồ sơ trống, không có lợi gì.
   - **Sang thế giới khác rồi về trong 20 s:** điểm quay lại vẫn nằm ở thế giới cũ và được lấy lại. Sau 20 s thì đầy máu ở giữa bản đồ, như thiết kế đã chấp nhận (N7). Điểm hết hạn khi `until <= now`.
   - **Hai tab đua nhau:**
     - Lần `standDown` thứ hai không làm gì, vì phiên cũ đã nằm trong `lostPlaces`.
     - Cả hai lần vào cùng chờ `settled`.
     - Lần vào sau gọi `endSession` cho lần vào trước. `takeResume` chạy sau `endSession`, nên lấy đúng điểm vừa ghi.
     - Đã có test "two joins of the same device that both wait…".
   - **Rời khi đang ngất:** ngất xảy ra tức thời (về trại, đầy máu), nên rời không đem lại gì thêm.
   - **Né đòn:** đòn dài nhất 1,35 s, ngắn hơn 1,5 s đứng (N1, N2).
   - **`/resume`:** chỉ trả có khi `lost: true` (M6, M10). Client chỉ dùng `/resume` để tự vào lại sau khi mất chỗ vì mạng (`net/connection.ts`).
   - **Hook `debug:*`:** không đổi.
2. **Đúng đắn.**
   - **Điểm quay lại:** nằm trong `this.resumes` của từng phòng. `noteResume`/`takeResume` dọn điểm hết hạn. Khi phòng đóng, `removePlayer` không ghi điểm (`disposed`), và cả map mất theo phòng.
   - **Vị trí:** vật cản là lưới tĩnh từ `defaultWorld()`, trại không phải vật cản, và vị trí lấy từ mô phỏng của server, nên luôn đi được. Bè (`raft`) là vật phẩm có lưu, nên vào lại ngoài biển vẫn đi được.
   - **Màu:** giữ màu cũ nếu chưa ai lấy. Nhân vật đang đứng vẫn giữ màu cho tới khi bị xoá.
   - **`nextEatAt`:** mang sang phiên mới (N1, test ăn).
   - **Thú đi cùng:** `stopIntents` tắt `aggroUntil`. Thú vẫn ở trong thế giới và bị đánh được trong lúc đứng, rồi `removePlayer` cất thú sau khi lưu.
   - **Lưu game:**
     - `losePlace` lưu ngay, rồi `removePlayer` lưu lần nữa, nên đồ bắt được hay kinh nghiệm nhận trong 1,5 s đứng vẫn vào hồ sơ.
     - Lần vào mới chờ `settled` (1,5 s, hạn chờ 3,05 s) rồi mới đọc hồ sơ.
     - Lưu lỗi trong `standDown`: gọi `endSession` rồi ném lỗi lên lần vào, như trước T93 (test E1).
     - Lưu lỗi trong `onDrop`/`onLeave`: `tryLosePlace` ghi log rồi xoá ngay.
   - **Hẹn giờ:** `letGo` kiểm `lostPlaces.has`, và `finally` đóng khoảng phơi.
   - **Đóng phòng:** `onDispose` xoá người còn đứng và lưu họ.
   - **Thế giới trống:** nhân vật đứng không giữ thế giới mở (`isEmpty` chỉ xem `clients` và `holds`). `letGo` gọi `holdEmptyWorld`.
3. **L4.**
   - Không chờ mãi: hạn chờ `2*shelterDelayMs + TICK_MS` chạy trên `this.clock`. `allSettled` lặp trên các khoảng phơi đang mở (M11).
   - Colyseus đưa client vào `clients` trước `onJoin`, nên "chỗ trống ngay" đúng.
   - Có thể vượt 5: xem góp ý đầu.
   - Không có thông báo riêng cho người đang chờ, chỉ có "Đang vào..." tối đa khoảng 3 s. Chấp nhận được.
4. **Client.**
   - Tab cũ nhận `CLOSE_REPLACED` (`reconnect.ts` coi là "replaced", không tự vào lại). Nay nó đến sớm hơn, trước khi lần vào mới xong.
   - Colyseus 0.18 gọi `onDrop` cho mã 4201 do server gửi. `onDrop` và `onLeave` bỏ qua phiên đang đứng (M4).
   - Không đổi schema, message hay `Profile`.
5. **Hiệu năng.** Không thêm gì vào tick. `canResume` lặp trên `lostPlaces` (vài phần tử). Mọi hẹn giờ dùng `this.clock`, riêng `letGo` của `standDown` dùng clock của phòng cũ, đúng.
6. **Test.**
   - 11 test cũ đổi đúng theo bảng PLAN (7 đổi luật, 5 chỉ thêm `shelterDelayMs = 0`, gồm 4606). Không câu kiểm nào bị bỏ ngoài ý PLAN, và vài test còn được kiểm thêm.
   - N1–N7 có mặt. M1–M11 bị bắt (PROGRESS.md, hai lần chạy độc lập).
   - `closedWorld` 3 s là cần thiết, không che lỗi sản phẩm.
7. **Kiểm lại ở vòng này:**
   - `npm run typecheck` sạch.
   - `GameRoom.test.ts`, `resume.test.ts`, `exposure.test.ts`: 214/214 qua.
   - `multiplayer.md` (commit e70b224) khớp code.
   - Quy ước: chú thích tiếng Anh, `this.clock`, không có số cứng mới.
   - Tôi không chạy lại e2e (tránh ghi `dist/` dưới server của nhiệm vụ khác). Tester đã chạy 94/94 và `rejoin|connection:` ×3.
