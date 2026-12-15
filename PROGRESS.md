# T96: dọn nhỏ sau T35

## Vòng 1 (coder)
- [x] Bước 1: `packages/shared/src/wildSkill.ts` (mới): `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill` chuyển nguyên văn từ `combat.ts`, kèm JSDoc và JSDoc cấp file.
- [x] Bước 2: `combat.ts` bỏ phần đó, bỏ import `ALPHA` và `WILD_SKILL_MAX_LEVEL`.
- [x] Bước 3: `index.ts` xuất `wildSkill.ts` (sau `alphas.ts`). Server không đổi import.
- [x] Bước 4: `wildSkill.test.ts` (mới) nhận hai khối `describe("wildCastLevel")` và `describe("wildTriesSkill")` nguyên văn; `skills.test.ts` bỏ import `ALPHA`, `mulberry32` và ba tên đã dời. Số test shared: trước 173, sau 174 (đúng +1 của `imports.test.ts`); cả repo 897 -> 898.
- [x] Bước 5: `packages/shared/src/imports.test.ts` (mới): đồ thị import giá trị (bỏ import kiểu), DFS tìm vòng. Có `/// <reference types="node" />` ở dòng đầu vì tsconfig của shared không có kiểu node (không đổi tsconfig).
- [x] Bước 6: chú thích ở `GameRoom.test.ts` (đếm số lần rút) theo plan.
- [x] Bước 7: `docs/architecture.md`: hàng `skills.ts` bỏ đoạn thừa; hàng `boss.ts`, `alphas.ts` thêm `wildSkill.ts`. Không có mục liệt kê file test shared nên không thêm `imports.test.ts` riêng.
- Lệch kế hoạch: chỉ `/// <reference types="node" />` nói trên.
- Đột biến (đã hoàn tác, `cmp` sạch):
  - M1 (combat.ts import `ALPHA` cấp module): `imports.test.ts` hỏng, "alphas.ts → combat.ts → alphas.ts".
  - M2 (chỉ `import type` từ alphas): `imports.test.ts` qua (đúng ý).
  - M3 (`<=` thành `<`): "includes the chance itself and nothing above it" hỏng.
  - M4 (`WILD_SKILL_CHANCE = 0.07`): "pins the common chance at 6%" hỏng (cùng 2 test khác).
  - M5 (bỏ export trong `index.ts`): typecheck báo server thiếu `wildCastLevel`/`wildTriesSkill`.
- Lệnh đã chạy: typecheck ✓; `npm test` ✓ (898); `npm run build` ✓. Không chạy e2e: chỉ đổi shared thuần (chuyển hàm, không đổi hành vi), tester chạy cả bộ.
- Bản vá: scratchpad `t96-backup/t96.patch` (chưa gồm 3 file mới chưa theo dõi). Chưa commit.

## Kiểm thử vòng 1 (T96): PASS
- typecheck ✓   test ✓ (898, 57 file)   build ✓ (qua webServer e2e)   e2e ✓ (92 qua, 11,1 phút, `--retries=0 --trace retain-on-failure`; log `/tmp/claude-0/s/327752083339/scratchpad/e2e-T96.log`)   photo3d (không chạy)
- Phần dời là nguyên văn: so `git diff` của `combat.ts` với `wildSkill.ts`: `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill` và JSDoc giống từng chữ, chỉ bỏ hai import (`ALPHA`, `WILD_SKILL_MAX_LEVEL`) khỏi combat.ts. `wildSkill.test.ts` so với các dòng bị xoá ở `skills.test.ts` (sắp xếp rồi `comm`): mọi dòng bị xoá đều có trong file mới, chỉ khác dòng import (đúng ý); không đổi assertion. `skills.test.ts` chỉ thêm `import { attackLandsWithinMs } from "./combat.ts"`.
- Đột biến (hoàn tác từ bản sao, `cmp` sạch combat.ts, index.ts, wildSkill.ts): M1 (combat.ts import giá trị từ alphas.ts) HỎNG `imports.test.ts` ("alphas.ts → combat.ts → alphas.ts"); M2 (chỉ `import type`) QUA đúng ý; M3 (`<=` thành `<`) HỎNG "includes the chance itself and nothing above it"; M4 (0,07) HỎNG 3 test; M5 (bỏ export trong index.ts) typecheck báo server thiếu `wildCastLevel`/`wildTriesSkill`.
- Thử vòng import ngoài M1 (file tạm `zz_*.ts` trong shared/src, đã xoá): bắt được: vòng 3 file (`a → b → c → a`), vòng re-export (`export * from` và `export { } from`), vòng với `import { type X, giá_trị }`, import nhiều dòng, `import * as`; không báo giả khi chỉ có cạnh kiểu một chiều (`import { type X }`). Bỏ lọt (lý thuyết, repo hiện không có dạng nào): (a) import tác dụng phụ `import "./x.ts"`; (b) `import Def, { type X } from` (import mặc định lẫn kiểu bị tính là chỉ-kiểu); (c) `import()` động. Repo chỉ có import mặc định từ `./data/*.json with { type: "json" }`, không nằm trong đồ thị. Ghi lại để biết giới hạn.
- Kiểm `/// <reference types="node" />`: PHÁT HIỆN VÀ ĐÃ SỬA. Thử đặt `import { readFileSync } from "node:fs"` vào `wildSkill.ts`: `tsc -p packages/client` KHÔNG báo lỗi (cả khi bỏ `imports.test.ts`: chương trình client đã có `@types/node` qua `vite/client`, nên typecheck client chưa bao giờ chặn `node:` trong shared). Nhưng `tsc -p packages/shared` TRƯỚC khi có `imports.test.ts` báo TS2591; với `reference types="node"` của bản coder nó hết báo (kiểu node lọt vào chương trình của shared) nên mất lưới bảo vệ duy nhất. Đã sửa `packages/shared/src/imports.test.ts` (chỉ file test): đọc nguồn bằng `import.meta.glob("./*.ts", { query: "?raw", import: "default", eager: true })` kèm `/// <reference types="vite/client" />` thay cho `node:fs`; thêm một câu kiểm đồ thị có hơn 20 module (tránh qua rỗng). Kết quả: `tsc -p packages/shared` lại báo TS2591 với `node:fs`; M1 vẫn bị bắt; typecheck sạch; 898 test qua; test lặp 3 lần qua.
- Ràng buộc: sản phẩm chỉ đổi combat.ts, index.ts, wildSkill.ts (của coder); không đổi giao thức/schema/server; .claude, CLAUDE.md, package-lock.json không đổi; không worktree, không `git stash`, không tiến trình nền, cổng 2567 trống.
