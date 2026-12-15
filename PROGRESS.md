# T96b: dọn nhỏ sau T96

## Vòng 1 (coder)
- [x] Bước 1-3: `packages/shared/src/imports.test.ts`: bỏ `/// <reference types="vite/client" />`; kiểu cục bộ `ViteGlob`, gọi `(import.meta as unknown as ViteGlob).glob("./*.ts", {...})`; dòng chốt `// @ts-expect-error` + `void import.meta.env;`.
- [x] Bước 4: `importGraph(sources)` thuần; regex mới có `from` tuỳ chọn (`[^;"]*?`), luật chỉ-kiểu mới (cả mệnh đề là đúng một khối `{ }` toàn tên `type`); JSDoc nói về `verbatimModuleSyntax` và `import()` động. Test chính giữ nguyên câu kiểm (`graph.size > 20`, không vòng).
- [x] Bước 5: ba `it` nguồn giả (mọi dạng import/export; vòng do import trần và không vòng do import chỉ-kiểu; bỏ file test).
- [x] Bước 6: `docs/architecture.md` thêm vế T96b ở dòng `wildSkill.ts`.
- Lệch kế hoạch: không.
- P1 (probe kiểu, file probe đã xoá): sau khi sửa, `tsc -p packages/shared` báo TS2339 cho `env`, `glob`, `hot` và TS2591 cho `node:fs`; với bản trước (có reference) chỉ báo `node:fs`.
- Đột biến (đã hoàn tác, `cmp`/git sạch):
  - M1 (T96, `combat.ts` import `ALPHA` ở cấp module): "has no import cycle..." hỏng, nên Vite vẫn biến đổi glob khi `import.meta` bị ép kiểu.
  - M2 (thêm lại reference): `tsc -p packages/shared` báo TS2578 Unused '@ts-expect-error'.
  - M3 (regex bắt buộc `from`): hỏng "reads every form..." và "finds a cycle made by a bare import...".
  - M4 (luật chỉ-kiểu cũ): hỏng "reads every form...".
  - M5 (bỏ `continue` file test): hỏng "leaves test files out".
- Lệnh đã chạy: typecheck ✓; `npm test` ✓. Không chạy e2e (chỉ đổi file test shared và một dòng tài liệu).
- Bản vá: scratchpad `t96b-backup/t96b.patch`. Chưa commit.

## Kiểm thử vòng 1 (T96b): PASS
- typecheck ✓ (không cảnh báo mới)   test ✓ (906, 57 file)   build ✓   e2e (không chạy: không đổi code sản phẩm, chỉ `imports.test.ts` và một dòng tài liệu)   photo3d (không chạy)
- Ổn định: `imports.test.ts` chạy lặp 3 lần, 4/4 mỗi lần.
- P1 (file thử `zz_probe.ts` trong shared/src, đã xoá): `tsc -p packages/shared` báo cả bốn: TS2591 `node:fs`, TS2339 `env`, TS2339 `glob`, TS2339 `hot` (trên bản T96 chỉ báo `node:fs`).
- Đột biến (hoàn tác từ bản sao, `cmp` sạch imports.test.ts và combat.ts): M1 (T96: `combat.ts` import `ALPHA` ở cấp module) HỎNG "has no import cycle..." ("alphas.ts → combat.ts → alphas.ts"), nên Vite vẫn biến đổi `glob` dù `import.meta` bị ép kiểu; M2 (thêm lại `reference types="vite/client"`) `tsc -p packages/shared` báo TS2578 Unused '@ts-expect-error'; M3 (regex bắt buộc `from`) HỎNG "reads every form..." và "finds a cycle made by a bare import..."; M4 (luật chỉ-kiểu cũ) HỎNG "reads every form..."; M5 (bỏ `continue` file test) HỎNG "leaves test files out".
- Ràng buộc: chỉ đổi file test và tài liệu; không `git stash`, không worktree, không tiến trình nền; .claude, CLAUDE.md, package-lock.json không đổi.
