# TikTok LIVE Team Battle — Game Runtime

## Unit roles and LIVE overlays (expanded build)

The current build provides **15 server-authoritative classes**:

| Class | Combat role | Main skill |
|---|---|---|
| Basic | Frontline | Fast melee strike; free join unit |
| Archer | Ranged | Long-range arrow projectile |
| Tank | Heavy | High HP and 50% incoming damage |
| Knight | Bruiser | Cleave that hits nearby enemies |
| Mage | Caster | Arcane orb with splash damage |
| Assassin | Assassin | Dash strike and burst damage |
| Berserker | Berserker | Enrage at low HP |
| Paladin | Support | Heal allies and holy strike |
| Warlock | Chain caster | Chain lightning / void projectile |
| Druid | Nature support | Thorn burst, root and heal |
| Necromancer | Soul drain | Lifesteal projectile |
| Elementalist | Fire caster | Fireball, splash and damage-over-time |
| Monk | Battle medic | Heal an injured ally and spirit bolt |
| Cryomancer | Ice controller | Ice lance, splash and movement slow |
| Engineer | Siege artificer | Lobbed bomb with area damage |

Class statistics are centralized in `src/config/units.js`. Initial coin fallback mapping is in `src/config/gifts.js`; confirm the LIVE room's gift coin values and set exact `giftId` overrides before using this as a public economy. No gift IDs or coin tiers are official defaults.

The OBS client renders a TikTok gift ticker from normalized gift events (`displayName`, `giftName`, quantity, coin value, optional TikTok CDN gift art and spawned class), a five-entry supporter leaderboard and a separate top-three damage ranking. Portrait shows at most two gift cards at once; landscape shows at most three. Cards rotate through recent gifts and fit each text field to its available width. A separate gift alert is promoted above the ticker and leaderboard, so it cannot be hidden behind either layer.

Combat remains server-authoritative: movement, target selection, damage, healing, root/slow statuses, burn ticks and base damage are calculated in `src/engine/`. Canvas effects and synthesized sound are presentation only.


Module độc lập cho game **Thủ thành đối kháng**, đặt tại `services/team-battle/` trong monorepo LiveGame Platform.

> Phạm vi của patch: chỉ thêm game runtime, OBS Canvas client, trang điều khiển host, simulator và test. Không sửa `apps/admin-web/`, `apps/api/`, Laravel, database, deploy compose, worker-agent hoặc các module game khác.

## 1. Kiến trúc

```text
TikTok LIVE
   │ comment / gift
   ▼
TikTokConnector ──► Event Normalizer ──► GameEngine (server-authoritative)
                                              │
                                   20 tick/s  │
                                   20 state/s │ Socket.IO
                                              ▼
                                      OBS Canvas Client

GameEngine ──► matches.jsonl / pending-game-results.jsonl
      │
      └──────► LaravelClient ──HTTP──► POST /api/internal/game-results
```

Game server là nguồn dữ liệu có thẩm quyền: client không tự chọn mục tiêu, gây sát thương, tạo quân hoặc quyết định thắng thua. Hai layout portrait và landscape dùng chung tọa độ thế giới `0–1600`; client chỉ ánh xạ sang pixel.

## 2. Yêu cầu môi trường

- Node.js 20 trở lên (khuyến nghị Node 22).
- npm.
- OBS có Browser Source; bật âm thanh đầu ra của Browser Source nếu muốn đưa SFX vào livestream.
- Để kết nối LIVE thật: TikTok username hợp lệ và quyền kết nối từ connector bên thứ ba. Kết nối này không phải API chính thức được TikTok bảo đảm.

## 3. Cài đặt và chạy simulator

Mở terminal tại thư mục `services/team-battle/`:

```powershell
npm install
Copy-Item .env.example .env
```

Đặt `CONTROL_TOKEN` trong `.env` thành chuỗi bí mật dài trước khi mở trang điều khiển. Mặc định token để trống nên control API từ chối yêu cầu cho tới khi bạn tự cấu hình. Giữ `SIMULATOR=true` khi phát triển local.

```powershell
npm test
npm run dev
```

Mặc định server chỉ bind `127.0.0.1:3000`. Client mặc định nhắm 60 FPS; có thể chọn 24/30/40/50/60 bằng tham số `fps`.

- OBS portrait: `http://localhost:3000/?layout=portrait&fps=60` — canvas 1080×1920, render mục tiêu 60 FPS.
- OBS landscape: `http://localhost:3000/?layout=landscape&fps=60` — canvas 1920×1080.
- Debug hiệu năng: thêm `&debug=1` để xem FPS ước lượng, frame time và target FPS (native resolution luôn giữ 100%). Bỏ `debug=1` trước khi livestream.
- Host control: `http://localhost:3000/control`.
- Health check: `http://127.0.0.1:3000/health`.

### Âm thanh trong OBS

- Game dùng Web Audio API để tổng hợp SFX gốc tại máy, không tải nhạc hoặc audio stock từ Internet.
- Nếu Browser Source/Chromium chặn autoplay, chọn **Interact** trên Browser Source trong OBS và nhấn **BẬT ÂM THANH** ở góc trên màn hình. Nút vẫn nằm trong vùng điều khiển riêng và đổi trạng thái khi bật/tắt.
- Nhấn phím **M** khi Browser Source đang được focus để bật/tắt âm thanh.
- SFX gồm kiếm chém, cung bắn, đòn Tank, phép Arcane/Void/Fire/Ice, kỹ thuật cơ khí, hồi máu, đòn quét Hiệp sĩ, quà tặng, va chạm, base trúng đòn, quân xuất hiện/chết, cảnh báo base nguy cấp, countdown và kết quả trận. Âm thanh được tổng hợp bằng oscillator/noise; không dùng bản nhạc có bản quyền.

Trang control yêu cầu `CONTROL_TOKEN`. Sau khi nhập token, bạn có thể start, pause, resume, finish, reset, ẩn tên, chặn viewer, xóa hàng đợi và gửi comment/gift mô phỏng.


### Bố cục portrait 9:16

HUD portrait được chia thành các vùng không chồng lấp: tiêu đề và điều khiển âm thanh; hai thẻ HP; chuỗi thắng; thẻ timer ở vùng trạng thái mô phỏng/TikTok; cảnh báo quà nổi ở vị trí timer cũ, nằm trên lớp gift ticker; chiến trường; feed quà dạng carousel (tối đa 2 thẻ portrait / 3 thẻ landscape); hướng dẫn tham gia; Top 5 người ủng hộ và Top 3 sát thương. Countdown banner cũ đã được bỏ vì timer chính đã hiển thị thời gian chờ. Cảnh báo base chỉ pulse viền đấu trường để không che quân.

Các tọa độ giao diện chính nằm trong `game-client/js/ui/hud.js`, vị trí sân và hai base nằm trong `game-client/js/layout/layout-mapper.js`, kích thước model base trong `game-client/js/rendering/bases.js`. Thẻ trạng thái kết nối thành công nằm trong Canvas; HTML overlay chỉ xuất hiện khi mất kết nối.


### Gift feed và role visibility

Gift feed không còn vẽ ba thẻ cố định chồng sát nhau. Portrait chỉ hiển thị hai thẻ mỗi lượt và luân phiên các gift mới theo carousel; landscape hiển thị tối đa ba thẻ. Tên viewer, tên quà, coin và class được đo chiều rộng trước khi vẽ, class có badge màu riêng. Portrait có legend đủ 15 vai trò. Host Console có nút test thủ công từng role; simulator tự động luân phiên cả 15 coin tiers để class mới không bị bỏ qua khi test.

Coin fallback hiện là: 1–10 Basic, 11–50 Basic x2, 51–100 Archer, 101–200 Knight, 201–500 Tank, 501–999 Mage, 1000–1499 Assassin x2, 1500–1999 Berserker, 2000–2499 Paladin, 2500–2999 Warlock, 3000–3999 Druid, 4000–4999 Necromancer, 5000–5999 Elementalist, 6000–6999 Monk, 7000–7999 Cryomancer, từ 8000 Engineer. Đây chỉ là dữ liệu test và phải đối chiếu gift catalog thực tế trước khi LIVE.

### Font giao diện

Game hiện sử dụng lại font **NANG GTA Art Deco Regular** do người dùng cung cấp tại:

`game-client/assets/fonts/NANGGTAArtDecoRegular.ttf`

Font được dùng cho tiêu đề game, tên hai phe, nhãn phase, chuỗi thắng và tiêu đề bảng vinh danh. HP, timer, coin, tên viewer và nội dung dài vẫn dùng font sans-serif/number để giữ độ dễ đọc trên livestream. Client preload font và chờ `document.fonts.ready` trước frame đầu tiên. Font có đủ glyph tiếng Việt được dùng trong UI; giấy phép cần được xác minh trước khi phát hành thương mại.

Để thay font, thay file trong `assets/fonts/` và giữ nguyên tên tệp, hoặc cập nhật đồng bộ `game-client/style.css`, `game-client/index.html`, `game-client/js/main.js` và `game-client/js/config/visual.js`.

## 4. Điều khiển simulator

Trong `/control`, chọn phe Xanh/Đỏ để gửi comment giả lập. Khu vực TEST TỪNG ROLE có nút gửi quà thử cho đủ 15 class. Coin trong nút chỉ là ngưỡng mô phỏng để xác thực mapping, không phải tên hoặc giá quà TikTok thực tế. Có thể tắt simulator tự động nhưng vẫn dùng nút test thủ công.

`FakeSource` luân phiên 15 mức coin để class mới xuất hiện trong các trận test. Simulator không thay thế kiểm thử connector hoặc LIVE thật.

## 5. Kết nối TikTok LIVE thật

Trong `.env`:

```dotenv
SIMULATOR=false
TIKTOK_USERNAME=your_live_username
EULER_API_KEY=
```

Khởi động lại server. Connector được tách riêng tại `src/tiktok/connector.js`; khi thư viện thay đổi, chỉ adapter và normalizer cần được kiểm tra/cập nhật trước.

Gift streak được xử lý theo chênh lệch `repeatCount` tích lũy. Ví dụ `1 → 2 → 5 → repeatEnd(5)` chỉ tạo tổng cộng 5 lần quà, không tạo 13 lần. Nếu provider không cung cấp mã nhóm streak, adapter chỉ chấp nhận số cuối khi `repeatEnd=true` để tránh nhân đôi.

## 6. Các quyết định gameplay

| Hạng mục | Giá trị triển khai |
|---|---|
| Phase | `WAITING → BATTLE → SUDDEN_DEATH → RESULT → WAITING` |
| WAITING | 20 giây |
| BATTLE | 180 giây — giá trị khởi điểm, kế hoạch chưa chốt thời lượng |
| SUDDEN_DEATH | 60 giây; mỗi giây trừ 10 HP mỗi base; tắt hồi HP |
| RESULT | 10 giây — giá trị khởi điểm |
| Team | `!blue`, `!red`; mỗi viewer chọn một lần mỗi trận |
| Viewer chưa chọn | Gift đầu tiên tự vào phe ít người; nếu bằng nhau thì luân phiên |
| Quân miễn phí | Một Basic/viewer/trận; tối đa 60 quân miễn phí còn sống mỗi phe |
| Giới hạn quân | 150 quân sống mỗi phe, 300 tổng; spawn tối đa 8 quân/tick |
| Hàng đợi gift | 500 quân/phe trong queue chính; phần vượt được giữ trong durable deferred queue và chuyển dần vào queue chính |
| Spawn streak | Theo phe + loại quân; penalty reset khi 10 giây không spawn loại đó |
| Comeback | Hệ số 1.05 / 1.10 / 1.15 theo chênh lệch HP 5% / 10% / 15% |
| E2 | Tối đa 10 nhãn gift đang hiện; tối đa 12 ký tự; 4 giây |
| E3 | Tỉ số thắng trong phiên và streak từ 2 trận; lưu vào `data/series.json` |
| E4 | Base xuống ≤25% HP phát cảnh báo và pulse trong 3 giây; mỗi phe một lần/trận |

**HP/giáp/hồi máu của base, chỉ số quân, thời gian BATTLE/RESULT và bảng đổi coin sang quân trong `src/config/` là giá trị khởi điểm**, vì kế hoạch không cung cấp bộ stats/gift catalog cuối cùng. Cần đối chiếu giftId và coin thực tế của phòng LIVE rồi cân bằng qua simulator trước khi bật LIVE.

### Gift mapping

`src/config/gifts.js` hỗ trợ map theo `giftId` trước, sau đó fallback theo coin. Mapping mặc định chỉ phục vụ simulator và test ngưỡng 10/11, 50/51, 100/101, 500/501; không coi đây là bảng quà thương mại cuối cùng.

### Combat

- Các role dùng chung model cut-out/Canvas fallback nhưng có silhouette, huy hiệu, vũ khí/áo choàng procedural và hoạt ảnh tấn công riêng.
- Canvas 2D tiếp tục là renderer mặc định để giữ hiệu năng khi có tối đa 300 quân; không nhân bản một bộ skeleton 3D riêng cho từng quân trong OBS.
- Tank nhận 50% sát thương theo config; Cryomancer làm chậm kẻ địch; Monk hồi máu đồng minh; Engineer và các pháp sư gây sát thương diện rộng theo cấu hình.
- Combat, di chuyển, heal, slow, burn và base damage chạy trên server; mọi thay đổi được đồng bộ qua Socket.IO.
- Server phát batch `game:combat_events`; client hiển thị kiếm chém, mũi tên, cleave, Arcane/Void/Fire/Ice, bom cơ khí, vòng hồi máu, chain lightning, shockwave, hit flash, sát thương nổi, hạt phép và âm thanh SFX. Hiệu ứng chỉ mang tính trình bày; sát thương/kết quả vẫn do server quyết định.

## 7. Kết quả trận và Laravel

Game client gửi kết quả một lần tới `LARAVEL_URL + LARAVEL_GAME_RESULTS_PATH` (mặc định `/api/internal/game-results`), header `Authorization: Bearer INGEST_TOKEN` và `Idempotency-Key: gameId`.

Nếu endpoint chưa tồn tại hoặc Laravel lỗi, kết quả được giữ tại:

- `data/matches.jsonl`: lịch sử local.
- `data/pending-game-results.jsonl`: hàng đợi gửi lại.
- `data/gift-queue.json`: queue gift, queue deferred và lịch sử gift chờ gán sang trận sau khi gift đến trong RESULT.
- `data/series.json`: điểm chuỗi thắng.
- `data/blocked-viewers.json`: blocklist host.

**Trong source snapshot đính kèm chưa có route Laravel `/api/internal/game-results` theo hợp đồng này.** Patch không thêm route, migration hoặc controller vào Laravel vì yêu cầu là không đụng web platform. Phần gửi kết quả sẽ tiếp tục xếp hàng local cho tới khi endpoint được triển khai riêng.

## 8. Kiểm thử

```powershell
npm test
```

Bộ test Node.js core hiện kiểm tra (bản cập nhật này: **83/83 bài đạt**):

- Tank giảm 50% sát thương nhận; giáp base; comeback 5/10/15%.
- Sudden death, thắng theo HP và hòa; không hồi HP trong hiệp phụ.
- Gift streak cumulative, chống event trùng, lọc URL ảnh quà TikTok CDN và fallback coin ở các mốc biên.
- Mỗi viewer chỉ vào phe một lần; tự cân bằng phe.
- Gift trong WAITING không spawn sớm; phần gift vượt ngưỡng queue được giữ/defer; queue deferred được promote khi có chỗ.
- Quân miễn phí một lần/viewer/trận; không mang queue Basic miễn phí cũ sang trận mới. Gift trong RESULT được giữ cả quân lẫn lịch sử để ghi nhận ở trận kế tiếp.
- E2 giới hạn 10 nhãn, tối đa 12 ký tự; E4 chỉ phát cảnh báo base nguy cấp một lần mỗi phe mỗi trận.
- Mage gây sát thương phép lan; Knight có đòn quét giới hạn mục tiêu; Druid hồi máu/root; Necromancer lifesteal; Elementalist burn; Monk heal; Cryomancer slow/splash; Engineer bomb/splash; Top 5 supporter và Top 3 damage được tính riêng.
- AI chọn mục tiêu trong vùng giao chiến cục bộ, giữ target lock ngắn, phân bổ focus-fire để không dồn toàn đội vào một mục tiêu, bodyguard tuyến sau, ranged giữ khoảng cách bắn và có thể lùi khi bị áp sát; né skill projectile/AoE có cooldown.
- Spawn streak không giảm chỉ số cho quân đầu tiên, chỉ áp dụng từ quân thứ hai và reset sau 10 giây không spawn loại quân đó.
- Simulator có thể sinh từng mức coin cho đủ 15 class; nút test thủ công bảo toàn coin tương ứng để xác thực đúng class.

Các kiểm thử OBS thật, TikTok LIVE thật, reconnect khi mất Internet và benchmark 300 quân/30 phút vẫn cần chạy thủ công trên máy host trước LIVE. `npm run benchmark` là phép đo nhanh riêng server combat; không thay thế benchmark 30 phút hoặc đo FPS OBS.

## 9. Bảo mật và vận hành

- Server bind `127.0.0.1`; không mở trực tiếp game engine ra Internet.
- Socket.IO giới hạn Origin bằng `ALLOWED_ORIGINS`.
- Trang điều khiển yêu cầu Bearer token; không đưa URL `/control` vào OBS.
- Secrets chỉ nằm trong `.env`; không commit `.env`.
- Display name được làm sạch, có thể cấu hình từ khóa ẩn bằng `DISPLAY_NAME_BLOCKLIST`, và vẽ bằng Canvas `fillText`, không chèn HTML.
- Font Art Deco được tải từ file local trong `game-client/assets/fonts/`; các chữ dữ liệu vẫn dùng sans-serif hệ thống làm fallback để Browser Source chạy ổn định offline.
- Game không có vòng quay, bốc thăm, thưởng tiền/hiện vật hoặc banner thúc ép tặng quà. Host cần hiện diện và tuân thủ chính sách TikTok hiện hành.

## 10. Áp dụng patch

Giải nén ZIP tại thư mục gốc monorepo. ZIP giữ nguyên đường dẫn `services/team-battle/`, không chứa thay đổi trong thư mục platform.

## Game client visual assets

The OBS client uses high-resolution transparent renders from Mint CC0 assets: [Low Poly Medieval Guard](https://mint.gg/free-3d-models/low-poly-medieval-guard), [Low Poly Archer](https://mint.gg/free-3d-models/low-poly-archer), [Low Poly Orc](https://mint.gg/free-3d-models/low-poly-orc), [Low Poly Wizard](https://mint.gg/free-3d-models/low-poly-wizard), and [Medieval Castle Fortress](https://mint.gg/free-3d-models/medieval-castle-fortress). Knight reuses the guard render with a procedural shield and sword overlay. The model pages state CC0 1.0 Universal and commercial reuse rights. The runtime loads transparent WebP cut-outs from Mint; if a model image cannot load, the local Canvas fallback is used. This is a 2D Canvas battle scene using static renders of 3D models, not a real-time animated 3D scene. See `game-client/assets/credits/ASSET-LICENSES.md` for provenance.

The Canvas renderer has a custom medieval arena, team-colored field zones, torches, flags, health bars, match timer, critical-base alert, contributor leaderboard and combat animations. Portrait (9:16) and landscape (16:9) use separate layouts but the same server-authoritative coordinates. Combat SFX are synthesized locally with Web Audio API (sword, arrow, heavy impact, Arcane spell, Knight cleave, gift chime with separate large/legendary tones, base impact, spawn, death, warning, countdown and match result). The host page at `/control` is separate from the OBS scene.

## Tactical movement and army readability

- Units acquire enemies only inside a local engagement radius: about 270–390 world units for frontline roles, 330–470 for ranged/support roles, and 430 for Assassin. They do not chase a unit across the whole map; if no local threat exists, they advance in formation toward the battle line.
- A short 550 ms target lock reduces target flicker. Soft focus-fire pressure distributes a squad across nearby enemies instead of sending every troop after one target.
- Melee units close to a range-based stop distance. Archer/Mage/casters hold roughly 78–94% of attack range and retreat only if an enemy breaches about 62% of their range. They do not run all the way into melee range.
- Tanks, Knights and Paladins intercept Assassins/Berserkers only when the flanker is close to both a protected ally and the protector. Assassin can still prioritize vulnerable backline roles, but only within its local engagement radius.
- New spawns receive deterministic class-aware lanes and staggered rows instead of random lane positions. This reduces same-pixel overlap and creates clearer front/mid/back lines.
- When more than 60 units are alive, the Canvas client uses crowd LOD: at most two full models per crowded screen cell; additional troops become a team-colored `+N` cluster marker with role-color pips. Healthy HP bars and most owner labels are hidden in crowded scenes; damaged/active units remain individually readable. This is presentation-only and does not remove units from server combat, targeting, HP, or leaderboard calculations.
- A base is attacked only after no living enemy units remain. Out-of-range enemy units do not trigger map-wide pursuit or base bypass.



## 11. Frame pacing và tối ưu OBS

- Mục tiêu mặc định của client là 60 FPS (`?fps=60`). Renderer giữ backing canvas đúng độ phân giải thiết kế 1080×1920 hoặc 1920×1080; không tự hạ độ phân giải, không resize canvas giữa trận và giữ image smoothing ở mức `high`.
- Font NANG GTA Art Deco được preload trước frame đầu tiên. Các số HP, timer, coin và thống kê vẫn sử dụng font sans-serif/number để dễ đọc.
- Server phát snapshot ở 20 Hz; client giữ bộ đệm khoảng 145 ms và nội suy liên tục vị trí quân, HP, timer, số lượng quân và số liệu leaderboard. Một khoảng mất gói ngắn được extrapolate có giới hạn. Full-state resync trong cùng trận được nối vào buffer, không reset hình ảnh đang hiển thị; chỉ match mới mới reset buffer.
- Renderer cache nền/sân trên offscreen canvas, tái sử dụng buffer tọa độ, cache kích thước tên, giới hạn hiệu ứng sống và thời gian tồn tại. Không còn adaptive resolution vì thay đổi kích thước backing canvas trong trận gây nhòe và nhảy hình.
- Mở `http://localhost:3000/?layout=portrait&fps=60&debug=1` để xem FPS ước lượng, ms/frame và native target FPS. OBS Browser Source phải đặt cùng kích thước và 60 FPS; query string không thể ép OBS capture ở 60 nếu Browser Source cấu hình thấp hơn.
- Đây là tối ưu mã và bộ đệm nội suy, không phải xác nhận FPS thực tế trên máy host. Cần benchmark OBS trên đúng GPU/CPU và Browser Source trước khi LIVE. Nếu máy không giữ được 60 FPS, hãy kiểm tra tải GPU/CPU và OBS trước; game vẫn giữ độ phân giải native thay vì làm mờ hình để che vấn đề.


## AI combat, evasion và cân bằng phe

- AI chọn mục tiêu theo class: Assassin ưu tiên tuyến sau; Mage/Warlock và các caster ưu tiên cụm địch; Tank/Knight/Paladin có thể chặn Assassin/Berserker đang áp sát đồng minh tuyến sau.
- Archer, Mage và caster giữ khoảng cách bắn; khi bị áp sát sẽ lùi/đổi lane. Assassin tiếp cận lệch lane để đánh vòng.
- Đòn projectile/AoE/chain có thể bị né. Né có chance theo class, tăng khi HP thấp hoặc gặp kỹ năng nguy hiểm; sau đó có cooldown để không né liên tục. Server quyết định né và sát thương, client chỉ render dash.
- Cân bằng phe dựa trên sức mạnh đội quân đang sống và coin quà trong trận. Tank được tính máu hiệu dụng theo `HP / damageTakenMultiplier`, tránh đánh giá thấp sức chống chịu. Chỉ áp dụng khi hai phe đều có quân và chênh lệch đáng kể; hệ số tổng bị giới hạn trong khoảng 0.92–1.12. Đây là hiệu chỉnh nhỏ, không bảo đảm hai phe luôn hòa.
- Simulator mặc định bật `SIMULATOR_BALANCED_GIFTS=true`: mỗi quà mẫu được gửi đồng thời cho hai phe với cùng coin. Để thử kịch bản lệch quà, đặt `SIMULATOR_BALANCED_GIFTS=false`.
- `npm run balance-sim -- 50 150` chạy 50 trận với đội hình đối xứng (mỗi phe có đủ 15 class), quà bằng nhau và seed cố định; dùng để phát hiện thiên lệch phe trước khi tinh chỉnh.
- `npm run benchmark` chạy benchmark riêng cho server combat ở 300 quân. Benchmark không bao gồm Canvas, Socket.IO hoặc OBS.

## Crowd AI / LOD verification

- `test/movement-system.test.js` covers local target acquisition, ranged standoff/retreat, target lock, target spreading and engagement radii.
- `test/army-lod.test.js` covers full-detail rendering for small armies, crowd aggregation, preserving active/gift representatives and keeping teams in separate clusters.
- Latest local `npm run benchmark` run with 300 units / 1,000 server ticks: p50 1.343 ms, p95 2.014 ms, p99 3.029 ms, maximum 6.586 ms. This is Node server simulation only; it does not measure browser Canvas or OBS FPS.
- Visual clustering is client-only. All 300 units still exist and fight on the server even when some are represented by cluster markers on screen.

## 12. Nghiên cứu renderer 3D

Bản này **chưa bật renderer 3D thời gian thực**. Hiện nhân vật là Canvas 2D với model render cut-out và animation procedural; lựa chọn này tránh tạo nhiều skeleton/AnimationMixer trên tối đa 300 quân.

Có thể thử 3D ở một nhánh riêng: dùng GLB với Three.js `GLTFLoader` để nạp mesh/skin/skeleton/animation; giới hạn vài nhân vật hero/skill showcase trước. `InstancedMesh` giảm draw calls cho vật thể dùng chung geometry/material, nhưng không tự giải quyết việc mỗi nhân vật skinned cần pose/skeleton độc lập. Một model tham khảo low-poly Knight có khoảng 5.800 triangles, GLB xấp xỉ 949 KB và 25 animation clips, đủ để làm prototype nhưng chưa chứng minh crowd 300 nhân vật chạy mượt trong OBS.

Khuyến nghị: giữ Canvas 2D cho đội quân đông; nếu cần 3D, dùng 1–3 hero/boss hoặc preview card, đo GPU frame time và CPU trước khi mở rộng. Xem thêm `docs/3d-rendering-evaluation.md`.
