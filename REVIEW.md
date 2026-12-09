PASS
# REVIEW: T16b Gom helper e2e bị chép vào `tests/e2e/helpers.ts`, vòng 1

## Kết luận
Refactor đúng PLAN.md, giữ nguyên hành vi. Helper chung khớp từng chữ với bản gốc; khác bản gốc chỉ ở `export` và ở chỗ gộp `openWithSwitch`, mà phần gộp này cũng đúng thiết kế. Thân test chỉ có các thay đổi được phép (Thiết kế 3). Flake mới `exploring: quest tracker…` là một cuộc đua có sẵn giữa tin nhắn và patch state, không do T16b. Đề xuất mở việc riêng.

## Lỗi phải sửa
Không có.

## Đã kiểm
1. **Hành vi không đổi**
   - `git diff 975813f` của 8 spec, phần dòng thêm vào gồm:
     - khối import và `cleanUpAfterEach();`;
     - `&& t.onTop`;
     - hai câu `expect(used.…)`;
     - lời gọi đổi dạng: `openWithSwitch(browser, "Drifter")` / `"Phone"`, `boxesOf(page, BOXED)`, `openPage(browser, "/", "Ngón to", options)`, `newContext(...)` thay cho `browser.newContext` + `contexts.push`;
     - chú thích mở đầu.
   - Trong `multiplayer.spec.ts` chỉ thêm import và `cleanUpAfterEach();`. Các hunk bị xoá đúng các khối PLAN liệt kê (3-95, 427-485, 1392, 1448, 2054-2143, 2507, 3116).
   - `lobby.spec.ts`: `calm` không còn `contexts.push(calm.context())` thừa, nên không bị đẩy vào `contexts` hai lần.
   - `touchTargets`, `expectTouchable`, `panelFits`, `Target`: `diff` với bản `touchTargets.spec.ts` cũ chỉ khác chữ `export`.
   - `watch`, `openPage`, `enterLobby`, `join`, `waitForWorld`, `playerCount`: giống bản `multiplayer.spec.ts`. `openPage` gọi `newContext`, tương đương `browser.newContext` + `contexts.push`.
   - `boxesOf`: là thân của `boxes` cũ, chỉ thêm tham số selector.
   - `touchTargets.spec.ts`: `openPage` mới mở `"/?quality=low"`, đúng URL của bản cũ; chỉ thêm `watch`.
2. **`openWithSwitch` gộp**
   - Thứ tự xử lý: `down` (đóng 4010), rồi `hang` (trả về, không nối server, `used.hung++`), rồi nối server.
   - Chiều trang → server bị chặn theo `frozen`. Chiều server → trang: chặn theo `frozen` trước, rồi đến nhánh flap (`used.flapped++`, đóng hai đầu), rồi chuyển tin. `onClose` hai chiều như cũ.
   - Socket bị treo không vào `sockets`, giống bản `reconnect.spec.ts` cũ.
   - Khi không bật công tắc nào, hành vi giống hệt cả hai bản cũ.
   - `used` là object sống; hai test đọc nó sau khi trang đã vào lại / overlay đã ẩn.
   - Ba đột biến D2, D3, D4 đều bị bắt. Riêng D3 chứng minh lỗ hổng cũ: trước T16b, bỏ nhánh `hang` mà test 2 vẫn qua.
3. **`cleanUpAfterEach()`**
   - Hàm chỉ đăng ký `test.afterEach` khi được gọi. Mỗi spec gọi đúng một lần ở cấp file (`grep -c` cho 1/1 ở cả 8 file), nên hook gắn vào suite gốc của từng file.
   - `helpers.ts` không gọi hook ở cấp module. D5 xác nhận hook chạy cho cả `lobby.spec.ts` lẫn `pwa.spec.ts` trong cùng một worker.
   - Không spec nào dùng `configure`/`fullyParallel`/`beforeAll`. Mỗi worker chạy tuần tự, nên dùng chung `contexts`/`observers`/`pageLog` ở cấp module là an toàn.
   - Thân hook giữ thứ tự cũ: in log, cho observer rời, đóng context.
   - `grep` tìm định nghĩa trùng (lệnh của PLAN) in rỗng.
4. **Flake `exploring: quest tracker, minimap and opening a treasure chest`** (`multiplayer.spec.ts:496`): không do T16b. Lý do:
   - Trong `systems/world.ts:97-102`, `openChest` xoá rương khỏi state rồi gửi ngay `broadcast(ChestOpened)` và `notify` (`client.send`). Tin nhắn đi ngay, còn patch state (rương mất, gỗ/đá/quả tăng) chỉ đi ở lượt patch kế tiếp (mặc định khoảng 50 ms).
   - Test chờ toast "Rương báu" rồi đọc `room.state.chests` **một lần** (`page.evaluate`). Đọc ngay sau khi toast hiện mà patch chưa tới thì `open` là false. Máy bận (2 worker, WebGL phần mềm) làm việc này dễ xảy ra hơn.
   - T16b không đổi thân test này và không đổi gì trên đường chạy của nó. Hook dọn dẹp của `multiplayer.spec.ts` giống hệt bản cũ. `watch` chỉ ghi vào một mảng.
   - Xem đề xuất ở góp ý 1.
5. **`serverUrl`**
   - Mã chạy chỉ đổi ở chỗ thêm `export` và JSDoc.
   - 4 unit test phủ đủ ba nhánh: `VITE_SERVER_URL`, `PROD`, dev http/https. Mọi ca đều stub `VITE_SERVER_URL` rõ ràng, nên biến có sẵn của máy không lọt vào test. `afterEach` gỡ stub.
   - Đã chạy `npx vitest run packages/client/src/net/connection.test.ts`: 15/15. D7 a-d đều bị bắt.
6. **`CLIENT_DIST`**
   - Đường dẫn tuyệt đối qua `import.meta.url`, trùng giá trị mặc định của `index.ts:12`. Vì vậy khi shell không đặt biến này thì không có gì thay đổi.
   - `env` của webServer được ưu tiên hơn `process.env`. D8 xác nhận dòng ghim có tác dụng.
7. **Tài liệu**
   - `architecture.md` có đủ:
     - cái giá của việc bỏ Vite dev: stack đã nén; đường dev chỉ còn unit `serverUrl`, `register.test.ts` và test CORS của server, ba thứ này đều có thật;
     - cảnh báo không chạy `npm run build`/`npm run shots` song song với e2e;
     - lý do ghim `CLIENT_DIST`;
     - dòng Helper (`cleanUpAfterEach`, `newContext`, `PHONE`, `recordSends`, `boxesOf`, `LONGEST_TOASTS`, `expectTouchable(…, allowed)`);
     - dòng `reconnect.spec.ts` và dòng Cắt mạng (`hangNext`, `flapNext`, `used`).
   - Câu trong `hud.md` đúng với `inviteLink = t.tag === "a" && t.inStatus && t.onTop`, và D1a/D1b chứng minh.
8. **Ràng buộc**: so với HEAD, `CLAUDE.md`, `.claude/`, `package.json`, `package-lock.json` không đổi; không thêm dependency; `git stash list` rỗng. Thời gian cả suite 512-532 s, so với 520 s trước đó, nằm trong ngưỡng 110 %.

## Góp ý không bắt buộc
1. **Việc mới cho TASKS.md** (sửa test, ngoài phạm vi T16b vì PLAN cấm đổi thân test): "test `exploring: quest tracker…` đọc state ngay sau toast nên đua với patch". Cách sửa: thay lần đọc `page.evaluate` duy nhất ở `multiplayer.spec.ts:489-496` bằng
   ```ts
   await expect.poll(() => page.evaluate((id) => { … return { open: …, total: … }; }, chest))
     .toEqual({ open: true, total: expect.any(Number) });
   ```
   rồi kiểm `total > 0`. Gọn hơn nữa: `expect.poll` riêng cho `open` rồi cho `total`.
   - Nên rà thêm các test khác có cùng mẫu "chờ toast/tin nhắn rồi đọc `room.state` một lần". Chúng có cùng cuộc đua.
   - Có thể ghi một câu vào `architecture.md`, mục e2e: tin nhắn của server đến trước patch state của cùng tick, nên đọc state sau một toast phải dùng `expect.poll`.
2. Trong `reconnect.spec.ts`, chú thích mở đầu "T24: …" nằm sau `cleanUpAfterEach();`, còn các spec khác để chú thích ngay sau import rồi mới gọi hàm. Chỉ là thứ tự cho đồng đều, không ảnh hưởng gì.
3. Dòng "Helper" trong `architecture.md` chưa nhắc `watch`, `sendFrom`, `playerCount`, `contexts`/`observers` là export của `helpers.ts`; `observer`/`closedWorld` thì đã có ở dòng Cắt mạng. Có thể thêm cho đủ ở lần sửa tài liệu sau.
