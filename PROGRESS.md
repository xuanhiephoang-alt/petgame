# T93: né đòn bằng rời chủ động hoặc tab thứ hai

## Vòng 1 (coder)
- [x] Bước 0: N1, N2 viết trước, chạy trên HEAD, đều hỏng. N1: `expect(players.has(sid)).toBe(true)` nhận false (bị xoá ngay, không có `Damage`). N2: `told.at` không nhỏ hơn `joinedAt - 500` (phiên cũ chỉ được báo lúc lần vào xong). E2E tải lại (`rejoin.spec.ts`) trên HEAD: hỏng ở `expect.poll` vị trí (về giữa bản đồ).
- [x] Bước 1: `systems/resume.ts`: `ResumePoint.lost`; `peekResume` chỉ true khi `lost`.
- [x] Bước 2: `systems/exposure.ts`: `allSettled()`.
- [x] Bước 3: `rooms/GameRoom.ts`: `lostPlaces` thành `{ token, lost }`; `losePlace(…, lost)` (lưu trước, rồi `endAway`, đứng, mở exposure); `standDown`; `tryLosePlace` (bọc lỗi lưu cho nơi gọi không có try/catch); `onJoin` gọi `standDown` rồi chờ phiên cũ và, khi phòng đủ người, `allSettled`; `onDrop` bỏ qua phiên đang đứng; `onLeave` nhánh rời chủ động (4000) lúc online chưa được bảo vệ; `letGo` không còn ghi điểm; `removePlayer` ghi điểm quay lại (trừ khi phòng đóng); `canResume` chỉ tính chỗ `lost`.
- [x] Bước 4: `docs/architecture.md`: gạch T93 và ghi chú `closedWorld`.
- Test mới: unit `resume.test.ts` (1), `exposure.test.ts` (2); `GameRoom.test.ts` N1, N2, N4, N5, N6 (thay test "a player who leaves on purpose is gone at once"), N7; e2e `rejoin.spec.ts` tải lại giữ chỗ.
- Test cũ đã đổi (chỉ theo luật mới, 5 theo bảng + N3):
  1. "a player who leaves on purpose is gone at once..." (cũ: xoá ngay, người mới vào thì đủ 5) -> N6 (mới: người rời đứng 1,5 s, người mới chờ, không bao giờ quá `MAX_PLAYERS`; không hold).
  2. "eating: a new session of the same device starts without a wait (and at full health...)" (cũ: đầy máu, ăn được ngay) -> đổi tiêu đề; mới: máu của phiên cũ, `nextEatAt` cũ giữ nguyên, ăn lại được sau hạn.
  3. A1 "a place lost while coming back..." đoạn tab thứ hai (cũ: đầy máu, `y` giữa bản đồ) -> mới: đúng chỗ và máu của phiên vừa bị thay.
  4. "a drop whose grace runs out..." (cũ: không có gì để lấy lại, vào lại đầy máu giữa bản đồ; goodbye cũng vậy) -> đổi tiêu đề; mới: `canResume` vẫn false, vào lại lấy chỗ và máu; goodbye để lại điểm `lost: false`.
  5. G2 (cũ: vào lại đầy máu giữa bản đồ) -> mới: `canResume` false, `lostPlaces.size` 0, vào lại lấy chỗ và máu.
  6. B5 "a fresh join of the same device while its held place is in the first 1.5 s..." (N3; cũ: `fresh.hp ≈ PLAYER_MAX_HP`, `y` giữa bản đồ) -> mới: máu và chỗ của phiên cũ lúc bị xoá.
  7. "the test hook that ends the wait..." giữ nguyên, thêm `resumesOf(room).get(token)?.lost === false`.
- Test chỉ lệch thời gian (thêm `room.shelterDelayMs = 0`, không đổi câu kiểm): "removes the companion when its owner leaves", "caught, if the thrower leaves before the ball clicks shut...", "keeps a world nobody is in open for the hold...", "a leave that fails half-way is logged...", "saves a player once as they leave...". Tổng số test cũ đổi: 11 (dưới 15, không tách).
- Test cũ khác hỏng lúc đầu, sửa ở code: "E1: a device joining again ends its old session even when saving it fails" (lưu hỏng trong `standDown`: nay bắt lỗi, `endSession` rồi ném lại, như trước T93).
- Helper e2e: `closedWorld` (`tests/e2e/helpers.ts`) thăm dò mỗi 3 s thay vì 1,5 s và cập nhật chú thích: người thăm cũng đứng 1,5 s nên thăm 1,5 s một lần giữ thế giới mở mãi (test "rejoin: a world that closed meanwhile..." hỏng vì vậy). Thời hạn 30 s giữ nguyên.
- Lệch kế hoạch: (a) `losePlace` lưu (`saveNow`) trước khi đổi trạng thái, và có `tryLosePlace`/bắt lỗi để lỗi lưu không rò ra ngoài `onDrop`/`onLeave` và để test E1 cũ qua; (b) N2 thêm kiểm `holdsOf` và `canResume` ngay sau khi tab cũ được báo, vì chỉ kiểm cuối thì M4 sống sót. (c) Plan nói `onDrop` được gọi cho `CLOSE_REPLACED`: đúng (4201), và M4 xác nhận nhờ kiểm (b).
- Đột biến (mỗi cái chạy riêng, đã hoàn tác, `cmp` sạch):
  - M1 (bỏ nhánh rời chủ động): N5 và N1 hỏng.
  - M2 (bỏ `standDown`): N2 hỏng.
  - M3 (bỏ `leave(CLOSE_REPLACED)`): N2 hỏng (timeout) và "one device, one player: joining again from another tab ends the first session" hỏng.
  - M4 (bỏ dòng `lostPlaces.has` ở `onDrop`): N2 hỏng ("expected 1 to be 0", sau khi thêm kiểm ở (b)); trước khi thêm thì sống sót.
  - M5 (bỏ `noteResume`): 16 test hỏng (N1, N2, N4, A1, G1, G2, B5, hook...) và e2e tải lại hỏng.
  - M6 (`lost` luôn true): "a drop whose grace runs out...", G2, N1, "the test hook that ends the wait..." hỏng.
  - M7 (bỏ `endAway`): N5 hỏng.
  - M8 (bỏ chờ phòng đủ người): N6 hỏng.
  - M9 (bỏ `saveNow` của `losePlace`): 4 test hỏng, gồm "E1..." và hai test đọc hồ sơ ngay sau `leave()`.
  - M10 (`peekResume` bỏ điều kiện `lost`): unit `resume.test.ts` và N1 hỏng.
  - M11 (`allSettled` chỉ chờ phiên đầu): unit `exposure.test.ts` hỏng.
- Lệnh đã chạy: typecheck ✓; `npm test` ✓ (914); `npm run build` ✓; `npm run test:e2e` đầy đủ ✓ (94 passed, 11 phút, trước khi thêm kiểm N2 và gạch tài liệu; sau đó chỉ đổi test server); e2e T93 trên HEAD hỏng, trên code mới qua.
- Bản vá: scratchpad `t93-backup/t93.patch`. Chưa commit.

## Kiểm thử vòng 1 (T93): PASS
- typecheck ✓   test ✓ (57 file, 914 test)   build ✓ (chạy trong webServer của e2e)   e2e ✓ (94/94, `--retries=0`, 15,3 phút)   photo3d (không chạy)
- Lặp: `GameRoom.test.ts` 5 lần, mỗi lần 199/199; e2e `rejoin|connection:` `--repeat-each=3 --workers=1`: 75/75 (13,8 phút). Không chập chờn.
- Tiêu chí hoàn thành: [x] L1 (rời chủ động đứng `shelterDelayMs`, đòn đang bay vẫn trúng) [x] L2 (tab thứ hai: tab cũ bị báo ngay, phiên mới nhận đúng chỗ và máu cũ) [x] L3 (`/resume` chỉ yes với chỗ bị mất, không yes sau rời chủ động) [x] L4 (phòng đầy: người mới chờ người đang đứng) [x] N1–N7 có mặt và hỏng đúng khi đột biến.
- 11 test cũ bị đổi: đối chiếu với bảng PLAN.md, đều do luật mới bắt buộc; không đổi nào nới hơn PLAN, không test nào bị làm yếu (có thêm kiểm tra). Test chỉ liên quan thời gian chỉ thêm `room.shelterDelayMs = 0`.
- `closedWorld` 3 s thay 1,5 s: không che lỗi sản phẩm. Khách thăm dò nay đứng 1,5 s sau khi rời nên poll mỗi 1,5 s luôn thấy thế giới còn người; người thật ra vào liên tục thì thế giới mở mãi là đúng (thế giới không rỗng), bị chặn bởi giới hạn thế giới T64. Hạn 30 s giữ nguyên.
- Thăm dò tay (e2e tạm trong scratchpad, đã xoá): hai tab cùng thiết bị, tab cũ hiện "Bạn đang chơi ở nơi khác" sau ~0,2-0,3 s, trước khi tab mới vào xong (~2,8-3 s); tải lại trang khi đang bị thương: máu 56 -> 63 (chỉ hồi tự nhiên, không đầy), vị trí giữ nguyên.
- Đột biến (mỗi cái hoàn tác từ bản sao, `cmp` sạch), chạy toàn `GameRoom.test.ts` (+ unit khi đụng resume/exposure):
  - M1 (bỏ nhánh CONSENTED -> losePlace): 2 test hỏng (goodbye giữa away, goodbye giữa stomp).
  - M2 (bỏ `standDown` trong onJoin): N2 "second tab mid-stomp" hỏng.
  - M3 (bỏ `leave(CLOSE_REPLACED)` trong standDown): N2 và "joining again from another tab ends the first session" hỏng.
  - M4 (onDrop bỏ dòng `lostPlaces.has`): N2 hỏng.
  - M5 (bỏ `noteResume`): 12 test hỏng; e2e "reloading the page mid-play" hỏng (poll vị trí hết 15 s).
  - M6 (`lost` luôn true): 4 test hỏng (G2, "drop whose grace runs out", goodbye giữa stomp, hook test).
  - M7 (losePlace bỏ `endAway`): test "goodbye during an away's first delay" hỏng.
  - M8 (bỏ chờ khi phòng đầy, L4): N6 "goodbye in a full world" hỏng.
  - M9 (bỏ `saveNow`): 4 test hỏng (E1, "one device one player", 2 test hồ sơ).
  - M10 (`peekResume` bỏ điều kiện `lost`, tức `/resume` yes sau rời chủ động, L3): `resume.test.ts` + 4 test GameRoom hỏng.
  - M11 (`allSettled` chỉ chờ phiên đầu): `exposure.test.ts` hỏng.
  - M3 lần đầu mẫu thay bị trùng 2 chỗ nên chạy lại với mẫu duy nhất.
- Sau cùng: 3 file sản phẩm `cmp` giống bản sao, không worktree/stash, không tiến trình nền, cổng 2567 trống; `.claude/`, `CLAUDE.md`, `package-lock.json` không đổi. Không thêm test mới (bộ N1–N7 của coder đã đủ; mọi đột biến bị bắt).
