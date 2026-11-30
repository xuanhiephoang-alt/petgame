PASS
# REVIEW: T38 Kiểm kiểu spec e2e và cấu hình Playwright, vòng 1

## Kết luận
Đúng PLAN.md. `npm run typecheck` nay kiểm cả 7 spec e2e (kể cả `multiplayer.spec.ts`, không sửa) và `playwright.config.ts`, không kéo thêm file nào ngoài `scripts/chromium.mjs`. Ba chỗ sửa không nới test nào, và CI tự có bước kiểm mới. Tôi đã chạy lại: `npm run typecheck` sạch; `npx tsc -p tests/e2e --listFilesOnly` (bỏ `node_modules`) cho đúng 9 file: 7 spec, `playwright.config.ts`, `scripts/chromium.mjs`.

## Lỗi phải sửa
Không có.

## Đã kiểm

### `tests/e2e/tsconfig.json`
- **`extends`:** kế thừa `tsconfig.base.json`, tức cùng `strict`, `noUnusedLocals`, `noUnusedParameters`, `Bundler`, `allowImportingTsExtensions`, `isolatedModules`, `noEmit`, `skipLibCheck` như ba package.
- **`types: ["node"]`** và **`lib`** (ES2022, DOM, DOM.Iterable): đủ cho `Buffer`, `node:` và thân các `page.evaluate`.
- **`allowJs` với `checkJs: false`:** `scripts/chromium.mjs` chỉ được nạp vì `playwright.config.ts` import nó, và kiểu lấy từ JSDoc (M3 chứng minh). Lỗi bên trong file JS không bị kiểm. `include` chỉ có `*.ts` cùng thư mục và `playwright.config.ts`, nên không có `scripts/*.mjs` nào khác lọt vào.
- **`include: ["*.ts", …]`:** khớp mọi spec ở gốc `tests/e2e`. Một module helper chung sau này (T16) nằm ở đó cũng tự được kiểm; module trong thư mục con thì được kéo vào qua `import`.
- **Playwright:** tự dịch TypeScript và chỉ đọc `paths`/`baseUrl` của tsconfig gần nhất. File mới không có hai trường đó, nên cách chạy không đổi. Tester chạy e2e 77/77.
- **Vitest:** chỉ gom `packages/**/src/**/*.test.ts` và `scripts/**/*.test.mjs`, nên không đụng tsconfig này.
- **Không dependency mới:** `@playwright/test` (1.56.1), `@types/node`, `typescript` đều đã là devDependency gốc. CI cài bằng `npm ci`, nên bước typecheck trên CI có đủ kiểu.

### Ba chỗ sửa: đúng, không nới test
- **`pwa.spec.ts` bước (g):** đọc `src` ra biến, thêm `expect(entrySrc, "the lobby's module script").toBeTruthy()` rồi mới `evaluate`. Chặt hơn trước: thiếu `src` thì hỏng rõ ràng, không ném `new URL(null)`.
- **`pwa.spec.ts` bước (d):** chỉ dời `!` vào sau giá trị đã `await`. Lúc chạy y hệt.
- **`reconnect.spec.ts`:** bỏ tham số `name` không dùng của `openWithSwitch` và hai đối số ở hai chỗ gọi. Lúc chạy không đổi gì (tham số đó chưa từng được dùng).

### `CLAUDE.md`
Đúng một dòng của bảng "Lệnh" đổi: "Kiểm tra kiểu (cả spec e2e và `playwright.config.ts`)". `git diff --stat` cho `1 insertion, 1 deletion`. Nội dung đúng với script mới.

### CI
- `.github/workflows/ci.yml` đã chạy `npm run typecheck` ngay sau `npm ci`, trước `npm test` và `npm run build`. Không cần sửa CI.
- Lỗi kiểu ở spec nay dừng CI trước job e2e tốn vài phút.
- Thời gian typecheck tăng khoảng 2 s (coder 7,5 → 9,4 s; tester 10,0 s).

### Tài liệu
Dòng mới trong mục Kiểm thử của `docs/architecture.md` đúng với tsconfig.

### Ràng buộc
- Không đổi `multiplayer.spec.ts`, `labelLayout*`, `.claude/`, `package-lock.json`, `playwright.config.ts`, `tsconfig.base.json`.
- Bản T63 đang cất kiểm ra 0 lỗi theo cùng tuỳ chọn. Tester đọc bằng `git show`, không pop, không apply.
- `git stash list` còn 2 mục.

## Góp ý không bắt buộc (có thể đưa vào TASKS.md)
1. **Ghi chú cho T63/Q1:** `multiplayer.spec.ts` nay được typecheck kiểm. Bản đang cất qua 0 lỗi; lần sửa sau phải giữ sạch.
2. **Ghi chú cho T16:** module helper e2e chung đặt trong `tests/e2e` thì tự được kiểm. Khi gom, dùng chữ ký `openWithSwitch(browser, name, …)` của `multiplayer.spec.ts` (bản trong `reconnect.spec.ts` đã bỏ `name`).
3. **(Tuỳ chọn) Kiểm kiểu các `scripts/*.mjs` khác** bằng `checkJs` cho vài file có JSDoc, như `shotsLib.mjs`, `precompressLib.mjs`. Ngoài phạm vi T38; nên làm riêng, vì có thể lộ nhiều lỗi JSDoc.
