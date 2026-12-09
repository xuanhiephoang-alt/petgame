# PROGRESS: T16b Gom helper e2e bị chép vào `tests/e2e/helpers.ts`

## Vòng 1: coder
- [x] Bước 0, đo "trước" (HEAD `975813f`, cây sạch, cổng 2567 và 5173 trống): xem bảng dưới.
- [x] Bước 1: `tests/e2e/helpers.ts` thêm đủ API của Thiết kế 1 (`contexts`, `observers`, `cleanUpAfterEach`, `watch`, `PHONE`, `newContext`, `openPage`, `enterLobby` (có `press`), `join`, `waitForWorld`, `playerCount`, `sendFrom`, `recordSends`, `observer`, `closedWorld`, `SwitchUse`, `openWithSwitch` gộp, `Target`, `touchTargets`, `expectTouchable(…, allowed)`, `panelFits`, `shownToasts`, `LONGEST_TOASTS`, `boxesOf`). Không gọi hook ở cấp module (`cleanUpAfterEach` chỉ định nghĩa).
- [x] Bước 2a `toasts.spec.ts`, 2b `buttons.spec.ts`, 2c `pwa.spec.ts` (bước (g) giữ nguyên), 2d `lobby.spec.ts` (dùng `newContext` cho cả file), 2e `touchTargets.spec.ts` (`&& t.onTop`, `openPage(browser, "/", "Ngón to", options)`), 2f `rejoin.spec.ts` (`boxesOf(page, BOXED)`), 2g `reconnect.spec.ts` (`openWithSwitch(browser, "Drifter")` / `(browser, "Phone", "/", {...})`, hai câu `expect(used.…)`). Mỗi spec chạy riêng sau khi đổi: qua. Xoá chú thích "Copied from / to be gathered".
- [x] Bước 3: `multiplayer.spec.ts`: xoá bản gốc `SERVER`, `contexts`, `observers`, `pageLog`, `afterEach`, `watch`, `openPage`, `enterLobby`, `join`, `waitForWorld`, `playerCount`, `touchTargets`, `expectTouchable`, `panelFits`, `sendFrom`, `recordSends`, `openWithSwitch`, `observer`, `closedWorld`, `shownToasts`, `LONGEST_TOASTS`; import từ `helpers.ts`; gọi `cleanUpAfterEach()`. Phần thêm vào file chỉ là khối import và lời gọi đó; mọi test giữ nguyên chữ. Chú thích "Pages render WebGL in software…" nằm ở JSDoc của `contexts`. `-g "connection:|touch targets|lobby:|toasts|eating|keys:"`: 32/32.
- [x] Bước 4: `packages/client/src/net/connection.ts` (`export` + JSDoc cho `serverUrl`), `connection.test.ts` (`describe("serverUrl")`, 4 `it`, `vi.stubEnv` cho `VITE_SERVER_URL` và `PROD`).
- [x] Bước 5: `playwright.config.ts` ghim `CLIENT_DIST` (đường dẫn tuyệt đối từ `import.meta.url`) trong `env` của webServer.
- [x] Bước 6: `docs/architecture.md` (dòng e2e, Helper, `reconnect.spec.ts`, Cắt mạng, câu "Server e2e build client…" kèm cảnh báo không build song song, cái giá của bỏ Vite dev, `CLIENT_DIST`); `docs/design/hud.md` dòng 177 (một câu).
- [x] Bước 7: đo "sau" cùng lệnh, cùng 2 worker.
- `used.flapped` ở test 1 đếm ra **1** (không phải 2), nên không cần phương án `toBeGreaterThanOrEqual`.

### Thời gian (cùng lệnh `npx playwright test --reporter=list,json`, 4 nhân, 2 worker)
| | Trước | Sau |
|---|---|---|
| Số worker | 2 | 2 |
| Số test | 78 (77 qua, 1 hỏng: flake `boss bar (phone upright, notch)`) | 78 (78 qua) |
| Dòng tổng Playwright | 8.6m | 8.5m |
| Thời gian thật | 520 s | 512 s (98,5 %) |
| `stats.duration` trong JSON | 518,8 s | 512,0 s |
| Tổng `duration` các test | 678,5 s | 663,1 s |

Flake `boss bar (phone upright, notch)` hỏng ở lần đo "trước"; chạy lại riêng một lần: qua. Ở lần đo "sau" không hỏng. Thời gian "trước" tính cả lượt hỏng; không chạy lại cả suite.

### Kiểm
- `npm run typecheck` ✓, `npm test` ✓ (51 file, 838 test: +4 `serverUrl`), `npm run build` ✓, `npx playwright test --list`: 78 test trong 8 file.
- `npm run test:e2e` (đo "sau"): 78/78. `reconnect.spec.ts --repeat-each=3 --workers=1`: 12/12.
- `grep` định nghĩa trùng (lệnh trong PLAN): rỗng. `grep -c "^cleanUpAfterEach();"`: mỗi spec đúng 1. `helpers.ts` chỉ có định nghĩa `cleanUpAfterEach`. `grep "gathered\|Copied from" tests/e2e`: rỗng.
- Đột biến (hoàn tác bằng bản sao; chưa chạy riêng `git diff` sạch cho từng cái, cuối cùng các file về đúng bản đã kiểm):
  - D1a (`pointer-events: none` trên link): test desktop **hỏng** (`a "http://localhost:2567/?q" 0x0 under div.hud-status`). D1b (bỏ `&& t.onTop`): **qua**.
  - D2 (bỏ nhánh flap): test 1 hỏng (`used.flapped` 0, mong 1). D3 (bỏ nhánh hang): test 2 hỏng ở `used.hung`; bỏ luôn câu `expect(used.hung…)` thì test 2 **qua** (lỗ hổng cũ lọt, đúng như PLAN).
  - D4 (bỏ `frozen.has(ws)` chiều server về trang): `connection: a connection that goes silent…` **hỏng** (timeout `waitForFunction`).
  - D5 (log trong hook): 5 dòng `cleanup …lobby.spec.ts` và 1 dòng `cleanup …pwa.spec.ts` trong một worker.
  - D6 (`const n: number = "a"`): typecheck hỏng ở `tests/e2e/helpers.ts`.
  - D7: (a) it 3 và 4 hỏng, (b) it 4 hỏng, (c) it 1 hỏng, (d) it 2 hỏng.
  - D8: với dòng ghim, `CLIENT_DIST=/nonexistent` pwa **qua**; bỏ dòng ghim: **hỏng**.

### Lệch kế hoạch
- Không có lệch về hành vi. Nhỏ: `lobby.spec.ts` dùng `newContext` cho mọi context của file (chọn một cách cho cả file, PLAN cho phép); các đột biến D1-D8 đã làm luôn ở đây (PLAN giao tester, nhưng bước 2e/2g/3-5 bảo chạy tại chỗ), tester có thể làm lại.
- `git diff` thân test của `multiplayer.spec.ts`: chỉ khối import và dòng `cleanUpAfterEach();`.
- Sao lưu sau từng bước: `/tmp/claude-0/s/327752083339/scratchpad/t16b-backup/` (`t16b.patch` và bản chép các file e2e). Không commit, không `git stash`, không đụng `CLAUDE.md` và `.claude/`, không dependency mới.

## Kiểm thử vòng 1 (T16b): PASS
- typecheck ✓   test ✓ (838, 51 file)   build ✓   e2e ✓ (78; lần chạy cả suite có 2 hỏng chập chờn, chạy lại riêng đều qua, xem dưới)   photo3d (không chạy)
- Hành vi không đổi: khai báo `test(...)` của 8 spec giống hệt HEAD (so từng file, trừ dòng `test.afterEach` cục bộ đã xoá); `--list`: 78 test; `grep` định nghĩa trùng rỗng; `grep -c "^cleanUpAfterEach();"` mỗi spec đúng 1; `helpers.ts` chỉ định nghĩa `cleanUpAfterEach`; `grep "gathered|Copied from"` rỗng. `git diff 189f399` thân test: chỉ `&& t.onTop`, hai `expect(used.…)`, lời gọi đổi dạng (`openWithSwitch(browser, "Drifter")`/`"Phone"`, `boxesOf(page, BOXED)`, `openPage(browser, "/", "Ngón to", options)`, `newContext`) và vài chú thích mở đầu. Bản `openWithSwitch`, `enterLobby`, `openPage`, `touchTargets`... trong `helpers.ts` khớp bản cũ.
- Đột biến (hoàn tác từ bản sao, `diff` sạch):
  - D1a hỏng (`a "http://localhost:2567/?q" 0x0 under div.hud-status`); D1b qua.
  - D2 test 1 `reconnect` hỏng (`used.flapped` 0, mong 1); D3 test 2 hỏng ở `used.hung`; bỏ luôn `expect(used.hung…)` thì 4/4 qua (lỗ hổng cũ lọt, đúng PLAN).
  - D4 `connection: a connection that goes silent…` hỏng (TimeoutError `waitForFunction` 40 s).
  - D5 `cleanup lobby.spec.ts` x5 + `cleanup pwa.spec.ts` x1 trong một worker.
  - D6 `tests/e2e/helpers.ts(396,7) TS2322`.
  - D7 a: it 3, 4 hỏng; b: it 4; c: it 1; d: it 2.
  - D8 a qua; b hỏng.
- E2E cả suite: 2 worker, 532 s thật (dòng tổng 8.8m); coder trước 520 s, sau 512 s; hơn "sau" 4 % và hơn "trước" 2,3 %, trong ngưỡng 110 %. 76 qua, 2 hỏng:
  - `boss bar (phone upright, notch)` (flake đã biết): chạy lại riêng, qua.
  - `exploring: quest tracker, minimap and opening a treasure chest` (`multiplayer.spec.ts:496`, `state.open` false): CHẬP CHỜ MỚI, chưa thấy trong số đo của coder. Thân test không đổi trong T16b; chạy lại 1 lần qua, rồi `--repeat-each=6` qua 6/6. Nghi do thời gian rương mở (server) dưới tải 2 worker, không do refactor. Nên theo dõi.
- `reconnect.spec.ts --repeat-each=5`: 20/20.
- Ràng buộc: `CLAUDE.md`, `.claude/`, `package.json`, `package-lock.json` không đổi; không dependency mới; stash rỗng, không dùng `git stash`.
- Không thêm test (mọi đột biến bị bắt).
