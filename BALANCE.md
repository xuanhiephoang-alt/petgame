# BALANCE: T101 "Trại sống", thu nhập, giá công trình và nhịp chơi

Số đo bằng script chỉ đọc import thẳng `packages/shared`, ở `/tmp/claude-0/s/327752083339/scratchpad/bal101/` (`a.mts` hiện trạng, `b.mts` khoảng cách nút và nhịp việc, `f.mts` mô phỏng nhịp chơi). Số có chữ "giả định" là ước lượng, cần chơi thử để chỉnh.

## Hiện trạng

### Công thức trong code

- Thú làm việc (`work.ts`, `crafting.ts`, `systems/movement.ts`): 1 đơn vị mỗi `max(3000, 10000 * 0.95^(cấp-1))` ms, nhân `campSpeed` = 1 / 0,85 / 0,70 theo cấp trại. Số chỗ 3 / 4 / 5. Mỗi đơn vị cho 2 XP. Kho không có trần.
- Sản phẩm lấy kỹ năng đầu tiên khớp bảng `SKILL_OUTPUT`: gathering, kindling ra gỗ; mining, generating ra đá; planting, watering ra quả.
- Tự khai thác (`gathering.ts`): cây 3 đòn, mọc lại 90 s; đá 4 đòn, 120 s; 1 đơn vị mỗi đòn (rìu, búa: 2). Bụi quả 2-4 quả, mọc lại 90 s, có 30 bụi, đều trong 1000 px quanh lửa trại. Bản đồ có 984 cây, 415 đá.
- Vắng mặt (`offlineProduction`): tối đa 8 giờ, hiệu suất 0,5, trần 300 mỗi loại.

### Thu nhập mỗi phút khi thú làm (đơn vị/phút)

| Cấp thú | Một thú, trại 1 | trại 2 | trại 3 | Đủ đội trại 1 (3) | trại 2 (4) | trại 3 (5) |
|---|---|---|---|---|---|---|
| 1 | 6,0 | 7,1 | 8,6 | 18 | 28 | 43 |
| 5 | 7,4 | 8,7 | 10,5 | 22 | 35 | 53 |
| 10 | 9,5 | 11,2 | 13,6 | 29 | 45 | 68 |
| 20 | 15,9 | 18,7 | 22,7 | 48 | 75 | 114 |
| 30 | 20,0 | 23,5 | 28,6 | 60 | 94 | 143 |

Tự chặt, đào: mô phỏng lý tưởng (đi thẳng, không nghỉ) 101-107/phút, có dụng cụ 203-214. Người thật ước 35-50/phút (giả định). Tự khai thác không phụ thuộc cấp nhân vật hay cấp trại.

### Thời gian làm hết 15 công thức

Tổng giá: 128 gỗ, 64 đá, 45 quả. Phần thưởng chuỗi nhiệm vụ đã cho 41 gỗ, 48 đá, 31 quả. Còn thiếu khoảng 87 gỗ, 16 đá, 14 quả, tức 3-5 phút khai thác, cả đi lại và bắt thú khoảng 10 phút.

### Lỗ hổng đang có

- Vắng mặt: một thú cấp 1 đạt trần 300 sau 100 phút, ba thú sau khoảng 33 phút. Một lần về nhà được gấp hơn 2 lần tổng giá mọi công thức.
- Treo máy (tab mở, đứng yên): 5 thú cấp 10 trại 3 cho khoảng 4000 đơn vị/giờ, không trần.

### Loài ở trại

Không loài nào hoàn toàn vô dụng, nhưng vai trò trùng nhau:

- `cooling` không có đầu ra: Frostfang chỉ làm được nhờ `mining`.
- Kỹ năng thứ hai bị bỏ qua hẳn: gathering của Leafkit và Cactoad, watering của Bogbloom và Coralcrab, mining của Scorchtail.
- Voltmouse, Mothlume chỉ là "thợ đá" giống Pebblet; Bubbloon, Ripplefin giống hệt nhau và giống Leafkit.

## Vấn đề

1. Thu nhập thụ động quá lớn so với giá, nên hết việc sau khoảng 10 phút.
2. Chỉ có ba tài nguyên, lấy được ngay cạnh trại, không có cổng theo thời gian hay khoảng cách.
3. Chọn loài không quan trọng vì chỉ kỹ năng đầu tiên có tác dụng.
4. Vắng mặt và treo máy không bị chặn đủ.

## Đề xuất

### 1. Tài nguyên mới: 3 thứ

`ore` (quặng), `ingot` (thỏi), `wheat` (lúa). Giữ `wood`, `stone`, `berries`. Ví chung vẫn là bộ đếm của người chơi (thú khuân về rương thì cộng vào đó), nên không cần thao tác "lấy đồ", hồ sơ cũ đọc được (trường mới mặc định 0).

### 2. Trần chứa (rương)

Trần chỉ áp lên **thú, lò, ruộng tự làm và vắng mặt**. Tự tay chặt, rương báu, nhiệm vụ, hạ thú không bị chặn. Hồ sơ đang vượt trần giữ nguyên, không cắt.

| | Gỗ, đá | Quả | Lúa | Quặng | Thỏi |
|---|---|---|---|---|---|
| Không rương | 40 | 40 | 20 | 10 | 10 |
| Mỗi rương thêm | 150 | 80 | 40 | 40 | 30 |

Số rương tối đa bằng cấp trại (1/2/3). Đạt trần thì thú ngừng loại đó, chuyển việc khác hoặc nghỉ (hiện "Rương đầy").

### 3. Công trình

| Công trình | Giá | Cần | Tác dụng |
|---|---|---|---|
| Trại | miễn phí (như cũ) | | |
| Rương 1 / 2 / 3 | 15 gỗ / 40 gỗ 20 đá / 60 gỗ 40 đá | trại 1 / 2 / 3 | trần chứa |
| Bàn chế tạo | 12 gỗ 4 đá | trại 1 | mở công thức mới; 15 công thức cũ vẫn chế ở trại như hiện nay |
| Ổ nghỉ 1 / 2 / 3 | 10 gỗ 6 quả / 25 gỗ 15 quả / 40 gỗ 25 quả | trại 1 / 2 / 3 | mỗi ổ: cả đội làm nhanh hơn 8%. **Không** dùng làm số chỗ làm (giữ 3/4/5) |
| Ruộng (mỗi ô) | 8 gỗ 4 quả | tối đa 1 / 2 / 4 ô | trồng lúa hoặc quả |
| Lò nung (1) | 20 gỗ 30 đá | trại 2 | 2 quặng + 1 gỗ ra 1 thỏi |
| Nâng trại 2 | 40 gỗ 25 đá 10 quả (cũ 12 gỗ 8 đá) | | |
| Nâng trại 3 | 120 gỗ 80 đá 12 thỏi (cũ 25 gỗ 18 đá 10 quả) | | |

Công trình đặt trong 240 px quanh trại. Tháo hoàn 50% (làm tròn xuống). Dời trại thì công trình đi theo.

### 4. Thời gian một việc

`thời gian làm = gốc / (bậc * cấp * trại * ổ)`, cộng thời gian đi thật.

- Bậc 1 / 2 / 3: 1,0 / 1,35 / 1,7.
- Cấp: `1 + 0,03 * (cấp - 1)` (cấp 30: 1,87). Thay cho `0.95^(cấp-1)` (3,33 lần).
- Trại 1 / 2 / 3: 1,0 / 1,15 / 1,3. Ổ: `1 + 0,08 * số ổ`.
- Thú đi 70 px/s, bán kính tìm việc 480 px. Trong đồng cỏ, cây gần nhất trung vị 115 px (90% dưới 248), đá 155 px (90% dưới 341).
- Thú **không làm cạn** cây, đá (không đụng `felled`), để 5 trại không phá rừng của người chơi.

| Việc | Kỹ năng | Gốc | Một chuyến |
|---|---|---|---|
| Chặt cây | gathering | 24 s | 3 gỗ |
| Đào đá | mining | 30 s | 3 đá; từ trại 2 có 20% thêm 1 quặng (bậc 3: 30%) |
| Hái bụi quả (khi không có ruộng cần làm) | gathering | 20 s | 3 quả |
| Trồng | planting | 8 s | 1 ô |
| Tưới | watering | 8 s | 1 ô |
| Gặt | gathering, planting | 8 s | 4 lúa hoặc 4 quả |
| Nung | kindling | 40 s | 1 thỏi |
| Quay lò | generating | | lò nhanh hơn 30% (một thú) |
| Làm nguội | cooling | | lò nhanh hơn 20% (một thú, cộng dồn) |

Ruộng: sau khi tưới chín trong 180 s; không tưới thì 360 s. Người chơi tự trồng, tưới, gặt được (bấm Đánh). Lò không có thú nhóm lửa: 90 s một thỏi, chỉ chạy khi chủ đứng trong 160 px. Hàng chờ lò tối đa 10. Mỗi chuyến việc cho thú 4 XP (cũ 2 mỗi đơn vị).

Sản lượng gỗ / đá mỗi phút của một thú (cây cách 200 px):

| Bậc, trại | cấp 1 | cấp 5 | cấp 10 | cấp 20 |
|---|---|---|---|---|
| Bậc 1, trại 1 | 6,1 / 5,0 | | | |
| Bậc 2, trại 1 | 7,7 / 6,4 | 8,3 / 7,0 | 9,1 / 7,8 | 10,6 / 9,1 |
| Bậc 1, trại 3 | 7,4 / 6,3 | 8,1 / 6,8 | 8,9 / 7,5 | 10,3 / 8,8 |
| Bậc 2, trại 3 | 9,3 / 7,9 | 10,0 / 8,6 | 10,9 / 9,4 | 12,5 / 10,8 |
| Bậc 3, trại 3 | 10,9 / 9,3 | 11,7 / 10,1 | 12,6 / 11,0 | 14,3 / 12,5 |

Đội tối đa khoảng 70-90/phút với 3 ổ (hiện 143). Đầu game vẫn như cũ (khoảng 6/phút mỗi thú).

### 5. Loài (`pals.json`: `workSkills`, thêm `workTier`)

| Loài | Kỹ năng và bậc |
|---|---|
| Leafkit | gathering 2, planting 1 |
| Cactoad | planting 2, gathering 1 |
| Bogbloom | planting 3, watering 1 |
| Bubbloon | watering 2 |
| Ripplefin | watering 3 |
| Emberpup | kindling 2 |
| Scorchtail | kindling 3, mining 1 |
| Pebblet | mining 2 |
| Boulderhorn | mining 3 |
| Coralcrab | mining 2, watering 1 |
| Voltmouse | generating 2, gathering 2 |
| Mothlume | generating 3, planting 1 |
| Frostfang | cooling 3, mining 1 |

Thú chọn việc theo kỹ năng bậc cao nhất đang có việc.

### 6. Quặng ngoài hoang

Mạch quặng là loại nút mới ở núi lửa, núi tuyết, sa mạc, mỗi vùng 12 mạch: 5 đòn, 1 quặng mỗi đòn (cuốc sắt, búa: 2), mọc lại 180 s. Đây là nguồn chính (người chơi khoảng 8-10 quặng/phút kể cả đi lại, giả định). Thợ đá ở trại chỉ rỉ khoảng 0,5 quặng/phút, đủ để chơi một mình không tắc. Đi tới ba vùng này cần áo ấm hoặc nón lá, nên đồ cũ có ích.

### 7. Công thức mới (7, cần bàn chế tạo)

| Đồ (id) | Giá | Trại | Chỉ số | So với đồ cũ |
|---|---|---|---|---|
| Cuốc sắt `pickaxe` | 6 thỏi 10 gỗ | 2 | 18 dmg, 600 ms, tầm 52; đá, quặng x2 | 30 sát thương/s (rìu 36,7) |
| Kiếm sắt `iron_sword` | 8 thỏi 20 gỗ 10 đá | 2 | 19 dmg, 420 ms, tầm 58 | 45/s (kiếm gỗ 38). Lv10 Leafkit 112 HP: 6 đòn thay vì 7 |
| Cung sắt `iron_bow` | 8 thỏi 40 gỗ | 2 | 18 dmg, 650 ms, tầm 200 | 27,7/s (cung gỗ 20) |
| Giáp sắt `iron_armor` | 14 thỏi 30 gỗ | 3 | giảm 30% | da 20%, hiệp sĩ 35% |
| Bóng vàng x2 `gold_ball` | 1 thỏi 3 lúa | 2 | hệ số 2,2 | bóng xịn 1,6 |
| Bánh mì `bread` | 4 lúa | 1 | hồi 50 máu, hồi chiêu ăn 8 s | quả 20 máu, 4 s (6,25 so 5 máu/s) |
| Bánh thú `pal_cake` | 5 lúa 3 quả | 1 | 80 XP cho thú | bánh quả 40 XP |

Kèm: búa sắt (thưởng trùm) `cooldownMs` 700 xuống 600 (43/s) để không bị kiếm sắt làm mất giá.

Tỉ lệ bắt với bóng vàng (`captureChance`), thường / xịn / vàng:

| `catchRate` | đầy máu | còn 30% máu |
|---|---|---|
| 0,55 | 55 / 88 / 100 | 80 / 95 / 100 |
| 0,35 | 35 / 56 / 77 | 71 / 81 / 90 |
| 0,20 | 20 / 32 / 44 | 65 / 70 / 75 |

Con 0,55 bắt chắc bằng bóng vàng; chấp nhận được vì bóng đắt.

### 8. Vắng mặt

- `OFFLINE_EFFICIENCY` 0,5 xuống 0,3; `OFFLINE_CAP_MS` giữ 8 giờ.
- `OFFLINE_MAX_PER_RESOURCE` 300 thay bằng **chỗ trống của rương** (bảng mục 2).
- Số chuyến = `floor(min(vắng, 8 h) * 0,3 / (thời gian làm + 8 s đi))`.
- Ruộng: chỉ chín vụ đang trồng, không tự trồng lại. Lò: chỉ làm hết hàng đã xếp. Không sinh quặng.
- Hệ quả (ba thú, mỗi thú khoảng 2 đơn vị/phút khi vắng): một rương đầy một loại sau khoảng 30 phút, chia nhiều loại thì 1-2 giờ. Về nhà nhiều nhất 490 gỗ và 490 đá (ba rương cộng 40 không rương), không có thỏi ngoài hàng chờ.

### 9. Nhịp chơi mục tiêu

Mô phỏng một người, 25-45% thời gian đi khai thác, phần còn lại đánh, bắt, đi lại. Giả định số thú làm: 1 từ phút 2, 2 từ phút 7, 3 từ phút 15, rồi 4-5.

| Phút | Người chơi mới có | Mục tiêu kế tiếp |
|---|---|---|
| 5 | 1 thú làm, rương (phút 2-3), bàn (3-4), gậy, ruộng đầu (5) | ổ nghỉ, kiếm gỗ, bóng xịn |
| 15 | ổ nghỉ, kiếm, áo ấm, trại 2 (11-13), 2 ruộng, lò (14-16), 3 thú | chuyến quặng đầu, thỏi đầu |
| 30 | cuốc sắt (21-26), giáp da; kiếm sắt (28-35) | bánh mì, trại 3 |
| 60 | trại 3 (37-49), 4 ruộng, cung sắt, giáp sắt (55-75) | bóng vàng, rương và ổ 3 |
| 120 | đủ 7 đồ mới (xong khoảng phút 60-80), đủ công trình | nuôi thú lên cấp 15 (4159 XP), bóng, bánh, trùm, đầu đàn |

Công trình đầu tiên ở phút 2-4. Khoảng trống lớn nhất là 9-18 phút trước trại 3 và giáp sắt (người chơi ít khai thác): quest nên chèn mốc phụ (thỏi đầu tiên, vụ gặt đầu, ổ nghỉ 2). Nội dung đợt 1 hết sau khoảng 60-80 phút; kéo dài tới 120 phút trở lên cần T102, T103 hoặc đợt 2. Không nên đạt bằng cách tăng giá.

## Rủi ro

### Lạm dụng và trần chặn

| Rủi ro | Chặn |
|---|---|
| Treo máy | trần rương; ruộng cần thú hoặc người trồng lại (lúa có trần); lò tối đa 10; thú ngừng thì không còn XP |
| Vắng mặt | 0,3, tối đa 8 giờ, không vượt rương, không tự trồng hay xếp lò |
| Tiêu hết rồi treo tiếp | chấp nhận: chơi thật mới tiêu được |
| Tháo, đặt lại công trình | hoàn 50%; việc đang dở bị huỷ; không hoàn hơn đã trả; vượt trần sau khi tháo rương thì giữ, không cộng thêm |
| Bật tắt thú để đếm lại giờ | tiến độ chỉ mất, không được thêm |
| 5 người một thế giới | ví, rương, công trình riêng từng người; thú không làm cạn nút; 36 mạch quặng cho tối đa 60 quặng/phút toàn thế giới (12 mỗi người). Không ai dùng được trại người khác |
| Gian lận tin nhắn | server kiểm khoảng cách, giá, trần số công trình, chủ sở hữu |
| Một nút cho 5 người đào quặng | chia nhau tự nhiên (như cây, đá hiện nay); nếu tranh giành thì tăng lên 16 mạch mỗi vùng |

### Hệ khác và test phải sửa

- `work.ts` (`workIntervalMs`, `workOutput`, `RESOURCES`), `crafting.ts` (`campSpeed`, `offlineProduction`, `ITEMS`, giá trại), test `crafting.test.ts` và test tích hợp về sản xuất, nhiệm vụ.
- `RESOURCES` thêm 3 phần tử ảnh hưởng `rewards.ts`, `store.ts` (`Profile`, `sanitizeProfile`), schema. Rương báu (`rollChestLoot` chọn ngẫu nhiên theo mảng viết cứng) và `palDrops` giữ nguyên ba loại cũ.
- Thú đang làm của người chơi cũ chậm lại ở cấp cao (cấp 20: từ 15,9 xuống khoảng 9-12/phút). Đổi lại không mất chỗ làm, không mất đồ.
- Người chơi cũ chưa có rương bị trần 40 cho sản phẩm thú: cần thông báo một lần "Dựng rương để chứa thêm".
- Server: 25 thú đi tìm đường cùng lúc (5 người x 5), cần đo tải tick; chỉ tìm đường khi đổi đích.
- Thú đi làm xa trại có thể bị thú hoang chọc: đề xuất thú làm việc không là mục tiêu (như hiện nay).
- Chưa kiểm bằng chơi thật: tốc độ khai thác của người (35-50/phút) và thời gian đi tới vùng quặng. Nên đo lại sau khi có bản chạy được.
