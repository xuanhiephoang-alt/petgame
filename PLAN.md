# PLAN: T96 Dọn nhỏ sau T35

Code đọc ở `25de3e1`. Nguồn:
- dòng T96 trong `TASKS.md`;
- `git show df8344c:REVIEW.md` (T35), góp ý 1-4.

Một vòng coder, một commit. Không đổi hành vi, số liệu, server, client, schema hay message. `docs/design/pals.md` đã được game-designer sửa (mục 4).

## Mục tiêu

- **Gỡ vòng import** `combat.ts` ↔ `alphas.ts` trong `packages/shared`. Hôm nay nó vô hại, nhưng ai dùng `ALPHA` ở cấp module trong `combat.ts` sẽ gặp lỗi TDZ lúc nạp.
- **Chỗ ở riêng cho luật chiêu của thú hoang:** cấp chiêu và xác suất tung chiêu có một module nhỏ của riêng chúng.
- **Tài liệu và chú thích khớp code.**

## Đối chiếu từng mục với code hiện tại

### 1. Chuyển `wildCastLevel`, `wildTriesSkill`, `WILD_SKILL_CHANCE` sang `wildSkill.ts`: còn nguyên

Ba thứ này, cùng `WildCaster`, vẫn ở `packages/shared/src/combat.ts:59-82`. `combat.ts` import `ALPHA` (dòng 7) chỉ để dùng cho chúng.

**Đo vòng import bằng script chỉ đọc.** Không cần `madge`, cũng không cài gì. Script nằm ở `/tmp/claude-0/s/327752083339/scratchpad/t96/cycles.mjs`:
- Nó dựng đồ thị import tương đối của `packages/shared/src/*.ts` (trừ test).
- Bỏ import chỉ có kiểu (`import type`, hoặc mọi tên đều `type`), vì chúng bị xoá lúc chạy.
- Rồi tìm thành phần liên thông mạnh (Tarjan).

| | Vòng (giá trị) |
|---|---|
| Hiện tại | `[["alphas.ts","combat.ts"]]`, vòng duy nhất trong shared |
| Giả lập sau khi sửa (`combat.ts` bỏ `alphas.ts`; `wildSkill.ts` → `alphas.ts`, `boss.ts`, `skills.ts`; `index.ts` → `wildSkill.ts`) | `[]` |

Sau khi sửa:
- `combat.ts` vẫn import `boss.ts` (cho `attackLandsWithinMs`) và `skills.ts` (`getSkill`, `skillLandsWithinMs`, `skillReach`, `SkillDef`).
- `alphas.ts` vẫn import `combat.ts` (`WILD_CHASE_SPEED_FACTOR`). Chiều này giữ được, vì `combat.ts` không còn đi ngược về `alphas.ts`.
- Không module nào import ngược về `wildSkill.ts`.

**Mọi chỗ import cần đổi:**

| Nơi | Hiện tại | Sau |
|---|---|---|
| `packages/shared/src/index.ts` | (chưa có) | thêm `export * from "./wildSkill.ts";`, đặt sau dòng `export * from "./alphas.ts";` |
| `packages/server/src/systems/skills.ts:24` (`wildTriesSkill`) | `@petgame/shared` | **không đổi**: đi qua barrel |
| `packages/server/src/systems/movement.ts:11` (`wildCastLevel`) | `@petgame/shared` | **không đổi**: đi qua barrel |
| `packages/shared/src/skills.test.ts:4` | `import { WILD_SKILL_CHANCE, attackLandsWithinMs, wildCastLevel, wildTriesSkill } from "./combat.ts";` | còn `import { attackLandsWithinMs } from "./combat.ts";`. Ba tên kia dời theo test sang `wildSkill.test.ts` (bước 3) |
| client | không dùng | không đổi |
| `GameRoom.test.ts` | không import tên nào trong ba tên | không đổi |

Barrel `export *` không trùng tên: `wildSkill.ts` chỉ xuất `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill`, và các tên này rời `combat.ts`.

### 2. Câu ở hàng `skills.ts` của `docs/architecture.md`: còn nguyên

Dòng 28 vẫn ghi liền "…`inSkillArea`, hằng số lệnh chiêu Cấp chiêu và xác suất…", thiếu dấu câu, và nói về hàm trong `combat.ts` ngay ở hàng `skills.ts`. Bước 4.

### 3. Chú thích của test đếm số lần rút: còn nguyên

Có hai test:
- **Integration:** `packages/server/src/rooms/GameRoom.test.ts:1433` ("a fighting wild pal draws its skill chance every time it is asked, even inside its skill gap…"). Chú thích dòng 1445 chỉ nói "giữ dãy rút như trước T35", chưa nói là được phép đổi. Bước 5.
- **Unit** "draws exactly once" (`skills.test.ts`): kiểm hợp đồng của chính hàm (JSDoc ghi "Draws exactly once"), không gắn vào thứ tự của server. Giữ, dời theo sang `wildSkill.test.ts`.

### 4. Gộp hai lần `combat.ts` trong "Số liệu" của `pals.md`: đã làm

Ba tên đã chuyển sang `wildSkill.ts`, nên dòng 357 của `pals.md` chỉ còn một lần `combat.ts` (`wildDamage`, `WILD_DAMAGE_PER_LEVEL`) và thêm `wildSkill.ts` (`wildCastLevel`, `wildTriesSkill`, `WILD_SKILL_CHANCE`; T96).

## Phạm vi

**Làm:**
- `packages/shared/src/wildSkill.ts` (mới), `wildSkill.test.ts` (mới)
- `packages/shared/src/combat.ts`, `index.ts`, `skills.test.ts`
- `packages/shared/src/imports.test.ts` (mới, test canh vòng import)
- `packages/server/src/rooms/GameRoom.test.ts` (chỉ chú thích)
- `docs/architecture.md`

**Không làm:**
- Không đổi thân hàm, JSDoc ý nghĩa, tham số `caps` hay số liệu.
- Không đổi server ngoài chú thích test. Không đổi client.

## Kế hoạch triển khai

**1. `packages/shared/src/wildSkill.ts` (mới).** Chép nguyên văn từ `combat.ts:59-82`, cả JSDoc:
- `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill`.

Đầu file:
```ts
import { ALPHA } from "./alphas.ts";
import { BOSS } from "./boss.ts";
import { WILD_SKILL_MAX_LEVEL } from "./skills.ts";
```

Thêm JSDoc cấp file (tiếng Anh): "How strong and how often a wild pal's skills are (T35, T96). Its own module so that `combat.ts` needs no import of `alphas.ts`, which imports `combat.ts`."

**2. `packages/shared/src/combat.ts`**
- Xoá dòng 59-82: chú thích, `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill`.
- Xoá `import { ALPHA } from "./alphas.ts";`.
- Dòng 8: bỏ `WILD_SKILL_MAX_LEVEL` khỏi import `skills.ts` (`noUnusedLocals` sẽ báo nếu sót).
- Giữ `import { BOSS }`, vì `attackLandsWithinMs` dùng.
- Chú thích dòng 20 nhắc `ALPHA.damageMultiplier` chỉ là chữ: giữ nguyên.

**3. `packages/shared/src/index.ts`**: thêm `export * from "./wildSkill.ts";` sau dòng `alphas.ts`.

**4. Test: dời, không sửa câu kiểm**
- Tạo `packages/shared/src/wildSkill.test.ts`. Chuyển nguyên văn hai khối `describe("wildCastLevel")` và `describe("wildTriesSkill")` từ `skills.test.ts` (dòng 146-216), kèm `legacyCastLevel`.
- Import của file mới:
  ```ts
  import { describe, expect, it } from "vitest";
  import { ALPHA } from "./alphas.ts";
  import { BOSS } from "./boss.ts";
  import { mulberry32 } from "./noise.ts";
  import { WILD_SKILL_MAX_LEVEL, wildSkillLevel } from "./skills.ts";
  import { WILD_SKILL_CHANCE, wildCastLevel, wildTriesSkill } from "./wildSkill.ts";
  ```
- `skills.test.ts`:
  - dòng 4 còn `import { attackLandsWithinMs } from "./combat.ts";`;
  - bỏ các import chỉ hai khối kia dùng (`ALPHA`, `BOSS`, `mulberry32`, và `wildSkillLevel` nếu không còn ai dùng). Kiểm bằng `npm run typecheck` (`noUnusedLocals`), đừng đoán.
- **Số test không đổi:** tổng số `it` của shared trước và sau phải bằng nhau. Coder ghi hai số này vào PROGRESS.md.

**5. Test canh vòng import: `packages/shared/src/imports.test.ts` (mới)**

Một `it`:
```
it("has no import cycle between its modules (type-only imports aside)", …)
```
- Đọc mọi file `.ts` không phải test trong thư mục của chính file test, bằng `node:fs` và `new URL(".", import.meta.url)`.
- Lấy các khai báo `import … from "./x.ts"` và `export … from "./x.ts"` bằng regex nhiều dòng, như script ở trên: `/^(import|export)\s+(type\s+)?[^;]*?from\s+"\.\/([^"]+)"/gms`.
- Bỏ khai báo chỉ có kiểu: `import type`, hoặc mọi tên trong `{ }` đều bắt đầu bằng `type `.
- Tìm vòng bằng DFS (trắng/xám/đen). Gặp cạnh tới nút xám thì có vòng.
- Kiểm `expect(cycles).toEqual([])`, với `cycles` là danh sách đường đi dạng `"a.ts → b.ts → a.ts"`. Thông điệp lỗi chỉ thẳng vòng nào.
- JSDoc nói lý do: "A cycle loads fine until one side uses the other's value at module level (a TDZ error at load). T35 made one between combat.ts and alphas.ts; T96 removed it. Type-only imports are erased, so they are left out."
- Hàm dựng đồ thị và tìm vòng là hàm cục bộ trong file test. Không xuất ra shared: không phải logic game.

**6. `packages/server/src/rooms/GameRoom.test.ts:1445`**, thay chú thích bằng:
```ts
// The draw still happens before the gap is looked at, so the server's sequence of draws is what it was before T35.
// This pins T35's refactor (no change of behaviour); the order of draws means nothing to players, so a change that
// means to look at the gap first (one draw fewer) may change or drop this test, and say so.
```

**7. `docs/architecture.md`**
- Dòng 28 (hàng `skills.ts`): bỏ đoạn "Cấp chiêu và xác suất tung chiêu … `Skills.wildSkill`." Câu kết thúc thành "…`inSkillArea`, hằng số lệnh chiêu."
- Dòng 37 (hàng `boss.ts`, `alphas.ts`): đổi thành hàng `boss.ts`, `alphas.ts`, `wildSkill.ts`, và thêm vào nội dung: "; `wildSkill.ts`: cấp và xác suất chiêu của thú hoang, hàm thuần (`wildCastLevel` cho thú thường, đầu đàn, trùm; `wildTriesSkill` + `WILD_SKILL_CHANCE`), dùng ở `systems/movement.ts` và `Skills.wildSkill`; module riêng để `combat.ts` không import `alphas.ts` (vốn import `combat.ts`; `imports.test.ts` canh vòng import trong shared, T96)". Nếu coder thấy một hàng riêng cho `wildSkill.ts` dễ đọc hơn thì được.
- Nếu `architecture.md` liệt kê file test của shared ở đâu đó (mục `npm test`), thêm `imports.test.ts`.

## Giao thức

Không đổi `schema.ts`, `messages.ts` hay `Profile`. `@petgame/shared` vẫn xuất đúng các tên cũ, qua barrel.

## Test

**Lệnh:**
- `npx vitest run packages/shared` (so số test trước và sau)
- `npx vitest run packages/server/src/rooms/GameRoom.test.ts -t "skill"`
- `npm run typecheck`
- `npm test`

Không cần e2e (không đổi hành vi). CI vẫn chạy đủ.

**Đột biến (tester chạy từng cái, rồi hoàn lại):**

| Mã | Đột biến | Phải hỏng |
|---|---|---|
| M1 | `combat.ts`: thêm lại `import { ALPHA } from "./alphas.ts";` và một dòng cấp module dùng nó, ví dụ `export const _probe = ALPHA.skillChance;` | `imports.test.ts`, báo vòng `combat.ts → alphas.ts → combat.ts` |
| M2 | Như M1 nhưng `import type { … }` một kiểu từ `alphas.ts` | `imports.test.ts` **qua**: import kiểu bị bỏ, đúng ý |
| M3 | `wildSkill.ts`: `wildTriesSkill` đổi `<=` thành `<` | `wildSkill.test.ts` "includes the chance itself" |
| M4 | `wildSkill.ts`: `WILD_SKILL_CHANCE = 0.07` | `wildSkill.test.ts` "pins the common chance at 6%" |
| M5 | `index.ts`: bỏ dòng `export * from "./wildSkill.ts"` | `npm run typecheck` (server không tìm thấy `wildCastLevel`/`wildTriesSkill`) |

M3 và M4 chứng minh test đã dời theo và vẫn chạy.

## Tiêu chí hoàn thành

- [ ] `wildSkill.ts` chứa `WILD_SKILL_CHANCE`, `WildCaster`, `wildCastLevel`, `wildTriesSkill`, nguyên văn. `combat.ts` không còn import `alphas.ts` hay `WILD_SKILL_MAX_LEVEL`. `index.ts` xuất `wildSkill.ts`.
- [ ] Server không đổi import. Không có chỗ nào còn import ba tên từ `./combat.ts`.
- [ ] `wildSkill.test.ts` có đủ hai khối test, câu kiểm không đổi. Tổng số test shared không đổi, trừ `imports.test.ts` mới (+1).
- [ ] `imports.test.ts` qua. M1 làm nó hỏng, M2 không.
- [ ] Chú thích `GameRoom.test.ts:1445` nói rõ được phép đổi khi cố ý đổi thứ tự rút.
- [ ] `architecture.md`: hàng `skills.ts` có dấu câu và không nói về hàm ở file khác; `wildSkill.ts` có chỗ của nó. `pals.md` đã sửa.
- [ ] typecheck, `npm test`, build sạch.

## Rủi ro, câu hỏi mở

- **Regex của `imports.test.ts` không phải trình phân tích TypeScript.** Nó bỏ qua `import("./x.ts")` động (shared không dùng) và import bên-hiệu-ứng `import "./x.ts"` (shared không dùng; nếu có thì là cạnh giá trị). Đủ cho shared hôm nay, và lỗi của nó chỉ có thể là báo thừa, không lọt. Nếu sau này báo nhầm, sửa regex, đừng xoá test.
- `import data from "./data/skills.json"` không khớp, vì nó không phải `.ts` trong cùng thư mục, nên không phải nút. Đúng ý.
- Không có mục "CHẶN:".
