# PLAN: T16 E2E chạy trên bản build thay vì Vite dev (tách T16b: gom helper e2e)

Code đọc ở `40fcf8c` ("Note the lost T63 stash; unblock T16, T20, T46b; start T16"). Nguồn:
- dòng T16, T15, T20, T38, T43, T45, T63, T83 trong `TASKS.md`; `PLAN.md` trong commit kế hoạch T83 (ghi chú `boxes`);
- `playwright.config.ts`, `tests/e2e/tsconfig.json`, cả 8 spec trong `tests/e2e/`, `.github/workflows/ci.yml`;
- `packages/server/src/http.ts` (`installRoutes`), `packages/server/src/webClient.ts` (`serveClient`, `precompressed`);
- `packages/client/index.html` (bộ canh tải T15, `<script type="module" src="/src/main.ts">`), `packages/client/vite.config.ts`
  (`assetsDir: "build"`), `src/net/connection.ts` (`serverUrl`), `src/pwa/register.ts` và `register.test.ts`;
- `docs/architecture.md` mục "Kiểm thử".

Đo và thử khi lập kế hoạch (chỉ ghi vào scratchpad, không đụng cây làm việc):
- `vite build` của client: 0,74 s, cộng `precompress`: 1,31 s (container cloud, cache ấm). 845 module gộp thành 13 chunk JS
  trong `/build/`; entry là `/build/index-<hash>.js` (711 kB, gzip 227 kB), 9 chunk `modulepreload`, `browserAll-<hash>.js`
  tải lười (đúng `PIXI_ENV_CHUNK`).
- HTML bản build: `<script type="module" crossorigin src="/build/index-….js">` nằm trong `<head>`, sau đó là 9 thẻ
  `<link rel="modulepreload" crossorigin href="/build/….js">`; các script thường (bộ canh tải, `nomodule`) giữ nguyên chỗ.
- Playwright 1.56.1 chấp nhận `import … from "./helpers.ts"` (có đuôi `.ts`) và `import.meta.url` trong spec (đã chạy thử một
  spec mẫu ở scratchpad).
- `npx playwright test --list`: 79 test trong 8 file.

## Mục tiêu

Người chơi không thấy gì khác. Đội phát triển được:
- e2e chạy trên đúng thứ người chơi nhận (bản build do server 2567 phục vụ, như `npm run play`): chunk có hash, file nén
  sẵn `.br`/`.gz`, cùng origin cho trang và WebSocket, đường `import.meta.env.PROD`;
- bỏ hẳn rủi ro Vite dev tự tải lại trang ngay sau `load` (một nguồn của lỗi T1) và socket HMR chen vào;
- mỗi trang mới chỉ tải khoảng 14 file JS thay vì khoảng 845 module rời, nên dự kiến suite nhanh hơn. Đo trước/sau.
- `LOBBY_SCRIPT` trỏ đúng script sảnh của bản build, khai báo một chỗ, kèm ca thử thiếu một chunk `modulepreload` (T15).

## Phạm vi

**T16 (nhiệm vụ này) làm:**
1. `playwright.config.ts`: `baseURL` sang `http://localhost:2567`, bỏ webServer Vite 5173, sửa chú thích.
2. Module chung mới `tests/e2e/helpers.ts`, bản đầu chỉ có: `SERVER`, `LOBBY_SCRIPT`, `LOBBY_SLOW_MS`, `lobbyTags()`, `BUILD_DIR`.
3. `multiplayer.spec.ts`: 3 test `lobby:` dùng `LOBBY_SCRIPT`/`LOBBY_SLOW_MS` từ module chung; sửa chú thích và bộ lọc nhắc
   tới Vite. Không sửa gì khác trong file này.
4. `lobby.spec.ts`: bỏ biến thể Vite dev, dùng `LOBBY_SCRIPT`/`LOBBY_SLOW_MS` chung; thêm test chặn một chunk `modulepreload`.
5. `pwa.spec.ts`: bỏ test "Vite dev registers no service worker" (unit `register.test.ts` đã giữ luật đó), `BUILT` → `SERVER`.
   Giữ nguyên bước (g).
6. Chú thích trong `packages/client/src/pwa/register.ts` (nhắc e2e trên 5173). Chỉ sửa chú thích.
7. `docs/architecture.md` mục e2e; đo thời gian cả suite trước và sau.

**T16 KHÔNG làm:**
- Không gom helper chép giữa các spec (`enterLobby`, `waitForWorld`, `openWithSwitch`, `touchTargets`...): phần đó là **T16b**
  (mục cuối). Chú thích "to be gathered in T16" trong các spec để nguyên, T16b sẽ xoá cùng bản chép.
- Không sửa `.github/workflows/ci.yml` (job e2e đã build qua webServer từ T13), không bật sourcemap, không đổi
  `vite.config.ts`, không đổi server.
- Không sửa test trùm/thông báo của `multiplayer.spec.ts` (vùng của T63), không làm mục nào của T20, T46b.
- Không sửa `CLAUDE.md`, `.claude/agents/*.md` (agent chính hoặc người dùng sửa theo chữ ở mục "Tài liệu").
- Không chạy `git stash`, không `playwright install`.

## Thiết kế

### 1. Có giữ chế độ Vite dev cho e2e không: **không**

Phương án đã cân nhắc: biến môi trường (ví dụ `PETGAME_E2E_VITE=1`) bật thêm Vite 5173 và đổi `baseURL`.
Chọn không giữ, vì:
- Ba thứ khác nhau giữa hai chế độ: đường script sảnh (`/src/main.ts` và `/build/index-*.js`), chỗ chunk PixiJS
  (`/node_modules/.vite/deps/` và `/build/`), service worker. Một chế độ CI không chạy sẽ hỏng dần mà không ai biết, và mỗi test
  `lobby:` phải viết hai nhánh.
- Không lợi gì về tốc độ: build mất khoảng 2 s và đã chạy trong webServer từ T13.
- Gỡ lỗi tại máy vẫn như cũ: `npx playwright test -g "<tên>" --headed` / `--debug` / `--ui`. Mỗi lần chạy tự build cây làm
  việc nên luôn thử đúng mã đang sửa. Muốn sửa client và xem ngay bằng mắt thì dùng `npm run dev`; nó không xung đột với
  e2e ở cổng 5173, chỉ ở cổng 2567 (như trước).
- Luật riêng của Vite dev mà e2e từng giữ đã có unit test: không đăng ký service worker (`register.test.ts`, "does nothing
  outside a production build"); URL server khi dev (`connection.test.ts`). Biến thể "dev" của test trình duyệt không có
  module chỉ thử `index.html` nguồn; người chơi không bao giờ nhận bản đó, còn luật của nguồn có `src/indexHtml.test.ts`.
- Cái giá chấp nhận: lỗi trang trong nhật ký `watch` có stack của mã đã nén (chữ lỗi vẫn đọc được). Nếu sau này cần thì
  mở việc riêng (sourcemap cho bản e2e), không làm ở đây.

### 2. Thời gian build trong CI

Job `e2e` đã chạy `npm run build` trong lệnh webServer từ T13, nên T16 không thêm bước build nào. Thay đổi duy nhất về thời
gian: không còn khởi động Vite và không còn Vite biến đổi module theo yêu cầu. Mỗi context mới (mỗi "thiết bị") là một cache
trống. Trên Vite dev, mỗi context tải khoảng 845 module qua HTTP/1.1, tối đa 6 kết nối. Trên bản build, mỗi context chỉ tải
khoảng 14 file đã nén. Build tại container: khoảng 2 s (đo ở đầu file). Tiêu chí ở mục "Tiêu chí hoàn thành": tổng thời gian
sau không quá 110 % thời gian trước (dự kiến thấp hơn).

### 3. Script sảnh có hash: `LOBBY_SCRIPT` và cách tìm

- `LOBBY_SCRIPT = /\/build\/index-[\w-]+\.js(\?.*)?$/`: hằng số đồng bộ, dùng thẳng trong `page.route`/`unroute` như bây giờ,
  đúng chữ của T15 ("chunk entry `/build/index-*.js`"). Tên `index` đến từ input `index.html` của Vite; hash của Rolldown
  gồm `[A-Za-z0-9_-]`.
- Không đọc tên chính xác từ `dist/index.html` lúc nạp module. Lúc Playwright liệt kê test (trước khi webServer build),
  `dist/` có thể chưa có, nên đọc file khi nạp module sẽ ném lỗi.
- Rủi ro của regex: một chunk tải lười khác cũng tên `index-*.js` (ví dụ sau này import động một file `index.ts`) sẽ bị giữ
  hoặc chặn nhầm. Có **canh giữ** trong test mới (mục 4): HTML có đúng một script module và nó khớp `LOBBY_SCRIPT`, không
  thẻ `modulepreload` nào khớp, và `dist/build/` có đúng một file `index-*.js`. Canh giữ hỏng thì báo rõ cách sửa (siết
  regex), thay vì để ba test `lobby:` hỏng khó hiểu.

### 4. Ca mới: thiếu một chunk `modulepreload`

Ở `lobby.spec.ts` (không cần WebGL, chạy nhanh). Tên test:
`lobby: a preloaded chunk that cannot load says so at once, keeps the invite, and Tải lại opens the lobby`

Các bước:
1. Đọc HTML: `const html = await (await request.get("/")).text()` (fixture `request` theo `baseURL`, tự giải nén).
   Gọi `lobbyTags(html)`.
2. Canh giữ (mục 3):
   - `modules` có đúng 1 phần tử và khớp `LOBBY_SCRIPT`;
   - `preloads.length > 0`;
   - không phần tử nào của `preloads` khớp `LOBBY_SCRIPT`;
   - `readdirSync(BUILD_DIR).filter((f) => /^index-[\w-]+\.js$/.test(f))` có đúng 1 phần tử.
   Mỗi `expect` có nhãn nói nên sửa gì, ví dụ `"LOBBY_SCRIPT must match only the entry chunk: tighten it"`.
3. Context desktop 1280×720, không cảm ứng (đi bằng bàn phím). `chunk = preloads[0]`.
   `const isChunk = (url: URL) => url.pathname === chunk`, đặt `page.route(isChunk, …)`: đếm `blocked++` rồi `route.abort()`.
   Ghi status của response khớp `LOBBY_SCRIPT` (`page.on("response")`).
4. `page.goto("/?room=no-such-room&quality=low")`.
5. Kiểm (mặc định `expect` chờ 5 s, ngắn hơn nhiều so với `LOBBY_SLOW_MS`, nên thẻ này đến từ lỗi tải chứ không từ hẹn giờ):
   - `#load-status` hiện, chứa "Không tải được game" và "Kiểm tra mạng", không chứa "Vẫn đang tải";
   - `#load-invite` hiện; `#reload-btn` có focus; `#join-btn` và `#name` ẩn;
   - `blocked >= 1`: test không rỗng. Không đòi đúng 1: reviewer T15 thấy 1 request, nhưng số lần trình duyệt tải lại là
     hành vi của Chromium, không phải của game. Ghi số thật vào `PROGRESS.md`;
   - status của entry là 200: chính chunk con hỏng, entry thì không.
6. `page.unroute(isChunk)`, bấm `Enter` (focus đang ở "Tải lại"), chờ `#join-btn:enabled`. Kiểm:
   - nút có chữ "Vào chơi";
   - `#load-status` ẩn;
   - `new URL(page.url()).searchParams.get("room") === "no-such-room"`.

Không có chữ hiển thị mới: dùng chữ có sẵn của bộ canh tải T15.

### 5. Các test còn lại đổi gì khi sang bản build

Đã rà từng chỗ phụ thuộc Vite dev:

| Chỗ | Trên build | Việc |
|---|---|---|
| `LOBBY_SCRIPT = /\/src\/main\.ts/` (multiplayer, 3 test `lobby:`) | Không khớp gì | Lấy từ `helpers.ts` |
| `lobby.spec.ts`: `VITE`, `ENTRY`, vòng `[VITE, BUILT]`, 3 test dùng `${VITE}` | Không có 5173 | Một biến thể, đường tương đối |
| `pwa.spec.ts`: `VITE`, test "Vite dev registers no service worker" | Không có 5173 | Bỏ test (unit đã giữ) |
| `watch()`: lọc `msg.text().startsWith("[vite]")`, chú thích "Vite messages" | Không còn tin `[vite]` | Bỏ phần lọc, sửa chú thích |
| Chú thích `PIXI_ENV_CHUNK`, `openWithSwitch` ("Vite dev server may reload…"), dòng 1612 | Sai | Sửa chú thích |
| `routeWebSocket(/:2567\//)`, `route(/:2567\/matchmake\//)` | URL vẫn chứa `:2567/` | Không đổi |
| `route("**/assets/**")`, `/assets/*/index.json`, `/assets/pals/` | `public/assets` vẫn ở `/assets/` | Không đổi |
| `PIXI_ENV_CHUNK = /\/browserAll-[\w-]+\.js/` | Có `/build/browserAll-<hash>.js` | Không đổi (đã có `expect(blocked) > 0`) |
| `window.__petgame.game.*` (hud, controls, skillBar, stage.app.ticker) | Minifier không đổi tên thuộc tính; `npm run shots` đã chạy trên build | Không đổi |
| Service worker | Bản build đăng ký; config đã chặn (`serviceWorkers: "block"`) | Sửa chú thích: giờ chặn là **bắt buộc** (câu trả lời của worker không đi qua `page.route`) |
| `/resume` (CORS) | Cùng origin | Không đổi |

## Kế hoạch triển khai

Thứ tự giữ suite xanh ở mỗi bước. Bước 2 phải làm trọn trong một lần: đổi `baseURL` mà không đổi `LOBBY_SCRIPT` thì 3 test
`lobby:` hỏng; ngược lại cũng hỏng.

**Bước 0. Đo "trước"** (coder, trước khi sửa bất cứ gì; cây sạch ở `40fcf8c` + `PLAN.md`):
```
nproc
date +%s; PLAYWRIGHT_JSON_OUTPUT_FILE=<scratchpad>/e2e-before.json npx playwright test --reporter=list,json; date +%s
```
Ghi vào `PROGRESS.md`:
- số worker, số nhân;
- số test qua/hỏng;
- thời gian Playwright in ở dòng tổng;
- thời gian thật (hiệu hai lần `date`);
- tổng `duration` của mọi test trong JSON. Tính bằng `node -e`: cộng `results[].duration` của mọi `specs[].tests[]`, đệ quy qua
  `suites`.

Flake đã biết `boss bar (phone upright, notch)` (T63): hỏng thì chạy lại riêng một lần và ghi chú; không tính vào so sánh.

**Bước 1. `tests/e2e/helpers.ts` (file mới).** Không import gì ngoài `node:url`. Chú thích JSDoc tiếng Anh. Nội dung:
```ts
/** The e2e server (playwright.config.ts): it builds the client first and serves dist/, like `npm run play`. Same as baseURL. */
export const SERVER = "http://localhost:2567";
/** The lobby script of the build: the entry chunk /build/index-<hash>.js (index.html's module tag; Vite assetsDir "build"). */
export const LOBBY_SCRIPT = /\/build\/index-[\w-]+\.js(\?.*)?$/;
/** How long index.html's load watchdog waits before it says the lobby is still loading (docs/design/multiplayer.md). */
export const LOBBY_SLOW_MS = 15_000;
/** dist/build of the client the e2e server serves (filled by `npm run build` before the server starts). */
export const BUILD_DIR = fileURLToPath(new URL("../../packages/client/dist/build/", import.meta.url));
/**
 * The scripts a built index.html loads: `modules` = src of every <script type="module">, `preloads` = href of every
 * <link rel="modulepreload">, as written. Comments are dropped first (index.html's comments mention <script>).
 */
export function lobbyTags(html: string): { modules: string[]; preloads: string[] }
```
- `lobbyTags`:
  - bỏ chú thích bằng `html.replace(/<!--[\s\S]*?-->/g, "")`;
  - duyệt mọi `<script\b[^>]*>` và `<link\b[^>]*>`;
  - đọc thuộc tính bằng `\s<tên>="([^"]*)"`, không phụ thuộc thứ tự thuộc tính.
- Đặt file ở **ngay** `tests/e2e/`, không trong thư mục con: `tests/e2e/tsconfig.json` chỉ có `"include": ["*.ts", …]`. Tên
  `helpers.ts` không khớp `testMatch` mặc định (`*.spec.ts`/`*.test.ts`), nên Playwright không coi là file test. File này
  không được gọi `test(...)` hay hook ở cấp module.
- Kiểm: `npm run typecheck`.

**Bước 2. Chuyển sang bản build (một lần, các file sau):**

`playwright.config.ts`
- `use.baseURL: "http://localhost:2567"`. Chú thích: "the built client, served by the game server like `npm run play`;
  same as SERVER in tests/e2e/helpers.ts".
- Xoá phần tử webServer thứ hai (Vite). `webServer` còn một object (giữ dạng mảng hay object đều được; chọn object cho gọn).
  Giữ nguyên `command`, `port: 2567`, `timeout`, `env`, `reuseExistingServer: false`.
- Sửa chú thích của webServer: build trước khi mở trang nào; server phục vụ bản build của cây làm việc. Không có Vite dev
  (T16): Vite dev có thể tải lại trang ngay sau `load` (lỗi T1), và bản build mới là thứ người chơi nhận.
- Sửa chú thích `serviceWorkers: "block"`: bản build đăng ký service worker (`src/pwa/register.ts`); chặn để `page.route` thấy
  mọi request và số đo không lẫn worker; `tests/e2e/pwa.spec.ts` bật lại cho context của nó.

`tests/e2e/multiplayer.spec.ts` (chỉ những dòng này)
- Xoá khai báo `LOBBY_SCRIPT` và `LOBBY_SLOW_MS` (quanh dòng 1597-1600, cả JSDoc), thêm
  `import { LOBBY_SCRIPT, LOBBY_SLOW_MS } from "./helpers.ts";` dưới các import hiện có. Giữ `SERVER` cục bộ (T16b gom).
- Dòng 1612: "(Vite serves it at /src/main.ts)" → "(the build's entry chunk, LOBBY_SCRIPT)".
- `watch` (dòng 11-41):
  - bỏ `|| msg.text().startsWith("[vite]")`;
  - chú thích dòng 11 và 27-29 bỏ "Vite messages / Vite's own messages (it reloads the page when files change)".
- `PIXI_ENV_CHUNK` (1914-1915): "Vite dev serves it from …, a build from /build/" → "the build serves it from /build/".
- JSDoc `openWithSwitch` (2067-2068): bỏ "and the Vite dev server may reload the page over its own socket".

`tests/e2e/lobby.spec.ts`
- Xoá `VITE`, `BUILT`, `LOBBY_SLOW_MS`, `ENTRY`; import `LOBBY_SCRIPT`, `LOBBY_SLOW_MS` từ `./helpers.ts`. `PHONE`, `SIZES`,
  `contexts` để nguyên (T16b).
- `oldBrowserPage(browser, options)`: bỏ tham số `origin`; matcher route là `(url) => url.pathname === "/"`.
- `holdEntry(page)`: bỏ tham số `origin`, route `LOBBY_SCRIPT`.
- Vòng `for (const origin of [VITE, BUILT])` thành **một** test tên
  `lobby: a browser without modules is told at once to update it, never that the network is slow`. Thân giữ nguyên:
  - `entryRequests` đếm theo `LOBBY_SCRIPT`;
  - `page.goto("/?room=abc123&quality=low")`.
- 3 test còn lại: mọi `${VITE}/…` thành đường tương đối `/…`, mọi `holdEntry(page, VITE)` thành `holdEntry(page)`.
- Chú thích đầu file: bỏ "(see oldBrowserPage)" nếu thừa; thêm "on the build the e2e server serves".

`tests/e2e/pwa.spec.ts`
- Xoá `VITE` và test `pwa: Vite dev registers no service worker`.
- `BUILT` → `SERVER` (import từ `./helpers.ts`); `openWithWorkers(browser, \`${SERVER}/?quality=low\`)` giữ nguyên dạng.
- Chú thích đầu file: "The built game on 2567, like every e2e test since T16. Contexts here turn service workers back on: the
  config blocks them for every other test. That Vite dev never registers one is a unit test (src/pwa/register.test.ts)."
- Bước (g) **giữ nguyên**.

`packages/client/src/pwa/register.ts` (chỉ chú thích, dòng 3)
- "(Vite dev has HMR and the e2e tests on 5173 must not see a worker)" → "(Vite dev has HMR: a worker would serve stale modules)".

Kiểm sau bước 2:
1. `npm run typecheck`.
2. `grep -rnE "5173|VITE|[Vv]ite dev" tests/e2e playwright.config.ts`: chỉ còn chú thích T16 trong `playwright.config.ts`
   giải thích vì sao không có Vite.
3. `npx playwright test lobby.spec.ts pwa.spec.ts`.
4. `npx playwright test -g "lobby:"`.

**Bước 3. Ca `modulepreload` (`lobby.spec.ts`).** Thêm test theo Thiết kế 4. Import:
- `readdirSync` từ `node:fs`;
- `BUILD_DIR`, `lobbyTags` từ `./helpers.ts`;
- fixture `request`: `async ({ browser, request }) => …`.

Context tạo bằng `browser.newContext({ viewport: { width: 1280, height: 720 } })` và đẩy vào `contexts`. Kiểm:
`npx playwright test lobby.spec.ts --repeat-each=3 --workers=1`.

**Bước 4. Tài liệu:** `docs/architecture.md`, theo mục "Tài liệu" bên dưới.

**Bước 5. Đo "sau" và chạy cả suite:** cùng lệnh bước 0, ra `e2e-after.json`, cùng máy, cùng số worker, không chạy gì nặng
song song. Ghi bảng trước/sau vào `PROGRESS.md`.

### Tài liệu

`docs/architecture.md` (coder sửa ở bước 4):
- Dòng `npm run test:e2e`:
  - danh sách spec thêm `reconnect.spec.ts`, `buttons.spec.ts` và module chung `helpers.ts`;
  - `lobby.spec.ts`: bỏ "ở cả Vite dev và bản build";
  - thay "tự bật server (…) và Vite (5173)" bằng: "tự build client (`npm run build`) rồi bật server 2567 phục vụ `dist/` như
    `npm run play` (`PETGAME_DEBUG=1`, DB trong RAM, trần thế giới 1000); `baseURL` là `http://localhost:2567`. Không có Vite
    dev (T16): Vite dev có thể tự tải lại trang ngay sau `load` (một nguồn lỗi T1), và bản build mới là thứ người chơi nhận;
    không giữ chế độ Vite cho e2e vì đường script sảnh, chunk PixiJS và service worker khác nhau giữa hai chế độ";
  - câu service worker: thêm "bản build đăng ký worker, chặn để `page.route` thấy mọi request".
- Dòng "Helper":
  - `LOBBY_SCRIPT` thành "chunk entry của bản build `/build/index-<hash>.js`, khai báo trong `tests/e2e/helpers.ts` cùng
    `LOBBY_SLOW_MS`, `SERVER`, `BUILD_DIR`";
  - thêm `lobbyTags(html)` (script module và chunk `modulepreload` của `index.html` bản build; test `modulepreload` dùng
    để canh `LOBBY_SCRIPT` chỉ khớp entry);
  - thêm câu: "helper chung đặt ngay trong `tests/e2e/` (không thư mục con) để `tests/e2e/tsconfig.json` kiểm kiểu".
- Dòng "Cắt mạng": bỏ "và Vite dev có thể tải lại trang qua socket HMR của nó".
- Dòng "Nhật ký trang (`watch`)": bỏ "tin `[vite]`" và câu "Hai dòng `navigated` liền nhau kèm tin `[vite]`…".
- Dòng "Không sửa file của `packages/client` hay `packages/shared` khi e2e đang chạy: Vite dev tải lại mọi trang đang mở." thay
  bằng: "Server e2e build client và nạp mã server một lần lúc bắt đầu (`tsx`, không `watch`): sửa client, server hay shared
  trong lúc chạy không ảnh hưởng lượt đang chạy; chạy lại để thử bản mới."
- Dòng service worker (mục PWA, "Vite dev không bao giờ đăng ký"): thêm "(unit `register.test.ts`)".

**`CLAUDE.md`** (người dùng tự sửa; chữ chính xác):
- Dòng E2E trong bảng Lệnh:
  ```
  | E2E | `npm run test:e2e` (tự build client rồi bật server 2567 phục vụ bản build, như `npm run play`; một test: `npx playwright test -g "<tên>"`) |
  ```
- Dòng đầu mục "Môi trường và lưu ý" đang là "E2E cần cổng 2567 và 5173 trống: tắt server dev trước khi chạy. …", đổi thành
  (phần sau giữ nguyên):
  ```
  - E2E cần cổng 2567 trống: tắt `npm run dev`/`npm run play` trước khi chạy (e2e không dùng Vite 5173). Chromium vẽ WebGL bằng phần mềm nên game tải chậm (timeout 180 s); chờ `window.__petgame.game.frames` tăng thay vì chờ theo giờ.
  ```

**`.claude/agents/tester.md`** dòng 4 của quy trình (agent chính quyết định có sửa không; chữ đề xuất thay cho câu "Playwright
tự bật server (cổng 2567) và Vite (5173): hai cổng phải trống, nếu có server dev đang chạy thì tắt trước."):
```
Playwright tự build client rồi bật server (cổng 2567) phục vụ bản build: cổng 2567 phải trống, nếu có server dev đang chạy thì tắt trước.
```

## Giao thức

Không đổi schema, message, `Profile`. Không đổi mã chạy của client hay server (chỉ một chú thích trong `register.ts`).

## Test

Tổng số test e2e: 79 → 78. Bỏ biến thể "dev" của test trình duyệt không có module và test "Vite dev registers no service
worker"; thêm ca `modulepreload`. Kiểm bằng `npx playwright test --list`.

**Chạy:**
- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (đủ suite, kèm đo thời gian bước 0 và 5).
- `npx playwright test lobby.spec.ts --repeat-each=3 --workers=1` (ca mới và các test `lobby:` của file này ổn định).
- `npx playwright test -g "lobby:" --repeat-each=2 --workers=1` (cả các test `lobby:` của `multiplayer.spec.ts`).

**Cả suite thật sự chạy trên 2567 (tester kiểm):**
1. Config chỉ còn một webServer (đọc file).
2. Trong lúc `npm run test:e2e` chạy, dò cổng 5173 phải bị từ chối:
   `node -e "require('net').connect(5173,'127.0.0.1').on('error',e=>console.log(e.code)).on('connect',()=>console.log('OPEN'))"`
   → `ECONNREFUSED`. Không gì nghe ở 5173 mà cả suite vẫn qua, nghĩa là không test nào cần 5173.
3. `grep` ở bước 2: không còn `5173`/`VITE` trong `tests/e2e`.
4. Đột biến M1 bên dưới chứng minh mọi trang đi qua `baseURL`.

**Đột biến (tester; mỗi cái hoàn tác ngay, diff về sạch; không `git stash`):**

| # | Đổi tạm | Phải hỏng | Chứng minh |
|---|---|---|---|
| M1 | `baseURL` → `http://localhost:5173` | `npx playwright test lobby.spec.ts pwa.spec.ts toasts.spec.ts`: mọi test mở trang hỏng `ERR_CONNECTION_REFUSED` | Test đi qua `baseURL`, không còn Vite nào đỡ |
| M2 | `LOBBY_SCRIPT` trong `helpers.ts` → `/\/src\/main\.ts(\?.*)?$/` | 3 test `lobby:` dùng nó trong `multiplayer.spec.ts` (giữ/chặn không ăn); các test dùng `holdEntry` trong `lobby.spec.ts` (Safari 10.1, "Tải lại stays whole"); canh giữ của ca mới. Test "without modules" có thể vẫn qua (`entryRequests` = 0 dù khớp hay không): ghi lại, không phải lỗi | Hằng số chung thật sự được dùng và có canh giữ |
| M3 | `LOBBY_SCRIPT` → `/\/build\/[\w-]+\.js(\?.*)?$/` (quá rộng) | Canh giữ của ca mới ("không preload nào khớp") | Canh giữ bắt regex khớp nhầm chunk khác |
| M4 | Trong ca mới, `chunk = preloads[0] + "x"` | Ca mới (`blocked >= 1`, thẻ lỗi không hiện) | Ca mới không rỗng |
| M5 | `index.html`: bỏ dòng `window.addEventListener("error", onError, true);` | Ca mới và test "a script that cannot load…" | Ca mới bắt được bộ canh tải mất tín hiệu lỗi |
| M6 | Đổi một chữ sảnh trong `index.html` (ví dụ "Đang tải..." → "Đang tải..!") rồi chạy `-g "lobby: nothing is sent"` | Test đó hỏng | Server phục vụ bản build **của cây làm việc** (build chạy trước), không phải `dist/` cũ |
| M7 | `register.ts`: bỏ `if (!import.meta.env.PROD) return;` | `npm test`: unit "does nothing outside a production build" | Luật "Vite dev không đăng ký worker" vẫn được giữ sau khi bỏ test e2e |
| M8 | Thêm `const n: number = "a";` vào `tests/e2e/helpers.ts` | `npm run typecheck` báo lỗi ở `tests/e2e/helpers.ts` | Module chung được kiểm kiểu (T38) |

## Tiêu chí hoàn thành

- [ ] `playwright.config.ts`: `baseURL` là `http://localhost:2567`; chỉ một webServer, lệnh `npm run build && npm run start
      --workspace=@petgame/server` và `env` giữ nguyên; chú thích nói vì sao không có Vite và vì sao chặn service worker.
- [ ] `tests/e2e/helpers.ts` có `SERVER`, `LOBBY_SCRIPT` (`/build/index-*.js`), `LOBBY_SLOW_MS`, `BUILD_DIR`, `lobbyTags`;
      không gọi `test`/hook ở cấp module; nằm ngay trong `tests/e2e/`.
- [ ] `LOBBY_SCRIPT` và `LOBBY_SLOW_MS` chỉ khai báo ở `helpers.ts`. Cả 3 test `lobby:` của `multiplayer.spec.ts` và
      `lobby.spec.ts` import từ đó (`grep -n "LOBBY_SCRIPT =\|LOBBY_SLOW_MS =" tests/e2e/*.ts` chỉ ra `helpers.ts`).
- [ ] Không còn `5173`, `VITE`, `[vite]` trong `tests/e2e/`; trong `playwright.config.ts` chỉ còn chú thích T16.
- [ ] `lobby.spec.ts` có ca `modulepreload` đúng Thiết kế 4, kèm canh giữ (một script module khớp, không preload khớp, đúng
      một `index-*.js` trong `dist/build`); `--repeat-each=3 --workers=1` qua.
- [ ] `pwa.spec.ts` còn bước (g); không còn test Vite dev.
- [ ] Trong `multiplayer.spec.ts` chỉ đổi đúng các dòng liệt kê ở bước 2 (reviewer so `git diff`).
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` qua; 78 test. Riêng flake đã biết `boss bar
      (phone upright, notch)` được chạy lại một lần và ghi chú.
- [ ] Kiểm cổng 5173 lúc chạy cho `ECONNREFUSED`; đột biến M1-M8 hỏng đúng như bảng (ghi kết quả từng cái vào `PROGRESS.md`).
- [ ] `PROGRESS.md` có bảng thời gian trước/sau: số worker, số test, thời gian dòng tổng của Playwright, thời gian thật,
      tổng duration các test. Tổng thời gian thật sau ≤ 110 % trước; nếu vượt, ghi nguyên nhân (kèm 5 test chậm đi nhiều nhất
      theo JSON) để reviewer quyết.
- [ ] `docs/architecture.md` cập nhật đúng mục "Tài liệu". Chữ cho `CLAUDE.md` và `tester.md` có trong PLAN (agent chính xử lý).

## Rủi ro, câu hỏi mở

- **Cache trong một context:** `/build/*` có `Cache-Control: immutable, max-age=1y`. Khi có `page.route`, Playwright tắt
  cache HTTP; sau `unroute` thì cache có thể bật lại.
  - Phần 1 của test "a script that cannot load or breaks…" `fulfill` entry bằng một module ném lỗi rồi Tải lại. Phản hồi giả
    không có header cache nên không được lưu.
  - Nếu sau Tải lại module giả vẫn chạy: thêm `headers: { "Cache-Control": "no-store" }` vào `fulfill`, ghi lý do trong chú
    thích. Không nới kiểm tra.
- **Tên thuộc tính bị nén:** e2e gọi `__petgame.game.hud.showToast`, `controls.*`, `skillBar.press`, `stage.app.ticker`.
  Minifier của Vite không đổi tên thuộc tính, và `npm run shots` đã chạy trên build. Nếu một test hỏng vì `undefined`, báo
  lại, không sửa client trong T16.
- **Một chunk tải lười khác tên `index-*.js`:** canh giữ của ca mới báo, kèm chỉ dẫn siết `LOBBY_SCRIPT`.
- **Số request khi thiếu chunk preload:** không khẳng định đúng 1 (hành vi của Chromium; CI dùng Chromium 1194, container
  dùng Chrome 153). Ghi số thật.
- **Stack lỗi đã nén** trong nhật ký `watch`: chấp nhận (Thiết kế 1).
- **T63** (chờ Q1) sẽ làm lại các sửa trong `multiplayer.spec.ts`. T16 chỉ đụng các dòng ở bước 2, không đụng vùng
  trùm/thông báo. T16b có chuyển `shownToasts`, `LONGEST_TOASTS` sang `helpers.ts`; T63 chỉ cần import (xem đề xuất).
- Không có mục "CHẶN:".

## Đề xuất cho `TASKS.md` (agent chính)

### Tách: T16 (kế hoạch này) và T16b (thêm dòng mới ngay sau T16)

Lý do tách:
- Chuyển sang bản build là một thay đổi nhỏ, có rủi ro riêng, và cần số đo trước/sau sạch.
- Gom helper là refactor rộng: 8 file, gộp hai bản `openWithSwitch` có hành vi khác nhau.
- Gộp hai việc thì một vòng coder phải chạy đủ suite và đột biến cho cả hai, và số đo thời gian lẫn tác động của refactor.
- Làm T16 trước để mọi lượt kiểm của T16b chạy trên bản build, không còn Vite tự tải lại trang.

Dòng đề xuất:

> **T16b. Gom helper e2e bị chép vào `tests/e2e/helpers.ts`.** (Sau T16, theo mục "T16b" trong `PLAN.md` của commit kế hoạch
> T16.) Chuyển các helper chép giữa các spec vào module chung có từ T16:
> - `rejoin.spec.ts`: kèm `boxes`, đổi thành `boxesOf(page, selectors)`;
> - `pwa.spec.ts`;
> - `lobby.spec.ts`: `PHONE`, `contexts`;
> - `reconnect.spec.ts`: `openWithSwitch` theo chữ ký gốc có `name`, gộp `freeze` + `hangNext` + `flapNext`;
> - `toasts.spec.ts`;
> - `buttons.spec.ts`;
> - `touchTargets.spec.ts`: bản chung giữ `allowed`, `inStatus`, `tag`; test điện thoại của `multiplayer.spec.ts` cũng dùng;
>   thêm `&& t.onTop` vào ngoại lệ link mời;
> - bản gốc trong `multiplayer.spec.ts`.
>
> Một hàm `cleanUpAfterEach()` thay mọi `test.afterEach` chép lại. Cập nhật mục e2e của `docs/architecture.md`.

### Nội dung T16b (để kế hoạch T16b dùng lại, không làm trong T16)

**Thêm vào `helpers.ts`** (chữ ký chính xác):
- Trạng thái và dọn dẹp:
  - `export const contexts: BrowserContext[]`, `export const observers: Room[]`, `pageLog` (không export);
  - `export function cleanUpAfterEach(): void`. Hàm gọi `test.afterEach` với thân của `multiplayer.spec.ts` hiện nay: in
    `pageLog` khi test hỏng, `leave()` các observer không chờ, đóng contexts. Mỗi spec gọi hàm này **đúng một lần ở cấp
    file**; không gọi hook ở cấp module của `helpers.ts`, vì module chỉ nạp một lần mỗi worker nên hook chỉ gắn vào file đầu.
- Trang và context:
  - `watch(page, tag)`: nhật ký trang;
  - `newContext(browser, options = {})`: tạo context và đẩy vào `contexts`;
  - `openPage(browser, path = "/", tag = "page", options = {}, before?)`.
- Sảnh và thế giới:
  - `enterLobby(page, name, press: "click" | "enter" = "click")`;
  - `join(browser, name, path, options, before?)`;
  - `waitForWorld(page)`;
  - `playerCount`.
- Tin gửi đi: `sendFrom`; `recordSends`.
- Người chơi qua SDK: `observer(roomId, name)`; `closedWorld(roomId)`.
- `openWithSwitch(browser, name, path = "/", options = {})` trả `{ page, cut, restore, freeze, hangNext, flapNext, used }`.
  - Route gộp: `down` → đóng 4010; `hang` → mở mà không nối server; nếu không thì nối server, `flap` bỏ tin đầu của server
    rồi đóng hai đầu; `frozen` chặn cả hai chiều.
  - `used = { hung: number, flapped: number }` đếm số lần công tắc thật sự tác động. Hai test của `reconnect.spec.ts` kiểm
    `used.flapped`/`used.hung` bằng 1. Hiện bỏ `hangNext` thì test 2 vẫn qua, nên cần bộ đếm này.
  - Gọi `watch(page, name)`.
  - Các lời gọi trong `reconnect.spec.ts` đổi sang dạng có `name` (`"Drifter"`, `"Phone"`).
- Thiết bị: `PHONE`.
- Cỡ chạm: `interface Target` có `inStatus`, `tag`; `touchTargets`;
  `expectTouchable(page, scope, where, allowed?)`; `panelFits`.
- Thông báo: `shownToasts`; `LONGEST_TOASTS`.
- Hộp: `boxesOf(page, selectors: string[])` (từ `boxes` của T83). `rejoin.spec.ts` giữ `BOXED` và gọi `boxesOf(page, BOXED)`.
- Mọi file dùng `SERVER` từ `helpers.ts`.

**Để nguyên trong file của nó** (chỉ một nơi dùng):
- `pwa.spec.ts`: `openWithWorkers`, `pngSize`, `cachedPaths`;
- `buttons.spec.ts`: `countPresses`, `openWorld`;
- `toasts.spec.ts`: `openWorld`, `push`, `settled`. Hai hàm `openWorld` của `buttons.spec.ts` và `toasts.spec.ts` khác nhau,
  không gộp;
- `rejoin.spec.ts`: `lobbyAt`, `worlds`;
- `lobby.spec.ts`: `oldBrowserPage`, `holdEntry`, `reloadWordTops`, `SIZES`;
- `touchTargets.spec.ts`: `walkScopes`. Gọi `openPage(browser, "/", "Ngón to", options)`;
- `multiplayer.spec.ts`: `PHONE_SCREENS`, `fingers`, `partyOf`, `spawnWeakPal`, `spawnFullPal`, `throwingAt`, helper
  trùm/thông báo/nhãn. Gộp `party()`/`send()` là việc của T20.

**Thứ tự, mỗi bước xanh:**
1. Thêm phần chung vào `helpers.ts`, chưa ai dùng.
2. Chuyển từng spec nhỏ, mỗi spec chạy riêng sau khi đổi: `toasts`, `buttons`, `pwa`, `lobby`, `touchTargets` (kèm
   `&& t.onTop`), `rejoin`, `reconnect` (kèm `openWithSwitch` gộp và `used`).
3. `multiplayer.spec.ts`: xoá bản gốc, import. Chạy `-g "connection:|touch targets|lobby:|toasts"`, rồi cả suite.
4. Tài liệu: dòng "Helper", "Cắt mạng", `reconnect.spec.ts` ("bản chép" → dùng chung), `touchTargets.spec.ts` trong
   `docs/architecture.md`.

**Đột biến cho T16b:**
- `t.onTop`:
  - thêm tạm `page.addStyleTag({ content: ".hud-status a { pointer-events: none }" })` trước bước HUD của test desktop:
    test phải hỏng khi có `&& t.onTop`;
  - bỏ `&& t.onTop`: cùng ca đó phải qua. Điều này chứng minh mệnh đề mới có tác dụng.
- Bỏ nhánh `flap` → test 1 của `reconnect.spec.ts` hỏng. Bỏ nhánh `hang` → test 2 hỏng nhờ `used.hung`.
- Bỏ kiểm `frozen` chiều server → trang → `connection: a connection that goes silent…` hỏng.
- `grep` không còn định nghĩa trùng của các helper đã gom trong `*.spec.ts`. Mỗi spec gọi `cleanUpAfterEach()` đúng một lần.
- Lỗi kiểu trong `helpers.ts` → `npm run typecheck` hỏng.

### Ghi chú thêm vào dòng khác

- **T20:**
  - `sendFrom`, `recordSends` sẽ nằm ở `tests/e2e/helpers.ts` sau T16b: gộp `party()`/`send()` vào đó;
  - mục "LOBBY_SCRIPT/`#load-invite`" của T20 dùng `LOBBY_SCRIPT` chung;
  - dòng "Helper" của `docs/architecture.md` đã được T16/T16b viết lại.
- **T63:** sau T16b, `shownToasts` và `LONGEST_TOASTS` import từ `helpers.ts`; số dòng trong `PLAN.md` T63 (lịch sử git)
  sẽ lệch.
- **T16:** đánh dấu xong kèm mã commit; ghi rằng việc gom helper đã chuyển sang T16b.
