# PROGRESS: T16 E2E chạy trên bản build thay vì Vite dev

## Vòng 1: coder
- [x] Bước 0, đo "trước" (HEAD `02ed836`, cây sạch, cổng 2567 và 5173 trống): xem bảng dưới.
- [x] Bước 1: `tests/e2e/helpers.ts` (mới, ngay trong `tests/e2e/`): `SERVER`, `LOBBY_SCRIPT` (`/build/index-<hash>.js`), `LOBBY_SLOW_MS`, `BUILD_DIR`, `lobbyTags(html)`. Không gọi `test`/hook ở cấp module.
- [x] Bước 2 (một lần): `playwright.config.ts` (`baseURL` 2567, một webServer dạng object, chú thích vì sao không có Vite và vì sao chặn service worker); `tests/e2e/multiplayer.spec.ts` (chỉ các dòng của kế hoạch: import `LOBBY_SCRIPT`/`LOBBY_SLOW_MS` từ `helpers.ts` và xoá khai báo cục bộ, chú thích `watch`, bỏ lọc `[vite]`, chú thích dòng "Vite serves it at…", `PIXI_ENV_CHUNK`, JSDoc `openWithSwitch`); `tests/e2e/lobby.spec.ts` (bỏ `VITE`/`BUILT`/`ENTRY`, một biến thể của test "browser without modules", đường tương đối, `oldBrowserPage(browser, options)`, `holdEntry(page)`); `tests/e2e/pwa.spec.ts` (bỏ test "Vite dev registers no service worker", `BUILT` thành `SERVER` từ `helpers.ts`, giữ bước (g)); `packages/client/src/pwa/register.ts` (chỉ chú thích).
- [x] Bước 3: `tests/e2e/lobby.spec.ts` thêm test `lobby: a preloaded chunk that cannot load says so at once, keeps the invite, and Tải lại opens the lobby` (canh giữ `LOBBY_SCRIPT`, chặn `preloads[0]`, kiểm thẻ lỗi, focus `#reload-btn`, bỏ chặn rồi Enter). Số request bị chặn thật: **2** (cùng chunk `/build/CanvasPool-….js`, ở cả 3 lần chạy); entry trả 200.
- [x] Bước 4: `docs/architecture.md` theo mục "Tài liệu" của PLAN (dòng e2e, Helper, Cắt mạng, `watch`, "không sửa file khi e2e chạy", dòng service worker). Không sửa `CLAUDE.md`, `.claude/`.
- [x] Bước 5: đo "sau" cùng lệnh, cùng số worker.

### Thời gian (cùng lệnh `npx playwright test --reporter=list,json`, máy 4 nhân, 2 worker mặc định)
| | Trước | Sau |
|---|---|---|
| Số worker | 2 | 2 |
| Số test | 79 (79 qua) | 78 (78 qua) |
| Dòng tổng của Playwright | 9.2m | 8.6m |
| Thời gian thật (hiệu `date`) | 554 s | 519 s (93,7 %) |
| `stats.duration` trong JSON | 553,4 s | 518,6 s |
| Tổng `duration` các test | 722,2 s | 676,3 s |

Sau ≤ 110 % trước: đạt (nhanh hơn khoảng 6 %). Số "trước" gồm cả 2 test đã bỏ và một test thêm ở "sau", nên không so từng test.

### Kiểm
- `npm run typecheck` ✓ (gồm `tests/e2e`), `npm test` ✓ (51 file, 834 test), `npm run build` ✓.
- `npm run test:e2e` (lệnh đo "sau"): 78 passed, 0 failed; flake `boss bar (phone upright, notch)` không xảy ra, nên không phải chạy lại.
- Trong lúc suite chạy (sau 60 s): dò 5173 cho `ECONNREFUSED`, 2567 `OPEN`.
- `grep -rnE "5173|VITE" tests/e2e` không ra gì. (`grep -i` ra chữ "invite"; chữ "Vite" còn lại duy nhất trong `tests/e2e` là chú thích `assetsDir` ở `helpers.ts`, và dòng "Vite dev never registers one" ở `pwa.spec.ts`, theo chữ của PLAN.) `LOBBY_SCRIPT =` và `LOBBY_SLOW_MS =` chỉ khai báo ở `helpers.ts`.
- `npx playwright test lobby.spec.ts pwa.spec.ts --repeat-each=3 --workers=1`: 18/18.
- Chưa chạy: `-g "lobby:" --repeat-each=2 --workers=1` và đột biến M1-M8 (việc của tester).

### Lệch kế hoạch
- Không có lệch về hành vi. Hai chi tiết nhỏ: test `modulepreload` không in số request (số đo ghi ở trên, không để `console.log` trong test); `lobbyTags` dùng `match` một regex cho cả `<script>` và `<link>` rồi phân loại theo thẻ.
- Ghi chú: giữa chừng một lệnh Python sửa file chạy dở (lỗi `ValueError` do chạy lại), đã sửa tiếp bằng lệnh khác; kết quả cuối khớp kế hoạch (đã xem `git diff`).
- Sao lưu: `/tmp/claude-0/s/327752083339/scratchpad/t16-backup/` (`t16.patch`, `helpers.ts`). Không commit, không `git stash`, không dependency mới.

## Kiểm thử vòng 1 (T16): PASS
- typecheck ✓ (gồm `tests/e2e`; `tsc -p tests/e2e --listFilesOnly` có `helpers.ts`)   test ✓ (834, 51 file)   build ✓   e2e ✓ (78 qua, 2 worker, 518 s thật, dòng tổng 8.6m; coder: trước 554 s, sau 519 s)   photo3d (không chạy)
- Tiêu chí hoàn thành: [x] một webServer ở 2567, `baseURL` 2567  [x] `grep -rnE "5173|VITE" tests/e2e` rỗng  [x] giữa lúc chạy dò 5173 = ECONNREFUSED, 2567 OPEN  [x] 78 test; flake `boss bar (phone upright, notch)` không xảy ra  [x] `-g "lobby:" --repeat-each=2 --workers=1`: 28/28  [x] `pwa.spec.ts --repeat-each=3`: 3/3  [x] CLAUDE.md, `.claude/`, `package-lock.json` không đổi; stash rỗng
- Đột biến (mỗi cái hoàn tác từ bản sao, `diff` sạch):
  - M1 (`baseURL` 5173): `lobby pwa toasts` 7 hỏng (`ERR_CONNECTION_REFUSED`/`ERR_ABORTED`), 1 qua (test không mở trang: có thể là ca `modulepreload`, chỉ dùng `request`; không phải lỗi).
  - M2 (`LOBBY_SCRIPT` -> `/src/main.ts`): 5 test `lobby:` hỏng (`Tải lại stays whole`, ca `modulepreload`, 3 test trong `multiplayer.spec.ts`: nothing is sent, a script that cannot load, slow network). Test "without modules" vẫn qua như PLAN đã dự báo.
  - M3 (regex quá rộng): ca `modulepreload` hỏng ở canh giữ "LOBBY_SCRIPT must match only the entry chunk".
  - M4 (`preloads[0] + "x"`): ca `modulepreload` hỏng (thẻ lỗi hidden, `toBeVisible`).
  - M5 (bỏ `addEventListener("error")`): `Tải lại stays whole`, ca `modulepreload`, "a script that cannot load" hỏng.
  - M6 ("Đang tải..!"): `lobby: nothing is sent` hỏng (Expected "Đang tải...", Received "Đang tải..!"): server phục vụ bản build của cây làm việc.
  - M7 (bỏ `PROD` guard): unit `register.test.ts > does nothing outside a production build` hỏng, nên bỏ test e2e Vite dev là an toàn.
  - M8 (`const n: number = "a"` trong `helpers.ts`): `npm run typecheck` báo `tests/e2e/helpers.ts(35,7) TS2322`.
- Không có lỗi. Không thêm test (mọi đột biến đều bị bắt).
