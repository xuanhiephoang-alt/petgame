# T95: dọn nhỏ sau T31

## Vòng 1 (coder)
- [x] Bước 0: viết E3 trước, chạy trên code chưa sửa: hỏng ở bước 8, `expect.poll` (1500 ms) đếm toast nhận 2, cần 1. 390×915 vừa 2 toast (không phải đổi chiều cao bắt đầu).
- [x] Bước 1: `packages/client/src/game/stage.ts`: lưu `parent` trong `init`; `liveHeight()` và `liveZoom()`.
- [x] Bước 2: `packages/client/src/game/hudBridge.ts` dùng `liveHeight()`/`liveZoom()` cho vị trí tên; `packages/client/src/ui/hud.ts` chỉ thêm chú thích.
- [x] Bước 3: `packages/client/src/ui/toastQueue.test.ts`: unit "with the waiting line full..." (hiện B, chờ D E F A, A có `at` 100).
- [x] Bước 4: `packages/server/src/rooms/GameRoom.test.ts`: test phần thưởng trùm tách thành hai `it` với `defeat` ở cấp `describe("boss")`; bỏ `cleanup` tay; câu kiểm không đổi.
- [x] Bước 5: `docs/architecture.md`: vế "ghim" đứng trước mệnh đề T100c, thêm câu T95; mục `stage.ts` thêm `liveHeight`/`liveZoom`.
- [x] Bước 6: E3 trong `tests/e2e/multiplayer.spec.ts` (sau E2).
- Lệch kế hoạch: bước 4 của E3 (đo cột) đo chiều rộng cột và chiều cao tới hết ô nhiệm vụ, không đo cả `.hud-left`, vì cột gồm cả toast, nên chiều cao đổi khi toast về hàng chờ (lần đầu đo cả cột, test tự hỏng ở câu "column changed size"). Ý nghĩa như plan: phần cột không do toast quyết định không đổi cỡ.
- Đột biến (đã hoàn tác, `cmp` sạch):
  - M1 (hudBridge về `stage.height`/`zoom`): E3 hỏng ở bước 8 (nhận 2, cần 1).
  - M2 (bỏ listener `resize` của cửa sổ): E3 hỏng ở bước 8; `toasts.spec.ts` (T31, xoay máy) vẫn qua 2/2 (cột đổi cỡ khi xoay nên cờ T100c che).
  - M3 (`liveHeight` trả `this.height`): E3 hỏng ở bước 8.
  - M4 (`shrink` enqueue với `gone.shownAt`): unit T95 hỏng (cùng 2 unit cũ của shrink hỏng).
  - M5 (đổi `sums` trong "nothing left"): chỉ `it` đó hỏng (1 failed, 2 passed), `it` "one item left" vẫn qua.
- Lệnh đã chạy: typecheck ✓; `npm test` ✓ (897); `npm run build` ✓; E3 + E2 + E1 `--repeat-each 5` 15/15 ✓; `-g "toasts|labels|boss bar"` 20/20 ✓. Chưa chạy đủ `npm run test:e2e` (tester chạy).
- Bản vá: scratchpad `t95-backup/t95.patch`. Chưa commit.

## Kiểm thử vòng 1 (T95): PASS
- typecheck ✓   test ✓ (897, 55 file)   build ✓ (qua webServer e2e)   e2e ✓ (92 qua, 11,8 phút, `--retries=0 --trace retain-on-failure`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T95.log`)   photo3d (không chạy)
- Lặp `--workers=1 --retries=0`: E1, E2 và `boss bar (` 5 biến thể x10: 70/70 (14,2 phút); E3 ("when the screen gets shorter and the column does not change...") x10: 10/10 (1,7 phút); `-g "toasts|labels" --repeat-each=3`: 54/54 (gồm E3 và T31 xoay máy). E3 ở 390x915 "vừa đúng 2 toast" (dư khoảng 6 px) không chập chờn trong các lần đo.
- E3 trên sản phẩm chưa sửa: đảo phần `hudBridge.ts` về `stage.height`/`camera.zoom` (M1) hoặc `liveHeight` trả `this.height` (M3): E3 hỏng ở `expect.poll` 1500 ms đếm toast (mong 1 nhận 2). Bản sửa: qua.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch hudBridge.ts, stage.ts, hud.ts, toastQueue.ts, GameRoom.test.ts): M1 HỎNG E3; M2 (bỏ listener `resize`) HỎNG E3 trong khi test xoay máy T31 (`toasts.spec.ts`) vẫn QUA (cột đổi cỡ khi xoay nên cờ T100c che); M3 HỎNG E3; M4 (`shrink` enqueue với `gone.shownAt`) HỎNG 3 unit (unit T95 mới và hai unit cũ của shrink/hàng chờ đầy); M5 (đổi `sums` kỳ vọng ở test "nothing left") chỉ hỏng `it` đó (1 hỏng, 1 qua), hai `it` đã tách chạy 3 lần liền đều qua.
- Đánh giá lệch của coder ở bước 4 E3 (đo cột tới hết ô nhiệm vụ, không đo cả `.hud-left`): hợp lý và vẫn chứng minh được. Cột chứa cả toast nên chiều cao đổi khi toast về hàng chờ; phần do cột quyết định (rộng, tới đáy ô nhiệm vụ) không đổi sau khi thu màn, nên `ResizeObserver` và cờ T100c không bật vì cột. Bằng chứng chính vẫn là M2: bỏ listener `resize` thì E3 hỏng (số toast kẹt ở 2), tức việc đếm lại tức thì đến từ listener chứ không phải cờ; M2 chỉ qua ở test xoay máy, đúng cái E3 được viết để phân biệt.
- `liveHeight`/`liveZoom` đọc `clientHeight`/`clientWidth` mỗi lần gọi, nhưng chỉ gọi qua `nameTop` trong `toastFit`, do `measureSlots` gọi: khi hiện toast, mỗi `roomCheckMs` (250 ms) chỉ khi có toast đang chờ, khi `resize` cửa sổ, và một lần sau khi cột đổi cỡ (T100c). Không gọi mỗi khung. `toastFit` vốn đã gọi `getBoundingClientRect` cùng lượt đo, nên không thêm layout thrash đáng kể; chỉ cùng đợt buộc layout, không xen kẽ ghi/đọc.
- Ràng buộc: cây làm việc khớp bản vá của coder sau khi hoàn tác mọi đột biến; không worktree, không `git stash`, không tiến trình nền, cổng 2567 trống; `.claude`, CLAUDE.md, package-lock.json không đổi; không thêm hay sửa test ở vòng này.
