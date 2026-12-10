# PROGRESS

## Vòng sửa 3: coder (T20b, lỗi REVIEW vòng 2)
- [x] Lỗi trung bình: luật "phần tử cũ bị ẩn thì thừa hưởng" quá rộng, gặp cả hộp xác nhận đóng (`closeConfirm` ẩn hộp rồi mới focus "Thả bớt"), nên hộp mở bằng chuột rồi đóng bằng Escape/Enter cho `paused: false`, phá luật T19. Sửa: `packages/client/src/ui/keyboard.ts` export `refocus(el)` (cờ cấp module bật quanh `el.focus()`, try/finally); `focusin` chỉ thừa hưởng khi cờ bật; `focusByKeyboard({inputWasKey, refocused, previousByKeyboard})` đổi theo. `PartyPanel.putFocus` (`ui/party.ts`) gọi `refocus(el)`. `closeConfirm`/`openConfirm` giữ luật cũ (theo phím vừa bấm). Bỏ việc xoá `lastFocused` khi Tab/`pointerdown` và kiểm `isConnected`/ẩn (không còn cần).
- [x] Unit test `keyboard.test.ts` cập nhật theo luật mới.
- [x] E2E mới "party: a dialog opened with the mouse and closed with a key stops the world's keys; closed with the mouse it does not": mở hộp bằng chuột rồi Escape: `paused()` true; Enter trên "Giữ lại": true; chuột bấm "Giữ lại": false. Các test "a redraw keeps…", "hands the focus back", "let a pal go", "keys: …" vẫn qua (trường hợp "Thả bớt" → ✕ vẫn đi qua `putFocus`/`refocus`).
- [x] Đột biến (hoàn tác từ bản sao, `cmp` sạch): M1 luật "ẩn/gỡ = đã mất" quay lại: e2e mới HỎNG ở `expect(paused()).toBe(true)` (sau Escape). M2 `putFocus` gọi `el.focus()`: e2e "a redraw keeps…" HỎNG ở `expect(paused()).toBe(false)`.
- [x] Tài liệu: `docs/design/hud.md` (chỉ focus bảng tự đặt lại khi vẽ lại mới thừa hưởng), `docs/architecture.md` (dòng `keyboard.ts`).
- Lệch kế hoạch: vẫn đổi `keyboard.ts` (xem Vòng sửa 2).
- Lệnh đã chạy: typecheck ✓, test ✓ (867 test, 54 file), build ✓, e2e đầy đủ 80 test: lần đầu 79 passed, 1 hỏng là flake đã biết `boss bar (phone upright)` (không đụng tới phần này), chạy lại riêng thì qua; 8 phút 32 giây.

---

## Vòng sửa 2: coder (T20b, lỗi REVIEW vòng 1)
- [x] Lỗi nghiêm trọng: focus đặt lại bởi `putFocus` bị `Keyboard` coi là focus do phím khi phím vừa bấm gần nhất là phím. Sửa trong `packages/client/src/ui/keyboard.ts`: ghi `lastFocused`; hàm thuần `focusByKeyboard({inputWasKey, previousGone, previousByKeyboard})`: khi phần tử cũ đã bị gỡ (`!isConnected`) hoặc ẩn (`getClientRects().length === 0`), phần tử mới thừa hưởng nguồn gốc (phím/chuột) của nó; còn lại giữ luật cũ. `lastFocused` được xoá khi bấm Tab và `pointerdown` (bắt đầu đường focus mới), để một phần tử đã mất từ lâu không ảnh hưởng lần Tab sau.
- [x] Unit test: `keyboard.test.ts` thêm 2 test cho `focusByKeyboard`.
- [x] E2E mới (`tests/e2e/multiplayer.spec.ts`): "party: a redraw keeps how the focus got there…": bấm chuột nút trên thẻ, bấm W, vẽ lại bằng `debug:xp`: không dừng phím, Space gửi `attack`, việc của thú không đổi; chiều ngược lại: Tab vào bảng rồi vẽ lại vẫn dừng phím.
- [x] Đột biến (`focusByKeyboard` luôn trả `inputWasKey`): e2e mới HỎNG ở `expect(paused()).toBe(false)`; khôi phục từ bản sao, `cmp` sạch.
- [x] Tài liệu: `docs/design/hud.md` (một đoạn về focus đặt lại giữ nguồn gốc), `docs/architecture.md` (dòng `keyboard.ts`).
- Lệch kế hoạch: đổi `keyboard.ts` trái tiêu chí "không đổi keyboard.ts" của PLAN.md, vì tiêu chí dựa trên giả định sai (thao tác gần nhất cũng là thao tác đưa focus vào bảng); reviewer đề xuất sửa ở đây.
- Lệnh đã chạy: typecheck ✓, test ✓ (867 test, 54 file), build ✓, e2e đầy đủ 79 passed (8 phút 12 giây), không flake.

---

## T20b: coder (Phần B, B1–B6)
- [x] B1: `focusAfterDraw` + `data-action` trong `packages/client/src/ui/party.ts`; `render()` = `focusSpot()` → `draw()` → `putFocus(was)`; unit test F1–F10 trong `packages/client/src/ui/party.test.ts` (mới).
- [x] B2: server từ chối `feed` ở MAX_LEVEL, không trừ bánh (`NOTICES.palMaxLevel` trong `packages/shared/src/notices.ts`; `systems/party.ts`); `notices.test.ts` thêm mẫu và kind `palMaxLevel: refused`.
- [x] B3: thưởng trùm bỏ "+XP" cho thú cấp 30 (`systems/leaders.ts`).
- [x] B4: client ẩn nút "Cho ăn" khi `entry.level >= MAX_LEVEL`.
- [x] B5: siết 3 test e2e (`tests/e2e/multiplayer.spec.ts`): "let a pal go…" (✕ nhận focus), "the dialog hands the focus back…" (focus theo `data-action`, không kéo focus vào khi chưa có), "levels: a big XP gain…" (thú cấp 30 không có nút Cho ăn). Thêm 2 test server trong `GameRoom.test.ts`.
- [x] B6: cập nhật `docs/design/hud.md`, `docs/design/pals.md`, `docs/architecture.md`.
- [x] Góp ý REVIEW T20: (1) 3 chú thích quanh `page.reload()` viết lại; (2) ngắt dòng `debug.ts:89`, trên U10 `holdQueue.test.ts`, `multiplayer.spec.ts` ~606; (3) test lưu khi thả thú có spy `saves.scheduleSave`; (4) `spawnFullPal` giữ giá trị poll.

### Đột biến (mỗi cái khôi phục bằng copy, `cmp` sạch)
| # | Đột biến | Kết quả |
|---|---|---|
| MB1 | `render` bỏ `putFocus` | HỎNG: 2 e2e party tại `toBeFocused` |
| MB2 | nhánh "thú đã mất" trả `fallback` sớm | HỎNG: F6, F7, F8 + e2e "hands the focus back" |
| MB3 | `fallback` luôn là nút bật/tắt | HỎNG: F2, F9 + e2e "let a pal go" |
| MB4 | `putFocus` kéo focus vào khi `was` null | HỎNG: e2e "hands the focus back" (kiểm `activeElement === body`) |
| MB5 | bỏ kiểm MAX_LEVEL trong `Party.feed` | HỎNG: GameRoom "a pal at MAX_LEVEL is not fed" |
| MB6 | bỏ `follower.level < MAX_LEVEL` ở `leaders.ts` | HỎNG: GameRoom "promised no XP" |
| MB7 | bỏ `entry.level < MAX_LEVEL` ở nút Cho ăn | HỎNG: e2e "levels: a big XP gain" |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (865 test, 54 file; trước đó 853/53), build ✓.
- `playwright test --list`: 78 test, 8 file.
- E2E đầy đủ: 78 passed, 8 phút 6 giây (486 s), không flake (`boss bar (phone upright, notch)` đạt ngay).
- Lệch kế hoạch: `notices.test.ts` (không có trong danh sách) phải sửa vì test "keeps the kind of every entry" đòi mọi mục của `NOTICES`.
- Sao lưu và patch: `/tmp/claude-0/s/327752083339/scratchpad/t20b-backup/` (`t20b.patch`).

## Kiểm thử vòng 1 (T20b): PASS
- typecheck ✓   test ✓ (54 file, 865)   build ✓   e2e ✓ (78/78, 488 s thật, dòng tổng 8.1m, không flake; lần đầu chạy chung với `--repeat-each` bị hết giờ nền ở test 70/78 do giới hạn thời gian, không phải lỗi test; chạy lại riêng qua)   photo3d (không chạy)
- Đột biến (hoàn tác từ bản sao, `cmp` sạch):
  - MB1 (bỏ `putFocus`): hỏng cả hai e2e party (`.party-close` dòng 1221; `action(leaf,"summon")` dòng 1415).
  - MB2 (thú đã mất trả `fallback` sớm): unit F6, F7 hỏng; e2e "hands the focus back" hỏng ở dòng 1418 (Bubbloon).
  - MB4 (kéo focus vào bảng khi `was` null): e2e hỏng ở kiểm `activeElement === body` (dòng 1406).
  - MB5 (bỏ kiểm `MAX_LEVEL` trong `Party.feed`): "a pal at MAX_LEVEL is not fed" hỏng (bánh bị dùng).
  - MB6 (bỏ `follower.level < MAX_LEVEL`): "promised no XP in the boss reward" hỏng.
  - MB7 (bỏ `entry.level < MAX_LEVEL` ở nút Cho ăn): "levels: a big XP gain" hỏng ở dòng 1500 (thẻ cấp 30 có nút Cho ăn).
- `--repeat-each=5 --workers=1` cho "let a pal go…", "the dialog hands the focus back…", "levels: a big XP gain…": 15/15.
- Đối chiếu B1-B6: `focusAfterDraw` đúng thứ tự PLAN; chỉ giữ focus khi `document.activeElement` nằm trong `this.panel` (hộp xác nhận là phần tử anh em nên không bị giật focus); không kéo focus từ ngoài vào (MB4 + e2e `activeElement === body`); thả con cuối chuyển focus sang ✕ (dòng 1221); bàn phím Tab/Enter thật; chạm không đổi (e2e "by touch alone" vẫn qua, không thay luật chạm). `data-action` và class cũ giữ nguyên. Server từ chối cho ăn ở cấp 30 trước kiểm bánh, không trừ bánh, báo tiếng Việt "… đã đạt cấp tối đa (30), không cần ăn thêm" (kind `refused`); thưởng trùm bỏ "+XP"; client ẩn nút Cho ăn. Notice mới là chữ của tin `Notice` có sẵn: không đổi schema/message/`Profile`; `notices.test.ts` sửa theo (kiểm "keeps the kind of every entry") là hợp lý.
- Bốn góp ý REVIEW T20: chú thích `page.reload()` (3 chỗ viết lại đúng đường lưu), ngắt dòng 120 cột (`debug.ts`, `holdQueue.test.ts`, `multiplayer.spec.ts`), spy `saves.scheduleSave` trong test lưu khi thả, `spawnFullPal` giữ giá trị poll: đều có.
- Ràng buộc: `CLAUDE.md`, `.claude/`, `package-lock.json`, `schema.ts`, `messages.ts`, `keyboard.ts`, `store.ts` không đổi; không `git stash`; không nới test (chỉ thêm kiểm).

## Kiểm thử vòng 2 (T20b): PASS
- typecheck ✓   test ✓ (867, 54 file)   build ✓   e2e ✓ (79/79, 500 s, không flake)
- Spec tái hiện của reviewer (`/tmp/claude-0/s/327752083339/scratchpad/e2e/repro.spec.ts`, `pw.config.ts`): 2/2 qua; lỗi không còn: sau bấm chuột + W + vẽ lại do XP, `paused` = false, trạng thái Space không đổi việc của thú (`follow,` trước và sau).
- Đột biến (hoàn tác từ bản sao, `cmp` sạch):
  - `focusByKeyboard` luôn trả `inputWasKey`: e2e mới hỏng ở `expect(paused()).toBe(false)` (dòng 1496); unit "hands a vanished element's origin…" hỏng.
  - Bỏ xoá `lastFocused` ở Tab và `pointerdown`: **lọt** (e2e cũ vẫn qua). Đã thêm hai đoạn vào cuối e2e "party: a redraw keeps how the focus got there…" (file test, vẫn 79 test): (1) focus bằng chuột trên nút rồi nút biến mất (thả thú), rồi Tab: phải dừng phím; (2) focus bằng Tab rồi nút biến mất, rồi bấm chuột: không được dừng phím. Sau khi thêm: bỏ riêng dòng Tab hỏng ở dòng 1527, bỏ riêng dòng `pointerdown` hỏng ở dòng 1535; bản thật qua.
- `--repeat-each=5 --workers=1` cho e2e mới và ba test party/levels vòng 1: 20/20.
- Không hồi quy phím: e2e "by touch alone", "keys: a dialog or a panel…", `buttons.spec.ts` (keyboard), Tab/Escape các bảng khác đều qua trong lần chạy 79/79.
- Ràng buộc: `CLAUDE.md`, `.claude/`, `package-lock.json` không đổi; không `git stash`; không còn tiến trình nền.

## Kiểm thử vòng 3 (T20b): PASS
- typecheck ✓   test ✓ (867, 54 file)   build ✓   e2e ✓ (80/80, 501 s, không flake; `--list`: 80 test)
- `boss bar (phone upright)`: `--repeat-each=10 --workers=1` qua 10/10; cả lần chạy 80/80 của tôi cũng qua. Không tái hiện được lỗi coder thấy; coder không giữ thông báo lỗi nên không xác định được nguyên nhân. Test đọc bố cục (`settledBossLayout`), không đụng focus; vòng 3 chỉ đổi `keyboard.ts` và `putFocus`, và không có đường nào từ đó tới bố cục thanh trùm. Ghi là chập chờn chưa rõ nguyên nhân, cần theo dõi: nếu hỏng lần nữa, giữ nguyên thông báo lỗi.
- Spec tái hiện của reviewer (`repro.spec.ts`, `pw.config.ts`): qua; sau mở hộp bằng chuột rồi Escape, và rồi Enter trên "Giữ lại": `paused` = true (lỗi vòng 2 không còn).
- Đột biến (hoàn tác từ bản sao, `cmp` sạch):
  - Luật "ẩn/gỡ = đã mất" quay lại: e2e "a dialog opened with the mouse…" hỏng ở dòng 1562 và e2e "a redraw keeps…" hỏng ở dòng 1527.
  - `putFocus` gọi `el.focus()` thay `refocus(el)`: "a redraw keeps…" hỏng ở dòng 1496.
  - `refocus` quên tắt cờ (bỏ `finally`/reset): "a redraw keeps…" hỏng ở dòng 1504 (phần Tab vẫn dừng phím). Có test bắt.
- Hai đoạn tôi thêm ở vòng 2 (focus chuột/Tab trên nút đã mất): vẫn có ý nghĩa như test hồi quy. Chúng qua với luật mới, và là thứ bắt được luật "gone" (xem đột biến trên, dòng 1527). Giữ nguyên.
- `--repeat-each=5 --workers=1` cho e2e mới, "a redraw keeps…", "hands the focus back", "let a pal go", "keys: a dialog…", "by touch alone": 30/30.
- Không hồi quy phím: "by touch alone", "keys: a dialog or a panel…", `buttons.spec.ts` đều qua trong lần chạy 80/80.
- Ràng buộc: `CLAUDE.md`, `.claude/`, `package-lock.json` không đổi; không `git stash`; không còn tiến trình nền.
