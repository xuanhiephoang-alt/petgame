# PROGRESS

## T20c: coder (dọn nhỏ sau T20b)
- [x] `tests/e2e/multiplayer.spec.ts`: sửa chú thích "(Keyboard clears it on both)" thành "(both follow the input that made them)" theo PLAN.
- [x] `packages/client/src/ui/keyboard.ts`: bỏ `lastFocused` (trường, gán trong `focusin`); caller truyền `previousByKeyboard: this.keyFocused !== null`; JSDoc của `keyFocused` và `FocusOrigin.previousByKeyboard` cập nhật. Chữ ký `focusByKeyboard`, `refocus`, `putFocus` không đổi. `grep -rn lastFocused docs packages/*/src tests`: không còn.
- [x] `.confirm-keep.focus()` thay bằng `await expect(page.locator(".confirm-keep")).toBeFocused();`.
- Lệch kế hoạch (siết test có sẵn, không thêm test; vẫn 80 test): đột biến M4 (`previousByKeyboard: false`) ban đầu KHÔNG làm hỏng test nào, vì trong đoạn "Reached with Tab" Tab chỉ tới ✕, nút mà lần vẽ lại không thay, nên không có `refocus`. Sửa đoạn đó trong "a redraw keeps how the focus got there…": Tab hai lần (tới nút trên thẻ, bị thay khi vẽ lại), kiểm `.party-action:focus` còn một trước và sau khi vẽ lại, rồi `blur` trước đoạn "vanished" (nếu không, cú bấm đầu rơi đúng nút đang có focus do phím nên không có `focusin` mới và `paused` đúng là `true`).

### Đột biến (hoàn tác từ bản sao, `cmp` sạch cho keyboard.ts, party.ts, multiplayer.spec.ts)
Lệnh: `npx playwright test -g "a redraw keeps how the focus|a dialog opened with the mouse" --workers=1`
| # | Đột biến | Kết quả |
|---|---|---|
| M1 | luật "cũ bị ẩn/gỡ thì thừa hưởng" (cần `lastFocused` tạm) | HỎNG: "a dialog opened…" ở `paused()` true sau Escape (dòng 1568); "a redraw keeps…" ở đoạn chuột (dòng 1528) |
| M2 | `putFocus` gọi `el.focus()` | HỎNG: "a redraw keeps…" ở `paused()` false sau chuột, W, vẽ lại (dòng 1496) |
| M3 | `refocus` không tắt cờ | HỎNG: "a redraw keeps…" ở đoạn Tab (dòng 1507) |
| M4 | `previousByKeyboard: false` | HỎNG sau khi siết test: "a redraw keeps…" ở `paused()` true sau vẽ lại (dòng 1510) |

### Kiểm tra
- typecheck ✓, test ✓ (867 test, 54 file), build ✓, `--list`: 80 test, 8 file.
- E2E đầy đủ: 80 passed, 9 phút 18 giây; `boss bar (phone upright…)` không hỏng lần này.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t20c-backup/` (bản gốc và `good/`).

## Kiểm thử vòng 1 (T20c): PASS
- typecheck ✓   test ✓ (867, 54 file)   build ✓   e2e ✓ (80/80, 12,3 phút với `--trace retain-on-failure`; log ở `/tmp/claude-0/s/327752083339/scratchpad/e2e-T20c.log`)   photo3d (không chạy)
- Đột biến (hoàn tác từ bản sao, `cmp` sạch; `keyboard.ts`, `party.ts`):
  - M1 (luật "ẩn/gỡ thì thừa hưởng" dựng tạm): "a redraw keeps…" hỏng ở dòng 1528, "a dialog opened with the mouse…" hỏng ở dòng 1568.
  - M2 (`putFocus` gọi `el.focus()`): hỏng ở dòng 1496. M3 (`refocus` không tắt cờ): hỏng ở dòng 1507.
  - M4 (`previousByKeyboard: false`): hỏng ở dòng 1510. M5 (`previousByKeyboard: true`): hỏng ở dòng 1492.
  - M6 (`openConfirm` bỏ `keepButton.focus()`): hỏng ở `toBeFocused` dòng 1573.
  - Không đột biến nào lọt. `keyboard.test.ts` + `party.test.ts`: 17/17 qua, không sửa.
- Đoạn test coder siết ("Reached with Tab"): có nghĩa. Trước đó Tab chỉ tới ✕ (nút vẽ lại không thay), nên M4 lọt; giờ Tab hai lần tới nút trên thẻ (bị thay khi vẽ lại) và kiểm `.party-action:focus` = 1 trước/sau vẽ lại. `blur` cuối đoạn là cần thiết (cú bấm sau đó phải rơi vào nút chưa có focus). Thứ tự Tab (✕ rồi nút đầu thẻ) là cố định trong DOM nên không giòn; `--repeat-each=5 --workers=1` cho hai test focus: 10/10.
- Theo dõi boss bar: `boss bar (phone upright)` `--repeat-each=10 --workers=1 --trace retain-on-failure`: 10/10 qua (log `boss-bar.log`), và qua trong lần chạy đầy đủ (80/80). Không có lỗi để ghi.
- Tiêu chí: `grep lastFocused packages docs` rỗng; không còn "Keyboard clears it on both"; không còn `confirm-keep").focus()` (là `toBeFocused`); `--list` 80 test; chỉ đổi `keyboard.ts` và `multiplayer.spec.ts` (cộng `PROGRESS.md`), `keyboard.test.ts` không đổi; chữ ký `focusByKeyboard`/`FocusOrigin`/`refocus` giữ nguyên.
- Ràng buộc: `CLAUDE.md`, `.claude/`, `package-lock.json` không đổi; không `git stash`; không còn tiến trình nền. Ghi chú: lần chạy e2e đầu (có `tee`) bị `timeout 598` cắt ở test 68/80 (không lỗi), chạy lại đầy đủ ở nền cho kết quả trên.
