# PROGRESS

## T20d: coder (một lần nhấn chuột hoặc chạm kết thúc focus do phím)
- [x] `packages/client/src/ui/keyboard.ts`: listener `pointerdown` đặt thêm `this.keyFocused = null` (kèm chú thích); JSDoc của `keyFocused` ghi "A pointerdown anywhere also clears it". Không đổi `focusByKeyboard`, `FocusOrigin`, `refocus`, `worldKeysPaused`, `party.ts`.
- [x] `tests/e2e/multiplayer.spec.ts`:
  - "a redraw keeps how the focus got there…": `redraw()` đánh dấu `data-old` lên nút đang có focus rồi đợi một nút thẻ có focus không còn dấu (bỏ `xps()`); bỏ đoạn `blur` T20c thêm; giữ hai `blur` trong khối "vanished".
  - Test mới "party: a click or a tap on the button the keyboard focused gives the world's keys back" (trang 1280×720, `hasTouch`): (A) chuột vào đúng "Thả bớt" do Tab, (B) chạm, (C) Tab thêm hai lần tới nút thẻ, bấm chuột vào chính nó, bảng vẽ lại, `paused()` false và Space gửi `attack`, (D) chạm `.btn-attack`. Thứ tự Tab `.party-btn` → "Thả bớt" → ✕ → nút thẻ đúng như giả định.
- [x] Tài liệu: `docs/design/hud.md` (gạch đầu dòng T20d), `docs/architecture.md` (dòng `keyboard.ts`).

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho keyboard.ts, party.ts, multiplayer.spec.ts)
Lệnh: `npx playwright test -g "gives the world's keys back|a redraw keeps how the focus" --workers=1`
| # | Đột biến | Kết quả |
|---|---|---|
| MD1 | bỏ `this.keyFocused = null` | HỎNG: test mới `paused()` false (dòng 1570, đoạn A); "a redraw keeps…" cũng hỏng (dòng 1527) |
| MD2 | chỉ xoá khi `pointerType === "mouse"` | HỎNG: test mới ở đoạn B (dòng 1576); test cũ qua |
| MD3 | `putFocus` gọi `el.focus()`, `--repeat-each=5` | HỎNG 5/5 ở `paused()` false sau chuột, W, `redraw()` (dòng 1497) |
| MD4 | `previousByKeyboard: false`, `--repeat-each=5` | HỎNG 5/5 ở "Reached with Tab, then a redraw" (dòng 1511) |
| MD5 | `render()` bỏ `putFocus` | HỎNG trong `redraw()`: ở câu kiểm đầu hàm (focus không còn ở nút thẻ, dòng 1479), không phải ở hết giờ `waitForFunction`; vẫn là `redraw()` chặn |

### Kiểm tra
- typecheck ✓, `npm test` ✓ (867 test, 54 file; `keyboard.test.ts` và `party.test.ts` không sửa, 17 test qua), build ✓, `--list`: 81 test.
- E2E đầy đủ: 81 passed, 9 phút 49 giây; `boss bar (phone upright)` không hỏng.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t20d-backup/`.

## Kiểm thử vòng 1 (T20d): PASS
- typecheck ✓   test ✓ (867, 54 file)   build ✓   e2e ✓ (81/81, 14,0 phút với `--trace retain-on-failure`, log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T20d.log`; `boss bar (phone upright)` không hỏng)   photo3d (không chạy)
- Đột biến (hoàn tác từ bản sao, `cmp` sạch):
  - MD1 (bỏ `keyFocused = null` ở `pointerdown`): test mới hỏng ở (A), dòng 1570.
  - MD2 (chỉ xoá khi `pointerType === "mouse"`): hỏng ở (B) chạm, dòng 1576.
  - MD3 (`putFocus` gọi `el.focus()`, `--repeat-each=5`): "a redraw keeps…" hỏng 5/5 ở dòng 1497 (`paused()` false).
  - MD4 (`previousByKeyboard: false`, `--repeat-each=5`): hỏng 5/5 ở dòng 1511 (`paused()` true).
  - MD5 (`render()` bỏ `putFocus`): hỏng ở câu kiểm đầu của `redraw()` (dòng 1479, focus không còn trên thẻ), không phải ở chỗ hết giờ: vẫn bị bắt, và sớm hơn dự kiến của PLAN (không phải lỗi).
- `--repeat-each=5 --workers=1` cho test mới và "a redraw keeps…": 10/10.
- Không hồi quy (10/10 qua): "by touch alone", "keys: a dialog or a panel…", `touch (phone …)`, `buttons (…)` (Đánh, Bắt), "a dialog opened with the mouse…", "hands the focus back", "let a pal go". Hộp xác nhận mở bằng phím rồi bấm chuột "Giữ lại" (probe tạm, đã xoá): đang mở `paused` true; sau khi đóng bằng chuột `paused` false và focus về "Thả bớt": đúng luật (chuột trả phím cho thế giới).
- Tiêu chí: chỉ đổi `keyboard.ts`, `multiplayer.spec.ts`, `hud.md`, `architecture.md` (cộng `PROGRESS.md`); `--list` 81 test; không nới test (đoạn `blur` bị bỏ vì `pointerdown` giờ xử lý đúng trường hợp đó, và `redraw()` chặt hơn). `CLAUDE.md`, `.claude/`, `package-lock.json` không đổi; không `git stash`; không còn tiến trình nền.
