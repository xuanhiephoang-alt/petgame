# Trại sống (T101)

Người dùng yêu cầu ngày 2026-12-27: bắt thú, thú xây trại, có đồ mới, đi xa hơn, gặp thú mạnh hơn. Chỉ học cách chơi của thể loại này; tên, hình và thiết kế đều là của PetGame.

Số liệu gốc ở `BALANCE.md` (T101). File này ghi **số cuối cùng**; chỗ khác `BALANCE.md` có lý do ở mục 13. Thứ tự làm ở `PLAN.md`.

## 1. Ba điều phải đạt

1. **Nhìn thấy thú làm việc.** Thú đi ra cây, chặt, vác bó gỗ về rương, ngủ trong ổ. Không còn đứng quanh lều chờ số nhảy.
2. **Trại là của mình.** Tự chọn chỗ đặt từng thứ. Đặt sai không mất gì.
3. **Mỗi con thú mới là một người thợ mới.** Bắt được Emberpup nghĩa là lò chạy nhanh.

Giữ ít thứ: 5 công trình, 3 tài nguyên mới, 5 món đồ mới. Không có đói, không có buồn, không ai phá được trại của ai.

## 2. Ba mươi phút đầu

Mốc giờ lấy từ mô phỏng (người chơi dành 25-45% thời gian để khai thác), cần chơi thử để chỉnh.

| Phút | Người chơi làm | Người chơi thấy |
|---|---|---|
| 0-2 | bắt con đầu tiên, dựng trại, giao việc | thú chạy ra cái cây gần nhất, chặt, vác gỗ về lều |
| 2-4 | đóng rương, dựng bàn chế tạo | thú đổi đường, khuân về rương |
| 5-8 | ruộng, ổ nghỉ, kiếm gỗ | thú gieo, tưới, mầm lớn dần; thú ngủ trong ổ |
| 8-10 | bóng xịn, áo ấm | |
| 11-16 | trại cấp 2, lò nung | lò đỏ lửa, thú hệ lửa ngồi thổi |
| 16-24 | mặc áo ấm lên núi tuyết đào quặng, cuốc sắt | lần đầu có lý do để đi xa |
| 23-28 | kiếm sắt, bánh mì | đánh được thú cấp 10 với ít đòn hơn |
| 29-37 | trại cấp 3 | 5 thợ, 4 ruộng |
| 38-47 | giáp sắt, bóng vàng | bắt được thú khó, xuống sa mạc và núi lửa |

Nội dung đợt này hết ở khoảng phút 45-55. T102 và T103 nối tiếp từ đó.

## 3. Trại và công trình

### 3.1 Lều trại

- Dựng như cũ: đứng chỗ trống, bấm 🏕️ hoặc **B**. Miễn phí.
- Mọi công trình nằm trong **240 px** (7,5 đơn vị) quanh lều, mọi cấp trại như nhau.
- Đứng trong 240 px là "ở trại" (trước là 160): chế tạo được mọi thứ. Không phải đi tới đúng cái bàn.
- Lều mới phải cách lều người khác ít nhất **320 px** (trước là 140).

### 3.2 Năm công trình

| Công trình | `kind` | Giá cái thứ 1 / 2 / 3 / 4 | Tối đa ở trại 1 / 2 / 3 | Bán kính | Chặn đường | Tác dụng |
|---|---|---|---|---|---|---|
| Rương gỗ | `chest` | 15 gỗ / 40 gỗ 20 đá / 60 gỗ 40 đá | 1 / 2 / 3 | 16 | có | kho chứa thêm (mục 6); thú khuân đồ về đây |
| Ổ nghỉ | `nest` | 10 gỗ 6 quả / 25 gỗ 15 quả / 40 gỗ 25 quả | 1 / 2 / 3 | 20 | không | mỗi ổ: cả đội làm nhanh hơn 8%; thú ngủ ở đây |
| Bàn chế tạo | `bench` | 12 gỗ 4 đá | 1 / 1 / 1 | 22 | có | mở công thức mới |
| Ruộng | `field` | 8 gỗ 4 quả mỗi ô | 1 / 2 / 4 | 36 | không | trồng lúa hoặc quả mọng |
| Lò nung | `furnace` | 20 gỗ 30 đá | 0 / 1 / 1 | 22 | có | 2 quặng + 1 gỗ ra 1 thỏi |

Trại cấp 3 đầy đủ có 12 công trình. Đo bằng cách đặt ngẫu nhiên ở 400 chỗ: 88% chỗ vừa cả 12, 96% vừa từ 10 cái trở lên. Đầm lầy chật nhất (59% và 72%); chật thì dời trại, công trình đi theo.

15 công thức cũ **vẫn chế ở lều**, không cần bàn. Không ai mất thứ đang dùng.

### 3.3 Điều kiện chỗ đặt

Kiểm theo thứ tự này, dừng ở lỗi đầu tiên. Cùng một hàm thuần cho client (màu hình mờ, dòng chữ) và server (quyết định).

| Điều kiện | Chữ khi sai |
|---|---|
| Có trại | "Hãy đặt trại trước (nút 🏕️ hoặc phím B)" (câu cũ) |
| Chưa quá số cái tối đa | "Trại cấp {n} chỉ có {m} {tên}" |
| Tâm cách lều từ 64 px + bán kính tới 240 px | "Sát lều quá" / "Xa trại quá" |
| Gần lều của mình hơn lều người khác | "Đây là đất trại của {tên}" |
| Không trên biển, ao, hồ | "Không xây trên nước được" |
| Không vướng cây, đá, lửa trại chung | "Chỗ này vướng cây hoặc đá" (câu cũ) |
| Cách rương báu, bụi quả ít nhất 40 px | "Chừa lối cho rương báu và bụi quả" |
| Không đè công trình khác | "Đè lên {tên}" |
| Đủ nguyên liệu | "Chưa đủ nguyên liệu" (câu cũ) |

**Luật khe 40 px:** thứ chặn đường phải cách mọi thứ chặn đường khác (cây, đá, nước, công trình) ít nhất 40 px từ mép tới mép. Các cặp còn lại chỉ cần 8 px. Người rộng 24 px và thú to nhất rộng 40 px, nên:
- không thể xây thành tường, không nhốt được ai, không bịt được đường;
- đường đi luôn tồn tại, thú không bao giờ kẹt vì công trình;
- không cần thêm luật chống phá nào khác.

### 3.4 Đặt, xoay, dời, gỡ

- **Đặt:** chọn trong bảng Trại, hình mờ hiện trước mặt nhân vật **64 px** và đi theo nhân vật. Xanh là đặt được, đỏ kèm dòng lý do. Vị trí làm tròn 8 px. Không có thời gian xây: công trình "bật" lên kèm bụi và tiếng gõ.
- **Xoay:** 8 hướng, mỗi lần 45°. Chỉ là hình, vùng chặn là hình tròn.
- **Dời:** miễn phí, bất cứ lúc nào. Lò đang nung, ruộng đang lớn giữ nguyên tiến độ.
- **Gỡ:** hoàn **100%** giá của cái cuối cùng cùng loại, cộng hết đồ còn bên trong (quặng và gỗ chưa nung, thỏi chưa lấy). Tổng hoàn không bao giờ vượt tổng đã trả.
- **Dời cả trại:** nút "Dời trại đến đây" trong bảng Trại. Công trình đi theo, giữ đúng khoảng cách với lều. Cái nào không vừa chỗ mới thì tự nhích tối đa 48 px; vẫn không vừa thì được gỡ và hoàn đủ. Bảng báo trước số cái sẽ bị gỡ.

### 3.5 Va chạm và tìm đường

- Rương, bàn, lò chặn người, thú theo, thú hoang và thú thợ. Lều, ổ, ruộng đi qua được.
- Vị trí công trình có trong state, nên client và server dùng cùng danh sách vật cản và dự đoán khớp nhau.
- Ai đang đứng đúng chỗ công trình vừa hiện thì được đẩy ra ngay.

## 4. Thú làm việc

### 4.1 Tay nghề

Số chỗ làm giữ nguyên: 3 / 4 / 5 theo cấp trại. Mỗi loài có 1-2 kỹ năng, bậc 1 đến 3.

| Loài | Tay nghề | Loài | Tay nghề |
|---|---|---|---|
| Leafkit | chặt cây 2, trồng 1 | Pebblet | đào đá 2 |
| Cactoad | trồng 2, chặt cây 1 | Boulderhorn | đào đá **3** |
| Bogbloom | trồng **3**, tưới 1 | Coralcrab | đào đá 2, tưới 1 |
| Bubbloon | tưới 2 | Voltmouse | quay lò 2, chặt cây 2 |
| Ripplefin | tưới **3** | Mothlume | quay lò **3**, trồng 1 |
| Emberpup | nhóm lửa 2 | Frostfang | làm nguội **3**, đào đá 1 |
| Scorchtail | nhóm lửa **3**, đào đá 1 | | |

Trong `pals.json`, `workSkills` đổi từ danh sách tên thành `{ "gathering": 2, "planting": 1 }`. Khoá: `gathering`, `mining`, `planting`, `watering`, `kindling`, `generating`, `cooling`.

### 4.2 Các việc

| Việc (`task`) | Kỹ năng | Gốc | Kết quả |
|---|---|---|---|
| Chặt cây (`chop`) | gathering | 14 s | gỗ |
| Hái quả (`pick`) | gathering | 12 s | quả mọng, chỉ khi có bụi quả trong tầm |
| Đào đá (`mine`) | mining | 18 s | đá; từ trại 2 có 12% kèm 1 quặng (bậc 3: 18%) |
| Nhặt nhạnh (`forage`) | con nào cũng làm được | 18 s | gỗ, đá hoặc quả, thứ đang thiếu nhất |
| Gieo (`sow`) | planting | 8 s | 1 ô |
| Tưới (`water`) | watering | 8 s | 1 ô |
| Gặt (`reap`) | planting, gathering | 8 s | 4 lúa hoặc 4 quả |
| Nhóm lửa (`stoke`) | kindling | 40 s | 1 thỏi |
| Quay lò (`crank`) | generating | theo lò | lò nhanh hơn 30% |
| Làm nguội (`cool`) | cooling | theo lò | lò nhanh hơn 20% |
| Khuân (`haul`) | con nào cũng làm được | | mang thỏi từ lò về rương |

- **Thời gian làm** = gốc / (bậc × cấp × trại × ổ).
  - Bậc 1 / 2 / 3: 1 / 1,35 / 1,7. Nhặt nhạnh luôn tính bậc 1.
  - Cấp: `1 + 0,03 × (cấp − 1)`.
  - Trại 1 / 2 / 3: 1 / 1,15 / 1,3.
  - Ổ: `1 + 0,08 × số ổ`.
- **Sức khuân mỗi chuyến** (chặt, hái, đào, nhặt): `2 + floor(cấp / 10)`, tức 2 / 3 / 4 / 5 ở cấp 1 / 10 / 20 / 30. Bó đồ trên lưng to dần theo cấp.
- **Đi:** 70 px/s, chậm hơn người chơi (160) để nhìn thấy nó đang vác đồ.
- **Kinh nghiệm:** 2 mỗi món mang về kho (như cũ), 4 mỗi lần gieo, tưới, gặt hay ra một thỏi.

Đồ mỗi phút của một thú (cây cách 200 px, chưa có ổ), so với trước T101:

| | cấp 1 | cấp 5 | cấp 10 | cấp 20 | cấp 30 |
|---|---|---|---|---|---|
| Trước, trại 1 | 6,0 | 7,4 | 9,5 | 15,9 | 20,0 |
| Chặt bậc 2, trại 1 | 7,1 | 7,6 | 12,3 | 18,5 | 25,3 |
| Đào bậc 2, trại 1 | 6,0 | 6,5 | 10,5 | 16,0 | 22,2 |
| Nhặt nhạnh, trại 1 | 5,1 | 5,6 | 9,3 | 14,5 | 20,5 |
| Trước, trại 3 | 8,6 | 10,5 | 13,6 | 22,7 | 28,6 |
| Chặt bậc 2, trại 3 | 8,3 | 8,9 | 14,2 | 21,1 | 28,5 |
| Đào bậc 2, trại 3 | 7,1 | 7,7 | 12,4 | 18,6 | 25,4 |

### 4.3 Chọn việc

Thú rảnh thì xét từ trên xuống, nhận việc đầu tiên làm được:

1. **Khuân:** lò có từ 3 thỏi chờ, hoặc lò đã hết hàng mà còn thỏi.
2. **Ruộng và lò**, nếu có kỹ năng. Nhiều việc thì chọn kỹ năng bậc cao hơn, rồi chỗ gần hơn. Các việc này ngắn và hiếm nên luôn đi trước khai thác; nhờ vậy trại chỉ có một con Leafkit vẫn gieo và gặt được.
3. **Khai thác** (chặt, hái, đào), nếu có kỹ năng: chọn thứ **kho đang thiếu nhất** theo tỉ lệ đầy; bằng nhau thì theo bậc.
4. **Nhặt nhạnh** thứ kho thiếu nhất. Nhờ bậc này không con nào vô dụng, kể cả Bubbloon khi chưa có ruộng.
5. Mọi thứ đều đầy: tới ổ hoặc cạnh lều nằm nghỉ, hiện "📦 Kho đầy".

Người chơi không phải xếp việc tay. Giao việc vẫn là một nút "Làm việc" như hiện nay.

### 4.4 Giữ chỗ

- Mỗi cây, tảng đá, bụi quả, ô ruộng, chỗ đứng ở lò, ổ chỉ có **một con** giữ, tính trên cả thế giới (thú của hai người không chen nhau).
- Lò có 4 chỗ: nhóm lửa, quay, làm nguội, khuân.
- Nhả chỗ khi: xong việc, đổi việc, được gọi về, chủ rời phòng, hoặc 20 giây mà chưa đi tới nơi.

### 4.5 Tìm chỗ khai thác

- Tầm tìm: **480 px** quanh lều. Lập danh sách một lần khi dựng hoặc dời trại, xếp theo khoảng cách.
- Thú **không làm cạn** cây, đá, bụi quả: cây rung, vụn bay, nhưng vẫn đứng đó. Năm trại không phá rừng của người chơi.
- Cây đang là gốc cụt (người chơi vừa đốn) thì chọn cây khác.
- **Không có cây hay đá trong tầm:** đo được 57% chỗ ở núi lửa không có cây, 50% chỗ ở đầm lầy không có đá. Thú chuyển sang nhặt nhạnh quanh trại (chỗ trống cách lều 80-200 px), chậm hơn nhưng không bao giờ đứng không.
- **Đi:** dùng `ai/pathing.ts`. Đo được 75% chuyến đi thẳng không cần tìm đường; còn lại trung vị 14 ô, 0,05 ms một lần tìm.
- Không tìm được đường hoặc 20 giây chưa tới: bỏ chỗ đó 60 giây, chọn chỗ khác. Lạc quá 640 px thì đưa về lều.

### 4.6 Người chơi thấy gì

| Lúc | Hình |
|---|---|
| Đi làm | đi bộ thường |
| Chặt, đào | quay mặt vào cây, đá; cứ 1,1 giây một nhịp đánh, cây rung, vụn bay, có tiếng khi ở gần |
| Vác đồ | bó gỗ, đá, giỏ quả, bao lúa hay thỏi trên lưng, dáng đi nặng hơn |
| Tới rương | nắp rương bật, chữ "+2 🪵" bay lên |
| Rương | đồ trong rương cao dần theo ba mức: dưới 1/3, dưới 9/10, đầy |
| Ruộng | đất trống, mầm, cây non, chín; ô chưa tưới màu đất nhạt hơn |
| Lò | than tối khi rảnh, lửa và khói khi nung; thỏi xếp cạnh lò khi chờ khuân; thanh tiến độ khi đứng gần |
| Nghỉ | ngủ trong ổ, mắt nhắm, "💤" |

### 4.7 Mệt và ổ

- Làm khoảng 150 giây thì nghỉ 8 giây (xong chuyến đang làm đã). Có ổ trống thì về ổ ngủ, không có thì ngồi cạnh lều.
- Không có thanh mệt, không có thông báo, không cần cho ăn. Thiếu ổ không bị phạt; có ổ thì được 8% mỗi cái.
- Đó là toàn bộ phần "mệt" của đợt này. Đói no để T105.

### 4.8 An toàn

Thú đang làm việc **không là mục tiêu** của thú hoang và không nhận sát thương. Lý do: giờ nó đi xa lều, bị đánh ngất thì mất việc giao và người chơi phải mở bảng giao lại. Trại bị tấn công là chuyện của T105.

## 5. Ruộng và lò

### 5.1 Ruộng

Vòng của một ô: **trống → gieo → chờ tưới → lớn → chín → gặt → trống**.

- Đã tưới: chín sau 180 giây. Không tưới: 360 giây (không bao giờ héo).
- Chọn giống ở bảng của ô: 🌾 Lúa (mặc định) hoặc 🫐 Quả mọng. Hạt giống miễn phí. Đổi giống lúc đang lớn thì áp dụng từ vụ sau.
- Kho đầy loại đó thì thú để ruộng chín chờ, không gặt.
- Thú tự gieo lại cùng giống. Người chơi làm thay được: đứng cạnh ô, bấm **Đánh**, mỗi lần bấm xong một bước.
- Mỗi vụ 4 lúa hoặc 4 quả.

### 5.2 Lò nung

- Đặt hàng: chọn số thỏi (1, 5 hoặc hết mức). **Trả nguyên liệu ngay lúc đặt**, nên lò không bao giờ âm thầm ăn gỗ người chơi đang để dành.
- Hàng chờ cộng thỏi chưa lấy tối đa 10. Huỷ thì hoàn đủ phần chưa nung xong.
- Có thú nhóm lửa: 40 giây một thỏi, chia theo công thức 4.2. Emberpup cấp 3 ở trại 2: khoảng 24 giây.
- Không có thú nhóm lửa: 90 giây một thỏi, chỉ chạy khi chủ ở trong 160 px.
- **Đập quạt giúp:** đứng cạnh lò bấm Đánh, mỗi nhát thêm 1 giây tiến độ, tối đa 2 nhát mỗi giây. Bạn bè cũng giúp được. Nhờ vậy chưa có thú hệ lửa thì khoảng 30 giây một thỏi, không ai bị tắc.
- Thỏi nung xong nằm cạnh lò. Thú khuân về (dừng khi kho đầy thỏi), hoặc chủ đi ngang trong 48 px thì tự nhặt, không vướng trần.

## 6. Kho và túi

**Một ví duy nhất**, là bộ đếm gỗ, đá, quả đang có. Thú khuân về rương là cộng thẳng vào đó. Không có thao tác cất hay lấy đồ: trên điện thoại đó là việc phiền nhất của thể loại này mà không thêm quyết định nào.

Rương quyết định **thú được để dành tới đâu**:

| | Gỗ, đá | Quả | Lúa | Quặng | Thỏi |
|---|---|---|---|---|---|
| Không rương | 40 | 40 | 20 | 10 | 10 |
| Mỗi rương thêm | 150 | 80 | 40 | 40 | 30 |

- Trần chỉ chặn đồ do **thú, ruộng, lò và lúc vắng mặt** làm ra. Tự tay chặt, rương báu, nhiệm vụ, hạ thú, hoàn trả khi gỡ: luôn nhận đủ.
- Đang có nhiều hơn trần thì **giữ nguyên**, chỉ là thú không cộng thêm loại đó. Gỡ rương cũng vậy.
- Kho đầy một loại thì thú chuyển sang loại khác. Đầy hết mới nghỉ. Nút 🏕️ có chấm vàng. Thông báo chỉ một lần mỗi phiên: "Kho đã đầy. Dựng thêm 📦 rương hoặc dùng bớt để thú làm tiếp".
- HUD chỉ hiện gỗ, đá, quả như cũ (hàng trạng thái cầm ngang đã kín chỗ). Quặng, thỏi, lúa hiện trong bảng Trại và Chế tạo.

## 7. Chuỗi sản xuất và đồ mới

```
cây, đá, bụi quả ──► rương, ổ, bàn, ruộng ──► trại 2 ──► lò
núi tuyết, sa mạc, núi lửa: quặng ──► thỏi ──► cuốc, kiếm, giáp sắt, trại 3
ruộng: lúa ──► bánh mì, và cùng thỏi ra bóng vàng ──► bắt thú khó ──► thợ giỏi hơn
```

**Mạch quặng** ngoài hoang: 12 mạch ở mỗi vùng núi tuyết, sa mạc, núi lửa. 5 đòn, mỗi đòn 1 quặng (cuốc sắt, búa: 2), mọc lại sau 180 giây. Đây là nguồn chính. Thú đào đá ở trại rỉ ra khoảng 0,4-0,7 quặng mỗi phút, đủ để không ai tắc hẳn.

| Đồ | id | Giá | Cần | Chỉ số |
|---|---|---|---|---|
| ⛏️ Cuốc sắt | `pickaxe` | 6 thỏi 10 gỗ | bàn, trại 2 | đánh 18, 600 ms, tầm 52, đẩy 14; đá và quặng gấp đôi |
| ⚔️ Kiếm sắt | `iron_sword` | 8 thỏi 20 gỗ 10 đá | bàn, trại 2 | đánh 19, 420 ms, tầm 58, đẩy 14 |
| 🪖 Giáp sắt | `iron_armor` | 14 thỏi 30 gỗ | bàn, trại 3 | bớt 30% sát thương |
| 🟡 Bóng vàng ×2 | `gold_ball` | 1 thỏi 3 lúa | bàn, trại 2 | tỉ lệ bắt ×2,2 (bóng xịn 1,6) |
| 🍞 Bánh mì | `bread` | 4 lúa | bàn, trại 1 | hồi 50 máu, chờ 8 giây |

Đổi giá: trại 2 thành 40 gỗ 25 đá 10 quả; trại 3 thành 120 gỗ 80 đá 12 thỏi. Ai đã nâng thì giữ nguyên cấp. Búa sắt (thưởng trùm) nhanh hơn, 700 xuống 600 ms, để không thua kiếm sắt.

- **Nút Ăn** vẫn là một nút: thiếu từ 40 máu và có bánh mì thì ăn bánh mì, không thì ăn quả; hết quả thì ăn bánh mì. Nút hiện hình món sắp ăn.
- **Nút Bóng** xoay vòng qua các loại đang có: thường, xịn, vàng.

## 8. Vắng mặt, rớt mạng, rời phòng

| Tình huống | Trại |
|---|---|
| Rớt mạng (20 giây chờ), hoặc trang bị ẩn | trại còn đó, thú và lò, ruộng đứng yên; quay lại thì làm tiếp |
| Rời phòng, hết giờ chờ | trại, công trình và thú biến mất khỏi thế giới; tất cả đã lưu |
| Quay lại sau đó | trại hiện lại như cũ; nhận phần thú làm lúc vắng |

**Lúc vắng:** tính tối đa 8 giờ. Mỗi thú làm được `floor(thời gian × 0,3 / (thời gian làm + 8 giây))` chuyến bằng việc khai thác bậc cao nhất của nó (không có thì nhặt nhạnh), chỉ cộng tới trần kho.
- Lò chỉ làm hết hàng đã đặt, với tốc độ × 0,3 nếu có thú nhóm lửa. Ruộng chỉ chín nốt vụ đang trồng. Không sinh quặng.
- Khoảng 80-290 món mỗi giờ mỗi thú tuỳ nghề và cấp, nên một rương đầy sau khoảng 1-2 giờ.

**Hai trại trùng chỗ khi vào chung thế giới.** Bản đồ nào cũng giống nhau và ai cũng thích dựng gần lửa trại, nên chuyện này sẽ thường gặp:
- Người vào sau có lều cách lều người khác dưới 140 px, hoặc có công trình vướng của người khác: cả trại **dời tạm** sang chỗ vừa gần nhất (tìm trong 1200 px). Bố cục giữ nguyên.
- Báo: "Chỗ trại cũ đang có trại của {tên}. Trại của bạn tạm sang bên cạnh (xem bản đồ)".
- Chỗ cũ vẫn được lưu; lần sau chơi riêng thì trại về đó. Chỉ khi người chơi tự xây, dời hay gỡ trong lúc này thì chỗ mới mới thành chỗ thật.

## 9. Người khác ở trại của bạn

| Người khác được | Người khác không được |
|---|---|
| đi vào xem, thấy thú làm việc | xây, dời, gỡ, đặt hàng, đổi giống |
| quạt lò giúp | nhặt thỏi, gặt lúa, dùng kho, dùng bàn |
| | giao việc cho thú của bạn |

Mặc định an toàn và không có tuỳ chọn nào để bật nhầm. Chia sẻ trại với bạn bè: để sau, khi có người hỏi.

## 10. Giao diện

### 10.1 Bảng Trại

Nút 🏕️ và phím **B**:
- Chưa có trại: dựng trại ngay (như cũ).
- Có trại: mở bảng "🏕️ Trại". Trên cùng là kho (`🪵 34/190  🪨 12/190 …`) và số thợ (`🐾 2/4`). Dưới là 5 thẻ công trình: hình, tên, một dòng tác dụng, giá, số đang có (`1/2`), nút **Đặt**. Cuối là "Dời trại đến đây".
- Không đặt được thì nút mờ và ghi lý do, như bảng Chế tạo.
- Chỗ, cỡ và phím theo đúng luật của bảng Chế tạo (`hud.md`), nên không thêm nút nào lên màn hình.

### 10.2 Lúc đang đặt

Bảng đóng lại. Ba nút **thế chỗ** cụm Đánh, Bắt, 💨, cùng chỗ và cùng cỡ, nên không tốn thêm màn hình ở khung dọc hay ngang:

| Nút | Cảm ứng | Phím |
|---|---|---|
| **✓ Đặt** (chỗ nút Đánh, to nhất) | chạm | Space hoặc Enter |
| **⟳ Xoay** (chỗ nút Bắt) | chạm | R |
| **✕ Thôi** (chỗ nút 💨) | chạm | Escape hoặc B |

- Nhân vật vẫn đi bằng cần điều khiển hoặc WASD, camera vẫn xoay. Không phải kéo thả chính xác bằng ngón tay.
- Desktop hiện ba nút này ở giữa dưới, kèm tên phím.
- Dòng lý do hiện ngay dưới hình mờ, không dùng thông báo.
- Đặt xong mà còn được đặt nữa và còn đủ nguyên liệu thì ở lại chế độ đặt (tiện làm nhiều ô ruộng), không thì thoát.
- Bị trúng đòn, ngất hoặc mất kết nối thì thoát ngay.

### 10.3 Dùng công trình

- Đứng trong 64 px quanh công trình **của mình**: một nút tròn 48 px hiện trên cái gần nhất. Chạm nút hoặc bấm **F**.
- Bảng nhỏ mở ra:
  - Lò: `Nung 1`, `Nung 5`, `Hết mức`, tiến độ, `Huỷ`.
  - Ruộng: chọn 🌾 hay 🫐, còn bao lâu thì chín.
  - Mọi thứ: `Dời`, `Gỡ (hoàn đủ)`.
- Đang có thú hoang nổi giận với mình trong 200 px thì nút ẩn, để không chạm nhầm trong trận.
- Phím **G** để dành cho T103.

### 10.4 Kiểm ở ba khung

390×844, 844×390 và 1280×720: mọi nút ≥ 44×44, nút tròn không đè cụm nút, bảng không tràn, nút "Đặt" chạm được trong lúc ngón kia giữ cần điều khiển (chạy bằng `onPress`).

## 11. Nhiệm vụ

### 11.1 Không làm hỏng hồ sơ cũ

`questIndex` đang lưu là vị trí trong danh sách, nên chèn thẳng vào giữa sẽ làm lệch mọi hồ sơ. Đổi cách lưu:

- Hồ sơ lưu `quest: { done: string[], progress: { [id]: số } }`. Nhiệm vụ hiện tại là **cái đầu tiên chưa xong** trong danh sách.
- Hồ sơ cũ `{ index, progress }`: `done` là `index` cái đầu của danh sách cũ 17 mục (chép cứng thành hằng số `QUEST_ORDER_V1`), tiến độ dở giữ theo id.
- Người chơi cũ gặp các nhiệm vụ trại mới trước, rồi về đúng nhiệm vụ đang dở với đúng tiến độ. Việc đã làm rồi được tính ngay. Không ai phải làm lại hay nhận thưởng hai lần.
- State vẫn là `questIndex` và `questProgress`, client và e2e đọc như cũ.

### 11.2 Danh sách mới

16 nhiệm vụ xen vào 17 cái cũ. In đậm là mới. Chúng là các mốc nhỏ lấp khoảng trống trước trại 3 và giáp sắt: thưởng tổng cộng 18 thỏi, nên khoảng chờ dài nhất từ 13,5 phút còn khoảng 8,6 phút mà không đổi giá.

| # | Nhiệm vụ | Sự kiện | Thưởng |
|---|---|---|---|
| 1-3 | Bắt con đầu tiên, Dựng trại, Giao việc | | như cũ |
| 4 | **Đóng rương gỗ** | `build` chest | 6 gỗ, 6 quả |
| 5 | **Làm ổ cho thú** | `build` nest | 1 bánh quả |
| 6 | Hái 3 bụi quả | | như cũ |
| 7 | **Dựng bàn chế tạo** | `build` bench | 6 đá |
| 8 | Chế tạo Bóng xịn | | như cũ |
| 9 | **Làm ruộng** | `build` field | 6 quả |
| 10 | May áo ấm | | như cũ |
| 11 | **Vụ gặt đầu tiên** | `reap` ×1 | 4 lúa |
| 12 | **Nâng trại cấp 2** | `craft` camp_2 | 10 gỗ, 10 đá |
| 13 | **Dựng lò nung** | `build` furnace | 4 quặng |
| 14 | **Thỏi đầu tiên** | `smelt` ×1 | 1 thỏi |
| 15 | Lên núi tuyết | | như cũ |
| 16 | **Đào 6 quặng** | `ore` ×6 | 2 thỏi |
| 17 | **Rèn cuốc sắt** | `craft` pickaxe | 2 bóng xịn |
| 18 | Mở 3 rương báu | | như cũ |
| 19 | **Nướng bánh mì** | `craft` bread | 3 thỏi |
| 20 | **Ổ nghỉ thứ hai** | `build` nest ×2 | 2 thỏi |
| 21 | Băng qua sa mạc | | như cũ |
| 22 | **Rèn kiếm sắt** | `craft` iron_sword | 2 thỏi |
| 23 | Thám hiểm đầm lầy | | như cũ |
| 24 | **Tìm một thợ giỏi** (bắt thú có tay nghề bậc 3) | `expert` ×1 | 3 thỏi, 2 bánh quả |
| 25 | Bắt thêm 5 con | | như cũ |
| 26 | **Nâng trại cấp 3** | `craft` camp_3 | 3 thỏi |
| 27 | **Làm bóng vàng** | `craft` gold_ball | 2 thỏi |
| 28-30 | Đóng bè, Đảo hoang, Nuôi thú cấp 5 | | như cũ |
| 31-33 | Núi lửa, Hạ trùm, Thú đầu đàn | | như cũ |

- Khoảng chờ trên là theo mô phỏng ở mức người chơi ít khai thác nhất (25% thời gian); chỗ dài nhất còn lại là giữa bánh mì và trại 3 (phút 28 tới 37), có ổ thứ hai, sa mạc, đầm lầy và "Tìm một thợ giỏi" lấp vào.
- `build` với mục tiêu ×2 đếm số cái **đang có** (lấy mức cao nhất từng thấy), nên gỡ rồi đặt lại không tính hai lần.
- "Rèn giáp sắt" không là nhiệm vụ: nó là mục tiêu tự nhiên cuối đợt.

## 12. Người chơi cũ

| Lo ngại | Cách xử lý |
|---|---|
| Kho có trần | đồ đang có quá trần giữ nguyên, thú chỉ ngừng cộng thêm |
| Chưa có rương nên trần 40 | **tặng một rương** đặt sẵn cạnh lều, trần thành 190. Không tìm được chỗ thì tặng 15 gỗ |
| Thú cấp cao làm chậm hơn | sức khuân tăng theo cấp, nên phần lớn thợ đúng nghề (bậc 2-3) từ cấp 10 ngang hoặc nhanh hơn trước. Xem bảng dưới |
| Thú hệ lửa, nước đang ra gỗ, quả | vẫn làm: nhặt nhạnh, tới khi có lò và ruộng |
| Cấp trại, thú, đồ, nhiệm vụ | giữ nguyên |

Tốc độ so với trước T101 (100% là bằng trước), tính cả đi lại 200 px:

| | cấp 1 | cấp 5 | cấp 8 | cấp 10 | cấp 20 | cấp 30 |
|---|---|---|---|---|---|---|
| Chặt bậc 2, trại 1, chưa có ổ | 118% | 103% | 93% | 129% | 116% | 126% |
| Chặt bậc 2, trại 3, chưa có ổ | 97% | 84% | 75% | 105% | 93% | 100% |
| Chặt bậc 2, trại 3, 3 ổ | 109% | 94% | 84% | 117% | 102% | 109% |
| Đào bậc 2, trại 3, 3 ổ | 95% | 83% | 74% | 103% | 91% | 98% |
| Nhặt nhạnh, trại 3, chưa có ổ | 73% | 65% | 59% | 83% | 76% | 85% |

Nói thẳng: người chơi cũ có trại 3 mà chưa dựng ổ sẽ thấy thú cấp 5-9 chậm hơn, nặng nhất còn khoảng 60%. Dựng ổ và lên cấp 10 bù được phần lớn. Cả đội 5 con cấp 20 ở trại đầy đủ làm 116 món mỗi phút, trước là 114.

Thông báo **một lần duy nhất** khi vào lần đầu: "Trại nay có kho chứa! Tặng bạn một 📦 rương gỗ. Đồ đang có vẫn còn đủ". Đánh dấu bằng `campGift` trong hồ sơ.

Thứ thật sự giảm: làm lúc vắng còn 0,3 (trước 0,5) và dừng ở trần kho (trước tối đa 300 mỗi loại). Lý do: hiện nay một lần vắng nửa giờ được nhiều hơn tổng giá mọi công thức, nên không còn gì để chơi.

## 13. Chỗ khác `BALANCE.md`

| `BALANCE.md` | Chốt | Vì sao |
|---|---|---|
| 24 / 30 / 20 giây, 3 món mỗi chuyến | 14 / 18 / 12 giây, 2 món | cùng sản lượng ở cấp thấp, nhưng thú đi lại nhiều hơn khoảng 1,5 lần: trại nhìn sống hơn |
| Sức khuân cố định | thêm 1 ở cấp 10, 20, 30 | thú cấp cao của người chơi cũ đỡ bị chậm đi (mục 12); lên cấp thấy ngay bằng mắt. Trần kho đã chặn lạm phát |
| Không có việc thì nghỉ | nhặt nhạnh 18 giây | không loài nào vô dụng; người chơi cũ không thấy thú đứng không |
| Quặng ở trại 20% (bậc 3: 30%) | 12% (18%) | chuyến ngắn hơn nên tần suất cao hơn; sản lượng mỗi phút như nhau |
| Chọn việc theo bậc cao nhất | ruộng và lò trước, rồi thứ kho thiếu nhất | nếu không, Leafkit chặt cây mãi và ruộng bỏ hoang |
| 4 XP mỗi chuyến | 2 XP mỗi món như cũ | thú cấp cao không lên cấp chậm đi |
| Gỡ hoàn 50% | hoàn 100% | trên điện thoại hay đặt nhầm; không ai lợi dụng được vì không hoàn hơn đã trả |
| 7 công thức | 5 | bỏ cung sắt và bánh thú, để dành làm phần thưởng lên cấp của T102; bớt một model |
| Không có quạt lò | mỗi nhát 1 giây | người chưa có thú hệ lửa không phải đứng chờ 90 giây |

## 14. Chừa chỗ, không làm trước

- **T102 (cấp nhân vật):** bảng `BUILDINGS` và công thức sẽ thêm trường `level`; hàm kiểm điều kiện đặt và chế tạo là chỗ duy nhất phải sửa. Kinh nghiệm xây phải tính theo **số cái cao nhất từng có** của mỗi loại, vì gỡ hoàn 100%. Cung sắt, bánh thú chờ ở đây.
- **T103 (cưỡi thú):** yên cương là công thức ở bàn chế tạo dùng thỏi. Phím G để dành. Thú đang cưỡi là thú đi theo, không đụng thú làm việc.
- **T105:** đói no, trại bị tấn công, thú thợ bị thương.

## 15. Trần kỹ thuật

| | Trần |
|---|---|
| Công trình | 12 mỗi trại, 60 mỗi thế giới |
| Thú thợ | 5 mỗi trại, 25 mỗi thế giới |
| Băng thông thêm | ≤ 3 kB/s mỗi người xem ở mức xấu nhất. Đo: 25 thú cùng đi là 250 byte mỗi nhịp khi vị trí làm tròn số nguyên (450 nếu để số lẻ), và chỉ khoảng 1/3 số thú đang đi |
| State lúc vào phòng | thêm khoảng 5 kB |
| Tick server | thêm ≤ 0,3 ms trung bình với 5 trại đầy |
| Lệnh vẽ | thêm ≤ 8 (gộp mọi công trình vào một `BatchedMesh`, đồ vác vào một cái nữa) |
| Tam giác, mức vừa, gồm bóng | ≤ 18 nghìn cho một trại đầy; ≤ 25 nghìn cho mọi trại trong tầm |

Trần tam giác từng model (gần / xa): rương 500 / 110, ổ 600 / 130, bàn 1.100 / 240, lò 1.300 / 280, đất ruộng 300 / 80, cây trồng mỗi giai đoạn 500 / 120, mỗi bó đồ vác 120 / 40, mạch quặng 500 / 120. Ruộng và đồ vác không đổ bóng. Rương gỗ phải khác hẳn rương báu: thùng gỗ hở nắp thấy đồ bên trong, viền vải màu của chủ.
