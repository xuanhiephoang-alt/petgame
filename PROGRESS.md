# PROGRESS: T98 E2E chờ bản vá state sau tin của server

## Vòng 1: coder
- [x] Bước 1: `tests/e2e/helpers.ts`: `FRAME`, `SwitchUse.held`, `holdState(ms, after)` trong `openWithSwitch` (hàng đợi khung state theo từng socket, khung khớp đi ngay, xả bằng `setTimeout`, bỏ qua khi `freeze`), JSDoc có mục `holdState`.
- [x] Bước 2, tái hiện trên mã cũ: R1 mở bằng `openWithSwitch` + `holdState(1500, "chestOpened")`, giữ phần đọc một lần cũ: `npx playwright test -g "exploring:" --repeat-each=3 --workers=1` **hỏng 3/3** ở `expect(state.open).toBe(true)` (nhận `false`).
- [x] Bước 3: R1 sửa (`expect.poll` tới khi `open` true, rồi đọc lại, giữ hai `expect` cũ, thêm `used.held > 0`): qua 3/3; sau đó `--repeat-each=10 --workers=1`: **10/10**.
- [x] Bước 4: R2 (`expect.poll` trên `partyOf(page).species`), R3 (`rejoin.spec.ts`, `expect.poll` trên `friend.state.players.size`), W1 và W2 (`stateBackAfterReconnect` cục bộ trong `multiplayer.spec.ts`, đặt trước `restore()`/`freeze()`, `expect.poll(stateBack)` sau toast), W3 (chờ `friend.state.players.has(twin)` rồi giữ `size` bằng 2). Các spec chạy riêng: qua (4 test multiplayer + 5 rejoin).
- [x] Bước 5: `docs/architecture.md`: câu thứ tự tin/bản vá và danh sách export ở dòng "Helper", `holdState`/`used.held` ở dòng "Cắt mạng".
- Kiểm nhanh D5 (W1): `holdState(3000, 10)` trước `restore()` và thêm `expect(__stateBack).toBe(true)` trước phần đọc: (b) giữ `expect.poll(stateBack)` qua; (a) bỏ nó **hỏng** (nhận `false`). (Chỉ thêm `holdState` mà không thêm câu kiểm `__stateBack` thì cả hai đều qua, vì state cũ trùng mong đợi, đúng như PLAN mô tả.) Đã hoàn tác bằng bản sao. D1-D4, D6, D7: để tester.
- Không tái hiện tất định: R3 (observer SDK, không qua route), W3 (như vậy).
- Lệch kế hoạch: không có. `reconnect.spec.ts` không đổi; không sửa gì trong `packages/`, `CLAUDE.md`, `.claude/`.

### Kiểm
- `npm run typecheck` ✓, `npm test` ✓ (838 test), `npm run build` ✓.
- `-g "exploring:" --repeat-each=10 --workers=1`: 10/10.
- `npm run test:e2e` (2 worker, cổng 2567 và 5173 trống trước khi chạy, không chạy gì song song): **78/78**, dòng tổng 8.8m, thời gian thật **531 s** (T16b đo 512 s; chênh nằm trong dao động giữa các lần chạy, phần thêm chắc chắn của T98 chỉ khoảng 1,5 s), tổng `duration` các test 690,2 s. Flake `boss bar (phone upright, notch)` không xảy ra.
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t98-backup/`. Không commit, không `git stash`.

## Kiểm thử vòng 1 (T98): PASS
- typecheck ✓   test ✓ (838)   build ✓   e2e ✓ (78/78)   photo3d (không chạy)
- Không sửa gì trong `packages/`; `CLAUDE.md`, `.claude/`, `package-lock.json` không đổi; stash rỗng, không dùng `git stash`.
- Cuộc đua rương (độc lập): R1 đọc một lần cũ + `holdState(1500, "chestOpened")` hỏng 3/3 (`--repeat-each=3 --workers=1`, `expect(state.open).toBe(true)` nhận false). Bản sửa: `--repeat-each=10 --workers=1` qua 10/10.
- Đột biến (hoàn tác từ bản sao, `diff` sạch):
  - D1 hỏng 3/3. D2 (`"chestOpenedX"`) hỏng ở `used.held … toBeGreaterThan(0)` (nhận 0). D3 (gửi khung state ngay, vẫn `held++`) qua 3/3, hết tái hiện.
  - D4 (R2, `holdState(4000, "questDone")`): (a) đọc `partyOf` một lần hỏng (`[]` so với `["emberpup"]`); (b) bản sửa qua.
  - D5 (W1, `holdState(3000, FRAME.JOIN_ROOM)` + `__stateBack`): (b) giữ `expect.poll(stateBack)` qua; (a) bỏ nó hỏng (nhận false). D6 (W2) cùng kết quả.
  - D7 (id chờ `"nobody"`): hỏng ở `expect.poll` (hết 5000 ms). D8 (R3): không tái hiện được, theo PLAN.
- Thân test không đổi nghĩa (`git diff 20dfa54`): mọi `expect` cũ còn nguyên; chỉ thêm `expect.poll`/chờ, `stateBackAfterReconnect`, `used.held > 0`, đổi `join` thành `openWithSwitch` + `enterLobby` ở test rương. `helpers.ts` chỉ thêm `FRAME`, `held`, `holdState`.
- E2E cả suite: 2 worker, 511 s thật (dòng tổng 8.5m), 78/78, không flake (flake `boss bar` và `exploring:` đều không xảy ra). Coder đo 531 s; T16b 512 s.
- Không thêm test (mọi đột biến bị bắt).
