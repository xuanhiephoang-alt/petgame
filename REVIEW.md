PASS
# REVIEW: T16 E2E chạy trên bản build thay vì Vite dev, vòng 1

## Kết luận
Thay đổi đúng PLAN.md, gọn, không làm thừa. Config chỉ còn một webServer: build cây làm việc rồi mới bật server 2567. `LOBBY_SCRIPT` khai báo một chỗ và có canh giữ hỏng to, rõ lý do. Ca `modulepreload` mới thật sự chặn một chunk. Phần sửa trong `multiplayer.spec.ts` đúng các dòng được phép. Không còn lỗi phải sửa. Có ba góp ý về tài liệu; nên áp dụng khi commit, nhưng không chặn.

## Lỗi phải sửa
Không có.

## Đã kiểm (tóm tắt theo yêu cầu)
1. **Config** (`playwright.config.ts`)
   - Một webServer với `npm run build && npm run start --workspace=@petgame/server`. Dấu `&&` bảo đảm build xong mới bật server; build hỏng thì server không bật và Playwright báo lỗi.
   - `vite build` để `emptyOutDir` mặc định (bật), nên `dist/build` không còn chunk cũ.
   - `reuseExistingServer: false`: khi `npm run dev` hoặc `npm run play` đang giữ 2567, Playwright từ chối chạy thay vì phục vụ một `dist` cũ.
   - `env` giữ nguyên (`PETGAME_DEBUG=1`, DB `:memory:`, ba trần thế giới 1000). Playwright gộp `env` này với `process.env`.
   - Timeout 180 s đủ cho build (khoảng 2 s) cộng thời gian khởi động server.
   - `serviceWorkers: "block"` áp dụng cả cho `browser.newContext()`. Bằng chứng: `page.goto("/…")` theo `baseURL` chạy được trong những context đó. Giờ chặn là bắt buộc vì bản build đăng ký worker; chú thích đã nói đúng như vậy.
   - CI không cần sửa. Job `e2e` chạy `npm run test:e2e` với `PETGAME_CHROMIUM: playwright`, build đi qua webServer.
   - `npx playwright test --list` cho 78 test trong 8 file. Không còn `5173`/`VITE`/`[vite]` trong `tests/e2e`.
2. **`LOBBY_SCRIPT` và ca `modulepreload`**
   - Regex có thể khớp nhầm một chunk tải lười khác cũng tên `index-<hash>.js`, ví dụ khi sau này import động một file `index.ts`. Hiện `dist/build` chỉ có một file như vậy.
   - Canh giữ bắt đủ các hướng hỏng:
     - entry đổi tên (ví dụ `main-*`): hỏng ở "LOBBY_SCRIPT must match the module script";
     - thêm một chunk `index-*` tải lười: canh giữ `readdirSync` hỏng. Nó dùng cùng mẫu với regex và cùng cấp thư mục, nên đếm đúng những gì regex khớp được;
     - preload bị khớp nhầm: hỏng (M3 chứng minh);
     - `base` đổi sang tương đối: `pathname === chunk` không khớp, nên `blocked = 0` và test hỏng.
   - `lobbyTags` đọc thuộc tính theo tên nên không phụ thuộc thứ tự. Nếu thuộc tính không có dấu nháy thì trả rỗng, và canh giữ hỏng to, không qua âm thầm.
   - Test không thể qua mà không chặn gì:
     - `blocked >= 1`;
     - chữ "Không tải được game" + "Kiểm tra mạng" chỉ đến từ nhánh `HTMLScriptElement` tải hỏng của bộ canh tải. Lỗi của thẻ `<link>` bị bỏ qua, và thẻ "Vẫn đang tải…" có chữ khác;
     - entry phải trả 200.

     Vậy thẻ lỗi đến từ sự kiện `error` của entry khi chunk con thiếu. Đó đúng là điều T15 cần.
3. **Bỏ test e2e "Vite dev registers no service worker"**: unit test đủ.
   - `registerServiceWorker` chỉ được gọi ở một chỗ (`main.ts:292`), và lệnh return sớm theo `PROD` là dòng đầu của hàm.
   - Unit test "does nothing outside a production build" kiểm cả việc không đọc `navigator.serviceWorker` lẫn không gắn listener, và M7 bắt được.
4. **Mất gì khi bỏ Vite dev**: xem góp ý 1. Không có lỗi phải sửa ở mục này.
5. **`multiplayer.spec.ts`**: diff chỉ có:
   - import từ `./helpers.ts`;
   - bỏ khai báo `LOBBY_SCRIPT`/`LOBBY_SLOW_MS` cục bộ;
   - bỏ bộ lọc `[vite]` cùng hai chú thích của `watch`;
   - chú thích dòng giữ script sảnh;
   - chú thích `PIXI_ENV_CHUNK`;
   - JSDoc `openWithSwitch`.

   Đúng danh sách ở bước 2, không đụng vùng trùm/thông báo (T63).
6. **Tài liệu**
   - `architecture.md` đúng với mã: server `start` là `tsx src/index.ts` không `watch`, `baseURL` và các trần đều khớp.
   - Chữ PLAN đề xuất cho dòng E2E của `CLAUDE.md`, dòng "E2E cần cổng…" và `tester.md` cũng khớp mã: e2e chỉ dùng 2567, còn `npm run dev:client` một mình (5173) không xung đột.
   - Có một thiếu sót; xem góp ý 2.
7. **Ràng buộc**: `CLAUDE.md`, `.claude/`, `package.json`, `package-lock.json` không đổi; không thêm dependency; `git stash list` rỗng.

## Góp ý không bắt buộc
1. **Ghi lại cái giá của việc bỏ Vite dev.** Hiện chỉ PLAN.md nói tới, `docs/architecture.md` chưa có. Nên thêm một câu vào dòng e2e:
   - stack lỗi trang là của mã đã nén, vì bản build không có sourcemap; ảnh hưởng nhỏ vì `watch` chỉ ghi `err.message`;
   - đường chạy riêng của `npm run dev` không còn e2e nào đi qua.

   Lưu ý: PLAN (Thiết kế 1) nói "URL server khi dev (`connection.test.ts`)" là **không đúng**. Nhánh dev của `serverUrl()` (`packages/client/src/net/connection.ts:6-14`, gọi chéo origin tới `hostname:2567`) không có unit test nào. CORS của `/resume` và `/matchmake` thì đã có test server (`http.test.ts:79`, `worldLimits.test.ts:423`). Đề xuất thêm vào TASKS (hoặc T16b): export `serverUrl` rồi thử ba nhánh (`VITE_SERVER_URL`, `PROD`, dev http/https) bằng `vi.stubEnv`.
2. **Chạy build song song với e2e.** Dòng mới trong `architecture.md` ("sửa client, server hay shared trong lúc chạy không ảnh hưởng lượt đang chạy") đúng với việc sửa file nguồn. Nhưng giờ mọi test đọc `packages/client/dist`. Chạy `npm run build` hay `npm run shots` (không có `--no-build`; shots dùng cổng khác nên chạy song song được) trong lúc e2e chạy sẽ xoá rồi viết lại `dist/` dưới chân server e2e:
   - có lúc thiếu file;
   - chunk có hash mới khi nguồn đã đổi, nên trang đang mở tải lười chunk cũ thì gặp 404;
   - test hỏng chập chờn mà khó hiểu.

   Đề xuất nối thêm vào câu đó: "nhưng đừng chạy `npm run build`/`npm run shots` cùng lúc: chúng xoá và viết lại `dist/` mà server e2e đang phục vụ". Câu này cũng nên vào dòng "Môi trường và lưu ý" của `CLAUDE.md` khi agent chính sửa dòng "E2E cần cổng…".
3. **Ghi chú M1 trong PROGRESS.md đoán sai test nào qua.** Test duy nhất còn qua dưới M1 là `pwa.spec.ts`, vì nó mở trang bằng `${SERVER}` tuyệt đối. Ca `modulepreload` gọi `request.get("/")` theo `baseURL`, nên dưới M1 nó hỏng. Kết luận của M1 vẫn đúng; nên sửa câu ghi chú cho chính xác.
4. `multiplayer.spec.ts` JSDoc `openWithSwitch`: sau khi bỏ mệnh đề, dòng "later. A message the page sends while it unloads" bị ngắn; nên ngắt dòng lại (T16b có thể làm).
5. Chú thích "to be gathered in T16" trong các spec (ví dụ `lobby.spec.ts:7`) giờ nên ghi là T16b. PLAN đã để T16b xoá cùng bản chép, nên chỉ cần nhớ khi làm T16b.
6. Nếu shell của người chạy có biến `CLIENT_DIST`, server e2e sẽ phục vụ thư mục đó thay vì bản vừa build, vì `index.ts:12` và Playwright gộp `process.env`. Trường hợp hiếm. Muốn chặn thì đặt `CLIENT_DIST` rõ ràng trong `env` của webServer, hoặc ghi một dòng trong tài liệu.
