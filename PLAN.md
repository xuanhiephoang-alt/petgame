# PLAN: T16b Gom helper e2e bị chép vào `tests/e2e/helpers.ts`

Code đọc ở `189f399` ("Mark T16 done, extend and start T16b"), sau commit T16 `7e21b86`. Nguồn:
- dòng T16b, T20, T63 trong `TASKS.md`;
- mục "T16b" trong `PLAN.md` của commit kế hoạch T16 (`git show 02ed836:PLAN.md`);
- `REVIEW.md` của commit T16 (góp ý 1, 2, 4, 5, 6);
- cả 8 spec và `tests/e2e/helpers.ts` hiện tại; `playwright.config.ts`;
- `packages/server/src/index.ts` (dòng 12, `CLIENT_DIST`);
- `packages/client/src/net/connection.ts` (`serverUrl`), `connection.test.ts`, `src/pwa/register.test.ts` (mẫu `vi.stubEnv`);
- `docs/architecture.md` mục "Kiểm thử"; `docs/design/hud.md` (ngoại lệ link mời, dòng 177).

Hiện trạng sau T16 (đã đối chiếu từng file):
- `helpers.ts` có `SERVER`, `LOBBY_SCRIPT`, `LOBBY_SLOW_MS`, `BUILD_DIR`, `lobbyTags`. Không có `test`/hook.
- Spec nào cũng có `contexts` và `test.afterEach` riêng.
- **Thân của các bản chép trùng nhau từng chữ** (đã `diff`), chỉ khác ở bốn chỗ:
  - `enterLobby`: bản `multiplayer.spec.ts` có thêm tham số `press`;
  - `touchTargets`: bản `touchTargets.spec.ts` có thêm `inStatus`, `tag`;
  - `openWithSwitch`: bản `multiplayer.spec.ts` có `name` và `freeze`; bản `reconnect.spec.ts` không có `name`, có `hangNext`, `flapNext`;
  - `test.afterEach`: bản `multiplayer.spec.ts` in `pageLog` và cho observer rời; `rejoin.spec.ts`, `reconnect.spec.ts` cho
    observer rời; các file khác chỉ đóng context.
- `SERVER` còn khai báo lại ở `multiplayer.spec.ts`, `rejoin.spec.ts`, `reconnect.spec.ts`.
- Cả suite ở commit T16: 78 test, 518-519 s.

## Mục tiêu

Người chơi không thấy gì khác. Đội phát triển được:
- Mỗi helper e2e dùng chung chỉ có một bản, ở `tests/e2e/helpers.ts`. Sửa một chỗ thì mọi spec theo, hết cảnh bản chép lệch
  nhau (như `openWithSwitch` hiện có hai bộ công tắc khác nhau).
- Ngoại lệ cỡ chạm của link mời chỉ áp cho link nằm trên cùng: link bị thứ khác che vẫn làm test hỏng.
- Test `reconnect.spec.ts` chứng minh công tắc `hangNext`/`flapNext` thật sự tác động. Hiện bỏ nhánh `hang` mà test 2 vẫn qua.
- Dọn các mục review T16 để lại:
  - tài liệu ghi cái giá của việc bỏ Vite dev và cảnh báo không chạy build song song với e2e;
  - unit test cho cả ba nhánh của `serverUrl()`;
  - chặn bẫy biến `CLIENT_DIST` có sẵn trong shell.

## Phạm vi

**Làm:**
1. Chuyển helper chép vào `helpers.ts`, theo chữ ký ở "Thiết kế 1". Tám spec import thay cho bản chép.
2. `cleanUpAfterEach()` thay mọi `test.afterEach` chép lại.
3. Gộp `openWithSwitch`: chữ ký gốc có `name`, đủ `freeze` + `hangNext` + `flapNext`, thêm bộ đếm `used`. Hai test của
   `reconnect.spec.ts` kiểm bộ đếm.
4. Helper cỡ chạm chung giữ `allowed`, `inStatus`, `tag`. Test điện thoại của `multiplayer.spec.ts` dùng bản chung. Ngoại lệ
   link mời thêm `&& t.onTop`.
5. `boxes` của `rejoin.spec.ts` → `boxesOf(page, selectors)` chung.
6. `serverUrl()` được export, thêm unit test ba nhánh trong `connection.test.ts`.
7. `playwright.config.ts`: ghim `CLIENT_DIST` của server e2e.
8. Tài liệu: `docs/architecture.md`, một câu trong `docs/design/hud.md`.
9. Đo thời gian cả suite trước và sau.

**KHÔNG làm:**
- Không đổi điều test kiểm. Ngoại lệ duy nhất, đều do nhiệm vụ yêu cầu:
  - `&& t.onTop`;
  - hai câu `expect(used.…)`.

  Không đổi tên test, không thêm, bỏ hay nới `expect` nào khác, không đổi thời gian chờ.
- Không chuyển helper chỉ một file dùng. Danh sách ở "Thiết kế 2".
- Không làm phần của T20:
  - gộp `party()`/`send()` (dòng 1204, 1214 của `multiplayer.spec.ts`) vào `partyOf`/`sendFrom`;
  - `#load-invite`;
  - `test.slow()`.
- Không đổi các `browser.newContext()` + `contexts.push(...)` viết tay trong thân test của `multiplayer.spec.ts`. Chúng chỉ đổi
  nguồn của `contexts` (import).
- Không đụng helper và test trùm/thông báo/nhãn của `multiplayer.spec.ts` (vùng T63). Chỉ xoá bản chép `shownToasts`,
  `LONGEST_TOASTS` và import chúng.
- Không sửa mã chạy của client hay server, trừ việc thêm `export` cho `serverUrl`.
- Không sửa `CLAUDE.md`, `.claude/`, `package.json`. Không thêm dependency. Không `git stash`. Không `playwright install`.

## Thiết kế

### 1. API của `tests/e2e/helpers.ts` sau T16b

Giữ nguyên 5 export của T16. Thêm các export dưới đây, mỗi cái kèm JSDoc tiếng Anh: lấy JSDoc đầy đủ nhất trong các bản chép,
thường là bản của `multiplayer.spec.ts`.

Import mới của file:
```ts
import { expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Page, type WebSocketRoute } from "@playwright/test";
import { Client, type Room } from "@colyseus/sdk";
```

**Dọn dẹp và nhật ký**
```ts
/** Contexts opened by the tests; each spec's cleanUpAfterEach closes them (pages render WebGL in software and eat CPU). */
export const contexts: BrowserContext[] = [];
/** Players that joined through the SDK without a page (see `observer`): they leave when the test ends, passed or not. */
export const observers: Room[] = [];
const pageLog: string[] = []; // not exported: only watch() writes it
/**
 * Registers the afterEach every spec needs: prints the page log when the test failed, lets the SDK players leave (not
 * awaited), closes the contexts. Call it once at the top level of each spec file, never from this module: a module is
 * loaded once per worker, so a hook registered here would attach to the first spec file only.
 */
export function cleanUpAfterEach(): void
export function watch(page: Page, tag: string): void
```
- Thân `cleanUpAfterEach` là thân `test.afterEach` hiện có của `multiplayer.spec.ts` (dòng 14-25). Thứ tự giữ nguyên: in
  log, cho observer rời, đóng context.
- Thân `watch` là bản `multiplayer.spec.ts` (dòng 31-42).

**Context, trang, sảnh**
```ts
export const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
export async function newContext(browser: Browser, options: BrowserContextOptions = {}): Promise<BrowserContext>
export async function openPage(browser: Browser, path = "/", tag = "page", options: BrowserContextOptions = {}, before?: (page: Page) => Promise<void>): Promise<Page>
export async function enterLobby(page: Page, name: string, press: "click" | "enter" = "click"): Promise<void>
export async function join(browser: Browser, name: string, path = "/", options: BrowserContextOptions = {}, before?: (page: Page) => Promise<void>): Promise<Page>
export async function waitForWorld(page: Page): Promise<void>
export const playerCount = (page: Page) => …
```
- `newContext` là bản của `rejoin.spec.ts`: tạo context rồi đẩy vào `contexts`.
- `openPage` dùng `newContext` rồi `watch`, thân như bản `multiplayer.spec.ts`.

**Tin gửi đi, người chơi qua SDK**
```ts
export const sendFrom = (page: Page, type: string, message: object = {}) => …
export async function recordSends(page: Page): Promise<() => Promise<string[]>>
export async function observer(roomId: string, name: string): Promise<Room>
export async function closedWorld(roomId: string): Promise<void>
```
JSDoc lấy bản dài của `multiplayer.spec.ts`.

**Cắt mạng (gộp)**
```ts
/** How many times each one-shot switch of openWithSwitch has really acted (a test can prove it did). */
export interface SwitchUse {
  hung: number;
  flapped: number;
}
export async function openWithSwitch(browser: Browser, name: string, path = "/", options: BrowserContextOptions = {}): Promise<{
  page: Page;
  cut: () => Promise<void>;
  restore: () => void;
  freeze: () => void;
  hangNext: () => void;
  flapNext: () => void;
  used: SwitchUse;
}>
```
Route gộp, theo thứ tự:
1. `down` → `ws.close({ code: 4010, reason: "test: network down" })`.
2. `hang` → `hang = false; used.hung++; return;` (mở cho trang, không nối server).
3. Còn lại: `connectToServer()`, đẩy vào `sockets`, `const flapping = flap; flap = false; let dropped = false;`.
   - Trang → server: `void (frozen.has(ws) || server.send(message))`.
   - Server → trang:
     - `if (frozen.has(ws)) return;`
     - `if (flapping && !dropped) { dropped = true; used.flapped++; …đóng hai đầu như bản reconnect…; return; }`
     - `ws.send(message)`.
   - `onClose` hai chiều như cả hai bản.

Phần còn lại:
- Init script `WebSocket` đặt sau route, như cả hai bản. Sau đó `newPage()`, `watch(page, name)`, `goto(path + …quality=low)`.
- `freeze` như bản `multiplayer.spec.ts`; `hangNext`/`flapNext` như bản `reconnect.spec.ts`.
- `used` là một object sống (trả về tham chiếu), test đọc lúc kiểm.
- Không có công tắc nào được bật thì hành vi giống hệt cả hai bản cũ.

JSDoc viết lại, ngắt dòng đều ở 120 cột (góp ý 4 của review T16). Nội dung là hợp của hai bản cũ:
- `routeWebSocket` đặt trước khi trang tải;
- `cut`, `restore`, `freeze`, `hangNext`, `flapNext`, `used`;
- vì sao không dùng `context.setOffline`;
- tin gửi trong `pagehide` không qua route.

**Cỡ chạm**
```ts
export interface Target {
  name: string;
  text: string;
  box: number[];
  onTop: boolean;
  under: string;
  hit: { width: number; height: number };
  /** Whether a link of the status line (the one written exception on a desktop). */
  inStatus: boolean;
  tag: string;
}
export const touchTargets = (page: Page, scope: string) => …
export async function expectTouchable(page: Page, scope: string, where: string, allowed?: (t: Target) => boolean): Promise<string[]>
export const panelFits = (page: Page, selector: string) => …
```
`touchTargets`, `expectTouchable` và `panelFits` đều là bản của `touchTargets.spec.ts`, kể cả JSDoc nói về `allowed`.

**Thông báo, hộp**
```ts
export const shownToasts = (page: Page) => …
export const LONGEST_TOASTS = [ … ]; // same two strings as now
/** Rounded [x, y, width, height] of each selector's first element (zeros when hidden), keyed by selector. */
export const boxesOf = (page: Page, selectors: readonly string[]) => …
```
- `shownToasts` và `LONGEST_TOASTS` giữ nguyên chữ từng ký tự.
- `boxesOf` là thân của `boxes` (`rejoin.spec.ts` dòng 284-294), có thêm tham số selector. `BOXED` ở lại `rejoin.spec.ts`.

### 2. Helper ở lại file của nó (chỉ một nơi dùng)

| File | Giữ |
|---|---|
| `pwa.spec.ts` | `openWithWorkers` (đổi sang `newContext(browser, { serviceWorkers: "allow" })`), `pngSize`, `cachedPaths` |
| `buttons.spec.ts` | `countPresses`, `openWorld` (dùng `newContext`), `palAutos` |
| `toasts.spec.ts` | `openWorld` (dùng `newContext`), `push`, `settled`, `ONE`. Không gộp hai `openWorld`: chúng làm việc khác nhau |
| `rejoin.spec.ts` | `lobbyAt`, `worlds`, `Stored`, `BOXED` |
| `lobby.spec.ts` | `oldBrowserPage` (dùng `newContext`), `holdEntry`, `reloadWordTops`, `expectReloadWordWhole`, `SIZES`, `Rewrites` |
| `touchTargets.spec.ts` | `walkScopes`, `Press`. Gọi `openPage(browser, "/", "Ngón to", options)` thay cho `openPage(browser, options)` cục bộ: cùng URL `/?quality=low` |
| `multiplayer.spec.ts` | `PHONE_SCREENS`, `fingers`, `partyOf`, `spawnWeakPal`, `spawnFullPal`, `throwingAt`, `PIXI_ENV_CHUNK`, mọi helper nhãn/thông báo/trùm khác (`toastLayout`, `boxesOverlap`, `safeArea`, `bossLayout`…) |

### 3. Thay đổi hành vi được phép (và chỉ những thay đổi này)

1. **Ngoại lệ link mời** (`touchTargets.spec.ts`):
   `const inviteLink = (t: Target) => t.tag === "a" && t.inStatus && t.onTop;`
   - Lý do: một link bị thứ khác che có `onTop = false` và vùng chạm 0×0. Hiện ngoại lệ vẫn cho nó qua, nên một lỗi bố cục làm
     link không bấm được sẽ lọt.
   - Chú thích đổi thành "…, and only while nothing lies on it (a covered link still fails)".
2. **`used` trong `reconnect.spec.ts`:**
   - Test 1 (`a place lost while coming back…`): sau lần `await waitForWorld(page)` thứ hai, tức đã vào lại sau lần mất thứ
     nhất, thêm `expect(used.flapped, "the flap switch acted on the try after restore").toBe(1);`.
   - Test 2 (`a try that opens and never answers…`): ngay sau `toBeHidden({ timeout: 20_000 })` của `.net-overlay`, thêm
     `expect(used.hung, "the hang switch acted on the try after restore").toBe(1);`.
   - Không thêm câu kiểm nào cho lần mất thứ hai của test 1: số lần thử lại khi đó tuỳ SDK.
3. **Lời gọi đổi dạng, cùng nghĩa:**
   - `openWithSwitch(browser)` → `openWithSwitch(browser, "Drifter")`;
   - `openWithSwitch(browser, "/", {…phone…})` → `openWithSwitch(browser, "Phone", "/", {…})`;
   - `boxes(page)` → `boxesOf(page, BOXED)`;
   - `touchTargets.spec.ts` `openPage(browser, options)` → `openPage(browser, "/", "Ngón to", options)`.
4. **Nhật ký và dọn dẹp:**
   - Trang của `reconnect`, `rejoin`, `touchTargets`… giờ có `watch`;
   - mọi spec dùng cùng một bản dọn dẹp (in log khi hỏng, cho observer rời).

   Chỉ thêm việc in khi test hỏng hoặc dọn mảng rỗng, không đổi kết quả.

### 4. `serverUrl()` và unit test

- `packages/client/src/net/connection.ts`: `function serverUrl()` → `export function serverUrl()`. Thêm JSDoc tiếng Anh:
  "Where the game server is: VITE_SERVER_URL when set (client on its own CDN), the page's own origin on a build (the server
  serves it), else Vite dev: the same host on port 2567, http or https like the page."
- `connection.test.ts` thêm `describe("serverUrl", …)` với `afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); })`,
  dùng lại `pageAt`. Bốn `it`:
  1. `VITE_SERVER_URL` thắng mọi thứ: `vi.stubEnv("VITE_SERVER_URL", "https://game.example:8443")`,
     `vi.stubEnv("PROD", true)`, `pageAt("http://localhost:2567/")` → đúng `"https://game.example:8443"`.
  2. Bản build: `stubEnv("VITE_SERVER_URL", "")`, `stubEnv("PROD", true)`.
     - `pageAt("https://petgame.example/?room=abc")` → `"https://petgame.example"`;
     - `pageAt("http://192.168.1.20:2567/")` → `"http://192.168.1.20:2567"`.
  3. Vite dev qua http: `stubEnv("VITE_SERVER_URL", "")`, `stubEnv("PROD", false)`, `pageAt("http://192.168.1.20:5173/?quality=low")`
     → `"http://192.168.1.20:2567"`.
  4. Vite dev qua https: như 3 với `pageAt("https://dev.local:5173/")` → `"https://dev.local:2567"`.

  Luôn stub `VITE_SERVER_URL` rõ ràng, kể cả thành `""`, để một biến có sẵn của máy không lọt vào test.

### 5. `CLIENT_DIST`

`packages/server/src/index.ts:12` đọc `process.env.CLIENT_DIST`, và Playwright gộp `{ ...process.env, ...webServer.env }`
(đã đọc `webServerPlugin.js`: `env` của config thắng). Một `CLIENT_DIST` có sẵn trong shell làm server e2e phục vụ thư mục
khác, không phải bản vừa build.

Chọn **ghim trong config** thay vì chỉ ghi chú: ghi chú không chặn được bẫy, còn ghim chỉ tốn một dòng.
- Thêm `import { fileURLToPath } from "node:url";` vào `playwright.config.ts`.
- Trong `env` thêm:
  `CLIENT_DIST: fileURLToPath(new URL("./packages/client/dist", import.meta.url))`.
  Đường dẫn phải tuyệt đối vì `npm run start --workspace` chạy với cwd `packages/server`.
- Chú thích: "the build just made, whatever CLIENT_DIST the shell has (index.ts reads it)".
- Giá trị này trùng mặc định của server, nên khi shell không đặt gì thì không đổi gì.

## Kế hoạch triển khai

Mỗi bước kết thúc xanh. Sau mỗi bước 2a-2g chỉ chạy spec vừa đổi. Bước 3 chạy các nhóm liên quan rồi cả suite. Thư mục tạm:
`<scratchpad>` của coder.

**Bước 0. Đo "trước"** (trước khi sửa gì, cây sạch ở `189f399` + `PLAN.md`):
```
nproc
date +%s; PLAYWRIGHT_JSON_OUTPUT_FILE=<scratchpad>/e2e-before.json npx playwright test --reporter=list,json; date +%s
```
Ghi vào `PROGRESS.md`:
- số worker, số test qua/hỏng;
- thời gian ở dòng tổng của Playwright;
- thời gian thật;
- tổng `duration` của mọi kết quả trong JSON (tính bằng `node -e`, đệ quy qua `suites`).

Flake đã biết `boss bar (phone upright, notch)` (T63): hỏng thì chạy lại riêng một lần, ghi chú, không tính vào so sánh.

**Bước 1. `helpers.ts`:** thêm toàn bộ API ở "Thiết kế 1". Chưa spec nào dùng. Kiểm bằng `npm run typecheck`.

**Bước 2. Chuyển từng spec nhỏ.** Ở mỗi spec:
- xoá bản chép và `contexts`/`observers`/`test.afterEach` cục bộ;
- import từ `./helpers.ts`;
- gọi `cleanUpAfterEach();` một lần, ngay sau các import;
- xoá chú thích "Copied from … to be gathered in T16 / T16/T20": việc gom đã xong (góp ý 5 của review T16);
- giữ chú thích mở đầu nói spec thử gì;
- chạy `npx playwright test <file>`.
- 2a `toasts.spec.ts`: `enterLobby`, `waitForWorld`, `shownToasts`, `LONGEST_TOASTS`, `contexts`. `openWorld` dùng `newContext`.
- 2b `buttons.spec.ts`: `enterLobby`, `waitForWorld`, `sendFrom`, `recordSends`, `contexts`. `openWorld` dùng `newContext`.
- 2c `pwa.spec.ts`: `enterLobby`, `waitForWorld`, `contexts`. `openWithWorkers` dùng `newContext`. Bước (g) giữ nguyên.
- 2d `lobby.spec.ts`: `contexts`, `PHONE`. `oldBrowserPage` và các test tạo context bằng `newContext`, hoặc giữ
  `browser.newContext` + `contexts.push`; chọn một cách cho cả file.
- 2e `touchTargets.spec.ts`:
  - chuyển `openPage`, `enterLobby`, `waitForWorld`, `sendFrom`, `Target`, `touchTargets`, `expectTouchable`, `panelFits`, `contexts`;
  - thêm `&& t.onTop` (Thiết kế 3.1);
  - chạy thêm đột biến D1 ngay ở bước này.
- 2f `rejoin.spec.ts`: `SERVER`, `contexts`, `observers`, `PHONE`, `newContext`, `enterLobby`, `waitForWorld`, `playerCount`,
  `observer`, `closedWorld`. `boxes` → `boxesOf(page, BOXED)`.
- 2g `reconnect.spec.ts`:
  - chuyển `SERVER`, `contexts`, `observers`, `enterLobby`, `waitForWorld`, `sendFrom`, `observer`, `openWithSwitch`;
  - đổi lời gọi sang dạng có `name`;
  - thêm hai `expect(used.…)` (Thiết kế 3.2);
  - chạy `npx playwright test reconnect.spec.ts --repeat-each=2 --workers=1` và đột biến D2, D3.

**Bước 3. `multiplayer.spec.ts`:**
- Xoá các bản gốc:
  - `SERVER` (dòng 5);
  - `contexts`, `observers`, `pageLog`, `test.afterEach` (9-25);
  - `watch` (27-42);
  - `openPage`, `enterLobby`, `join`, `waitForWorld`, `playerCount` (44-95);
  - `touchTargets`, `expectTouchable`, `panelFits` (427-485);
  - `sendFrom` (1392-1394);
  - `recordSends` (1448-1458);
  - `openWithSwitch` (2053-2109);
  - `observer`, `closedWorld` (2111-2143);
  - `shownToasts` (2507-2509);
  - `LONGEST_TOASTS` (3116-3120).

  Số dòng ở `189f399`, xoá cả JSDoc đi kèm.
- Import những gì file dùng.
- Gọi `cleanUpAfterEach();`.
- Chú thích "Pages render WebGL in software…" chuyển vào JSDoc của `contexts`.
- Chạy:
  - `npm run typecheck`;
  - `npx playwright test multiplayer.spec.ts -g "connection:|touch targets|lobby:|toasts|eating|keys:"`;
  - rồi đột biến D4.

**Bước 4. `serverUrl`** (Thiết kế 4): export, 4 unit test, `npx vitest run packages/client/src/net/connection.test.ts`,
đột biến D7.

**Bước 5. `CLIENT_DIST`** (Thiết kế 5) trong `playwright.config.ts`. Kiểm bằng đột biến D8.

**Bước 6. Tài liệu** (mục "Tài liệu").

**Bước 7. Đo "sau"** bằng cùng lệnh bước 0, ra `e2e-after.json`, cùng máy, cùng số worker, không chạy gì nặng song song. Ghi
bảng trước/sau vào `PROGRESS.md`.

### Tài liệu

**`docs/architecture.md`, mục "Kiểm thử":**
- Dòng `npm run test:e2e`:
  - Câu về `touchTargets.spec.ts`: "bản chép `touchTargets`, `expectTouchable` có tham số ngoại lệ `allowed`, `panelFits`" →
    "ngoại lệ link mời qua tham số `allowed` của `expectTouchable` chung, chỉ khi link nằm trên cùng (`onTop`)".
  - Sau câu "không giữ chế độ Vite cho e2e…" thêm: "Cái giá:
    - bản build không có sourcemap, nên stack lỗi trang là của mã đã nén (`watch` chỉ ghi `err.message`, vẫn đọc được);
    - đường riêng của `npm run dev` (client 5173 gọi chéo origin tới `hostname:2567`) không còn e2e nào đi qua; chỉ còn unit
      `serverUrl` (`connection.test.ts`), `register.test.ts` và test CORS của server (`http.test.ts`, `worldLimits.test.ts`)."
  - Thêm: "`playwright.config.ts` ghim `CLIENT_DIST` về `packages/client/dist` của cây làm việc: một `CLIENT_DIST` có sẵn trong
    shell (server đọc ở `index.ts`) sẽ làm server e2e phục vụ thư mục khác, còn `env` của webServer thắng `process.env`."
- Dòng "Helper" viết lại phần đầu: "Mọi helper dùng ở hơn một spec nằm trong `tests/e2e/helpers.ts` (T16b). Mỗi spec gọi
  `cleanUpAfterEach()` một lần ở cấp file: in nhật ký trang khi test hỏng, cho observer rời, đóng context. Helper chỉ một
  spec dùng thì ở lại spec đó."
  - Giữ mô tả từng helper đang có.
  - Thêm `newContext`, `PHONE`, `recordSends`, `boxesOf`, `Target`/`touchTargets`/`expectTouchable(…, allowed)`/`panelFits`,
    `LONGEST_TOASTS`.
- Dòng `tests/e2e/reconnect.spec.ts` (T24): "bản chép `openWithSwitch` có thêm `hangNext`… và `flapNext`…" → "dùng
  `hangNext` (socket mở mà không nối server) và `flapNext` (bỏ `JOIN_ROOM` rồi đóng hai đầu) của `openWithSwitch` chung, và
  kiểm `used` để chắc công tắc đã tác động".
- Dòng "Cắt mạng":
  - "trả `{ page, cut, restore, freeze }`" → "trả `{ page, cut, restore, freeze, hangNext, flapNext, used }`";
  - thêm nửa câu: "`used.hung`/`used.flapped` đếm số lần công tắc một-lần thật sự tác động".
- Dòng "Server e2e build client và nạp mã server một lần…": nối thêm "nhưng đừng chạy `npm run build` hay `npm run shots`
  (không có `--no-build`) cùng lúc: chúng xoá và viết lại `packages/client/dist/` mà server e2e đang phục vụ, nên trang đang
  mở có thể thiếu file hoặc gặp 404 chunk cũ". Đây là góp ý 2 của review T16; `CLAUDE.md` và `tester.md` đã có câu này.

**`docs/design/hud.md` dòng 177** (một câu, coder sửa): "(Test desktop không cảm ứng cho phép đúng chỗ này.)" → "(Test
desktop không cảm ứng cho phép đúng chỗ này, và chỉ khi không gì đè lên link: link bị che vẫn làm test hỏng, T16b.)"

## Giao thức

Không đổi schema, message, `Profile`. Mã chạy chỉ đổi một chỗ: thêm `export` cho `serverUrl`.

## Test

- Số e2e không đổi: 78 (`npx playwright test --list`). Unit tăng 4 (`serverUrl`).
- Chạy:
  - `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (cả suite, đo ở bước 0 và 7);
  - `npx playwright test reconnect.spec.ts touchTargets.spec.ts --repeat-each=2 --workers=1`.

**Kiểm hành vi không đổi (tester và reviewer):**
- `git diff 189f399 -- tests/e2e/*.spec.ts`: trong thân test chỉ có các thay đổi ở "Thiết kế 3". Mọi `test(` giữ đúng tên.
- Không còn định nghĩa trùng; lệnh sau phải in rỗng:
  `grep -nE "^(export )?(async )?function (watch|newContext|openPage|enterLobby|join|waitForWorld|recordSends|observer|closedWorld|openWithSwitch|expectTouchable|cleanUpAfterEach)\b|^(export )?const (SERVER|contexts|observers|pageLog|PHONE|playerCount|sendFrom|touchTargets|panelFits|shownToasts|LONGEST_TOASTS|boxes|LOBBY_SCRIPT|LOBBY_SLOW_MS) |^test\.afterEach|^interface Target" tests/e2e/*.spec.ts`.
- `grep -c "^cleanUpAfterEach();" tests/e2e/*.spec.ts`: mỗi file đúng 1.
- `grep -n "cleanUpAfterEach()\|test\.\(afterEach\|beforeEach\)" tests/e2e/helpers.ts`: chỉ có định nghĩa của hàm, không có
  lời gọi ở cấp module.
- `grep -rn "gathered\|Copied from" tests/e2e`: rỗng.

**Đột biến (tester; mỗi cái hoàn tác ngay, diff về sạch; không `git stash`):**

| # | Đổi tạm | Kết quả phải có | Chứng minh |
|---|---|---|---|
| D1a | Trong `walkScopes` của `touchTargets.spec.ts`, trước `expectTouchable(page, ".hud", …)`: `await page.addStyleTag({ content: ".hud-status a { pointer-events: none }" })`. Chạy test desktop không cảm ứng | **Hỏng** ở "HUD … touch targets under 44 px", nêu `under …` | Link bị che không còn được ngoại lệ |
| D1b | Giữ D1a, bỏ `&& t.onTop` | **Qua** | Chính mệnh đề `onTop` làm D1a hỏng |
| D2 | Trong `openWithSwitch` chung, bỏ nhánh `flapping && !dropped` (tin đi thẳng) | Test 1 của `reconnect.spec.ts` hỏng (không tải lại; `used.flapped` = 0) | Công tắc flap và bộ đếm |
| D3 | Bỏ nhánh `if (hang) {…}` | Test 2 của `reconnect.spec.ts` hỏng ở `used.hung` | **Bộ đếm `used` bắt được lỗ hổng cũ.** Ghi thêm: tạm bỏ luôn câu `expect(used.hung…)` thì test 2 qua, tức trước T16b lỗi này lọt |
| D4 | Bỏ `frozen.has(ws) \|\|` ở chiều server → trang | `connection: a connection that goes silent…` (`multiplayer.spec.ts`) hỏng. Nếu vẫn qua: ghi lại, báo reviewer, không sửa test | `freeze` của bản gộp còn tác dụng |
| D5 | Thêm tạm `console.log(\`cleanup ${testInfo.file}\`)` đầu thân hook trong `cleanUpAfterEach`, chạy `npx playwright test lobby.spec.ts pwa.spec.ts --workers=1 --reporter=list` | Một dòng `cleanup …lobby.spec.ts` cho mỗi test của `lobby.spec.ts` và một dòng `cleanup …pwa.spec.ts`: hook gắn vào **cả hai** file chạy chung một worker | Hook đăng ký ở từng spec, không chỉ ở file nạp module đầu tiên |
| D6 | Thêm `const n: number = "a";` vào `helpers.ts` | `npm run typecheck` hỏng ở `tests/e2e/helpers.ts` | Module chung vẫn được kiểm kiểu |
| D7 | `connection.ts`: (a) nhánh dev dùng `"localhost"` thay `location.hostname`; (b) giao thức luôn `"http"`; (c) bỏ `if (fromEnv) return fromEnv;`; (d) nhánh build trả `location.href` | (a) hỏng it 3, 4; (b) hỏng it 4; (c) hỏng it 1; (d) hỏng it 2 | Đủ ba nhánh có test |
| D8 | Chạy `CLIENT_DIST=/nonexistent npx playwright test pwa.spec.ts`: (a) với dòng ghim; (b) bỏ dòng ghim | (a) qua; (b) hỏng (server không phục vụ client) | Ghim `CLIENT_DIST` có tác dụng |

## Tiêu chí hoàn thành

- [ ] `helpers.ts` có đủ API ở "Thiết kế 1", đúng chữ ký. Không gọi `test`/hook ở cấp module. Vẫn nằm ngay `tests/e2e/`.
- [ ] Không spec nào còn định nghĩa helper đã gom: lệnh `grep` ở mục Test in rỗng. Mỗi spec gọi `cleanUpAfterEach()` đúng một
      lần. Không còn chú thích "to be gathered"/"Copied from".
- [ ] Helper ở "Thiết kế 2" vẫn ở file của nó.
- [ ] `openWithSwitch` chung theo chữ ký có `name`, trả đủ `freeze`, `hangNext`, `flapNext`, `used`. JSDoc ngắt dòng đều.
      Hai test của `reconnect.spec.ts` kiểm `used.flapped`/`used.hung` bằng 1.
- [ ] Test điện thoại của `multiplayer.spec.ts` dùng `touchTargets`/`expectTouchable` chung. Ngoại lệ link mời có `&& t.onTop`.
- [ ] `git diff` thân test chỉ gồm các thay đổi ở "Thiết kế 3". 78 e2e, tên không đổi.
- [ ] `serverUrl` được export và có 4 unit test, đủ ba nhánh.
- [ ] `playwright.config.ts` ghim `CLIENT_DIST` bằng đường dẫn tuyệt đối.
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` qua. Riêng flake đã biết `boss bar (phone upright,
      notch)` được chạy lại một lần và ghi chú.
- [ ] Đột biến D1-D8 cho đúng kết quả ở bảng. Kết quả từng cái ghi vào `PROGRESS.md`; D4 nếu không hỏng thì ghi rõ.
- [ ] `PROGRESS.md` có bảng trước/sau: worker, số test, dòng tổng Playwright, thời gian thật, tổng duration.
      Thời gian thật sau ≤ 110 % trước, vì refactor không được làm chậm suite; nếu vượt, ghi 5 test chậm đi nhiều nhất theo
      JSON để reviewer quyết.
- [ ] `docs/architecture.md` và `docs/design/hud.md` cập nhật đúng mục "Tài liệu".

## Rủi ro, câu hỏi mở

- **Hook ở module chung:** nếu ai đó gọi `test.afterEach` ở cấp module trong `helpers.ts`, hook chỉ gắn vào spec đầu tiên mỗi
  worker và context của các spec khác không bao giờ đóng (chậm dần, có thể hết bộ nhớ). Tiêu chí `grep` và D5 canh việc này.
- **Trạng thái chung giữa các file:** `contexts`/`observers`/`pageLog` là mảng của module, dùng chung cho mọi spec chạy trong
  một worker. Mỗi worker chạy từng test một và mỗi test dọn ở `afterEach` của nó, nên không lẫn nhau.
- **Kiểm `used` ở test 1:** dựa trên luồng hiện có:
  - lần thử nối lại ngay sau `restore()` bị flap;
  - trang tự tải lại;
  - lần nối của trang mới đi thường.

  Nếu SDK thử hai lần trước khi tải lại (đếm ra 2), đó là hành vi đáng biết: ghi vào `PROGRESS.md`, đổi thành
  `toBeGreaterThanOrEqual(1)` kèm chú thích. Không bỏ câu kiểm.
- **T63** (chờ Q1): `shownToasts`, `LONGEST_TOASTS` chuyển sang `helpers.ts` và số dòng của `multiplayer.spec.ts` lệch nhiều.
  Dòng T63 trong `TASKS.md` đã ghi điều này.
- **T20:** `sendFrom`, `recordSends` giờ ở `helpers.ts`, nên phần gộp `party()`/`send()` của T20 import từ đó. Dòng T20 đã ghi.
- Nhiệm vụ vừa một vòng: phần lớn là xoá bản chép và import, chỉ hai chỗ có logic mới (`openWithSwitch` gộp, `serverUrl`),
  nên không tách thêm.
- Không có mục "CHẶN:".

## Đề xuất cho `TASKS.md` (agent chính)

- Khi xong: đánh dấu T16b `[x]` kèm mã commit.
- Nếu D4 không hỏng: thêm việc nhỏ "test `connection: a connection that goes silent…` chưa chứng minh `freeze` chặn chiều
  server → trang".
