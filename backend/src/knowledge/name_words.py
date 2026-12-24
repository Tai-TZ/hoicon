"""Tên người trùng với chữ thường: "Tài" trong "tài khoản", "Minh" trong "xác minh", "Ngân" trong "ngân hàng".

Tin lừa đảo nào cũng có mấy chữ này, nên phải bỏ các cụm quen trước khi tìm tên người trong tin
(src/services/analysis/names.py). Thêm tên mới: thêm một dòng, chỉ cần các cụm hay gặp trong tin nhắn, cuộc gọi.
"""

# Tên -> các cụm có chữ đó mà không phải là tên người. Tên chỉ để dễ đọc, dễ thêm.
COMMON_PHRASES: dict[str, str] = {
    "An": "công an, an ninh, an toàn, an tâm, an sinh, bình an, nghệ an, long an, hội an",
    "Bình": "bình thường, bình tĩnh, bình luận, bình chọn, trung bình, thái bình, ninh bình, quảng bình, hòa bình, "
    "hoà bình, bình dương, bình định, bình phước, bình thuận",
    "Bảo": "bảo hiểm, bảo mật, bảo vệ, bảo hành, bảo trì, bảo lãnh, bảo trợ, bảo quản, đảm bảo",
    "Chính": "tài chính, hành chính, chính sách, chính phủ, chính thức, chính xác, chính quyền, bưu chính, chính chủ",
    "Công": "công ty, công việc, công chức, công chứng, công nghệ, công dân, công cộng, công khai, công trình, "
    "công nhân, công tác, công văn, công bố, dịch vụ công, thành công, công đoàn, công thương, tiền công, công cụ",
    "Cường": "tăng cường",
    "Duy": "duy trì, duy nhất",
    "Đại": "đại lý, đại diện, đại úy, đại uý, đại tá, đại học, đại sứ",
    "Đông": "hà đông, cổ đông, đông nam",
    "Đức": "đạo đức, thủ đức, nước đức",
    "Hà": "hà nội, hà nam, hà giang, hà tĩnh, hà lan",
    "Hải": "hải quan, hải phòng, hải dương, hải sản, hàng hải",
    "Hạnh": "hạnh phúc, hạnh kiểm",
    "Hằng": "hằng tháng, hằng ngày, hằng năm, hằng tuần",
    "Hoa": "hoa hồng, hoa quả",
    "Hòa": "điều hòa, điều hoà, cộng hòa, cộng hoà, biên hòa, biên hoà, khánh hòa, khánh hoà",
    "Hồng": "hồng kông",
    "Hương": "quê hương",
    "Huy": "huy động, huy chương, chỉ huy",
    "Khoa": "khoa học, chuyên khoa, khoa cấp cứu, khoa khám",
    "Khôi": "khôi phục",
    "Lan": "thái lan, đài loan",
    "Liên": "liên hệ, liên quan, liên lạc, liên kết, liên tục, liên minh, liên đoàn, liên ngành",
    "Long": "hạ long, vĩnh long",
    "Lợi": "quyền lợi, lợi nhuận, lợi ích, lợi dụng, phúc lợi, tiện lợi",
    "Lý": "quản lý, xử lý, lý do, pháp lý, tâm lý, lý lịch, thanh lý, lý thuyết",
    "Minh": "xác minh, chứng minh, thông minh, minh bạch, minh chứng, hồ chí minh, văn minh, thuyết minh",
    "Mỹ": "mỹ phẩm, nước mỹ, đô la mỹ",
    "Nam": "việt nam, miền nam, quảng nam, nam giới, nam định",
    "Ngân": "ngân hàng, ngân sách, giải ngân, thu ngân, ngân phiếu",
    "Nghĩa": "nghĩa vụ, ý nghĩa",
    "Nguyên": "nguyên nhân, nguyên tắc, nguyên liệu, tài nguyên, thái nguyên, tây nguyên",
    "Nhân": "nhân viên, cá nhân, nhân dân, bệnh nhân, nạn nhân, nhân sự, nhân thân, thân nhân, tư nhân, nhân thọ, "
    "nhân dịp, nhân tiện",
    "Phát": "phát hiện, phát hành, phát sinh, phát triển, cấp phát, chuyển phát, phát nhanh, phát tán",
    "Phong": "phong tỏa, phong toả, phong bì",
    "Phúc": "vĩnh phúc, phúc thẩm",
    "Phương": "địa phương, phương tiện, phương thức, phương án, phương pháp, đối phương",
    "Quân": "quân đội, quân sự, quân nhân",
    "Quang": "cáp quang, x quang, quang trung, tuyên quang",
    "Quốc": "quốc gia, quốc tế, quốc phòng, quốc hội, trung quốc, hàn quốc, toàn quốc",
    "Quý": "quý khách, quý vị, quý ông, quý bà, quý phụ huynh",
    "Quyền": "bản quyền, thẩm quyền, ủy quyền, uỷ quyền, cấp quyền, quyền truy cập, quyền riêng",
    "Tài": "tài khoản, tài sản, tài liệu, tài xế, tài trợ, đề tài, tài vụ",
    "Tâm": "trung tâm, yên tâm, quan tâm, tâm thần",
    "Thành": "thành phố, thành viên, thành tiền, thành lập, hoàn thành, trở thành, chân thành",
    "Thanh": "thanh toán, thanh tra, thanh niên, thanh khoản, thanh hóa, thanh hoá, âm thanh, thanh xuân",
    "Thảo": "hội thảo, thảo luận, thảo dược",
    "Thắng": "chiến thắng, thắng giải, thắng cược, thắng lớn",
    "Thiện": "từ thiện, hoàn thiện",
    "Thông": "thông báo, thông tin, giao thông, viễn thông, thông qua, truyền thông, thông số",
    "Thu": "thu tiền, thu phí, thu hồi, thu nhập, thu hộ, doanh thu, thu thập, thu mua",
    "Thư": "chứng minh thư, thư mời, thư ký, thư báo, thư điện tử, bức thư, lá thư, gửi thư, ung thư, thư rác",
    "Thuận": "thỏa thuận, thoả thuận, thuận tiện",
    "Tiên": "ưu tiên, đầu tiên",
    "Tín": "tín dụng, tín nhiệm, tín chấp, uy tín",
    "Toàn": "toàn bộ, toàn diện, hoàn toàn",
    "Trang": "trang web, trang mạng, trang cá nhân, trang chủ, trang facebook, trang thông tin, trang này, nha trang",
    "Trí": "trí tuệ",
    "Trung": "tập trung, trung ương, trung thực, trung gian, trung tá, trung úy, trung uý, trung sĩ, miền trung",
    "Vân": "vân tay",
    "Việt": "tiếng việt, người việt, việt kiều",
    "Vinh": "vinh dự, vinh danh",
}

# Tên trùng với số đếm, ngày, động từ ("Bác Năm", "Chú Tư", "Bảo"): đi với chữ gì cũng được nên không liệt kê hết.
AMBIGUOUS_NAMES = frozenset("bảo hai tư năm sáu bảy tám chín mười mai".split())

# Trùng với chữ rất hay gặp khi cả tin viết không dấu ("chuyen tien", "ngan hang", "thang nay", "1 lan").
AMBIGUOUS_UNMARKED = frozenset(
    "bao hai tu nam sau bay tam chin muoi mai tien hang thang lan dung hien hanh lam hoa long ly phong quan dat "
    "thu cuong kien".split()
)
