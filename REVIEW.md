PASS
# REVIEW: D2.0 Gói và khung cho bản 3D (Bước 0 của D2), vòng 1

## Kết luận
Đủ 5 mục đầu của Bước 0 trong PLAN.md, không làm thừa. Bản deploy (cài bỏ dev) vẫn cài đúng và không dính gói dựng model. Không có lỗi phải sửa. Mục 6 (typecheck, test, build) do tester xác nhận.

## Lỗi phải sửa
(không có)

## Góp ý không bắt buộc
- **Image deploy nặng thêm 23 MB** (`node_modules` khi cài bỏ dev: 318 MB lên 341 MB). `three` nay là dependency của client nên `npm prune --omit=dev` giữ lại, dù server không dùng. `pixi.js` (83 MB) đã bị như vậy từ trước. Có thể làm một việc riêng: prune chỉ theo workspace server, bỏ cả hai gói khỏi image.
- **`scripts/viStrings.test.mjs:48`:** khi `view/` và `world3d/` đã có (sau D2a, D2b), nên bỏ `existsSync` và ghi thẳng hai đường dẫn. Nếu để nguyên, sau này đổi tên thư mục thì phần canh tự mất mà test vẫn xanh.
- **`tools/models/nature/catalog.ts`:** chưa có test giữ khớp với bố cục thế giới. Ở D2c nên thêm test: mọi `layout.props` không phải `Grass_*` đều có trong `NATURE`.
- **Khi commit:** `git add` đích danh `tools/models/tsconfig.json` và `tools/models/nature/catalog.ts`, không add cả `tools/models/`, vì D3 đang ghi vào đó.

## Đã kiểm
1. **Gói.** `three` ở dependencies của client; các gói còn lại ở devDependencies gốc, đúng phiên bản trong PLAN. So `package-lock.json` trước và sau: không gói cũ nào đổi phiên bản hay bị xoá; chỉ cờ `dev` của `three` đổi; mọi gói mới đều là `dev`, tải từ registry npm, không có install script.
2. **Deploy.** Dựng lại trong thư mục tạm với `--ignore-scripts`: `npm ci --omit=dev`, và `npm ci` rồi `npm prune --omit=dev` như Dockerfile. Cả hai chạy được, còn `tsx`, `express`, `colyseus`; không còn `sharp` hay `@gltf-transform/*`. Không build image Docker thật.
3. **CI.** Không cần sửa: `npm ci` khớp lockfile, Node 22 đạt yêu cầu của `sharp` (≥ 20.9), typecheck đã gồm `tools/models`.
4. **photo3d.** `web.py:47` đọc `node_modules/three` ở gốc; gói vẫn nằm đó (0.186.1), trùng bản CDN dự phòng. Không chạy lại pytest.
5. **Catalog.** So bằng script: 23/23 tên và chiều cao khớp `HEIGHT`; đủ mọi model trong `defaultWorld().layout.props` trừ 4 loại `Grass_*` (cỏ làm riêng ở D2c); không có mục thừa. Loại (`kind`) khớp cách chia của `drawProp`.
6. **Test canh viStrings.** Không bị nới: danh sách cũ giữ nguyên, đường dẫn cũ mà mất vẫn báo lỗi, chỉ hai thư mục mới được bỏ qua khi chưa có. Chạy lại: 7/7 qua.
7. **Giấy phép.** `three`, `@types/three`, `meshoptimizer`, `@gltf-transform/*`: MIT. `sharp`: Apache-2.0, kèm libvips LGPL-3.0, chỉ dùng khi phát triển, không vào client hay image deploy.
8. **Script.** `tsc -p tools/models` sạch lúc kiểm. `shots3d`, `models`, `models:nature`, `models:sheet` chưa chạy được vì file đích chưa có, đúng như PLAN giao cho các bước sau.
