# PROGRESS: dựng lại game thành 3D (D2, D3)

Kế hoạch: `PLAN.md`; thiết kế: `docs/design/3d.md`. Mỗi bên chỉ sửa (Edit) trong mục của mình, không ghi đè cả file.

## D2 (coder)

### Bước 0: coder
- [x] Gói: `three@~0.186.1` (cài 0.186.1) chuyển sang dependencies của `packages/client`; devDependencies gốc thêm `@types/three@~0.186.0` (0.186.0), `meshoptimizer@^1.3.0` (1.3.0), `@gltf-transform/core`, `extensions`, `functions` `^4.5.1` (4.5.1). Không gói cũ nào đổi phiên bản (so `package-lock.json` trước và sau).
- [x] Script `shots3d`, `models`, `models:nature`, `models:sheet`; `typecheck` thêm `tsc -p tools/models` (`package.json`). Bốn script mới chưa chạy được tới khi D2, D3 viết file tương ứng.
- [x] `tools/models/tsconfig.json`; `tools/models/nature/catalog.ts` (`NATURE`: 23 model, loại, chiều cao px). Đã đối chiếu bằng script tạm: khớp `HEIGHT` trong `art/nature.ts` và đủ mọi model cây, bụi, đá trong `defaultWorld().layout.props` (`Grass_*` không tính, cỏ làm riêng ở D2c).
- [x] `vitest.config.ts`: thêm `tools/models/**/*.test.ts`.
- [x] `scripts/viStrings.test.mjs`: `GUARDED` thêm `view`, `world3d`, chỉ hai thư mục này được bỏ qua khi chưa có; đường dẫn cũ mà mất thì test vẫn báo lỗi.
- `three` vẫn nằm ở `node_modules/three` của gốc, nên trang web `tools/photo3d` tìm thấy như cũ (pytest nhóm `web`, `server`, `vendor`: 6 qua). `scripts/` không import `three`.
- Bản build client trước và sau giống hệt từng byte.
- Lệch kế hoạch: không.
- Lưu ý: `@gltf-transform/functions` kéo theo `sharp` (Apache-2.0, kèm libvips LGPL), chỉ là gói phụ khi phát triển, không vào bản build.
- Lệnh đã chạy: typecheck ✓, test ✓ (914 test, 57 file, bằng trước khi sửa), build ✓. Chưa chạy e2e.

## D3 (asset-manager)

M1: XONG

### D3a, mốc M1: bộ công cụ SDF và chất liệu
- [x] `tools/models/lib/` (`sdf`, `mesh`, `paint`, `details`, `skin`, `simplify`, `glb`, `build`, `types`, `index`): cách dùng nằm ở ví dụ đầu `index.ts`. `part(name, sdf, {bone, blend...})` tự tính `bounds`; `pair()` tạo hai bên; `coats(màu nền, [{where, paint, soft?}])` trả `color` và `edges`.
- [x] `world3d/look/`: đúng chữ ký; thêm `glassMaterial`, `eyeMaterial`, `DEFAULT_EYE`.
- [x] `world3d/pals/index.ts`: `loadPalModels`, `createPalRig` chạy được ngay với hình tạm, `restingMotion()` cho một `PalMotion` đứng yên.
- Thêm vào giao diện chung (đều là trường tuỳ chọn, code theo chữ ký cũ không phải sửa): `Part.carve`; `Layer.surface`, `strokes`, `patches`, `detail`; `ModelSpec.eyes`; `ClayOptions` không đổi, `glowMaterial` nhận thêm `fade`, `extend`; `PalMotion.air` (0..1, thú đi bộ đang được nhấc khỏi mặt đất).
- **Cho D2:** vị trí trong GLB là phân số 16 bit của tầm với model. Model cao quá 1 đơn vị thì node mang tỉ lệ, nên vẫn phải nhân ma trận node vào `instanceMatrix`. Tên mesh cây đá: `<tên>_lod0`, `<tên>_lod1`; lớp khác `clay` là `<tên>_<lớp>_lod<n>`.
- Lệnh: `npx vitest run tools/models/lib packages/client/src/world3d/look packages/client/src/world3d/pals` ✓ (18 test), `npx tsc -p tools/models` ✓, `npx tsc -p packages/client` ✓.

## Kiểm thử (tester)

### Kiểm thử D2.0 vòng 1: PASS
- typecheck ✓   test ✓ (914, 57 file)   build ✓   e2e ✓ (94/94, 10,3 phút, chạy một lượt, không test nào phải chạy lại)   photo3d ✓ (45, trong venv có đủ gói như CI; xem dưới)
- Tiêu chí hoàn thành (PLAN.md, Bước 0):
  - [x] Gói: đúng phiên bản yêu cầu. `npm ci --dry-run` thoát 0, lock khớp `package.json`. So lock với HEAD: thêm mục mới, không gói cũ nào đổi phiên bản hay bị xoá.
  - [x] Script và `typecheck` đúng PLAN.md. `shots3d`, `models`, `models:nature`, `models:sheet` chưa chạy thử vì file đích thuộc các bước sau.
  - [x] `catalog.ts`: đối chiếu lại bằng script tạm, 23 model khớp `HEIGHT`; model duy nhất của `defaultWorld()` không có trong bảng là 4 loại `Grass_*` (theo kế hoạch).
  - [x] `vitest.config.ts`, `viStrings.test.mjs`: đúng yêu cầu, đường dẫn cũ bị mất vẫn báo lỗi.
- Lỗi do D2.0: không có.
- Lưu ý môi trường (không do D2.0): `python -m pytest -q` bằng Python hệ thống ra 5 hỏng, 40 qua. Máy thiếu `scipy` (3 test báo `ModuleNotFoundError: No module named 'scipy'`) và `fast-simplification` (`test_full_pipeline_from_png_files`: `assert 21468 <= (3000 * 1.1)`; `test_objects_from_one_image_into_an_atlas`: `assert (3 == 1)`). Cài đủ gói như `ci.yml` vào venv tạm ngoài repo thì 45/45 qua. Diff không đụng `tools/photo3d`.
- Test đã thêm: không (Bước 0 chỉ có cấu hình và dữ liệu, PLAN.md không yêu cầu test mới).
