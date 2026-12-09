# PROGRESS: T99 `holdState` không kẹt, kiểm gửi `release` ở test thả thú

## Vòng 1: coder
- [x] Bước 1: `tests/e2e/holdQueue.ts` (mới; `FRAME`, `checkHold`, `HoldQueue`; không import Playwright hay SDK), `tests/e2e/holdQueue.test.ts` (U1-U9, fake timers), `vitest.config.ts` (`include` thêm `tests/e2e/*.test.ts`), `playwright.config.ts` (`testMatch: "**/*.spec.ts"`). `npx playwright test --list`: 78 test, 8 file.
- [x] Bước 2: `tests/e2e/helpers.ts`: `openWithSwitch` dùng `HoldQueue`/`checkHold` (không còn `Date.now()`/`releaseAt`); thứ tự trong `server.onMessage`: frozen, flap, state (`kept.pass`, `used.held++`), khớp `after` (`kept.hold`), gửi; `drop()` ở cả hai `onClose`; export lại `FRAME`; JSDoc `openWithSwitch` và `SwitchUse` viết lại. R1 `exploring:` `--repeat-each=3 --workers=1`: 3/3 (kể cả `used.held > 0`).
- [x] Bước 3: `multiplayer.spec.ts`, test thả thú: `recordSends` trước lần bấm đôi, ba câu `not.toContain("release")` (sau bấm đôi, sau Escape, trước khối bàn phím), đúng một `release` sau xác nhận bằng bàn phím; bỏ đoạn ghi tin viết tay (hai câu `throw` giữ nguyên, dùng `sent` chung). `-g "party: let a pal go" --repeat-each=3 --workers=1`: 3/3.
- [x] Bước 4: `docs/architecture.md`: dòng `npm test`, "Helper" (`stateBackAfterReconnect` cục bộ, `FRAME`), "Cắt mạng" (`holdState`).

### Đột biến (hoàn tác bằng bản sao, đã `cmp` sạch)
- M1 (cách so `Date.now()` cũ, kèm bỏ `active > 0` trong `end`): U3 hỏng ("b" bị giữ, kẹt), cùng U4, U5. M1 thuần (chỉ đổi so `Date.now()`, giữ `active > 0`): **chỉ U3 hỏng**. U8 **không** hỏng ở M1 (khác PLAN): U8 dùng đồng hồ giả nhất quán, không có hẹn giờ chạy sớm; khe 1 ms chỉ tái hiện bằng `schedule` tiêm vào của U3.
- M2: U4, U5 hỏng. M3 (xả ngược): U2, U8. M4 (`drop` không xoá): U6, U8. M5 (bỏ try/catch): U7. M6 (`checkHold` chấp nhận mã 14): U9.
- M7 (bỏ `testMatch`): `--list` báo lỗi (`Cannot redefine property: Symbol($$jest-matchers-object)`, 0 test): cần thiết. M8 (bỏ `tests/e2e/*.test.ts` khỏi vitest): 838 test thay vì 847.
- M11 (`toHaveLength(0)` cho bước 5): hỏng (nhận `["release"]`).
- M1b (script `setTimeout` 1000 lần, `ms` 1-50): hẹn giờ chạy khi `Date.now()` chưa tới hạn **10/1000** lần (1 %).
- M9, M10 (sản phẩm `party.ts`) và M12: không làm (tester, theo yêu cầu; không sửa gì trong `packages/`).

### Kiểm
- `npm run typecheck` ✓, `npm test` ✓ (51 file, 847 test: +9 `holdQueue.test.ts`), `npm run build` ✓, `--list` 78 test.
- `-g "exploring:" --repeat-each=3 --workers=1` 3/3 (hai lần), release test 3/3.
- `npm run test:e2e` (2 worker, cổng 2567 và 5173 trống, không chạy gì song song): **78/78**, dòng tổng 9.7m, `stats.duration` 584,6 s, tổng `duration` các test 773 s. Chậm hơn các lần trước (512-531 s) khoảng 10 %: lần đo này chạy sau `npm test`, máy có thể còn nóng; nội dung thêm của T99 chỉ là vài kiểm tra tức thời. Flake `boss bar (phone upright, notch)` không xảy ra.
- Lệch kế hoạch: U8 không hỏng ở M1 (xem trên). Không có lệch nào khác. Không sửa `packages/`, `CLAUDE.md`, `.claude/`; không commit, không `git stash`. Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t99-backup/`.

## Kiểm thử vòng 1 (T99): PASS
- typecheck ✓   test ✓ (847 + 1 test tester thêm = 848 sau khi thêm U10; 52 file)   build ✓   e2e ✓ (78/78)   photo3d (không chạy)
- `holdQueue.ts` không import Playwright (grep rỗng); `npx playwright test --list`: 78 test, 8 file; 9 test U chạy trong `npm test` (52 file).
- Đột biến (hoàn tác từ bản sao, `diff` sạch; `git status packages` rỗng):
  - M1 độc lập (so `Date.now()` cũ): chỉ U3 hỏng. U8 không bắt được vì dùng đồng hồ giả nhất quán, không có hẹn giờ chạy sớm. **Đã thêm test U10** vào `tests/e2e/holdQueue.test.ts` ("the invariant also holds when timers fire up to 1 ms before the clock says the time is up": bất biến với `schedule` tiêm chạy sớm 0-1 ms). Dưới M1: U3 và U10 hỏng; bản thật: 10/10 qua. Vậy U3 cộng U10 canh khe 1 ms cả bằng ca tất định lẫn ca ngẫu nhiên.
  - M9 (Escape gọi `confirmRelease`): hỏng 3/3 (`--repeat-each=3 --workers=1`) ở dòng 1172 `expect((await party()).ids).toHaveLength(2)` (câu đọc cũ đã bắt, bản vá tới đủ nhanh); câu `not.toContain("release")` mới là lớp dự phòng không cần tới ở các lần chạy này.
  - M10 (`keepButton` gọi `confirmRelease`): hỏng 3/3 ở dòng 1163 (`releaseFollower.click()`: thẻ thú đã mất, test chạy tới hết hạn); không tới câu kiểm mới.
  - M12 (bỏ `kept.drop()` ở route): `reconnect.spec.ts` (4 test `connection:`) vẫn qua 4/4, đúng như PLAN: `drop` chỉ dọn bộ nhớ, U6 kiểm logic.
- Hành vi: `exploring:` `--repeat-each=5 --workers=1` 5/5; `party: let a pal go` `--repeat-each=5 --workers=1` 5/5. Test thả thú giữ mọi câu cũ (diff chỉ thêm `recordSends` sớm hơn, ba `not.toContain("release")`, một câu đúng một `release`, và bỏ đoạn ghi tin viết tay; hai câu `throw` dùng `sent` chung).
- Thời gian e2e (2 worker, 78/78, không flake): lần 1 589 s, lần 2 585 s. So với T98 (511-531 s) chậm khoảng 10-11 %, so với coder (584 s) giống nhau. Ổn định ở 585-589 s nên không phải nhiễu. Nghi do máy: phiên này chạy trên VM khác (kernel `fc-v1422` thay `fc-v1401` của các lần trước); một lượt chạy cây HEAD (không có T99) trong worktree tạm đã chạy tới test 77/78 mà chưa xong sau hơn 10 phút (bị dừng ở giới hạn thời gian nền, không có số chính xác), tức bản không có T99 cũng không nhanh hơn trên máy này. Phần thêm của T99 là vài `evaluate` tức thời, không đủ giải thích 50 s. Worktree tạm đã gỡ, cổng 2567 trống.
- Ràng buộc: không sửa gì trong `packages/` sau hoàn tác; `CLAUDE.md`, `.claude/`, `package-lock.json` không đổi; stash rỗng.
