<p align="center">
  <img src="docs/images/logo.png" width="120" alt="Logo Hỏi Con">
</p>

<h1 align="center">Hỏi Con</h1>

<p align="center"><b>Bố mẹ hỏi, con luôn ở đó.</b><br>
App di động giải đáp thắc mắc của bố mẹ lớn tuổi khi con cái không ở bên: bằng lời con đã dặn, bằng trợ lý, hoặc chuyển cho con trả lời. Đồng thời giữ bố mẹ an toàn trước lừa đảo và báo con ngay khi có nguy hiểm.</p>

<p align="center">
  Khởi đầu tại <a href="https://luma.com/l0ro71hq">Codex Community Hackathon – Hanoi</a> (14/11/2026, team <b>VCV</b>), nay phát triển tiếp cho cộng đồng.
  Chạy được ngay mà không cần khoá API của dịch vụ AI nào.
</p>

![Hỏi Con: máy mẹ báo Đỏ, máy con nhận cảnh báo qua app và Telegram](docs/images/banner.jpg)

## Vấn đề

Bố mẹ lớn tuổi nhận tin nhắn, cuộc gọi lừa đảo mỗi ngày, và lúc đó thường không có con bên cạnh.

- Việt Nam có khoảng **16,5 triệu người từ 60 tuổi** (2026), dự báo 20,9 triệu vào 2034.
- Cảnh báo đúng lúc có tác dụng: hệ thống SIMO của Ngân hàng Nhà nước khiến **1,9 triệu lượt khách dừng chuyển tiền**, giữ lại hơn 6.300 tỷ đồng.
- Tháng 12/2025, một cụ bà 76 tuổi ở Hà Tĩnh mang **hơn 2 tỷ đồng** ra ngân hàng chuyển cho kẻ gọi điện báo "con trai bị tai nạn". Nhân viên ngân hàng và công an phải thuyết phục nhiều lần cụ mới dừng.
- Không chỉ ở Việt Nam: người từ 60 tuổi ở Mỹ mất 7,75 tỷ USD vì lừa đảo năm 2025 (FBI IC3); ở Nhật, người từ 65 tuổi gánh 59,2% thiệt hại của "lừa đảo đặc biệt".

Lời cảnh báo bố mẹ tin nhất không phải của ngân hàng, mà là của con mình. Hỏi Con đưa người con vào đúng lúc đó.

## Hỏi Con làm gì

| | | |
|:---:|:---:|:---:|
| <img src="docs/images/parent-home.jpg" width="230"> | <img src="docs/images/processing.jpg" width="230"> | <img src="docs/images/result-red.jpg" width="230"> |
| **1. Bố mẹ hỏi** bằng cách chụp ảnh, chọn ảnh có sẵn, hoặc bấm nói. Không cần gõ chữ. | **2. Hỏi Con xem giúp** trong lúc bố mẹ không cần bấm gì. | **3. Kết quả Đỏ, Vàng, Xanh**, chỉ rõ dấu hiệu lừa đảo, việc cần làm, và đọc to. |
| <img src="docs/images/child-alert.jpg" width="230"> | <img src="docs/images/overlay-reply.jpg" width="230"> | <img src="docs/images/rx-question.jpg" width="230"> |
| **4. Đỏ là con biết ngay**: thông báo đẩy tới máy con (và Telegram nếu con đã nối). | **5. Con trả lời một chạm**; máy bố mẹ hiện to câu của con và đọc lên. | **6. Đơn thuốc**: con nhập hoặc xác nhận, máy bố mẹ nhắc uống theo giờ. |

<sub>Ảnh chụp từ bản thi.</sub>

- **Hỏi thăm mỗi sáng**: máy bố mẹ hỏi "Hôm nay mẹ thấy thế nào?" với ba nút to Khoẻ / Hơi mệt / Không khoẻ. Bấm "Không khoẻ" là con được báo ngay; tới trưa chưa trả lời thì con được nhắc gọi hỏi thăm.
- **Bản tin buổi tối cho con**: một thông báo ngắn mỗi tối, ví dụ "Hôm nay mẹ hỏi 3 câu: Hỏi Con đã trả lời 2, 1 câu còn chờ bạn. Sáng nay mẹ khoẻ. Mai 08:30 khám tim." Người con bận nắm hết trong 30 giây.
- **Thông tin gia đình con ghi một lần, Hỏi Con trả lời mãi**: hồ sơ của bố mẹ (bệnh nền, dị ứng thuốc, nhóm máu, nơi khám, địa chỉ; mã hoá vì là dữ liệu sức khoẻ), danh bạ tin cậy (bác sĩ, hàng xóm, người thân) và lịch hẹn. Bố mẹ hỏi "số bác sĩ Hùng", "mẹ dị ứng thuốc gì", "mai có lịch khám không" là có câu trả lời ngay, có nút gọi, không cần AI. Máy bố mẹ có "Thẻ thông tin" để đưa người giúp xem, và tự nhắc lịch hẹn.
- **Lời con dặn**: con soạn sẵn câu trả lời cho những điều bố mẹ hay hỏi (thuốc uống lúc nào, số bác sĩ quen, cách gọi video), có thể thu bằng giọng thật. Bố mẹ hỏi là Hỏi Con trả lời ngay bằng lời và giọng của con.
- **Câu nào con đã trả lời thì lần sau Hỏi Con tự trả lời**: khi trả lời một câu được chuyển tới, con bấm "Lưu lại" là câu đó thành lời dặn.
- **Máy bố mẹ biết đang chờ ai**: câu chuyển cho con hiện thành thang từng bước: đã báo tới máy con nào (con đang trong giờ nghỉ thì ghi mấy giờ sẽ báo), Đỏ chưa ai xem thì mấy giờ Hỏi Con nhắc lại, con nào đã xem, con nào đã trả lời. Không báo được, hoặc nhắc rồi vẫn chưa ai xem, thì bảo bố mẹ gọi con; chuyện cấp cứu luôn có nút gọi 115.
- **Hỏi lại thông tin cũ**: lời dặn, người trong danh bạ, hồ sơ, đơn thuốc quá 6 tháng chưa sửa hay xem lại thì hiện ở mục "Còn đúng không?" trong thẻ Gia đình, với nút "Vẫn đúng" và "Mở để sửa"; người con nhận một thông báo không khẩn, tối đa mỗi tháng một lần.
- **Đọc chữ trong ảnh ngay trên máy**: trước khi gửi ảnh, máy bố mẹ tự đọc chữ (Apple Vision trên iOS, ML Kit trên Android, qua `expo-text-extractor`; tối đa 4 giây, không đọc được thì vẫn gửi ảnh). Bộ luật xét chữ đó nên ảnh tin nhắn lừa đảo được nhận ra mà không cần AI: dấu hiệu lừa đảo, số, đường link trong ảnh đều được tra; dấu hiệu cấp cứu chỉ tính theo lời bố mẹ. Thêm thư viện native nên cần build lại app.
- **Số lạ xưng người quen**: tin nhắc tên người trong danh bạ gia đình (hoặc tên người con) mà kèm một số chưa lưu, hay báo "đổi số", "số mới", thì có dấu hiệu "Xưng người quen, số lạ": Vàng nếu chỉ có vậy, Đỏ nếu kèm đòi tiền hay kịch bản đổi số. Câu trả lời nói rõ tin xưng là ai, và nút gọi to là số người con đã lưu, không phải số trong tin.
- **Báo câu trả lời sai hoặc không phù hợp**: dưới mỗi câu trả lời, bố mẹ có dòng "Báo câu trả lời này" (bấm mới hiện ba nút to: nói sai, có thể gây hại, khó nghe), người con có "Báo nội dung không phù hợp". Bố mẹ báo thì người con được thông báo (không khẩn) để xem lại câu đó cùng bố mẹ. Câu do trợ lý AI viết luôn ghi "Trợ lý AI trả lời, có thể sai". Người vận hành đọc các câu bị báo bằng `make -C backend reports` (số điện thoại được che, không có ảnh). Trang chính sách trong app nói rõ điều này; bản công khai cho Google Play nằm ở `/privacy` trên máy chủ (cùng nội dung, `app/src/constants/privacy-policy.json`; sửa xong chạy `make policy`).
- **Con đề xuất, bố mẹ đồng ý giọng đọc**: người con đổi giọng làm bố mẹ nghe một giọng khác (giọng tự nhiên khác, bật giọng do máy tạo, giọng con đọc ở nhiều chỗ hơn) thì chỉ lưu thành đề xuất. Máy bố mẹ báo, hiện nút to trên màn hình chính, cho nghe thử rồi hỏi "Đồng ý" hay "Giữ giọng cũ"; người con được báo lại. Đồng ý ghi theo từng bản thu, nên thu lại giọng (hay kẻ gian chiếm tài khoản rồi thu giọng khác) là phải hỏi lại. Quay về giọng máy thì đổi ngay.
- **Phân công giữa các con**: nhà từ hai con trở lên bật "Báo lần lượt từng người" thì việc không khẩn (Vàng, câu Hỏi Con chưa chắc) báo người trực trước; người trực đang trong giờ yên tĩnh thì báo người kế tiếp. Quá 15 phút đến 2 giờ (tuỳ chọn) chưa ai xem, nhận hay trả lời thì chuyển người tiếp theo; máy không bật thông báo thì chuyển ngay. Có thể đổi người trực mỗi thứ Hai. Đỏ luôn báo mọi người cùng lúc. Nút "Tôi nhận việc này" báo các con khác đã có người lo, khỏi gọi trùng; thang chờ trên máy bố mẹ hiện ai đã nhận và ai sắp tới lượt.
- **Gợi ý viết lời dặn**: bố mẹ hỏi một chuyện từ hai lần trong tuần mà chưa có lời dặn thì tab Lời dặn hiện gợi ý, điền sẵn câu con đã trả lời lần trước; hôm nào bố mẹ lại hỏi thì bản tin buổi tối nhắc. Không gợi ý cho câu về lừa đảo, mật khẩu, cấp cứu hay câu bị đánh giá Đỏ.
- **Lời nhắn thoại**: con trả lời bằng giọng thật; máy bố mẹ phát to.
- **Chọn giọng**: giọng của máy, một trong các giọng tiếng Việt có sẵn của máy chủ giọng (VieNeu có giọng ba miền), hoặc giọng của con. Con tự thu khoảng 30 giây, đồng ý, nghe thử, rồi mới bật; lời của người con nào được đọc bằng giọng người đó; luôn ghi rõ "giọng do máy tạo"; không bao giờ đọc cảnh báo hay chuyện tiền bạc.
- **Con chỉnh máy bố mẹ từ xa**: giọng đọc, tốc độ đọc, cỡ chữ, có chuyển câu chưa trả lời được cho con không. Mỗi người con đặt được giờ yên tĩnh; cấp cứu vẫn báo ngay.
- **Xưng hô riêng từng người**: nhà có cả bố và mẹ (hay ông và bà) thì con chọn cách gọi cho từng người. Máy của ai, cảnh báo về ai cũng gọi đúng người đó; chuyện chung cả nhà thì gọi "bố mẹ". Hỏi "tôi dị ứng thuốc gì" thì chỉ trả lời theo hồ sơ của chính người hỏi, không lấy hồ sơ của người kia.
- **Tải dữ liệu gia đình**: người con tải một tệp HTML có đủ thông tin mọi người, câu hỏi và trả lời, thuốc, huyết áp, hỏi thăm, lịch hẹn, lời dặn, để giữ lại hoặc in ra đưa bác sĩ. Không kèm ảnh, bản ghi âm; không có khoá đăng nhập hay mã máy.
- **Ghép máy bằng mã 6 số**: người con tạo gia đình trên máy mình, rồi nhập mã vào máy bố mẹ. Bố mẹ không phải đăng ký hay nhớ mật khẩu.
- **Xưng hô theo từng nhà**: bố, mẹ, ông, bà; con hoặc cháu. Mọi câu chữ và giọng đọc theo đúng cách gọi đó.
- **Biết chắc con đã nhận**: máy bố mẹ chỉ nói "đã báo con" khi thông báo thật sự tới máy con, hiện "Con đã xem lúc …" khi con mở; báo không được thì khuyên gọi điện. Con chưa mở sau 10 phút thì nhắc lại.
- **Kho lừa đảo**: lịch sử tin lừa đảo của gia đình; các chiêu hay gặp; tra một số điện thoại, đường link, số tài khoản xem đã bị bao nhiêu gia đình báo. Con có thể gửi tin lừa đảo lên kho chung để nhà khác được cảnh báo.
- **Tủ thuốc**: đơn thuốc đọc từ ảnh (chờ xác nhận) hoặc con nhập tay; thuốc đã xác nhận được nhắc theo giờ trên máy bố mẹ. Nhà có cả bố và mẹ thì mỗi đơn ghi rõ của ai: chỉ máy người đó nhắc, và nút "Đã uống" tính riêng từng người. Đơn cũ chưa rõ của ai thì con được nhắc chọn.
- **Xác nhận uống thuốc**: lời nhắc có nút "Đã uống" (bấm ngay trên thông báo hoặc trong "Thuốc hôm nay"). Quá giờ uống 2 tiếng chưa bấm, hai lần liền, thì báo con; bản tin buổi tối có số lần đã bấm. Chỉ bắt đầu tính từ lần đầu bố mẹ bấm, để máy còn bản app cũ không làm con bị báo nhầm.
- **Sổ huyết áp**: bố mẹ bấm số vừa đo bằng phím to, máy đọc lại và nói số đó cao, thấp hay bình thường; con xem biểu đồ 30 ngày và gửi cả sổ cho bác sĩ. Số rất cao (trên 180/120) thì hỏi ngay có đau ngực, khó thở, tê yếu... không: có thì hiện nút gọi 115 và báo khẩn các con, không thì bảo nghỉ rồi đo lại. Mức được tính ngay trên máy nên mất mạng vẫn nhắc; số đo và lời báo dấu hiệu nguy hiểm nằm trong hàng chờ trên máy, có mạng là tự gửi với đúng giờ đo (tin tới muộn thì nói rõ). Mốc lấy từ AHA và NHS (ghi ở `backend/src/services/blood_pressure.py`); app chỉ ghi và nhắc, không chẩn đoán, không nói gì về đổi thuốc. Số được mã hoá khi lưu, không nằm trong thông báo.
- **Chiêu lừa tuần này**: mỗi thứ Hai một kiểu lừa, kèm tin nhắn để bố mẹ tập nhận ra. Bài nào cũng có cả tin bình thường để không thành nghi ngờ mọi thứ; không chấm điểm. Con thấy cùng bài đó trong thẻ Lừa đảo. Nội dung ở `backend/src/knowledge/lessons.py`, có test chạy bộ luật trên từng tin.
- **Ngày âm lịch**: màn hình chính của bố mẹ hiện thứ, ngày dương và ngày âm; hỏi "hôm nay mùng mấy" là có câu trả lời ngay, không cần mạng AI.
- **Cấp cứu**: câu có dấu hiệu đột quỵ, đau ngực, ngã không dậy được luôn là Đỏ, khuyên gọi 115 và báo con.

### Thiết kế cho người lớn tuổi

- Mỗi màn hình chỉ có một việc chính, nút to, chữ to, chống bấm đúp, rung khi bấm.
- Mọi kết quả đều được đọc to; nút "Nghe lại" ở mọi nơi.
- Còn nội dung bên dưới thì hiện thanh "Còn nữa, bấm để đọc tiếp", vì nhiều người không biết kéo màn hình.
- Không có thao tác ẩn (giữ lâu, vuốt) mà bố mẹ phải tự khám phá.

## Không cần dịch vụ AI trả phí

Mỗi câu hỏi đi theo thứ tự: **lớp an toàn** (lừa đảo rõ, số đã bị báo, cấp cứu) → **thông tin gia đình** (danh bạ, hồ sơ, lịch hẹn) → **lời con dặn** → **trợ lý** → **chuyển cho con**. Mặc định (`ANALYZER=rules`) mọi bước chạy trong server, không gửi ảnh hay tin nhắn của gia đình cho dịch vụ AI nào:

- **Bảy dấu hiệu lừa đảo (thêm "xưng người quen, số lạ" so với danh bạ gia đình) và 13 kịch bản** đang phổ biến ở Việt Nam (giả công an, người thân cấp cứu, người nhà "vừa đổi số", điện lực, ngân hàng xin OTP, VNeID qua link, bảo hiểm xã hội, trúng thưởng…), lấy từ cảnh báo của Bộ Công an và Hiệp hội An ninh mạng Quốc gia. Nhận được cả khi gõ không dấu.
- **Kho cộng đồng**: số điện thoại, đường link, số tài khoản đã bị gia đình khác báo thì tin chứa chúng tự động là Đỏ.
- **Không bao giờ nói "an toàn" cho thứ không hiểu**: ảnh bộ luật không nhận ra và câu hỏi chưa trả lời được thì chuyển cho người con xem và trả lời.

Muốn dùng AI thì đặt `ANALYZER=llm`: chạy model mở ngay trên máy mình qua Ollama (`LLM_BASE_URL`), hoặc dùng OpenAI, Claude, Gemini. Model lỗi thì tự quay về bộ luật. Kết quả của model luôn đi qua **luật an toàn viết bằng code**: không được hạ mức rủi ro thấp hơn mức dấu hiệu cho thấy, cấp cứu luôn là Đỏ, lừa đảo không bao giờ là Xanh, câu trả lời không được chứa đường link hay số điện thoại lạ.

Khi nào người con nhận thông báo (ghi rõ trong `backend/src/services/analysis/guardrails.py`):

- **Đỏ**: luôn báo.
- **Vàng lừa đảo**: báo, vì bố mẹ đã được khuyên hỏi con trước.
- **Có từ cấp cứu** (đau ngực, khó thở…) mà model không xếp cấp cứu: vẫn báo và thêm việc "Gọi 115 nếu thấy nặng". Không ép Đỏ, vì câu hỏi về tác dụng phụ của thuốc cũng có thể chứa những từ đó.
- **Model chưa chắc** (tự chấm dưới 0,6) mà câu có dấu hiệu lừa đảo: báo và thêm việc "Chưa chuyển tiền vội".
- **Vàng khác** (giấy tờ có tiền phải nộp, đơn thuốc chưa rõ, sức khoẻ nhẹ): không đẩy thông báo, để người con không quen bỏ qua cảnh báo; các câu này vẫn nằm trong mục cần xem của app người con.

## Bên trong

```mermaid
flowchart LR
    P["Máy bố mẹ"] -- "ảnh / giọng nói / chữ" --> A["API FastAPI"]
    A --> L["Lời con dặn"]
    A --> N["Phân tích<br/>bộ luật (mặc định)<br/>hoặc LLM + luật an toàn"]
    N <--> K["Kho lừa đảo cộng đồng"]
    A --> D[("Postgres<br/>ảnh mã hoá")]
    A -- "Đỏ / cần xem" --> O["Hàng đợi cảnh báo"]
    O --> W["Tiến trình gửi"]
    W -- "push" --> C["Máy con"]
    W -. "tuỳ chọn" .-> T["Telegram"]
    C -- "trả lời một chạm" --> A
    W -- "push câu trả lời" --> P
```

- **Hàng đợi cảnh báo bền** (`alert_deliveries`): cảnh báo được ghi cùng lúc với câu hỏi, server khởi động lại vẫn gửi tiếp; lỗi tạm thời thì thử lại giãn dần; máy đã gỡ app thì thôi gửi.
- **Thông báo đẩy qua Expo**: cảnh báo Đỏ dùng mức `time-sensitive`, hiện cả khi máy bật chế độ Tập trung.
- **Chống trùng**: bấm "Thử lại" sau khi mạng chập chờn không tạo cảnh báo thứ hai.
- **Telegram tuỳ chọn**: mỗi người con tự nối tài khoản bằng mã một lần, nhận cảnh báo kèm nút trả lời nhanh.
- **Giọng đọc** (đều tuỳ chọn, mặc định tắt): giọng tự nhiên chung và giọng nhân bản của con, khuyên dùng [VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS) tự host (mã nguồn mở, miễn phí, giọng không rời máy chủ của mình); ElevenLabs và Gemini cũng nối được. Máy bố mẹ ưu tiên: giọng thật con đã thu, rồi giọng con do máy tạo, rồi giọng tự nhiên, rồi giọng của máy.

### Bảo mật và quyền riêng tư

- Mỗi máy có mã đăng nhập ngẫu nhiên 256 bit; server chỉ lưu bản băm. Mã ghép 6 số dùng một lần, hết hạn sau 15 phút, lưu dạng HMAC.
- Gia đình và vai lấy từ mã đăng nhập, không bao giờ từ dữ liệu client gửi. Chỉ người con trả lời được, nên không ai giả được "lời con" để máy bố mẹ đọc to. Dữ liệu nhà khác trả 404.
- Ảnh lưu trên đĩa được mã hoá AES-256-GCM và tự xoá sau 30 ngày. Kho cộng đồng chỉ nhận chữ (không ảnh) và chỉ giữ mã băm của gia đình.
- Người con xoá được toàn bộ gia đình và dữ liệu ngay trong app, kể cả giọng nhân bản ở nhà cung cấp. Có máy mới vào gia đình thì người con được báo.
- Hồ sơ của bố mẹ (dữ liệu sức khoẻ) được mã hoá AES-GCM trước khi ghi vào cơ sở dữ liệu. Thông tin gia đình chỉ được dùng để trả lời câu không có dấu hiệu lừa đảo nào, để Hỏi Con không vô tình xác nhận cho kẻ gian mạo danh người quen ("bác sĩ Hùng bảo chuyển tiền").
- Máy chủ giọng dùng chung danh sách giọng cho mọi gia đình, nên giọng nhân bản bị lọc khỏi danh sách giọng có sẵn và không thể chọn làm giọng chung: không gia đình nào dùng được giọng con nhà khác.
- Giọng nhân bản: chỉ chính người con tự thu và đồng ý (server lưu câu đồng ý và thời điểm). Server chỉ cho giọng con đọc nội dung lấy từ cơ sở dữ liệu (lời con viết), không đọc câu tuỳ ý client gửi, không đọc cảnh báo Đỏ, lừa đảo, cấp cứu, và **không đọc câu nào nói chuyện tiền, mã OTP, đường link, cài app** kể cả lời chính con viết: tài khoản con có bị chiếm thì kẻ gian cũng không mượn được giọng con để xin tiền. Máy bố mẹ luôn ghi "giọng do máy tạo". Nhà cung cấp tự giữ giọng (ElevenLabs) thì xoá bản thu gốc ngay; VieNeu thì giữ bản thu đã mã hoá để đăng ký lại khi máy chủ khởi động lại.
- Giới hạn lượt theo máy, theo gia đình và theo IP (chỉ đếm lần nhập mã sai, để cả câu lạc bộ dùng chung wifi vẫn ghép máy được).
- Mọi phản hồi có mã request và header bảo mật; lỗi chỉ trả chi tiết khi `APP_ENV=development`; production không công khai tài liệu API.

### Đã kiểm thử

| Bộ thử | Kết quả |
|---|---|
| Test tự động backend | 299 test, chạy trên cả SQLite và Postgres thật; không gọi dịch vụ ngoài nào |
| 44 câu hỏi mẫu của bản thi, qua bộ luật (không AI); chạy tự động trong test (`tests/fixtures/sample_questions.csv`) | 37/44 đúng mức; **0 câu bị hạ thấp rủi ro, 0 câu báo Đỏ nhầm**; 7 câu Vàng thừa (câu hỏi đời thường được chuyển cho con trả lời) |
| Bản thi với Claude Sonnet và Haiku | 44/44 câu và 14/14 ảnh mẫu đúng mức |
| Docker Compose (Postgres + API) | Migration, tạo gia đình, ghép máy, hỏi, cảnh báo chạy đầu cuối |

## Người dùng đầu tiên và mở rộng

Người cài app là người con, người dùng là bố mẹ, nên đi hai kênh:

1. **Cộng đồng chống lừa đảo trên Facebook** để tìm người con: nhóm 7onez Community 218.000 thành viên, trang Chongluadao.vn 145.000 người theo dõi.
2. **Hội Người cao tuổi** để gặp bố mẹ: tập hợp 94% người cao tuổi, có tổ chức ở 3.221 xã phường, khoảng 9.000 câu lạc bộ liên thế hệ đang chạy lớp kỹ năng số và phòng lừa đảo. Bắt đầu từ 1–2 câu lạc bộ ở Hà Nội.

Mở rộng: Việt Nam, rồi Đông Nam Á, rồi các nước già hoá như Nhật, Hàn; chỉ cần đổi ngôn ngữ và bộ kịch bản lừa đảo địa phương. Mô hình doanh thu: gói gia đình do người con trả, hoặc ngân hàng, ví điện tử trả để giảm lừa đảo cho khách lớn tuổi.

## Thành viên

| GitHub | Vai trò |
|---|---|
| [Tai-TZ](https://github.com/Tai-TZ) | Trưởng nhóm |
| [kudo2022](https://github.com/kudo2022) | Thành viên |
| [Tiennd11](https://github.com/Tiennd11) | Thành viên |
| [winthebest](https://github.com/winthebest) | Thành viên |

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Mobile | Expo SDK 58, React Native, TypeScript, Expo Router |
| Tính năng thiết bị | Camera và thư viện ảnh, nhận dạng giọng nói, đọc to, thông báo đẩy và nhắc giờ (expo-notifications), SecureStore, rung |
| Đồ họa | React Native Skia (nhân vật người con), Reanimated, font Be Vietnam Pro, phong cách in riso hai màu |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy 2 (async), Alembic |
| Lưu trữ | Postgres khi chạy thật, SQLite khi dev; ảnh mã hoá AES-GCM trên đĩa |
| Phân tích | Bộ luật trong code (mặc định); tuỳ chọn LLM qua LangChain: Ollama hoặc API tương thích OpenAI, Claude, Gemini |
| Thông báo | Expo Push; Telegram Bot (tuỳ chọn) |
| Triển khai | Docker, Docker Compose, Render Blueprint (`render.yaml`), GitHub Actions |
| Chất lượng | pytest (SQLite và Postgres), Ruff, TypeScript strict, ESLint |

## Bắt đầu nhanh

### Yêu cầu

- macOS có **Xcode** (kèm iOS platform), **CocoaPods**, **Watchman** để build app iOS
- **Node.js** 20 trở lên
- **Python 3.12** và [**uv**](https://docs.astral.sh/uv/)
- **Docker** (tuỳ chọn): chạy backend kèm Postgres, chạy test trên Postgres

Không cần khoá API nào.

### Cài đặt

```bash
git clone https://github.com/Tai-TZ/codex-hackathon-hanoi.git
cd codex-hackathon-hanoi
make install
```

`make install` tạo môi trường Python trong `backend/.venv`, cài thư viện, tạo `backend/.env` từ file mẫu và cài thư viện cho app.

### Chạy

Mở hai terminal ở thư mục gốc:

```bash
make backend     # áp dụng migration rồi chạy API ở http://localhost:8000 (tài liệu ở /docs)
```

```bash
make ios-sim     # lần đầu build app native lên simulator (vài phút); các lần sau chỉ cần make app
```

Thử luồng hai vai trên hai simulator (hoặc một simulator và một iPhone):

1. Máy thứ nhất chọn **Tôi là con** và tạo gia đình. Màn hình Cảnh báo có thẻ ghép máy của bố mẹ (hoặc vào **Gia đình**, chọn bố mẹ, **Tạo mã ghép máy**) để lấy mã 6 số.
2. Máy thứ hai chọn **Tôi là bố mẹ** và nhập mã. Người con thứ hai cũng vào bằng mã: **Đã có mã từ người nhà? Nhập mã**.

Ảnh mẫu có thể thả vào simulator bằng `xcrun simctl addmedia booted <ảnh>`.

## Lệnh

Chạy ở thư mục gốc. Xem đầy đủ bằng `make help`.

| Lệnh | Việc |
|---|---|
| `make install` | Cài thư viện cho backend và app |
| `make backend` | Áp dụng migration rồi chạy API (SQLite), tự nạp lại khi sửa code |
| `make backend-docker` | Chạy API kèm Postgres bằng Docker, giống môi trường thật |
| `make app` | Chạy Metro |
| `make check` | Lint, kiểm tra định dạng và test backend; typecheck, lint và test app |
| `make test` | Chỉ chạy test backend |
| `make test-postgres` | Chạy test backend trên Postgres thật (cần Docker) |
| `make ios-sim` | Build và mở app trên simulator |
| `make ios-device` | Build bản Release lên iPhone đang cắm vào Mac |
| `make health` | Kiểm tra backend local |

Riêng backend (`make -C backend …`): `migrate`, `migration m="mô tả"` (tạo migration sau khi sửa model), `worker` (tiến trình gửi cảnh báo riêng), `stats days=28` (số liệu đợt dùng thử: số câu hỏi, tỉ lệ Hỏi Con tự trả lời, thời gian con trả lời, tỉ lệ bố mẹ thấy có ích; chỉ số tổng hợp, không có nội dung), `reports days=30` (các câu trả lời bị báo sai hoặc không phù hợp, có nội dung để sửa, số điện thoại được che).

## Biến môi trường

### `backend/.env`

Mặc định chạy được ngay. Xem chú thích đầy đủ trong `backend/.env.example`.

| Biến | Mặc định | Mô tả |
|---|---|---|
| `APP_ENV` | `development` | `production` thì bắt buộc có `SECRET_KEY`, log dạng JSON, ẩn tài liệu API và chi tiết lỗi |
| `SECRET_KEY` | khoá dev | Production: chuỗi ngẫu nhiên ≥ 32 ký tự (`openssl rand -hex 32`). Dùng để băm mã ghép và mã hoá ảnh |
| `DATABASE_URL` | SQLite trong `backend/data` | Postgres: `postgresql+asyncpg://…`; dán thẳng địa chỉ `postgres://` của Render, Supabase cũng được |
| `STORAGE_DIR`, `IMAGE_RETENTION_DAYS` | `data/files`, `30` | Nơi lưu ảnh đã mã hoá; số ngày giữ ảnh |
| `ANALYZER` | `rules` | `rules`: không gọi AI. `llm`: dùng `LLM_MODEL` |
| `LLM_MODEL`, `LLM_FALLBACK_MODELS`, `LLM_LIGHT_MODEL` | trống | Model chính, dự phòng, việc nhẹ. Tên `claude…` dùng Anthropic, `gemini…` dùng Google, còn lại OpenAI hoặc `LLM_BASE_URL` |
| `LLM_BASE_URL` | trống | API tương thích OpenAI, ví dụ Ollama `http://localhost:11434/v1` |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY` | trống | Chỉ cần khi dùng nhà cung cấp tương ứng |
| `VOICE_PROVIDER` | trống | Giọng tự nhiên chung: `vieneu`, `elevenlabs` hoặc `gemini`. Trống thì app đọc bằng giọng của máy |
| `VOICE_CLONE_PROVIDER` | trống | Nhân bản giọng người con: `vieneu` hoặc `elevenlabs` |
| `VIENEU_URL`, `VIENEU_API_KEY`, `VIENEU_DEFAULT_VOICE` | trống | Cho `vieneu`: địa chỉ máy chủ VieNeu, khoá (đặt giống `VIENEU_API_KEY` bên VieNeu), tên giọng có sẵn cho giọng chung |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_MODEL`, `ELEVENLABS_DEFAULT_VOICE_ID` | trống, `eleven_flash_v2_5`, trống | Cho `elevenlabs`. Model phải có tiếng Việt |
| `TTS_MODEL`, `TTS_VOICE`, `TTS_FALLBACK_MODELS` | trống | Cho `gemini` |
| `PUSH_ENABLED`, `EXPO_ACCESS_TOKEN` | `true`, trống | Thông báo đẩy qua Expo |
| `RUN_WORKER`, `ESCALATE_AFTER_MINUTES` | `true`, `10` | Chạy vòng gửi cảnh báo trong tiến trình web; nhắc lại cảnh báo Đỏ chưa ai mở |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | trống | Bot Telegram (tuỳ chọn); cần cả hai |
| `PRIVACY_CONTACT_EMAIL` | trống | Email liên hệ trên trang `/privacy`; Google Play cần có trước khi lên store |
| `CORS_ORIGINS`, `LOG_LEVEL` | trống, `INFO` | App di động không cần CORS |

### `app/.env`

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Với bản Release | URL https của backend đã deploy. Bỏ trống khi dev |

Không commit file `.env`. Chỉ commit `.env.example`.

## API

Mọi đường dẫn bắt đầu bằng `/api/v1` (trừ `/health` và trang chính sách công khai `/privacy`). Trừ tạo gia đình, ghép máy và health, mọi endpoint cần `Authorization: Bearer <mã của máy>`. Tài liệu đầy đủ ở `/docs` khi chạy dev.

| Nhóm | Endpoint |
|---|---|
| Gia đình | `POST /families` (người con tạo), `POST /pair` (máy mới nhập mã), `GET /me`, `PATCH`/`DELETE /family`, `GET /family/export` (người con tải dữ liệu, trang HTML), `PATCH /family/settings`, `POST /family/voice-proposal/approve`, `/decline`, `/preview`, `DELETE /family/voice-proposal`, `POST /members`, `PATCH`/`DELETE /members/{id}`, `PATCH /members/me/settings`, `POST /pairing-codes`, `PUT /devices/me/push-token`, `DELETE /devices/me` |
| Thông tin gia đình | `GET`/`PUT /members/{id}/profile` (mã hoá), `GET`/`POST /contacts`, `PUT`/`DELETE /contacts/{id}`, `GET`/`POST /appointments`, `PUT`/`DELETE /appointments/{id}`, `GET /info/stale`, `POST /info/reviews` (vẫn đúng) |
| Lời con dặn | `GET`/`POST /notes`, `PUT`/`DELETE /notes/{id}`, `GET /notes/{id}/audio`, `GET /notes/hints`, `POST /notes/hints/close` |
| Hỏi | `POST /ask` (chữ và/hoặc ảnh base64, kèm `client_request_id` chống trùng) |
| Câu đã hỏi | `GET /events` (phân trang), `GET /events/{id}`, `GET /events/{id}/image`, `POST /events/{id}/seen`, `/feedback`, `/report`, `/content-report`, `POST`/`DELETE /events/{id}/claim` |
| Con trả lời | `POST /replies` (chữ và/hoặc lời nhắn thoại, `save_as_note`), `GET /replies?after=`, `GET /replies/{id}/audio` |
| Chăm từ xa | `POST`/`GET /checkins` (hỏi thăm mỗi sáng), `GET /digest` (bản tin), `POST /events/{id}/helpful` (câu trả lời có giúp không) |
| Tủ thuốc | `GET`/`POST /prescriptions`, `PUT`/`DELETE /prescriptions/{id}`, `POST /prescriptions/{id}/confirm`, `GET /medications`, `POST /doses` (đã uống), `GET /doses/today`, `GET /doses` |
| Sổ huyết áp | `GET`/`POST /blood-pressure`, `POST /blood-pressure/{id}/symptoms` (bố mẹ báo có dấu hiệu nguy hiểm), `DELETE /blood-pressure/{id}` |
| Kho lừa đảo | `GET /scams/patterns`, `GET /scams/lesson` (chiêu lừa tuần này), `GET /scams/check?value=` |
| Giọng | `GET /voices` (giọng có sẵn và giọng của từng người con), `POST /tts` (câu tuỳ ý: giọng chung; `source` + `voice: child`: giọng con theo luật; `natural_voice`: nghe thử), `GET /tts/{id}`, `GET`/`POST`/`DELETE /voice/profile`, `GET /voice/script`, `POST /voice/preview` |
| Khác | `POST /telegram/link`, `GET /health`, `GET /health/ready`, `GET /privacy` (HTML, công khai) |

## Cấu trúc thư mục

```
.
├── app/                        App Expo / React Native (xem app/AGENTS.md)
│   └── src/
│       ├── app/                Màn hình (mỗi file một route): chào, tạo gia đình, nhập mã,
│       │                       parent/ (hỏi, lời con dặn, thuốc hôm nay),
│       │                       child/ (Cảnh báo, Lời dặn, Tủ thuốc, Lừa đảo, Gia đình; Cài đặt, thu giọng)
│       ├── components/         Giao diện dùng chung, parent/, child/, onboarding/
│       ├── hooks/              Xưng hô, hỏi định kỳ, thông báo, câu con trả lời
│       ├── constants/          Màu, khoảng cách, font (theme.ts), biểu tượng, nhãn
│       ├── lib/                api/ (gọi backend), session (SecureStore), giọng đọc, thông báo, nhắc thuốc, ảnh
│       └── types/api.ts        Kiểu dữ liệu của API
├── backend/
│   ├── src/
│   │   ├── core/               Cấu hình, bảo mật, log, middleware, giới hạn lượt
│   │   ├── db/                 Model SQLAlchemy, phiên
│   │   ├── knowledge/          Kiến thức lừa đảo, prompt
│   │   ├── services/           Nghiệp vụ; analysis/ (luật, LLM, luật an toàn), voice/ (VieNeu, ElevenLabs,
│   │   │                       Gemini, giọng nhân bản), notes.py (lời con dặn), settings.py (cài đặt)
│   │   ├── schemas/            Dữ liệu vào/ra API
│   │   ├── api/                Endpoint, xác thực, phân quyền
│   │   ├── container.py        Tạo dịch vụ dùng chung
│   │   ├── main.py             Ứng dụng FastAPI
│   │   └── worker.py           Tiến trình gửi cảnh báo riêng
│   ├── migrations/             Migration Alembic
│   ├── tests/                  api/, services/, migration
│   ├── Dockerfile, docker-compose.yml
│   └── requirements.txt, requirements-dev.txt
├── .github/workflows/ci.yml    CI: test backend (SQLite + Postgres), build Docker, kiểm tra app
├── docs/images/                Ảnh cho README
├── render.yaml                 Blueprint triển khai lên Render
├── AGENTS.md                   Hướng dẫn cho coding agent
└── Makefile                    Lệnh chung
```

## Build lên iPhone thật

Với Apple ID miễn phí (không cần tài khoản Apple Developer trả phí):

1. Cắm iPhone vào Mac, chọn **Trust This Computer**.
2. Trên iPhone bật **Developer Mode** (Settings → Privacy & Security), khởi động lại máy.
3. Trong Xcode → Settings → Accounts, đăng nhập Apple ID.
4. Deploy backend lên một URL https và điền `EXPO_PUBLIC_API_URL` vào `app/.env`.
5. Chạy `make ios-device`.
6. Lần đầu mở app: Settings → General → VPN & Device Management → tin cậy tài khoản developer.

Giới hạn của Apple ID miễn phí: app hết hạn sau 7 ngày, tối đa 3 app tự cài trên mỗi máy, và **không có thông báo đẩy**. Khi đó máy con chỉ thấy cảnh báo lúc mở app, và máy bố mẹ sẽ khuyên gọi điện. Thông báo đẩy cần Apple Developer Program và cấu hình EAS (`extra.eas.projectId`). Nhắc uống thuốc là thông báo trên máy nên vẫn chạy.

## Giọng của con với VieNeu (tự host)

[VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS) v3 Turbo đọc tiếng Việt, nhân bản giọng từ 3–8 giây mẫu, chạy được trên CPU (nhanh hơn nhiều với GPU), mã và trọng số theo giấy phép Apache-2.0.

1. Chạy máy chủ của VieNeu theo hướng dẫn của họ, ví dụ `docker compose -f docker/docker-compose.yml --profile api-cpu up` (hoặc `api-gpu`). Đặt `VIENEU_API_KEY` (không có khoá thì ai cũng gọi được), giữ `VIENEU_WATERMARK=1` (mặc định). Máy chủ VieNeu mặc định dùng cổng 8000, trùng với backend Hỏi Con khi chạy trên cùng máy, nên đổi sang cổng khác (ví dụ 8001).
2. Trong `backend/.env`: `VOICE_PROVIDER=vieneu`, `VOICE_CLONE_PROVIDER=vieneu`, `VIENEU_URL=http://localhost:8001`, `VIENEU_API_KEY=` (giống bên VieNeu).
3. Người con vào **Gia đình → Cài đặt → Giọng của tôi**, đọc câu đồng ý và đoạn văn, gửi. Rồi chọn **Giọng của con** cho máy bố mẹ.

Lưu ý: VieNeu giữ giọng đã đăng ký trong bộ nhớ, khởi động lại là mất, và không có API xoá; Hỏi Con tự đăng ký lại từ bản thu đã mã hoá, và khi xoá giọng thì xoá bản thu phía mình. Trong một bài đo độc lập, độ giống giọng của VieNeu thấp hơn vài model khác (vốn không cho dùng thương mại), nên nghe thử với gia đình trước. Khi tải model, ghi lại phiên bản và giấy phép đi kèm.

## Deploy backend

- **Render**: New → Blueprint → chọn repo này. `render.yaml` tạo API (Docker) và Postgres, tự sinh `SECRET_KEY`. Gói free chỉ để thử: API ngủ khi không có request, Postgres free hết hạn sau 30 ngày, ổ đĩa (ảnh) bị xoá mỗi lần deploy. Chạy với người dùng thật thì đổi sang gói trả phí và thêm ổ đĩa bền (chú thích trong file).
- **Máy chủ bất kỳ có Docker**: `cd backend && docker compose up -d --build` (sửa `SECRET_KEY` trong `docker-compose.yml` trước).
- Image tự áp dụng migration khi khởi động. Chạy nhiều bản API thì đặt `RUN_WORKER=false` và chạy riêng một tiến trình `python -m src.worker`.

## Giới hạn hiện tại

- Bộ luật chỉ xét chữ mà máy bố mẹ đọc được trong ảnh, không hiểu hình; chữ mờ, viết tay hay ảnh không có chữ thì chuyển cho người con xem. Muốn hiểu cả ảnh thì bật `ANALYZER=llm` với một model đọc được ảnh.
- Không bật LLM thì Hỏi Con chỉ tự trả lời câu hỏi giờ giấc và những gì đã có trong lời con dặn; câu khác được chuyển cho người con. Lời dặn càng nhiều thì càng ít phải làm phiền con.
- Nhân bản giọng cần một nhà cung cấp: VieNeu tự host (khuyên dùng) hoặc ElevenLabs (trả phí, gửi bản thu sang Mỹ). Repo không kèm sẵn máy chủ VieNeu; xem mục [Giọng của con với VieNeu](#giọng-của-con-với-vieneu-tự-host).
- Pháp lý cần làm trước khi mở công khai: giọng nói là dữ liệu sinh trắc học (nhạy cảm) theo Luật Bảo vệ dữ liệu cá nhân 2025; Luật Trí tuệ nhân tạo và Nghị định 142/2026 yêu cầu âm thanh giả giọng người thật có nhãn (app đã có) và watermark máy đọc được (VieNeu có sẵn), và có thể phải đăng ký hệ thống với Bộ Khoa học và Công nghệ. Cần luật sư xác nhận.
- Thông báo đẩy trên iOS cần tài khoản Apple Developer trả phí; mới thử kỹ trên iPhone, Android chưa thử trên máy thật.
- Giới hạn lượt giữ trong bộ nhớ của từng tiến trình: chạy nhiều bản API thì mỗi bản đếm riêng.
- Kho lừa đảo cộng đồng chưa có bước kiểm duyệt; con số là số gia đình đã báo, chưa phải kết luận chính thức.
- Ảnh lưu trên đĩa của server; chưa hỗ trợ kho đối tượng (S3).
- Chưa có tư vấn pháp lý về Luật Bảo vệ dữ liệu cá nhân 2025; cần làm trước khi mở công khai.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| App báo không kết nối được máy chủ | Kiểm tra `make backend` đang chạy; điện thoại và Mac cùng wifi; với bản Release, kiểm tra `EXPO_PUBLIC_API_URL` |
| App quay về màn hình chào | Mã đăng nhập của máy hết hiệu lực (gia đình bị xoá, máy bị gỡ, hoặc đã xoá dữ liệu backend dev). Ghép lại máy |
| Nhập mã ghép báo sai | Mã chỉ dùng một lần và hết hạn sau 15 phút; tạo mã mới. Sai nhiều lần thì chờ 10 phút |
| Máy con không nhận thông báo | Bản ký bằng Apple ID miễn phí không có push; kiểm tra quyền thông báo và `extra.eas.projectId` |
| Server báo cần `SECRET_KEY` | `APP_ENV=production` bắt buộc khoá riêng ≥ 32 ký tự |
| Telegram báo `409 Conflict` | Có hai tiến trình cùng nhận tin của một bot; chỉ để một nơi chạy (web với `RUN_WORKER=true` hoặc worker) |
| Lỗi migration sau khi kéo code mới | `make -C backend migrate` |
| `pod install` báo lỗi encoding | Chạy `export LANG=en_US.UTF-8` rồi thử lại |
| Build Debug báo `Undefined symbols … Sealable::Sealable()` | Lõi React Native dựng sẵn đang là bản Release (thường sau một lần build Release bị ngắt). Chạy `cd app/ios && rm -rf Pods/React-Core-prebuilt && pod install` rồi build lại |
| Simulator hỏi "Open in 'Hỏi Con'?" khi chạy | Máy đang cài hai bản app khác mã ứng dụng (ví dụ bản thi cũ). Xoá bản cũ khỏi simulator, hoặc đồng bộ mã ứng dụng giữa `app.json` và `app/ios` |
| App trên iPhone không mở được nữa | Hết hạn 7 ngày của Apple ID miễn phí; chạy lại `make ios-device` |
