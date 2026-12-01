# PLAN: T45 Thêm cỡ laptop cảm ứng vào e2e cỡ chạm

Code đọc ở `beffb7c` ("Mark T38 done, start T45"). Nguồn:
- dòng T45 trong `TASKS.md`; `docs/design/hud.md`, mục "Cỡ chạm" (T18);
- `tests/e2e/multiplayer.spec.ts` (chỉ đọc): `touchTargets`, `expectTouchable`, `panelFits`, `openPage`, `sendFrom`, và test `touch targets (${screen.name})` chạy cho `PHONE_SCREENS` (390×844 và 844×390);
- `tests/e2e/buttons.spec.ts` (T40: test B2 ở 1280×720 `hasTouch` kiểm *cách bấm*, không kiểm *cỡ*);
- `packages/client/index.html` (CSS vùng chạm `::before` của nút cột phải và 🔗);
- `docs/architecture.md` (danh sách spec e2e).

**Người làm: coder.** Không có việc hình ảnh.

**Không được sửa** `tests/e2e/multiplayer.spec.ts`, `packages/client/src/game/labelLayout.ts`, `labelLayout.test.ts`. Test mới nằm trong spec mới `tests/e2e/touchTargets.spec.ts`. Không chạy `git stash`.

## Test hiện có đo gì

Test `touch targets (phone upright | phone sideways)`:
- **Phần tử đo** (dưới mỗi phạm vi): `button`, `a[href]`, `input`, `.minimap`, `canvas.doll-preview`, chỉ cái đang hiện (`checkVisibility`). Phần tử trong bảng hoặc trong sảnh được cuộn vào tầm nhìn trước (`scrollIntoView({ block: "nearest" })`).
- **Cách đo:** vùng chạm thật. Từ tâm phần tử, đi từng px sang trái, phải, lên, xuống (tối đa 60 px mỗi phía) trong khi `elementFromPoint` vẫn trúng phần tử hay con của nó. Vùng chạm vô hình `::before` được tính; phần bị thứ khác đè thì không. Mỗi phần tử phải ≥ 44 × 44, và trang không được cuộn.
- **Phạm vi:**
  - sảnh (`#lobby`);
  - HUD (`.hud`; phải có `.eat-btn`, `.sound-btn`, `.invite-btn`, `.ball-btn`, `.party-btn`, `.base-btn`, `.craft-btn`, `.wardrobe-btn`, `.action-btn`, `.skill-btn`, `.skill-auto`, `.minimap`);
  - bảng Thú (8 thú, 2 thú đầu đàn), chế độ Thả bớt và hộp xác nhận;
  - Chế tạo;
  - Tủ đồ, cả 4 tab.

  Kèm vài kiểm riêng của điện thoại: nút Bóng ở nửa phải và bấm được bằng ngón thứ hai, chiều cao thẻ thú, "Lv" không tách khỏi số.
- **Ngoại lệ:** không có trong test (điện thoại không có link mời `<a>`, chỉ có nút 🔗). `hud.md` ghi một ngoại lệ: link mời trong ô trạng thái trên desktop *không cảm ứng*.

## Đo thử ở 1280×720 trên HEAD

Script Playwright tạm trong scratchpad (`…/scratchpad/t45/measure.spec.ts`, config tạm kế thừa `playwright.config.ts`). Script chép đúng `touchTargets` và đi đúng các bước của test điện thoại: sảnh, vào thế giới, `debug:give` ×2, đặt trại, chế bánh và bóng xịn, 8 thú, một thú làm việc, rồi HUD, bảng Thú, Thả bớt, hộp xác nhận, Chế tạo, Tủ đồ 4 tab. Kết quả:

| Ngữ cảnh | `isTouch` | Chỗ dưới 44 px | Trang cuộn |
|---|---|---|---|
| 1280×720, `hasTouch: true` (laptop cảm ứng) | đúng (có Đánh, Bắt, 💨, 🔗) | **không có**, ở mọi phạm vi | không |
| 1280×720, không cảm ứng (desktop) | sai | **chỉ link mời** `<a>` trong `.hud-status` (vùng chạm 121 × 17) | không |

HUD laptop cảm ứng gồm `.eat-btn .sound-btn .invite-btn .base-btn .ball-btn .action-btn .party-btn .skill-btn .skill-auto .minimap .craft-btn .wardrobe-btn`.

**Kết luận:**
- **Không cần sửa CSS:** HEAD đã đạt luật ở 1280×720 có cảm ứng.
- Test mới là **lưới chặn lùi**, nên **qua trên HEAD**. Bằng chứng nó bắt được lỗi là các đột biến CSS chỉ có ở desktop (mục Test): các test điện thoại hiện có không thấy những đột biến đó.
- Desktop không cảm ứng đúng như `hud.md`: chỉ link mời là ngoại lệ.

**Không trùng T40:** B2 trong `buttons.spec.ts` dùng cùng ngữ cảnh 1280×720 `hasTouch`, nhưng chỉ kiểm nút nào chạy với chuột nào và với chạm (Đánh, Bắt, 💨). Nó không đo vùng chạm. Test mới không kiểm lại cách bấm.

## Mục tiêu

Luật "mọi chỗ chạm ≥ 44 × 44 px ở cả ba khung hình, kể cả desktop" (`hud.md`) có e2e giữ ở khung hình desktop. Có hai phần:
- laptop cảm ứng: không ngoại lệ;
- desktop không cảm ứng: đúng một ngoại lệ đã ghi, là link mời.

## Phạm vi

**Làm:** spec mới `tests/e2e/touchTargets.spec.ts` với 2 test; tài liệu `hud.md`, `architecture.md`.

**KHÔNG làm:**
- không sửa `multiplayer.spec.ts`, không đổi test điện thoại;
- không đổi CSS hay code client (không cần, xem đo thử);
- không kiểm lại cách bấm (đã có ở `buttons.spec.ts`), không kiểm các phần riêng của điện thoại (ngón thứ hai, chiều cao thẻ khi cầm ngang).

## Thiết kế

### `tests/e2e/touchTargets.spec.ts` (mới)

**Helper chép** từ `multiplayer.spec.ts`, kèm chú thích "Copied because T63 holds multiplayer.spec.ts; to be gathered in T16":
- `contexts` và `afterEach` đóng context;
- `openPage` (rút gọn: không cần `watch`);
- `enterLobby`, `waitForWorld` (bản trong `buttons.spec.ts`/`toasts.spec.ts`);
- `sendFrom`;
- `touchTargets` (nguyên văn);
- `panelFits`;
- `expectTouchable(page, scope, where, allowed?)`.

`expectTouchable` thêm một tham số tuỳ chọn `allowed?: (t) => boolean` cho ngoại lệ đã ghi. Mặc định không có ngoại lệ nào. JSDoc nói rõ chỉ dùng cho ngoại lệ có trong `hud.md`.

**Hàm dựng cảnh** `buildScene(page)`: đúng các bước dựng cảnh của test điện thoại (bảng `pals` 8 con, 2 thú đầu đàn; `debug:give` ×2, `placeBase`, chế `berry_snack` và `great_ball`, cho thú thứ hai làm việc), rồi chờ `.skill-bar` hiện và `.hud-quest` có chữ.

**Hàm đi qua các phạm vi** `walkScopes(page, press, allowed?)`. `press` là `tap` (laptop cảm ứng) hay `click` (desktop):
1. sảnh: `expectTouchable(page, "#lobby", "lobby")` có `.style-btn`, `.swatch`, `#name`, `#join-btn`. Phần này chạy trước khi vào thế giới, nên gọi riêng trước `buildScene`;
2. HUD (`.hud`);
3. bảng Thú: `expectTouchable` cùng `panelFits(…).inside === true` và không tràn ngang;
4. Thả bớt;
5. hộp xác nhận (mở bằng nút Thả của thẻ thú đầu đàn), rồi "Giữ lại";
6. Chế tạo (vừa màn hình);
7. Tủ đồ: `debug:wardrobe`, mỗi tab `look`, `outfit`, `hat`, `weapon`, vừa màn hình.

**T1** `touch targets (touch laptop 1280×720): every button in the lobby, the HUD, the panels and the dialog takes a 44×44 px tap`:
- context `{ viewport: { width: 1280, height: 720 }, hasTouch: true }` (không `isMobile`: laptop dùng bố cục desktop);
- dùng `tap()`;
- HUD phải có đủ 12 tên như danh sách laptop cảm ứng ở trên (`expect.arrayContaining`), tức có `.action-btn` và `.invite-btn`: chắc rằng đây đúng là bố cục cảm ứng;
- **không ngoại lệ nào**.

**T2** `touch targets (desktop 1280×720, no touch): the same, but the invite link in the status may be small`:
- context `{ viewport: { width: 1280, height: 720 } }`, dùng `click()`;
- HUD không có `.action-btn` (kiểm, để chắc đây là bố cục không cảm ứng);
- `allowed` chỉ cho đúng `a[href]` nằm trong `.hud-status`. Mọi chỗ khác dưới 44 px làm test hỏng;
- kiểm thêm link mời có mặt (đúng một `.hud-status a[href]` đang hiện), để ngoại lệ không che một thứ đã biến mất.

**Thời gian:** đo thử mất khoảng 25 s mỗi ngữ cảnh. Hai test dùng `test.slow()` như test điện thoại.

**Kiểm kiểu:** từ T38, `npm run typecheck` kiểm `tests/e2e/*.ts`, nên spec mới phải sạch với `strict` và `noUnusedLocals`. Chỉ chép helper thật sự dùng.

## Kế hoạch triển khai

1. Tạo `tests/e2e/touchTargets.spec.ts` như Thiết kế.
2. **`docs/design/hud.md`**, mục "Cỡ chạm":
   - sau gạch "Đo bằng vùng chạm thật" thêm: "E2E đo ở 390×844 và 844×390 (`multiplayer.spec.ts`), và từ T45 ở 1280×720 có cảm ứng (không ngoại lệ) và không cảm ứng (`touchTargets.spec.ts`)";
   - gạch "Ngoại lệ duy nhất" thêm: "(test desktop không cảm ứng cho phép đúng chỗ này)".
3. **`docs/architecture.md`:** dòng `npm run test:e2e` thêm `touchTargets.spec.ts` (T45: cỡ chạm ở 1280×720, có và không cảm ứng; bản chép `touchTargets`, `expectTouchable` có tham số ngoại lệ, `panelFits`).
4. `npm run typecheck`; `npx playwright test tests/e2e/touchTargets.spec.ts --workers=1`; rồi `npm run test:e2e`.

## Giao thức

Không liên quan: chỉ thêm test.

## Test

Hai test của Thiết kế. **Cả hai qua trên HEAD** (đã đo). Đây là lưới chặn lùi, nên giá trị của nó được chứng minh bằng đột biến.

### Đột biến cho tester

Mỗi đột biến chỉ đổi CSS trong `packages/client/index.html` ở **khung hình desktop** (`@media (min-width: 1025px)`), để các test điện thoại không thấy. Với mỗi cái, chạy `npx playwright test -g "touch targets" --workers=1`. Tất cả tạm thời: hoàn tác, kiểm bằng `sha256sum` hoặc `git diff --stat`, ghi kết quả (test nào hỏng, thông báo) vào `PROGRESS.md`.

| # | Đột biến (trong `@media (min-width: 1025px) { … }` thêm cuối khối `<style>`) | Phải hỏng | Phải qua |
|---|---|---|---|
| M1 | `.eat-btn { min-height: 30px; height: 30px; }` | T1, T2 (HUD) | hai test điện thoại |
| M2 | `.party-close { width: 30px; height: 30px; }` | T1, T2 (bảng Thú, Chế tạo, Tủ đồ) | điện thoại |
| M3 | `.party-btn::before { display: none; }` (mất vùng chạm vô hình) | T1, T2 (HUD) | điện thoại |
| M4 | `.invite-btn::before { display: none; }` (nút 🔗 chỉ có ở bố cục cảm ứng) | T1 | T2 (không có nút này), điện thoại |
| M5 | `.sound-btn { min-height: 30px; min-width: 30px; }` | T2, chứng minh ngoại lệ chỉ cho đúng link mời; T1 | điện thoại |
| M6 | `.swatch { width: 30px; height: 30px; }` | T1, T2 (sảnh) | điện thoại |
| M7 | trong T2, bỏ phép kiểm "link mời có mặt" và đổi `allowed` thành "mọi `a[href]`" | không test nào hỏng; ghi lại để reviewer thấy `allowed` cố ý hẹp. Không bắt buộc bắt | — |

Nếu một đột biến làm test điện thoại hỏng thì media query đang trùng khung hình điện thoại. Ghi lại và chọn mốc rộng hơn (khung ngang là 844 px).

## Tiêu chí hoàn thành

- [ ] `tests/e2e/touchTargets.spec.ts` có T1 (1280×720 `hasTouch`, không ngoại lệ) và T2 (1280×720 không cảm ứng, chỉ cho link mời trong `.hud-status`), đi qua sảnh, HUD, bảng Thú, Thả bớt, hộp xác nhận, Chế tạo, Tủ đồ 4 tab.
- [ ] Helper chép có chú thích cho T16; `expectTouchable` có `allowed` tuỳ chọn và JSDoc.
- [ ] Hai test qua trên HEAD; đột biến M1-M6 cho đúng kết quả (test desktop hỏng, test điện thoại qua); M7 ghi rõ.
- [ ] `npm run typecheck` sạch (spec mới được kiểm); `npm run test:e2e` qua.
- [ ] `hud.md` và `architecture.md` cập nhật như bước 2, 3.
- [ ] `git diff --stat` chỉ có `tests/e2e/touchTargets.spec.ts`, `docs/design/hud.md`, `docs/architecture.md` (cộng `PLAN.md`, `PROGRESS.md`). Không có `multiplayer.spec.ts`, `labelLayout.ts`, `labelLayout.test.ts`, không có CSS.

## Rủi ro, câu hỏi mở

Không có mục CHẶN.

1. **Thú hoang cắn trong lúc đo:** test điện thoại cũng đứng ở chỗ xuất hiện và đo bằng `elementFromPoint` trên DOM, nên chữ bay hay nhãn tên có thể nằm đè lên một nút trong chốc lát. Lớp nhãn có `pointer-events: none`, nên `elementFromPoint` bỏ qua nó. Đo thử 2 lần không gặp. Nếu chập chờn, tester ghi lại; cách sửa là đo lại một lần, như test điện thoại vẫn qua ổn.
2. **Bảng ở 1280×720:** cao 720 px nên bảng Thú 8 thẻ phải cuộn bên trong. `touchTargets` đã cuộn từng phần tử vào tầm nhìn bên trong bảng, và kiểm trang không cuộn. Đo thử: trang không cuộn ở mọi phạm vi.

## Đề xuất cho `TASKS.md`

Không có việc mới. Ghi chú cho T16: `tests/e2e/touchTargets.spec.ts` có bản chép `openPage`, `enterLobby`, `waitForWorld`, `sendFrom`, `touchTargets`, `expectTouchable` (thêm `allowed`), `panelFits`. Khi gom, giữ tham số `allowed` cho bản dùng chung.
