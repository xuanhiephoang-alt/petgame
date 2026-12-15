PASS
# REVIEW: T96 Dọn nhỏ sau T35, vòng 1

## Kết luận
Bản sửa đúng PLAN:
- `wildSkill.ts` nhận nguyên văn `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill`;
- `combat.ts` không còn import `alphas.ts`, nên vòng import duy nhất trong shared đã gỡ, và `imports.test.ts` canh nó (M1 hỏng, M2 qua);
- test dời nguyên văn, số test shared 173 → 174 (+1 test canh vòng);
- tài liệu khớp.

Kiểu `vite/client` trong `imports.test.ts` có lọt vào chương trình `tsc -p packages/shared` (tôi đã đo), nhưng `npm run typecheck` vẫn chặn được nhờ chương trình của server. Vì vậy đây là góp ý, không phải lỗi phải sửa. Tôi đã chạy lại typecheck (sạch) và `vitest run packages/shared` (174/174).

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
1. **Kiểu `vite/client` lọt vào chương trình của shared (đã đo).**
   - Probe ở `/tmp/claude-0/s/327752083339/scratchpad/t96probe/` là một file dùng `import.meta.env`, `import.meta.glob`, `import.meta.hot`, biên dịch cùng `packages/shared/src`:
     - có `imports.test.ts` trong chương trình: **không báo lỗi**;
     - loại `imports.test.ts` ra: báo TS2339 cả ba.
   - Như vậy riêng bước `tsc -p packages/shared` không còn chặn mã sản phẩm shared dùng API của Vite (cả khai báo module như `*.svg`), thứ sẽ hỏng khi server chạy bằng `tsx`.
   - **Vẫn được chặn ở mức `npm run typecheck`:** chương trình `tsc -p packages/server` (`types: ["node"]`) chứa đủ 29/29 module sản phẩm của shared (qua barrel `index.ts`), và không có `vite/types/importMeta.d.ts` (chỉ kéo kiểu `vitest`). Probe với cấu hình kiểu server báo TS2339 cả ba. Một module shared mà server không bao giờ nạp thì cũng không hại server.
   - Lưới chặn `node:` trong shared mà tester muốn giữ thì vẫn còn: probe `node:fs` báo TS2591 ở chương trình shared.
   - **Cách rẻ nhất để không lọt gì:** bỏ `/// <reference types="vite/client" />` và ép kiểu tại chỗ, ví dụ `(import.meta as unknown as { glob: (p: string, o: object) => Record<string, string> }).glob("./*.ts", { query: "?raw", import: "default", eager: true })`. Kiểu chỉ sống trong file test, không thành kiểu toàn cục. Chú ý: Vite chỉ biến đổi `import.meta.glob` khi lời gọi có đúng dạng tĩnh này; cần chạy lại M1 để chắc.
   - Hai cách khác tốn hơn:
     - `packages/shared/tsconfig.json` loại `src/imports.test.ts`, kèm một `tsconfig.test.json` riêng cho file đó trong `npm run typecheck`;
     - chuyển test sang `packages/server` (đọc shared bằng `node:fs`).
2. **Ba dạng import mà regex bỏ lọt.** Cả ba là bỏ sót (âm tính giả), không phải báo thừa như PLAN viết ở mục Rủi ro. Hôm nay shared không có dạng nào (đã grep: không có `import "./…"`, `import(`, `export default`), nên không cần làm ngay. Nếu muốn chặn rẻ:
   - **Import để chạy, `import "./x.ts"`:** cho phần `… from` thành tuỳ chọn, ví dụ `/^(import|export)\s+(type\s+)?(?:[^;]*?from\s+)?"\.\/([^"]+)"/gms`. Đây là cạnh giá trị (đổi thứ tự nạp).
   - **`import Def, { type X } from …`:** chỉ coi là chỉ-kiểu khi không có gì đứng trước `{` (không có tên mặc định, không có `* as`). Shared không có `export default` nên dạng này hiện không thể xảy ra.
   - **`import()` động:** không tạo lỗi TDZ lúc nạp module, bỏ qua là hợp lý.

## Đã kiểm (theo các điểm agent chính hỏi)
1. **Dời nguyên văn.**
   - `diff` giữa các dòng bị xoá ở `combat.ts` (trừ import) và thân `wildSkill.ts`: chỉ khác một dòng trống.
   - `diff` giữa các dòng bị xoá ở `skills.test.ts` và `wildSkill.test.ts` (trừ import): giống hệt.
   - JSDoc giữ nguyên. Barrel `export *` không trùng tên.
   - Server vẫn import qua `@petgame/shared` (M5 cho thấy barrel là đường duy nhất).
2. **Vòng `combat` ↔ `alphas` đã gỡ.** `combat.ts` chỉ còn import `boss.ts` và `skills.ts`; `alphas.ts` → `combat.ts` là một chiều. `wildSkill.ts` → `alphas.ts`, `boss.ts`, `skills.ts`, và không ai import ngược về nó. `imports.test.ts` qua; câu kiểm "hơn 20 module" tester thêm vào chặn trường hợp đồ thị rỗng mà vẫn qua suông.
3. **`vite/client`:** xem góp ý 1. Lưới chặn chung vẫn còn, chỉ bước typecheck riêng của shared yếu đi.
4. **Tài liệu và quy ước.**
   - `architecture.md`: hàng `skills.ts` có dấu câu và không còn nói về hàm ở file khác. Hàng `boss.ts`, `alphas.ts`, `wildSkill.ts` mô tả đúng module mới và `imports.test.ts`.
   - `pals.md:357` chỉ còn một lần `combat.ts`, có `wildSkill.ts`.
   - Chú thích `GameRoom.test.ts` nói rõ được phép đổi khi cố ý đổi thứ tự rút.
   - JSDoc và chú thích bằng tiếng Anh; tên file `camelCase.ts`; test đặt cạnh file. Không đổi hành vi, server, client, schema hay message.
   - Chỉ các file như báo cáo đổi; `git stash list` trống.
