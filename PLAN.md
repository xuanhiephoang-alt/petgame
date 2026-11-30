# PLAN: T38 `npm run typecheck` không kiểm file e2e

Code đọc ở `70cde91` ("Mark T41 done, extend T41b, start T38"). Nguồn:
- dòng T38 trong `TASKS.md`;
- `package.json` (script `typecheck`: `tsc -p packages/shared && tsc -p packages/server && tsc -p packages/client`);
- `tsconfig.base.json`, `packages/*/tsconfig.json`;
- `playwright.config.ts`, `scripts/chromium.mjs`, `tests/e2e/*.ts` (7 spec);
- `.github/workflows/ci.yml`.

**Người làm: coder.**

**Không được sửa** `tests/e2e/multiplayer.spec.ts`, `packages/client/src/game/labelLayout.ts`, `labelLayout.test.ts`. Không chạy `git stash` (pop, apply, drop).

## Đã chạy thử trước khi lập kế hoạch

Tsconfig tạm trong scratchpad (`…/scratchpad/t38/tsconfig.json`):
- kế thừa `tsconfig.base.json` (strict, `noUnusedLocals`, `noUnusedParameters`, `moduleResolution: Bundler`, `allowImportingTsExtensions`);
- thêm `types: ["node"]` và `lib: ["ES2022", "DOM", "DOM.Iterable"]`;
- `include` gồm `tests/e2e/*.ts` và `playwright.config.ts`.

Lệnh: `npx tsc -p <tsconfig tạm>`. Kết quả **4 lỗi ở 3 file**:

| File | Chỗ | Lỗi | Vì sao |
|---|---|---|---|
| `playwright.config.ts` | 2:39 | TS7016: không có khai báo kiểu cho `./scripts/chromium.mjs` (ngầm là `any`) | file `.mjs` không được đọc khi không bật `allowJs` |
| `tests/e2e/pwa.spec.ts` | 84:52 | TS2345: `string \| null` không gán được cho `string \| URL` | `getAttribute("src")` có thể là `null`, được truyền thẳng vào `page.evaluate` rồi `new URL(src, …)` |
| `tests/e2e/pwa.spec.ts` | 105:25 | TS2345: như trên | `await x.getAttribute("src")!`: dấu `!` gắn vào *Promise*, không phải giá trị đã `await` |
| `tests/e2e/reconnect.spec.ts` | 62:49 | TS6133: tham số `name` không dùng | `openWithSwitch(browser, name, …)` chép từ `multiplayer.spec.ts`, nơi `name` dùng cho `watch(page, name)`; bản chép không có `watch` |

**`tests/e2e/multiplayer.spec.ts`: 0 lỗi.** `buttons.spec.ts`, `lobby.spec.ts`, `rejoin.spec.ts`, `toasts.spec.ts`: 0 lỗi.

Thêm `allowJs: true` (`checkJs: false`) thì lỗi của `playwright.config.ts` hết. `tsc` đọc `scripts/chromium.mjs` và lấy kiểu từ JSDoc của nó (`@param`, `@returns`). Còn 3 lỗi. `--listFilesOnly` cho đúng 9 file của repo: 7 spec, `playwright.config.ts`, `scripts/chromium.mjs`.

**Bản T63 đang cất.** Đã lấy bằng lệnh chỉ đọc `git show 'stash@{0}':tests/e2e/multiplayer.spec.ts` vào scratchpad. `stash@{1}` có cùng nội dung file đó (`cmp`). Kiểm bằng cùng tuỳ chọn, ánh xạ `@playwright/test` và `@colyseus/sdk` về `node_modules` của repo: **0 lỗi**. Khi T63 được trả lại, typecheck mới cũng sẽ qua với bản spec của nó (bản cất hiện tại). Mọi thay đổi sau này cho T63 cũng phải qua typecheck.

**Kết luận:** `multiplayer.spec.ts` không có lỗi, nên **được kiểm như mọi file**, không loại trừ. Không cần chọn giữa (a) và (b), không có phần nào chờ Q1.

**Thời gian:** `npm run typecheck` hiện mất 7,4 s (đo trên container). Riêng lần `tsc` cho e2e mất khoảng 2,0 s (cả `multiplayer.spec.ts` 3 400 dòng). Tổng khoảng 9,5 s.

## Mục tiêu

Lỗi kiểu trong spec e2e và `playwright.config.ts` bị bắt ở `npm run typecheck` (và ở CI, bước "typecheck" chạy trước mọi thứ), thay vì chỉ lộ ra lúc Playwright chạy, hoặc không bao giờ lộ.

## Phạm vi

**Làm:**
- `tests/e2e/tsconfig.json`;
- script `typecheck` thêm một `tsc`;
- sửa 3 lỗi ở `pwa.spec.ts` và `reconnect.spec.ts`;
- tài liệu.

**KHÔNG làm:**
- không sửa `multiplayer.spec.ts`;
- không thêm dependency;
- không đổi `tsconfig.base.json`, tsconfig của các package hay `playwright.config.ts` (lỗi của nó chữa bằng `allowJs`);
- không viết file `.d.ts` cho `scripts/chromium.mjs` (sẽ lệch khi JS đổi; JSDoc đã đủ);
- không kiểm kiểu các `scripts/*.mjs` khác (ngoài phạm vi; `checkJs: false`).

## Thiết kế

### `tests/e2e/tsconfig.json` (mới)

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "types": ["node"],
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "allowJs": true,
    "checkJs": false
  },
  "include": ["*.ts", "../../playwright.config.ts"]
}
```

**Vì sao từng phần:**
- **Kế thừa `tsconfig.base.json`:** cùng `strict`, `noUnusedLocals`, `noUnusedParameters`, `moduleResolution: "Bundler"`, `module: "ESNext"`, `allowImportingTsExtensions`, `noEmit`, `skipLibCheck` như ba package, đúng yêu cầu "khớp phần còn lại của repo". Spec import `@playwright/test` và `@colyseus/sdk` bằng tên gói; `Bundler` tìm chúng trong `node_modules` của repo (tsconfig nằm trong repo nên không cần `typeRoots`).
- **`types: ["node"]`:** spec dùng `Buffer`, `process`, `node:` (ví dụ `pngSize` trong `pwa.spec.ts`).
- **`lib` có `DOM`:** thân các `page.evaluate` chạy trong trang và dùng `document`, `window`, `performance`.
- **Kiểu của Playwright:** lấy từ chính gói `@playwright/test` 1.56.1 (`index.d.ts`, đã có trong `node_modules`), qua `import`. Không cần `types` riêng.
- **`allowJs` + `checkJs: false`:** để `playwright.config.ts` import `./scripts/chromium.mjs` có kiểu (lấy từ JSDoc), mà không kiểm lỗi bên trong file JS.

**Playwright có đọc tsconfig này không:** Playwright tự dịch TypeScript và chỉ đọc `paths`/`baseUrl` của tsconfig gần nhất. File này không có hai trường đó, nên cách Playwright chạy spec không đổi. Tester chạy lại toàn bộ e2e để chắc.

### Script `typecheck` (`package.json`)

`"typecheck": "tsc -p packages/shared && tsc -p packages/server && tsc -p packages/client && tsc -p tests/e2e"`

**CI:** `.github/workflows/ci.yml` đã chạy `npm run typecheck` ở job đầu (trước `npm test`, `npm run build`), nên tự có, không sửa CI. Job e2e chạy riêng sau đó; lỗi kiểu giờ dừng CI trước khi tốn mấy phút e2e.

### Sửa 3 lỗi

- **`tests/e2e/pwa.spec.ts`, bước (g)** (khoảng dòng 82-85): đọc `src` ra trước, kiểm nó có, rồi mới truyền vào `evaluate`:
  ```ts
  const src = await page.locator("script[type=module][src]").first().getAttribute("src");
  expect(src, "the lobby's module script").toBeTruthy();
  const sizes = await page.evaluate((src) => { … new URL(src, location.href) … }, src!);
  ```
  Nếu thẻ không có `src`, test hỏng rõ ràng chứ không ném lỗi `new URL(null)` khó hiểu.
- **`pwa.spec.ts`, bước (d)** (khoảng dòng 105): `new URL((await page.locator(…).first().getAttribute("src"))!, BUILT)`. Đặt ngoặc để `!` gắn vào giá trị đã `await`. Lúc chạy không đổi gì.
- **`tests/e2e/reconnect.spec.ts`, `openWithSwitch`:** bỏ tham số `name` (bản chép không dùng nó) và bỏ đối số đó ở 2 chỗ gọi. Sửa JSDoc nếu có nhắc. Không đặt `_name`: tham số giữ lại mà không làm gì chỉ để giống bản gốc là thêm việc cho T16. T16 gom helper thì dùng chữ ký của bản gốc.

Sau ba sửa này, `tsc -p tests/e2e` không còn lỗi (đã kiểm: chỉ còn đúng 3 lỗi này sau khi bật `allowJs`).

## Kế hoạch triển khai

1. Tạo `tests/e2e/tsconfig.json` như Thiết kế.
2. `package.json`: thêm `&& tsc -p tests/e2e` vào `typecheck`.
3. Sửa `pwa.spec.ts` (2 chỗ) và `reconnect.spec.ts` (`openWithSwitch` và 2 chỗ gọi).
4. **Tài liệu:**
   - `CLAUDE.md`, bảng "Lệnh", dòng "Kiểm tra kiểu": thêm "(cả `tests/e2e` và `playwright.config.ts`)". CLAUDE.md do agent chính sửa; coder ghi đề xuất vào `PROGRESS.md` nếu không được phép sửa.
   - `docs/architecture.md`: ở dòng `npm run test:e2e` (hoặc mục kiểm thử) thêm "Spec e2e và `playwright.config.ts` được kiểm kiểu bằng `npm run typecheck` qua `tests/e2e/tsconfig.json` (kế thừa `tsconfig.base.json`, thêm `types: node`, `lib` có DOM, `allowJs` cho `scripts/chromium.mjs`)".
5. `npm run typecheck` (sạch, ghi thời gian), `npm test`, `npm run test:e2e` (toàn bộ, để chắc tsconfig mới không đổi cách Playwright chạy và hai spec đã sửa vẫn qua).

## Giao thức

Không liên quan: không đổi code sản phẩm.

## Test

Không có test mới. Bằng chứng là chính `npm run typecheck` bắt được lỗi, qua các đột biến dưới đây.

### Đột biến cho tester

Tất cả tạm thời, **không bao giờ trên `multiplayer.spec.ts`**: hoàn tác, kiểm bằng `sha256sum` hoặc `git diff --stat`, ghi lệnh và kết quả vào `PROGRESS.md`.

| # | Đột biến | `npm run typecheck` phải |
|---|---|---|
| M1 | thêm `const n: number = "a";` vào `tests/e2e/lobby.spec.ts` | hỏng, chỉ đúng file và dòng đó |
| M2 | thêm một biến không dùng (`const unused = 1;`) vào `tests/e2e/toasts.spec.ts` | hỏng (`noUnusedLocals`) |
| M3 | đổi `chromiumLaunchOptions()` thành `chromiumLaunchOptions(42)` trong `playwright.config.ts` | hỏng (kiểu lấy từ JSDoc của `scripts/chromium.mjs`). Nếu không hỏng, ghi rõ và kiểm lại `allowJs` |
| M4 | trả `pwa.spec.ts` về dạng cũ (bỏ hai sửa) | hỏng ở hai chỗ |
| M5 | bỏ `&& tsc -p tests/e2e` khỏi script | qua (chứng minh M1-M4 bị bắt là nhờ bước mới) |

**`multiplayer.spec.ts` có được kiểm không:** `npx tsc -p tests/e2e --listFilesOnly | grep multiplayer.spec.ts` phải in ra đường dẫn. Không cần sửa file đó để chứng minh.

**Bản T63:** tester chạy lại phép kiểm của mục "Đã chạy thử" trên bản cất. Lấy file bằng `git show 'stash@{0}':tests/e2e/multiplayer.spec.ts` vào scratchpad; không pop, không apply. Kiểm bằng tsconfig tạm dùng cùng tuỳ chọn với `tests/e2e/tsconfig.json`, cộng `paths` trỏ `@playwright/test` và `@colyseus/sdk` về `node_modules` của repo. Ghi "0 lỗi" (hoặc danh sách) vào `PROGRESS.md`.

## Tiêu chí hoàn thành

- [ ] `tests/e2e/tsconfig.json` đúng như Thiết kế; `npm run typecheck` chạy thêm `tsc -p tests/e2e` và sạch.
- [ ] 7 spec, `playwright.config.ts` và `scripts/chromium.mjs` nằm trong danh sách file của lần kiểm đó (`--listFilesOnly`), kể cả `multiplayer.spec.ts` (không sửa).
- [ ] 3 lỗi ở `pwa.spec.ts` và `reconnect.spec.ts` đã sửa, không đổi hành vi test.
- [ ] M1-M5 cho đúng kết quả; bản T63 đang cất kiểm ra 0 lỗi (ghi trong `PROGRESS.md`).
- [ ] `npm test`, `npm run test:e2e` qua.
- [ ] Thời gian `npm run typecheck` ghi lại (trước khoảng 7,4 s, sau khoảng 9,5 s).
- [ ] `git diff --stat` chỉ có `package.json`, `tests/e2e/tsconfig.json`, `tests/e2e/pwa.spec.ts`, `tests/e2e/reconnect.spec.ts`, tài liệu (cộng `PLAN.md`, `PROGRESS.md`). Không có `multiplayer.spec.ts`, `labelLayout.ts`, `labelLayout.test.ts`.

## Rủi ro, câu hỏi mở

Không có mục CHẶN.

1. **T63 khi được trả lại:** bản cất hôm nay qua typecheck. Nếu Q1 dẫn tới sửa thêm spec đó, lần sửa ấy phải giữ typecheck sạch, như mọi code khác.
2. **Playwright và tsconfig mới:** Playwright đọc tsconfig gần spec chỉ để lấy `paths`/`baseUrl`; file mới không có hai trường đó. Toàn bộ e2e chạy lại (bước 5) để chắc.
3. **TypeScript 7:** `tsconfig.base.json` hiện không dùng tuỳ chọn bị bỏ (như `baseUrl`), và file mới cũng không thêm.

## Đề xuất cho `TASKS.md`

- Ghi chú cho T63/Q1: `multiplayer.spec.ts` giờ được typecheck kiểm; bản đang cất đã kiểm 0 lỗi.
- Ghi chú cho T16: khi gom helper e2e vào một module chung, module đó nằm trong `tests/e2e` nên tự được kiểm.
