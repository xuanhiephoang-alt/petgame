PASS
# REVIEW: T46 Hook `debug:clearPals`, vòng 1

## Kết luận
Đúng PLAN.md:
- hook chỉ được đăng ký trong `registerDebugHooks`, tức chỉ khi `PETGAME_DEBUG === "1"`;
- bán kính được kiểm và kẹp;
- xoá qua `removePal`, không đụng trùm, thú đầu đàn, thú trong bóng hay thú đi theo;
- không đổi luật thế giới.

Tôi đã chạy lại: typecheck sạch; các test `clear` (C1-C4 cùng test liên quan) qua.

## Lỗi phải sửa
Không có.

## Đã kiểm
- **Đường `removePal`:**
  - Gom id trước, xoá sau, nên không xoá `MapSchema` trong lúc đang duyệt.
  - `removePal` là đường dọn đầy đủ (`state.pals`, `brains`, `wildAggro`, choáng, trói, bỏ chạy, chiêu, đường đi). Với thú thường, nó không hẹn gì thêm.
  - Ba ngoại lệ bị loại *trước* khi gọi `removePal`: trùm (không có lịch hiện lại), thú đầu đàn (tránh làm hang trống) và thú trong bóng (lần bắt đang lắc). Nhờ vậy không đụng nhánh trùm hay đầu đàn của `removePal`.
- **Thú đi theo đang đánh con bị dọn:**
  - `movement.ts` đọc `control.targetPalId`, nhưng thú mục tiêu tra trong `state.pals` không còn, nên thú đi theo quay về theo chủ.
  - Chiêu của thú đi theo đang bay tới con bị dọn rơi ở chỗ ngắm, vì `castTargetPos` không tìm thấy.
  - C1 chạy thêm 10 tick, spy `console.error`, và không có lỗi.
  - `state.companions` không bao giờ bị duyệt: thú đi theo nằm riêng ở đó.
- **Bộ sinh thú sau đó:** không bị đụng. C3 khẳng định `tickRespawn` thêm đúng một con sau khi dọn.
- **Nhiệm vụ, bắt thú, phần thưởng:**
  - `removePal` không gọi `questEvent`, không cho XP, không rơi đồ, không gửi thông báo. C1 kiểm nhiệm vụ, gỗ, đá và số thú không đổi.
  - Lần bắt đang lắc được giữ (`inBall`).
- **Kiểm đầu vào:** người gửi phải có `player`. `radius` chỉ nhận số hữu hạn, kẹp vào [0, 2000]; còn lại dùng 600. C2 kiểm trần (1900 bị xoá, 2100 còn), số âm thành 0, và `"far"`, `NaN`, `Infinity` dùng mặc định (590 bị xoá, 610 còn).
- **Server thật:** C4 gửi hook khi không có `PETGAME_DEBUG` thì thú cách 50 px vẫn còn (M1 bị bắt). `grep PETGAME_DEBUG` trên `Dockerfile`, `render.yaml`, `fly.toml` không ra gì.
- **Quy ước:**
  - `CLEAR_PALS` là bảng hằng `UPPER_SNAKE_CASE`, có JSDoc cho từng số và nói rõ đây là số của công cụ thử, không phải số cân bằng.
  - Chú thích hook tiếng Anh, cùng mẫu các hook khác.
  - Đặt `CLEAR_PALS` cục bộ trong `debug.ts` (không xuất) là đúng: không ai khác cần nó.
- **Test không qua suông:**
  - C1 có đủ phía bị xoá (cách 100 px, và đúng 600 px ở biên: M7) lẫn phía được giữ (700 px, đầu đàn, trùm, thú trong bóng, thú đi theo). Nó kiểm cả `brains`/`wildAggro`, nên bắt M5.
  - C2 có cả hai phía của mỗi biên.
  - M1-M9 đều bị bắt (xem góp ý 1 cho một câu kiểm yếu).
- **Lời gọi trong e2e `reconnect.spec.ts`:**
  - Đặt ngay sau `debug:teleport` và trước khi chờ người bạn thấy chỗ mới.
  - Server xử lý tin của cùng một socket theo thứ tự, nên tâm dọn là chỗ *sau* khi dịch chuyển.
  - Không thêm kiểm nào khác. Nó chỉ bớt rủi ro chập chờn; M10 không bắt được, đúng như kế hoạch.
- **Tài liệu:**
  - Dòng hook trong `architecture.md` đúng với code: mặc định 600, tối đa 2000, các ngoại lệ, hiện lại theo đường thường.
  - Câu cho `CLAUDE.md` ghi trong `PROGRESS.md` đúng: chỉ thêm `clearPals` vào cuối danh sách hook, phần còn lại của câu y nguyên.
- **Ràng buộc:**
  - Không đổi `CLAUDE.md`, `multiplayer.spec.ts`, `labelLayout*`, `packages/client`, `packages/shared`, `.claude/`, `package-lock.json`.
  - `git stash list` còn 2 mục.

## Góp ý không bắt buộc (có thể đưa vào TASKS.md)
1. **Câu kiểm cuối của C1 gần như luôn đúng:** `expect(control.targetPalId === ember && room.state.pals.has(ember)).toBe(false)`. Câu kiểm ngay trên đã khẳng định `ember` không còn trong `state.pals`, nên câu này không thêm gì. Muốn kiểm đúng ý "thú đi theo không còn đuổi theo con đã bị dọn", nên kiểm hành vi: sau 10 tick, thú đi theo gần chủ hơn chỗ cũ của `ember`, hoặc không có cast nào của nó nhắm `ember`.
2. **T46b (chờ Q1):** gọi hook trong các test lướt, chiêu và `keys:` của `multiplayer.spec.ts`, sau khi dịch chuyển tới `{3150, 2500}`.
3. **T85:** dùng hook trước mỗi cảnh của `npm run shots`.
4. **Agent chính:** khi commit, sửa câu danh sách hook trong `CLAUDE.md` đúng như câu ghi trong `PROGRESS.md`.
