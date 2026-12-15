# PLAN: T96b Dọn nhỏ sau T96

Code đọc ở `ea98970`. Nguồn:
- dòng T96b trong `TASKS.md`;
- `git show 6fa02a7:REVIEW.md` (T96), góp ý 1, 2.

Một vòng coder, một commit. Chỉ đổi `packages/shared/src/imports.test.ts`, cộng một dòng trong `docs/architecture.md`. Không đổi mã sản phẩm.

## Mục tiêu

- **Kiểu của Vite không thành toàn cục.** `tsc -p packages/shared` lại chặn được mã sản phẩm shared dùng `import.meta.env`/`glob`/`hot` của Vite. Hôm nay dòng `/// <reference types="vite/client" />` trong `imports.test.ts` biến các kiểu đó thành toàn cục cho cả chương trình shared (reviewer T96 đã đo).
- **Test canh vòng import không bỏ sót dạng import nào:**
  - `import "./x.ts"` (import để chạy);
  - `import Def, { type X } from "./x.ts"` (có tên mặc định thì không phải chỉ-kiểu).

## Đối chiếu

Cả hai mục còn nguyên ở HEAD: dòng 1 của `imports.test.ts` là reference, và regex dòng 22 bắt buộc có `from`.

### Đã đo trước: Vite vẫn biến đổi lời gọi `glob` khi `import.meta` bị ép kiểu

Probe ở `/tmp/claude-0/s/327752083339/scratchpad/t96/vprobe/`: một `cast.test.ts` và một `a.ts`, chạy bằng `npx vitest run --root <probe> --globals` (Vite 8.3.3 của repo).
- File test gọi `(import.meta as unknown as { glob: … }).glob("./*.ts", { query: "?raw", import: "default", eager: true })`.
- Kết quả là `{ "./a.ts": "export const A = 1;\n" }`, tức glob **có** được biến đổi. Vite bỏ chính file gọi ra khỏi kết quả, như hôm nay.
- `esbuild.transformSync` cũng cho thấy phép ép kiểu bị xoá thành `import.meta.glob(...)` trước khi plugin glob đọc.
- Coder vẫn phải chạy lại M1 của T96 (bảng đột biến) để chắc trong repo thật.

### Đã đo trước: regex và luật chỉ-kiểu mới

Script chỉ đọc `/tmp/claude-0/s/327752083339/scratchpad/t96/re.mjs` chạy regex và luật mới (bước 4):
- Trên nguồn giả của bước 5, nó cho đúng `[side.ts, def.ts, mixed.ts, ns.ts, star.ts, multi.ts]`.
- Trên 29 module thật của shared, nó cho **cùng đồ thị** với regex cũ (71 cạnh, không khác cạnh nào). Không đổi kết quả hôm nay.

## Kế hoạch triển khai: `packages/shared/src/imports.test.ts`

**1. Bỏ dòng `/// <reference types="vite/client" />`.**

**2. Ép kiểu tại chỗ gọi `glob`:**
```ts
/**
 * The source of every module next to this file, by name (`./alphas.ts`). Read through Vite (`?raw`), not `node:fs`: the
 * node types would join this package's own type check and stop it from refusing a `node:` import in shared code, which
 * runs in the browser too. `import.meta` is cast here, with no `vite/client` reference: that would make Vite's
 * `import.meta.env`/`glob`/`hot` types global to the whole of shared's type check (T96b). Vite still rewrites the call
 * (the cast is gone by then).
 */
const SOURCES = (import.meta as unknown as ViteGlob).glob("./*.ts", { query: "?raw", import: "default", eager: true });
```
Kèm kiểu cục bộ:
```ts
/** The one Vite `import.meta` call this file makes, typed here only (T96b). */
interface ViteGlob {
  glob(pattern: string, options: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
}
```
Giữ đúng dạng `.glob("./*.ts", { … })` với đối số là chữ tĩnh: Vite chỉ biến đổi dạng đó.

**3. Chốt tự động để kiểu Vite không quay lại thành toàn cục.** Ngay dưới `SOURCES`:
```ts
// Shared's type check must not know Vite's `import.meta` (T96b): if a `vite/client` reference comes back anywhere in
// shared, this line stops erroring and `tsc -p packages/shared` fails on the unused directive.
// @ts-expect-error -- `env` is Vite's, unknown to shared on purpose
void import.meta.env;
```
- Lúc chạy thì vô hại: Vitest có `import.meta.env`.
- Nhờ dòng này, phép đo bằng tay của reviewer thành kiểm tra thường trực trong `npm run typecheck`.
- `tsc -p packages/server` không chứa file test của shared, nên không bị ảnh hưởng.

**4. Tách hàm dựng đồ thị thuần nhận nguồn đầu vào**, cục bộ trong file test (không xuất ra shared, vì không phải logic game):
```ts
/**
 * Value imports and re-exports between modules, from their sources keyed "./name.ts": `name.ts` -> the files it loads, in
 * source order. Test files are left out. Counted: `import … from`, `export … from` and a bare `import "./x.ts"` (it runs
 * x.ts). Left out, being erased at run time: `import type`/`export type`, and a clause that is only `{ … }` with every
 * name marked `type` (with no default name or `* as` before it; this holds because the base tsconfig has no
 * `verbatimModuleSyntax`, which would keep `import { type X }` as a bare import). A dynamic `import()` is left out too:
 * it runs after load, so it makes no load-order (TDZ) trouble.
 */
function importGraph(sources: Record<string, string>): Map<string, string[]> { … }
```
- Regex mới (multiline, dotall; nhóm `clause` là phần trước `from`, `undefined` khi là import để chạy):
  ```ts
  /^(import|export)\s+(type\s+)?(?:([^;"]*?)\s*from\s+)?"\.\/([^"]+)"/gms
  ```
  - `[^;"]` (thêm `"`) để phần trước `from` không nuốt qua một chuỗi khác.
- Luật chỉ-kiểu:
  ```ts
  const clause = m[3]?.trim();
  const typeOnly = !!m[2] || (clause !== undefined && /^\{[^}]*\}$/.test(clause) && clause.slice(1, -1).split(",").every((n) => !n.trim() || n.trim().startsWith("type ")));
  ```
  Tức là chỉ khi cả mệnh đề là đúng một khối `{ … }`.
- `valueImports()` thành `importGraph(SOURCES)`. Test chính "has no import cycle…" giữ nguyên câu kiểm, cả `graph.size > 20`.

**5. Test mới trong `describe("imports")`**, dùng nguồn giả, không đọc file:
- **`it("reads every form of import and export (fake sources)")`:** một nguồn `./a.ts` gồm các dòng dưới đây, nối bằng `\n`. Mong đợi `importGraph({ "./a.ts": src }).get("a.ts")` bằng đúng `["side.ts", "def.ts", "mixed.ts", "ns.ts", "star.ts", "multi.ts"]`, theo thứ tự.

  | Dòng trong nguồn giả | Có cạnh? |
  |---|---|
  | `import "./side.ts";` | có, `side.ts` |
  | `import Def, { type X } from "./def.ts";` | có, `def.ts` |
  | `import { type Y } from "./typeOnly.ts";` | không |
  | `import type { Z } from "./typeKw.ts";` | không |
  | `import { a, type B } from "./mixed.ts";` | có, `mixed.ts` |
  | `import * as ns from "./ns.ts";` | có, `ns.ts` |
  | `export * from "./star.ts";` | có, `star.ts` |
  | `export type { W } from "./reType.ts";` | không |
  | `import {\n  c,\n  d,\n} from "./multi.ts";` | có, `multi.ts` |
  | `const path = "./notImport.ts";` | không |
  | `const later = () => import("./dynamic.ts");` | không |

- **`it("finds a cycle made by a bare import, and none made by type-only imports (fake sources)")`:**
  - `findCycles(importGraph({ "./a.ts": 'import { b } from "./b.ts";', "./b.ts": 'import "./a.ts";' }))` bằng `["a.ts → b.ts → a.ts"]`;
  - `findCycles(importGraph({ "./a.ts": 'import { type B } from "./b.ts";', "./b.ts": 'import type { A } from "./a.ts";' }))` bằng `[]`.
- **`it("leaves test files out")`:** `importGraph({ "./a.ts": "", "./a.test.ts": 'import "./a.ts";' })` chỉ có khoá `a.ts`.

**6. `docs/architecture.md` dòng 37**, sau "`imports.test.ts` canh vòng import trong shared, T96" thêm:

> ; đọc nguồn bằng `import.meta.glob` ép kiểu tại chỗ, không có `vite/client`, để kiểu của Vite không thành toàn cục khi `tsc -p packages/shared`, và một dòng `@ts-expect-error` chốt điều đó (T96b)

## Chứng minh (tester làm, ghi vào PROGRESS.md)

**P1. Probe kiểu.**
1. Tạo tạm `packages/shared/src/zzViteProbe.ts`:
   ```ts
   import { readFileSync } from "node:fs";
   export const probe = [import.meta.env, import.meta.glob("./*.ts"), import.meta.hot, readFileSync];
   ```
2. Chạy `npx tsc -p packages/shared`. Phải báo TS2339 cho `env`, `glob`, `hot`, và lỗi cho `node:fs` (TS2591 hoặc TS2307).
3. Làm lại bước 2 trên HEAD trước khi sửa (có reference): chỉ `node:fs` bị báo. Ghi cả hai kết quả.
4. **Xoá file probe** trước khi commit.

**P2. Vite vẫn biến đổi glob:** chạy M1 dưới đây.

## Test

**Lệnh:**
- `npx vitest run packages/shared/src/imports.test.ts`
- `npx tsc -p packages/shared`
- `npm run typecheck`
- `npm test`

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Phải hỏng |
|---|---|---|
| M1 (của T96) | `combat.ts`: thêm `import { ALPHA } from "./alphas.ts";` và `export const _probe = ALPHA.skillChance;` | "has no import cycle…", báo `combat.ts → alphas.ts → combat.ts`. Chứng minh glob ép kiểu vẫn đọc được nguồn thật. |
| M2 | Thêm lại `/// <reference types="vite/client" />` ở dòng 1 | `tsc -p packages/shared`: TS2578 (Unused '@ts-expect-error' directive) |
| M3 | Regex quay về `from` bắt buộc (`…[^;]*?from\s+"…`) | "reads every form…" (thiếu `side.ts`) và "finds a cycle made by a bare import" |
| M4 | Luật chỉ-kiểu quay về "có `{ }` ở đâu đó mà mọi tên là `type`" (như HEAD) | "reads every form…" (thiếu `def.ts`) |
| M5 | Bỏ `continue` với `.test.ts` | "leaves test files out" |

## Tiêu chí hoàn thành

- [ ] Không còn `/// <reference types="vite/client" />` trong shared (`grep -rn "vite/client" packages/shared` trống). `glob` gọi qua `import.meta` ép kiểu, có dòng chốt `@ts-expect-error`.
- [ ] P1: probe báo lỗi `env`, `glob`, `hot` và `node:fs` sau khi sửa (trên HEAD chỉ `node:fs`). File probe đã xoá.
- [ ] `importGraph` thuần nhận nguồn; ba test nguồn giả qua. Test chính qua mà không đổi câu kiểm.
- [ ] M1-M5 bị bắt như bảng.
- [ ] `architecture.md` cập nhật.
- [ ] typecheck, `npm test` sạch. Không đổi mã sản phẩm.

## Rủi ro, câu hỏi mở

- **Regex vẫn không phải trình phân tích TypeScript.** Một chuỗi hay chú thích chứa đúng dạng `import "./x.ts"` ở đầu dòng sẽ bị tính là cạnh (báo thừa, không lọt). Chấp nhận. Nếu sau này báo nhầm thì sửa regex, không xoá test.
- **Nếu bật `verbatimModuleSyntax`**, `import { type X }` thành import để chạy. JSDoc của `importGraph` đã ghi điều kiện này; khi đó luật chỉ-kiểu phải đổi theo.
- Không có mục "CHẶN:".
