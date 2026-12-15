PASS
# REVIEW: T96b Dọn nhỏ sau T96, vòng 1

## Kết luận
Bản sửa đúng PLAN:
- bỏ `/// <reference types="vite/client" />` và ép kiểu `import.meta` ngay tại chỗ gọi `glob`, nên kiểu của Vite không còn thành toàn cục trong `tsc -p packages/shared`;
- dòng `@ts-expect-error` + `void import.meta.env` biến phép đo bằng tay của tôi ở T96 thành kiểm tra thường trực;
- `importGraph` thuần, regex mới bắt được import để chạy và import mặc định lẫn kiểu.

Tôi đối chiếu regex mới với chính bộ phân tích của TypeScript trên 29 module thật: khớp hoàn toàn. P1 và M1-M5 như bảng. Tôi đã chạy lại `tsc -p packages/shared`, `npm run typecheck` và `imports.test.ts` (4/4): đều sạch. Không còn lỗi phải sửa.

## Lỗi phải sửa
Không có.

## Góp ý không bắt buộc
- Dòng `@ts-expect-error` cũng sẽ báo TS2578 nếu một bản `vitest` sau này tự thêm `env` vào kiểu `ImportMeta`. Khi đó câu báo chỉ thẳng vào dòng này và chú thích ngay trên đã giải thích lý do, nên dễ xử lý. Chỉ ghi lại để biết.

## Đã kiểm (theo các điểm agent chính hỏi)
1. **`void import.meta.env` lúc chạy: vô hại.**
   - Chỉ là một lần đọc thuộc tính của đối tượng `import.meta`, không truy cập sâu hơn. Dưới Vitest nó là object thật; ở môi trường không có Vite thì là `undefined`. `void` bỏ giá trị, không ném lỗi.
   - Lúc typecheck, chỉ chương trình của shared chứa file test này: `tsc -p packages/server` và `packages/client` chỉ nạp shared qua `index.ts`, không chứa file test. Vì vậy chỉ shared bị chốt, đúng ý.
   - `grep vite/client packages/shared` chỉ còn hai chú thích.
2. **Regex mới không báo thừa trên mã shared thật (đã đo).**
   - Script chỉ đọc `/tmp/claude-0/s/327752083339/scratchpad/t96b/truth.mjs` dựng đồ thị bằng `ts.createSourceFile`: duyệt `ImportDeclaration`/`ExportDeclaration`, coi `isTypeOnly` của mệnh đề và của từng tên là chỉ-kiểu, coi có tên mặc định là cạnh giá trị.
   - Kết quả: **29 file, 71 cạnh, 0 file khác** so với regex.
   - Vì sao chắc:
     - regex neo `^` ở đầu dòng, nên dòng JSDoc (` * import …`) không khớp;
     - mệnh đề `[^;"]*?` không vượt qua dấu `;` hay một chuỗi, nên `export const X = "./a.ts"` hay một chuỗi chứa "import" giữa dòng không thành cạnh;
     - `import("./x.ts")` động không khớp, vì sau `import` phải là khoảng trắng.
   - Còn lại đúng rủi ro PLAN đã nêu: một dòng trong chuỗi nhiều dòng (template literal) bắt đầu bằng `import "./x.ts"`. Trường hợp đó là báo thừa, không bỏ lọt.
3. **Luật chỉ-kiểu và ghi chú `verbatimModuleSyntax` đúng.**
   - Chỉ-kiểu khi có `import type`/`export type`, hoặc khi cả mệnh đề là đúng một khối `{ … }` mà mọi tên đều `type`.
   - Có tên mặc định hay `* as` đứng trước thì là cạnh giá trị. Bộ phân tích TypeScript cũng cho cùng kết quả.
   - Với `verbatimModuleSyntax`, TypeScript giữ `import { type X } from "./x"` thành `import {} from "./x"`, tức vẫn nạp module. Vì vậy câu "this holds because the base tsconfig has no `verbatimModuleSyntax`" là đúng. `tsconfig.base.json` hôm nay không bật tuỳ chọn này.
4. **Tài liệu khớp.** `architecture.md` dòng 37 (glob ép kiểu tại chỗ, không có `vite/client`, có dòng `@ts-expect-error` chốt, T96b) khớp code. JSDoc của `SOURCES` và `importGraph` mô tả đúng hành vi.
5. **Quy ước.**
   - Chú thích bằng tiếng Anh.
   - Hàm dựng đồ thị và tìm vòng là hàm cục bộ trong file test, không xuất ra shared.
   - Test chính giữ nguyên câu kiểm (cả `graph.size > 20`). Ba `it` nguồn giả kiểm đúng hành vi; M3, M4, M5 làm chúng hỏng.
   - Không đổi mã sản phẩm. Chỉ `imports.test.ts`, `architecture.md` và `PROGRESS.md` đổi; `git stash list` trống.
