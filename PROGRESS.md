# T100: sửa test e2e chập chờn `boss bar (phone upright, notch)`

## Vòng 1 (coder)
- [x] Bước 1: thú đi cùng đổi từ `emberpup` sang `frostfang` (thú hệ nước, không dính nóng) trong test `boss bar (...)` (`tests/e2e/multiplayer.spec.ts`).
- [x] Bước 2: `pushToastsNearBoss` thay `pushToasts`: một `evaluate` chỉ đẩy toast khi không còn toast và `.hud-left` có `boss-near`; nếu "far" thì `goNearBoss` rồi thử lại (tối đa 5 lần, hết thì ném lỗi). Cùng helper làm bước `prepare` của `settledBossLayout` (`waitForNone: false`).
- [x] Bước 3: `watchHurt` đếm thêm `__bossClimate` (damage có `cause` heat/cold); `bossLayout` trả `climate`; test kiểm `climate === 0`.
- [x] Bước 4: sửa chú thích sai "stands still" thành "wanders (45 px/s); the bar shows within 450 px".
- Nguyên nhân dạng 1: emberpup không chống nóng, ở vùng núi lửa người chơi bị nóng; trùm đi lang thang 45 px/s ra ngoài 450 px nên `boss-near` tắt, bảng nhiệm vụ quay lại cột và `showToast` chỉ còn chỗ cho 1 toast (mong 2, nhận 1).
- Không đổi ngưỡng, số lần thử hay assertion cũ; không thêm `waitForTimeout`; không đụng test T61 (`short sideways phone`) hay code sản phẩm.
- Đột biến (đã hoàn tác, `cmp` sạch):
  - M4 (frostfang về emberpup): test FAIL đúng ở `climate` (mong 0, nhận 3). Đạt.
  - M5 (bỏ điều kiện `boss-near`, chờ `boss-near` tắt trước khi đẩy): test vẫn PASS (22 s). Mutant sống sót: vòng `settledBossLayout` tự đưa lại gần trùm và đẩy lại toast, nên lỗi này được vòng thử lại che. Chưa phân biệt được trong 1 lần chạy; tester có thể thử M1-M3.
  - M1-M3 (sản phẩm) chưa chạy.
- Lệnh đã chạy: typecheck ✓; `-g "boss bar" --workers=1` 7/7 ✓ (1m29); `phone upright, notch` `--repeat-each=6` 6/6 ✓.
- Bản vá lưu ở scratchpad `t100-backup/t100.patch`. Chưa commit.

## Kiểm thử vòng 1 (T100): PASS
- typecheck ✓   test ✓ (895, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (88 qua, 13,0 phút, `--retries=0 --trace retain-on-failure`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T100.log`)   photo3d (không chạy)
- Đo nền, HEAD không sửa (worktree tạm ở scratchpad, đã dọn): `-g "boss bar \(phone upright, notch\)" --repeat-each=40 --workers=1 --retries=0`: **3 hỏng / 37 qua** (10,9 phút), cả ba là kiểu 1: `expect(locator).toHaveCount(expected)`, Expected 2, Received 1, tại `multiplayer.spec.ts:2867` (`.hud-toasts > .toast:not(.out)`). Cộng với số đo T94 (HEAD 5/40 gồm kiểu 2 và 3), nền chập chờn khoảng 8-12%.
- Sau sửa: cùng lệnh **40/40 qua** (8,5 phút). Cả 5 biến thể `-g "boss bar \(" --repeat-each=10 --workers=1 --retries=0`: **50/50 qua** (11,6 phút). Không gặp kiểu 2 ("never settled") hay kiểu 3 (toast chồng HUD) nên không có trace cần giữ.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch cho toastQueue.ts, index.html, multiplayer.spec.ts), chạy trên bản `phone upright, notch`:
  - M1 (`toastRoom` dọc cao luôn 1): HỎNG tại `toHaveCount(screen.room)` (mong 2, nhận 1), đúng kỳ vọng.
  - M2 (bỏ luật CSS ẩn `.hud-quest` khi `boss-near`): HỎNG cùng dòng đếm toast (nhận 1): bảng nhiệm vụ ở lại trong cột và chiếm chỗ của một toast; chưa tới `expectBarInColumn`.
  - M3 (`.boss-bar` order 5 -> 15): HỎNG "The boss bar never settled" (bar ở dưới toast, bố cục sai), đúng ý bắt lỗi bố cục.
  - M4 (frostfang -> emberpup): HỎNG ở `climate` (mong 0, nhận 4), câu kiểm mới có tác dụng.
  - M5 làm đúng như PLAN (bỏ điều kiện `boss-near` trong helper và chèn `waitForFunction` chờ `boss-near` tắt ngay trước lần đẩy đầu): HỎNG 2/3 lần, đều tại dòng đếm toast `toHaveCount(screen.room)` (mong 2, nhận 1) ngay sau lần đẩy đầu, TRƯỚC khi vòng `settledBossLayout` bắt đầu, nên vòng thử lại không che được; lần thứ ba `waitForFunction` hết 60 s vì trùm không đi ra xa. Vậy test bảo vệ đúng lỗi kiểu 1, câu kiểm `boss-near` là thứ đóng chỗ hở.
  - Vì sao coder thấy M5 sống sót: tôi không tái hiện được. Cách làm của coder (bỏ điều kiện, chờ `boss-near` tắt) cho cùng kết quả như tôi chỉ khi trùm thực sự đi ra xa; nếu `waitForFunction` được đặt sau lần đẩy đầu, hoặc `boss-near` chưa kịp tắt khi đẩy (chờ ngắn), thì 2 toast hiện và test qua. Không phải lỗ hổng test: với M5 đúng PLAN test hỏng ở dòng 2893 (nay 2892-2893) trước vòng thử lại.
  - Không cần đổi hay thêm test.
- Ràng buộc: chỉ `tests/e2e/multiplayer.spec.ts` (và PROGRESS.md) đổi; code sản phẩm, `.claude`, CLAUDE.md, package-lock.json không đổi; không `git stash`; worktree tạm đã dọn; không tiến trình nền; cổng 2567 trống.
