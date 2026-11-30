# PROGRESS: T38 Kiểm kiểu spec e2e và cấu hình Playwright

## Vòng 1: coder
- [x] `tests/e2e/tsconfig.json` (mới): kế thừa `tsconfig.base.json`, `types: ["node"]`, `lib` ES2022 + DOM + DOM.Iterable, `allowJs` với `checkJs: false`, `include: ["*.ts", "../../playwright.config.ts"]` (đúng như kế hoạch).
- [x] `package.json`: `typecheck` thêm `&& tsc -p tests/e2e`.
- [x] Sửa 3 lỗi (chạy `tsc -p tests/e2e` lần đầu cho đúng 3 lỗi của kế hoạch):
  - `pwa.spec.ts` bước (g): đọc `src` ra biến `entrySrc`, `expect(entrySrc, "the lobby's module script").toBeTruthy()`, rồi truyền `entrySrc!` vào `evaluate`.
  - `pwa.spec.ts` bước (d): `!` đặt sau `await (…)` bằng ngoặc.
  - `reconnect.spec.ts`: bỏ tham số `name` không dùng của `openWithSwitch` và hai đối số `"Drifter"`, `"Phone"` ở hai chỗ gọi.
- [x] `CLAUDE.md`: chỉ sửa đúng một dòng của bảng lệnh, "Kiểm tra kiểu (cả spec e2e và `playwright.config.ts`)". `docs/architecture.md`: một dòng về `tests/e2e/tsconfig.json` trước dòng `npm run test:e2e`.
- Thời gian `npm run typecheck`: trước 7,5 s (`real`), sau 9,4 s (thêm khoảng 1,9 s cho `tsc -p tests/e2e`).
- `npx tsc -p tests/e2e --listFilesOnly` có `multiplayer.spec.ts` cùng `buttons`, `lobby`, `pwa`, `reconnect`, `rejoin`, `toasts`, `playwright.config.ts` và `scripts/chromium.mjs`.
- Lệch kế hoạch: không có. Chưa kiểm bản T63 cất (việc của tester, theo kế hoạch).
- Lệnh đã chạy: typecheck ✓ (sạch), `npm test` ✓ (830 test), build ✓, `npm run test:e2e` ✓ (77 passed; flake `boss bar (phone upright, notch)` không xảy ra, tsconfig mới không đổi cách Playwright chạy). Không đụng `multiplayer.spec.ts`, `labelLayout*`, `.claude/settings.json`; không dependency mới; không commit; không `git stash`.

## Kiểm thử vòng 1 (T38): PASS
- typecheck ✓ (sạch; `npm run typecheck` mất 10,0 s `real` trên máy này lúc đo, gồm bước `tsc -p tests/e2e`; coder đo 7,5 s trước và 9,4 s sau)   test ✓ (51 file, 830 test)   build ✓   e2e ✓ (77/77; tsconfig mới không đổi cách Playwright chạy; boss bar không flake)   photo3d (không chạy)
- `npx tsc -p tests/e2e --listFilesOnly` (bỏ `node_modules`): `buttons`, `lobby`, `multiplayer`, `pwa`, `reconnect`, `rejoin`, `toasts` (7 spec, kể cả `multiplayer.spec.ts`), `scripts/chromium.mjs`, `playwright.config.ts`.
- Đột biến (hoàn tác bằng bản sao, diff khớp; không đụng `multiplayer.spec.ts`): M1 (`const n: number = "a";` ở `lobby.spec.ts`) -> typecheck hỏng đúng `lobby.spec.ts(246,7)` (TS2322, và TS6133); M2 (`const unused = 1;` ở `toasts.spec.ts`) -> hỏng `toasts.spec.ts(147,7)` TS6133; M3 (`chromiumLaunchOptions(42)`) -> hỏng `playwright.config.ts(12,42)` TS2345 (kiểu lấy từ JSDoc của `scripts/chromium.mjs`, nên `allowJs` có tác dụng); M4 (trả `pwa.spec.ts` về dạng cũ) -> hỏng ở hai chỗ `pwa.spec.ts(84,52)` và `(105,25)` TS2345; M5 (bỏ `&& tsc -p tests/e2e`, cùng lỗi M1 còn trong cây) -> `npm run typecheck` thoát 0 (chứng minh M1-M4 bị bắt là nhờ bước mới).
- Bản T63 đang cất: lấy bằng `git show 'stash@{0}':tests/e2e/multiplayer.spec.ts` vào scratchpad (3492 dòng, khác bản HEAD 315 dòng; `stash@{1}` giống hệt file đó); tsconfig tạm cùng tuỳ chọn với `tests/e2e/tsconfig.json` cộng `paths` về `node_modules` của repo (và `ignoreDeprecations` cho `baseUrl`): `tsc` thoát 0, **0 lỗi**; kiểm chứng tsconfig tạm thật sự kiểm file đó: thêm một dòng `const q: number = "z";` thì báo lỗi, rồi hoàn lại. Không pop, apply hay drop stash; `git stash list` còn 2 mục.
- Ba bản sửa không đổi điều test kiểm: `pwa.spec.ts` (g) vẫn đọc `src` bằng cùng bộ chọn `script[type=module][src]` rồi đo `encodedBodySize`/`decodedBodySize` của đúng phần tử đó (chỉ thêm một `expect(entrySrc).toBeTruthy()` trước, chặt hơn chứ không nới); (d) chỉ đổi vị trí dấu `!` sang giá trị đã `await` (lúc chạy giống hệt); `reconnect.spec.ts` bỏ tham số `name` không dùng của `openWithSwitch` (đã bắt `noUnusedParameters`) và hai đối số truyền vào, không đổi gì khi chạy. Cả hai spec chạy xanh trong lần e2e đầy đủ.
- Ràng buộc: `multiplayer.spec.ts`, labelLayout, `.claude/`, `package-lock.json` không đụng; `git diff` chỉ có `CLAUDE.md` (một dòng), `package.json`, `tests/e2e/tsconfig.json` (mới), `pwa.spec.ts`, `reconnect.spec.ts`, `docs/architecture.md`; không thêm test mới (đột biến đều bị bắt); `git stash list` còn 2 mục. Không commit.
