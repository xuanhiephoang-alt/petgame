# T100c: dọn nhỏ sau T100b

## Vòng 1 (coder)
- [x] Bước 1: `packages/client/src/ui/hud.ts`: cờ `columnResized`; callback `ResizeObserver` chỉ đặt cờ; `tickToasts` đọc cờ, xoá, gọi `layoutChanged(now)` rồi `return`; `layoutChanged(now)` nhận thời điểm; listener `resize` của cửa sổ vẫn gọi ngay (`performance.now()`); JSDoc `measureSlots` và `tickToasts` đã sửa.
- [x] Bước 2: `packages/client/src/ui/toastQueue.ts`: chỉ chú thích (lớp và `shrink`).
- [x] Bước 3: `tests/e2e/multiplayer.spec.ts`: `watchResizeLoops(page)`; E1 và E2 kiểm 0 lỗi "ResizeObserver loop"; câu cuối E2 nhắm `.hud-toasts > .toast:not(.out)` có chữ "Hạ được trùm" (`toHaveCount(1)`).
- [x] Bước 4: `tests/e2e/reconnect.spec.ts`: test sảnh chờ `#join-btn:enabled`, đếm `framenavigated` của khung chính, kiểm `#join-btn` còn bật.
- [x] Bước 5: `docs/architecture.md` cập nhật hai chỗ như plan.
- Đột biến (đã hoàn tác, `cmp` sạch):
  - M1 (callback gọi `layoutChanged` ngay): E2 hỏng, "a 'ResizeObserver loop' error on window" (nhận 1). E1 vẫn qua (đường E1 không gây lỗi).
  - M2 (`tickToasts` bỏ nhánh cờ): E2 hỏng ở `expect.poll` 1500 ms (nhận 2, cần 1).
  - M3 (`shrink` không đưa về hàng chờ): câu cuối mới hỏng (nhận 0, cần 1); câu cũ (`toContainText` trên `.hud-toasts`) vẫn LỌT, vì phần tử `.out` đang mờ còn chữ đó.
  - M4 (bỏ `if (joinedAWorld)`): test sảnh hỏng, nhưng bằng `page.evaluate: Execution context was destroyed` (trang tải lại ngay lúc `evaluate`), không phải ở `expect(navigations).toBe(0)`. Vẫn là hỏng đúng nguyên nhân (tải lại).
- Không lệch kế hoạch. Không đổi server, schema, message, CSS hay logic `ToastQueue`.
- Lệnh đã chạy: typecheck ✓; `npm test` ✓ (895); `npm run build` ✓; E1+E2 `--repeat-each 5 --workers=2` 10/10 ✓; test sảnh + B1 2/2 ✓; `toasts.spec.ts` 2/2 ✓; `-g "boss bar|toasts"` 18/18 ✓. Chưa chạy đủ `npm run test:e2e` (tester chạy).
- Bản vá: scratchpad `t100c-backup/t100c.patch`. Chưa commit.

## Kiểm thử vòng 1 (T100c): PASS
- typecheck ✓   test ✓ (895, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (91 qua, 11,2 phút, `--retries=0 --trace retain-on-failure`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T100c.log`)   photo3d (không chạy)
- Lặp `--workers=1 --retries=0`: E1, E2 và `boss bar (` 5 biến thể x10: 70/70 (14,7 phút); `-g "toasts|labels|rotat|turned" --repeat-each=3`: 54/54 (18 test), gồm test xoay màn T31 "toasts: turning the phone so only one toast fits sends the other back to wait, and it comes back in full" (đếm lại chỗ khi `resize` cửa sổ vẫn tức thì vì listener `resize` gọi `layoutChanged(performance.now())` ngay). Không chập chờn.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch hud.ts, toastQueue.ts, main.ts, reconnect.spec.ts): M1 (callback `ResizeObserver` gọi `layoutChanged` ngay) HỎNG E2 "a 'ResizeObserver loop' error on window" (nhận 1); M2 (bỏ nhánh cờ ở `tickToasts`) HỎNG E2 (nhận 2, cần 1); M3 (`shrink` không đưa về hàng chờ) HỎNG E2 ở câu cuối (`toHaveCount(1)` nhận 0); M4 (bỏ `if (joinedAWorld)`) HỎNG test sảnh.
- M4: hỏng ổn định (3/3 trong test của coder) nhưng bằng "page.evaluate: Execution context was destroyed", vì lần chờ 500 ms nằm trong `evaluate` của trang bị tải lại. Đã sửa `tests/e2e/reconnect.spec.ts`: chờ ở phía Node (`await new Promise(setTimeout 500)`) và kèm thông điệp "a lobby that joined no world reloaded"; không nới gì (vẫn `navigations` = 0 và `#join-btn` bật). Sau sửa M4 hỏng 5/5 ở đúng câu kiểm ("a lobby that joined no world reloaded", nhận 1); bản không đột biến test sảnh + B1 x10: 20/20.
- `tickToasts` mới: đã đọc code. Không tạo object mỗi khung: nhánh mới chỉ đọc và ghi một cờ boolean, rồi gọi `layoutChanged` khi cờ bật (hiếm, một lần mỗi lần cột đổi kích thước; cùng đường với listener `resize` vốn có). Callback `ResizeObserver` được tạo một lần ở khởi tạo, không tạo hàm mới mỗi khung. Khi cờ tắt, đường cũ không đổi (đọc hai số và so sánh).
- Ràng buộc: sản phẩm chỉ đổi hud.ts (cờ + chú thích) và toastQueue.ts (chỉ chú thích); không đổi giao thức/schema/CSS; .claude, CLAUDE.md, package-lock.json không đổi; không `git stash`; không tiến trình nền; cổng 2567 trống.
