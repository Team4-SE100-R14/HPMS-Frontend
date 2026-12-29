import type { BaseResponse } from "@/types/common";

/**
 * Fallback Vietnamese messages aligned with Backend `AuthErrorCode`, `AccountErrorCode`, `SystemErrorCode`, `ParaclinicalErrorCode`, `PatientErrorCode`, `EncounterErrorCode`, `InpatientErrorCode`, `VitalSignErrorCode`, `AlertErrorCode`, and `ReportErrorCode`.
 */
export const ERROR_CODE_MESSAGES: Readonly<Record<string, string>> = {
  // AuthErrorCode
  AUTH_001: "Thông tin đăng nhập không hợp lệ.",
  AUTH_002:
    "Tài khoản đang bị khóa tạm thời do nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút hoặc liên hệ Quản trị viên.",
  AUTH_003: "Tài khoản đã bị vô hiệu hóa.",
  AUTH_004:
    "Phiên xác thực không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
  AUTH_005: "Mã xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  AUTH_006:
    "Nhập sai mã xác thực quá 3 lần. Vui lòng đăng nhập lại từ đầu.",
  AUTH_007: "Tài khoản đã thiết lập xác thực 2 bước.",
  AUTH_008: "Tài khoản chưa thiết lập xác thực 2 bước.",
  AUTH_009:
    "Chưa khởi tạo thiết lập xác thực 2 bước hoặc phiên thiết lập đã hết hạn.",
  AUTH_010:
    "Mã khôi phục không hợp lệ hoặc đã dùng hết. Vui lòng liên hệ Quản trị viên để xác minh danh tính và đặt lại MFA.",
  AUTH_011:
    "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
  AUTH_012: "Mật khẩu hiện tại không đúng.",
  AUTH_013: "Mật khẩu mới phải khác mật khẩu hiện tại.",
  AUTH_014:
    "Máy trạm đang bị khóa. Vui lòng nhập mật khẩu để tiếp tục làm việc.",
  AUTH_015: "Máy trạm hiện không ở trạng thái bị khóa.",
  AUTH_016: "Mật khẩu mở khóa không đúng.",
  AUTH_017:
    "Bạn đã nhập sai mật khẩu mở khóa 5 lần liên tiếp. Phiên đăng nhập đã bị hủy, vui lòng đăng nhập lại kèm xác thực 2 bước.",
  AUTH_018: "Chỉ tài khoản nhân viên mới được sử dụng tính năng khóa máy trạm.",
  AUTH_019:
    "Không thể kiểm tra trạng thái khóa máy trạm. Vui lòng thử lại sau.",

  // AccountErrorCode
  ACC_001: "Không tìm thấy nhân viên.",
  ACC_002: "Số điện thoại đã được sử dụng bởi nhân viên khác.",
  ACC_003: "Số CCCD đã được sử dụng bởi nhân viên khác.",
  ACC_004:
    "Vai trò không hợp lệ: chỉ được tạo Bác sĩ, Điều dưỡng, Kỹ thuật viên cận lâm sàng hoặc Nhân viên tiếp đón.",
  ACC_005: "Khoa/phòng không tồn tại hoặc đã ngừng hoạt động.",
  ACC_006:
    "Quản trị viên không được tự thực hiện thao tác này trên chính tài khoản của mình.",
  ACC_007: "Tài khoản đã bị khoá.",
  ACC_008: "Tài khoản không ở trạng thái bị khoá.",
  ACC_009: "Nhân viên chưa có tài khoản đăng nhập.",
  ACC_010: "Không có thông tin nào cần cập nhật.",
  ACC_011: "Lý do giải trình phải có độ dài tối thiểu 10 ký tự.",
  ACC_012:
    "Thông tin không khớp với hồ sơ bệnh nhân hoặc hồ sơ đã có tài khoản. Vui lòng kiểm tra lại hoặc liên hệ quầy tiếp đón.",
  ACC_013: "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.",
  ACC_014: "Hệ thống tạm thời không thể xử lý yêu cầu này. Vui lòng thử lại sau.",
  ACC_015: "Bệnh nhân chưa có tài khoản đăng nhập.",
  ACC_016: "Khoa/phòng được chọn không phù hợp với vai trò nhân viên.",

  // SystemErrorCode
  SYS_001: "Đã xảy ra lỗi hệ thống không mong muốn. Vui lòng thử lại sau.",
  SYS_002: "Dữ liệu không hợp lệ.",
  SYS_003: "Không tìm thấy tài nguyên.",
  SYS_004: "Phương thức HTTP không được hỗ trợ.",
  SYS_005: "Thao tác với cơ sở dữ liệu thất bại.",
  SYS_006: "Tham số không hợp lệ.",
  SYS_007:
    "Dữ liệu xung đột, đã tồn tại hoặc vừa được yêu cầu khác cập nhật. Vui lòng thử lại.",
  SYS_008: "Cần đăng nhập hoặc phiên làm việc đã hết hạn.",
  SYS_009: "Bạn không có quyền thực hiện thao tác này.",
  SYS_010: "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
  SYS_011: "Nội dung yêu cầu sai định dạng hoặc không đọc được.",
  SYS_012: "Định dạng nội dung không được hỗ trợ.",
  SYS_013:
    "Dịch vụ lưu trữ tệp tạm thời không khả dụng. Vui lòng thử lại sau.",

  // ParaclinicalErrorCode
  CLS_001: "Không tìm thấy phiếu chỉ định cận lâm sàng của lượt khám này.",
  CLS_002:
    "Lượt khám đang có phiếu chỉ định cận lâm sàng chưa xác nhận đã xem kết quả. Hãy chờ có kết quả và xác nhận đã xem trước khi chỉ định thêm.",
  CLS_003:
    "Chỉ chỉ định cận lâm sàng được cho lượt khám đang ở trạng thái Đang khám.",
  CLS_004:
    "Có dịch vụ cận lâm sàng không tồn tại hoặc đã ngừng sử dụng.",
  CLS_005: "Không tìm thấy dịch vụ cận lâm sàng.",
  CLS_006: "Chỉ Kỹ thuật viên CLS mới có quyền tiếp nhận dịch vụ.",
  CLS_007:
    "Dịch vụ không còn ở trạng thái chờ thực hiện nên không thể tiếp nhận.",
  CLS_008:
    "Chỉ nhập kết quả hoặc đính kèm tệp cho dịch vụ đang thực hiện.",
  CLS_009:
    "Phải nhập ít nhất một kết quả định lượng hoặc kết luận mô tả trước khi lưu.",
  CLS_010: "Bác sĩ không được phép sửa kết quả do Kỹ thuật viên nhập.",
  CLS_011: "Dịch vụ này do kỹ thuật viên khác tiếp nhận.",
  CLS_012:
    "Định dạng tệp không được hỗ trợ. Chỉ nhận tệp PDF, JPEG, PNG và ảnh DICOM.",
  CLS_013: "Tệp vượt quá dung lượng tối đa cho phép.",
  CLS_014: "Tổng dung lượng các tệp của phiếu vượt quá giới hạn cho phép.",
  CLS_015: "Không tìm thấy tệp đã tải lên. Vui lòng tải lại tệp.",
  CLS_016: "Mã tệp tải lên không hợp lệ.",
  CLS_017: "Nội dung tệp không đúng với định dạng được khai báo.",
  CLS_018: "Không tìm thấy tệp đính kèm.",
  CLS_019: "Mỗi dịch vụ chỉ được đính kèm tối đa 20 tệp.",
  CLS_020: "Tệp này đã được đính kèm.",
  CLS_021: "Chỉ Kỹ thuật viên CLS mới được nhập kết quả và tải tệp lên.",
  CLS_022:
    "Khóa Idempotency-Key này đã được dùng cho một yêu cầu chỉ định khác.",
  CLS_023:
    "Phiếu chỉ định chưa có đủ kết quả nên chưa thể xác nhận đã xem kết quả.",
  CLS_024: "Mã dịch vụ cận lâm sàng đã tồn tại.",
  CLS_025: "Không tìm thấy dịch vụ cận lâm sàng.",

  // PatientErrorCode
  PAT_001: "Không tìm thấy hồ sơ bệnh nhân.",
  PAT_002: "Số CCCD đã được sử dụng cho bệnh nhân khác.",
  PAT_006: "Bạn không có quyền xem thông tin định danh đầy đủ của bệnh nhân này.",
  PAT_007: "Bệnh nhân chưa có giá trị cho thông tin này.",
  PAT_008:
    "Không thể hiển thị thông tin lúc này. Vui lòng thử lại sau hoặc liên hệ Quản trị viên.",
  PAT_009: "Số thẻ BHYT đã được sử dụng cho bệnh nhân khác.",
  PAT_010:
    "Chỉ tìm theo một trong các tiêu chí: số CCCD, số điện thoại, hoặc họ tên (tối thiểu 2 ký tự, có thể kèm ngày sinh).",
  PAT_011:
    "Hệ thống đang bận do nhiều lượt đăng ký cùng lúc. Vui lòng thử lại sau ít phút.",
  PAT_013:
    "Bạn không có quyền xem hồ sơ sức khỏe ngoài tài khoản đã đăng ký.",
  PAT_014:
    "Tài khoản chưa được liên kết với hồ sơ bệnh nhân. Vui lòng liên hệ bệnh viện.",
  PAT_015:
    "Không tìm thấy lượt khám đã hoàn tất này trong hồ sơ của bạn.",
  PAT_016:
    "Không tìm thấy kết quả cận lâm sàng này trong hồ sơ của bạn.",

  // EncounterErrorCode
  ENC_001:
    "Bệnh nhân đã có một lượt khám đang chờ hoặc đang thực hiện. Vui lòng hoàn tất lượt khám đó trước.",
  ENC_002:
    "Bệnh nhân chưa có hồ sơ sức khỏe nên chưa thể tiếp nhận. Vui lòng liên hệ Quản trị viên.",
  ENC_003:
    "Khoa tiếp nhận hiện không khả dụng. Vui lòng liên hệ Quản trị viên.",
  ENC_004:
    "Hệ thống đang bận do nhiều lượt tiếp nhận cùng lúc. Vui lòng thử lại sau ít phút.",
  ENC_005: "Bạn không có quyền xem hàng đợi của khoa này.",
  ENC_006: "Bệnh nhân này đã được bác sĩ khác tiếp nhận.",
  ENC_007: "Lượt khám này không còn ở trạng thái chờ khám.",
  ENC_008:
    "Bạn đang khám một bệnh nhân khác. Vui lòng hoàn tất lượt khám đó trước khi gọi bệnh nhân mới.",
  ENC_009:
    "Tài khoản chưa có hồ sơ nhân viên y tế nên chưa thể khám bệnh. Vui lòng liên hệ Quản trị viên.",
  ENC_010:
    "Dị ứng với hoạt chất này đã được ghi nhận ở mức độ tương đương hoặc nặng hơn.",
  ENC_011:
    "Bệnh này đã có trong tiền sử của bệnh nhân (trùng mã ICD-10 hoặc tên bệnh, cùng đang mắc hoặc cùng ngày chẩn đoán).",
  ENC_012:
    "Hồ sơ sức khỏe của bệnh nhân đang bị khóa nên không thể ghi hoặc sửa tiền sử.",
  ENC_013:
    "Không tìm thấy mục này trong hồ sơ của bệnh nhân, hoặc mục đã ngưng áp dụng.",
  ENC_014:
    "Bệnh nhân đang có bệnh án nội trú hoạt động. Không thể tiếp nhận khám ngoại trú trước khi xuất viện.",

  // TransferErrorCode (Outpatient hospital transfer)
  TRF_001: "Không tìm thấy phiếu chuyển viện.",
  TRF_002: "Đã có phiếu chuyển viện đang hiệu lực cho lượt khám này.",
  TRF_003:
    "Phiếu chuyển viện đã hủy hoặc bệnh nhân đã rời viện nên không thể thực hiện thao tác này.",
  TRF_004:
    "Chỉ lập phiếu chuyển viện được cho lượt khám đang khám hoặc đang chờ kết quả cận lâm sàng.",
  TRF_005:
    "Khóa chống gửi trùng này đã được dùng cho một phiếu chuyển viện có nội dung khác.",
  TRF_006:
    "Không thể ký hoàn tất với kết quả chuyển viện. Vui lòng lập phiếu chuyển viện và xác nhận rời viện.",
  TRF_007:
    "Bệnh nhân còn phiếu chuyển viện đang hiệu lực. Vui lòng xác nhận rời viện hoặc hủy phiếu trước.",
  TRF_008:
    "Chuyển viện cấp cứu phải có kết quả kiểm tra cuối và xác nhận phương tiện đủ thiết bị, thuốc cấp cứu.",
  TRF_009:
    "Phiếu khám phải có triệu chứng lâm sàng và chẩn đoán ICD-10 trước khi lập phiếu chuyển viện.",
  TRF_010:
    "Phải xác nhận đã thông báo mức hưởng bảo hiểm y tế khi người bệnh tự yêu cầu chuyển viện.",

  // ClinicalErrorCode (UC-EXAM-01..04)
  CLI_001: "Không tìm thấy lượt khám.",
  CLI_002: "Lượt khám đã hoàn tất và bị khóa.",
  CLI_003: "Chẩn đoán phải được chọn từ danh mục ICD-10 chuẩn.",
  CLI_004: "Bác sĩ không được phân công cho lượt khám này.",
  CLI_005:
    "Từ chối ký duyệt: Yêu cầu bắt buộc phải có Chẩn đoán ICD-10 và Kết luận điều trị.",
  CLI_006: "Chỉ thực hiện được khi lượt khám đang ở trạng thái Đang khám.",
  CLI_007:
    "Từ chối ký duyệt: Cần mô tả triệu chứng lâm sàng trước khi ký duyệt.",
  CLI_008:
    "Không thể hoàn tất khám khi chỉ định cận lâm sàng chưa có kết quả.",
  CLI_009:
    "Không thể hoàn tất khám khi còn đơn thuốc đang soạn. Vui lòng khóa hoặc hủy đơn nháp trước khi ký duyệt.",
  CLI_010: "Chỉ bổ sung phụ lục cho lượt khám đã hoàn tất và bị khóa.",
  CLI_011:
    "Thiếu hoặc sai định dạng khóa chống gửi trùng (Idempotency-Key).",
  CLI_012:
    "Khóa chống gửi trùng này đã được dùng cho một phụ lục có nội dung khác.",

  // PrescriptionErrorCode (UC-PRES-04.1..04.7)
  RX_001: "Không tìm thấy đơn thuốc.",
  RX_002: "Phát hiện chống chỉ định do dị ứng thuốc của bệnh nhân.",
  RX_003: "Phát hiện tương tác thuốc nguy hiểm.",
  RX_004: "Liều thuốc kê vượt ngưỡng an toàn lâm sàng.",
  RX_005: "Đơn thuốc đã được cấp phát và không thể thay đổi.",
  RX_006:
    "Lượt khám này đã có đơn thuốc. Mỗi lượt khám chỉ có một đơn thuốc hiệu lực.",
  RX_007:
    "Đơn thuốc đã khóa nên không thể sửa hoặc hủy. Nếu cần thay đổi, hãy tạo đơn thay thế.",
  RX_008: "Đơn thuốc này không còn ở trạng thái đang soạn.",
  RX_009: "Cần thêm ít nhất một dòng thuốc trước khi lưu đơn nháp.",
  RX_010: "Thuốc đã chọn hiện không có trong danh mục thuốc của bệnh viện.",
  RX_011: "Dòng thuốc không thuộc đơn thuốc này.",
  RX_012: "Chưa có kết quả kiểm tra an toàn cho đơn thuốc này.",
  RX_013:
    "Đơn thuốc có cảnh báo lâm sàng. Vui lòng nhập lý do chuyên môn (tối thiểu 5 ký tự) để tiếp tục.",
  RX_014: "Chỉ có thể tạo đơn thay thế cho đơn thuốc đã khóa.",
  RX_015: "Đơn thuốc này đã có đơn thay thế đang hiệu lực.",
  RX_016:
    "Đơn thuốc vừa được chỉnh sửa trong lúc kiểm tra an toàn. Vui lòng chạy lại kiểm tra an toàn.",
  RX_017:
    "Khóa chống gửi trùng (Idempotency-Key) này đã được dùng cho một yêu cầu đơn thuốc khác.",

  // InpatientErrorCode
  INP_001:
    "Bệnh nhân đã có bệnh án nội trú đang hoạt động. Không được nhập viện đồng thời nhiều bệnh án.",
  INP_002:
    "Khoa điều trị không tồn tại, đã ngừng hoạt động hoặc không nhận bệnh nhân nội trú.",
  INP_003:
    "Bác sĩ phụ trách phải là bác sĩ đang hoạt động và thuộc khoa điều trị đã chọn.",
  INP_004:
    "Khóa chống gửi trùng này đã được dùng cho một yêu cầu nhập viện khác.",
  INP_005:
    "Hồ sơ sức khỏe của bệnh nhân đã bị khóa nên chưa thể lập bệnh án nội trú.",
  INP_006: "Không tìm thấy bệnh án nội trú.",
  INP_007:
    "Bệnh án nội trú không ở trạng thái đang điều trị nên không thể thực hiện thao tác này.",
  INP_008:
    "Chỉ bác sĩ phụ trách của bệnh án mới được ghi nhận diễn biến điều trị hoặc hoàn tất xuất viện.",
  INP_009:
    "Khóa chống gửi trùng này đã được dùng cho một diễn biến điều trị khác.",
  INP_010: "Không tìm thấy giường bệnh.",
  INP_011: "Bạn không có quyền xem giường của khoa này.",
  INP_012:
    "Giường vừa được người khác nhận hoặc không còn trống. Vui lòng chọn giường khác.",
  INP_013:
    "Bệnh án nội trú không còn ở trạng thái chờ giường hoặc đã được xếp giường.",
  INP_014: "Giường không thuộc khoa điều trị của bệnh án.",
  INP_015:
    "Giường hiện tại không còn gắn với bệnh nhân. Vui lòng tải lại dữ liệu.",
  INP_016:
    "Giường không ở trạng thái bảo trì hoặc vẫn còn bệnh nhân nên không thể xác nhận sẵn sàng.",
  INP_017: "Giường đích phải khác giường hiện tại của bệnh nhân.",

  // VitalSignErrorCode & AlertErrorCode
  VIT_001: "Không tìm thấy phiếu sinh hiệu.",
  VIT_002: "Giá trị sinh hiệu vượt ngoài ngưỡng sinh lý hợp lệ.",
  VIT_005: "Huyết áp tâm thu phải lớn hơn huyết áp tâm trương.",
  VIT_006:
    "Không tìm thấy bệnh nhân nội trú trong phạm vi khoa phụ trách.",
  VIT_007: "Bệnh nhân hiện không ở trạng thái đang điều trị nội trú.",
  VIT_008: "Thời điểm đo sinh hiệu không được ở trong tương lai.",
  VIT_009: "Vui lòng nhập ít nhất một chỉ số sinh hiệu.",
  VIT_010: "Phiếu sinh hiệu này đã được hủy trước đó.",
  VIT_011:
    "Không thể hủy phiếu sinh hiệu khi bệnh nhân không còn đang điều trị.",
  ALT_001:
    "Không tìm thấy cảnh báo y tế hoặc cảnh báo không thuộc khoa phụ trách.",

  // ReportErrorCode
  RPT_001: "Ngày bắt đầu không được lớn hơn ngày kết thúc.",
  RPT_002: "Ngày kết thúc không được lớn hơn ngày hôm nay.",
  RPT_003:
    "Khoa không tồn tại hoặc không phải khoa điều trị nội trú. Vui lòng chọn lại khoa hoặc chọn tất cả.",
  RPT_004: "Tiêu chí lọc nhật ký hoặc thống kê không hợp lệ.",
  RPT_005: "Mã bệnh nhân không đúng định dạng BN-YY-xxxx.",
  RPT_006: "Không tìm thấy hồ sơ sức khỏe của bệnh nhân này.",
  RPT_007: "Bệnh nhân chưa có dữ liệu dấu hiệu sinh tồn để phân tích.",
  RPT_008:
    "Bạn chưa từng khám hoặc điều trị bệnh nhân này nên không được xem diễn tiến sinh hiệu.",
  RPT_010: "Không tìm thấy bản ghi nhật ký này.",
  RPT_011: "Bạn không có quyền xuất báo cáo này.",
  RPT_012: "Không có báo cáo với mã này.",
  RPT_013: "Xuất báo cáo thất bại. Vui lòng thử lại sau.",
  RPT_014: "Tháng đánh giá không hợp lệ. Vui lòng dùng định dạng YYYY-MM.",
  RPT_015:
    "Báo cáo AI cho tháng này vừa được kích hoạt trong vòng 15 phút gần đây. Vui lòng chờ hết thời gian hồi trước khi chạy lại.",
  RPT_016: "Thiếu hoặc sai mã xác thực trích xuất dữ liệu phân tích.",
  RPT_017:
    "Cấu hình báo cáo AI không hợp lệ. Số tháng so sánh phải từ 1–12 và số bệnh lý hàng đầu từ 1–15.",
  RPT_018:
    "Địa chỉ người nhận báo cáo AI không hợp lệ đối với kênh đã chọn.",
  RPT_019: "Người nhận này đã được cấu hình cho kênh gửi tương ứng.",
  RPT_020: "Không tìm thấy người nhận báo cáo AI này.",
  RPT_021: "Thiếu hoặc sai mã xác thực phản hồi đường ống báo cáo AI.",
  RPT_022: "Dữ liệu phản hồi từ đường ống báo cáo AI không hợp lệ.",
  RPT_023:
    "Báo cáo đã xác minh hiện chưa thể tải xuống (chưa có tệp lưu trữ trên S3).",
  DEP_001: "Không tìm thấy khoa/phòng.",
  DEP_002: "Mã khoa/phòng đã tồn tại trong hệ thống.",
  DEP_003:
    "Loại khoa/phòng không hợp lệ. Vui lòng chọn một loại trong danh sách.",
  DEP_004:
    "Không thể xóa khoa/phòng vì vẫn còn dữ liệu liên quan (nhân viên, giường bệnh, bệnh án, lượt khám hoặc cảnh báo). Hãy chuyển sang trạng thái ngừng hoạt động.",
  DEP_005:
    "Không thể ngừng hoạt động khoa/phòng khi vẫn còn bệnh nhân nội trú đang điều trị, giường đang sử dụng hoặc bệnh nhân đang chờ khám.",
  DEP_006:
    "Không thể tắt cấu hình giường bệnh vì khoa vẫn còn giường bệnh hoặc bệnh án nội trú đang hoạt động.",
  DEP_007:
    "Khoa/phòng này chưa được bật tùy chọn quản lý giường bệnh nên không thể thêm giường.",
  DEP_008: "Không thể thêm giường bệnh vào khoa/phòng đã ngừng hoạt động.",
  DEP_009: "Mã giường bệnh đã tồn tại trong hệ thống.",
  DEP_010: "Tệp nhập giường bệnh không được để trống.",
  DEP_011:
    "Tệp tải lên không hợp lệ. Vui lòng sử dụng tệp Excel (.xlsx) hoặc CSV theo đúng mẫu.",
  DEP_012:
    "Tệp nhập giường bệnh vượt quá giới hạn cho phép (tối đa 2 MB và 500 dòng dữ liệu).",
};

const HTTP_STATUS_MESSAGES: Readonly<Record<number, string>> = {
  400: "Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin đã nhập.",
  401: "Phiên đăng nhập đã hết hạn hoặc thông tin xác thực không hợp lệ.",
  403: "Bạn không có quyền thực hiện thao tác này.",
  404: "Không tìm thấy tài nguyên yêu cầu.",
  408: "Yêu cầu quá thời gian chờ. Vui lòng thử lại.",
  409: "Dữ liệu xung đột hoặc đã tồn tại.",
  423: "Máy trạm đang bị khóa hoặc tài nguyên tạm khóa. Vui lòng mở khóa hoặc thử lại sau.",
  429: "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
  500: "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.",
  502: "Không thể kết nối đến máy chủ dịch vụ. Vui lòng thử lại sau.",
  503: "Hệ thống đang bảo trì hoặc quá tải. Vui lòng thử lại sau.",
  504: "Máy chủ phản hồi quá chậm. Vui lòng thử lại sau.",
};

export interface ApiErrorOptions {
  status: number;
  errorCode?: string | null;
  message: string;
  fieldErrors?: Record<string, string>;
  isNetworkError?: boolean;
  isTimeout?: boolean;
  isAborted?: boolean;
  cause?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errorCode: string | null;
  readonly fieldErrors?: Record<string, string>;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;
  readonly isAborted: boolean;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.errorCode = options.errorCode ?? null;
    this.fieldErrors = options.fieldErrors;
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isTimeout = Boolean(options.isTimeout);
    this.isAborted = Boolean(options.isAborted);
    if (options.cause !== undefined) {
      Object.defineProperty(this, "cause", {
        value: options.cause,
        enumerable: false,
        configurable: true,
      });
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractFieldErrors(data: unknown): Record<string, string> | undefined {
  if (!isRecord(data)) return undefined;
  const entries = Object.entries(data).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/**
 * Map a failed HTTP response + parsed JSON body (`BaseResponse`) to `ApiError`.
 */
export function parseBaseResponseError(
  httpStatus: number,
  body: unknown,
): ApiError {
  if (isRecord(body)) {
    const response = body as Partial<BaseResponse<unknown>>;
    const status =
      typeof response.status === "number" && response.status > 0
        ? response.status
        : httpStatus;
    const errorCode =
      typeof response.errorCode === "string" && response.errorCode.trim()
        ? response.errorCode.trim()
        : null;
    const backendMessage =
      typeof response.message === "string" && response.message.trim()
        ? response.message.trim()
        : null;

    const fieldErrors = extractFieldErrors(response.data);
    const mappedByCode = errorCode ? ERROR_CODE_MESSAGES[errorCode] : undefined;
    const mappedByStatus =
      HTTP_STATUS_MESSAGES[status] ?? HTTP_STATUS_MESSAGES[httpStatus];

    const message =
      backendMessage ||
      mappedByCode ||
      mappedByStatus ||
      "Đã xảy ra lỗi không xác định. Vui lòng thử lại.";

    return new ApiError({
      status,
      errorCode,
      message,
      fieldErrors,
    });
  }

  return new ApiError({
    status: httpStatus,
    errorCode: null,
    message:
      HTTP_STATUS_MESSAGES[httpStatus] ||
      `Yêu cầu thất bại (mã HTTP ${httpStatus}). Vui lòng thử lại.`,
  });
}

/**
 * Normalize any thrown fetch/client error into an `ApiError` with a Vietnamese UI message.
 */
export function toApiError(error: unknown, isTimeoutSignal = false): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (
    error instanceof DOMException ||
    (error instanceof Error && error.name === "AbortError")
  ) {
    if (isTimeoutSignal) {
      return new ApiError({
        status: 408,
        errorCode: null,
        message: "Yêu cầu quá thời gian chờ. Vui lòng thử lại.",
        isTimeout: true,
        cause: error,
      });
    }
    return new ApiError({
      status: 0,
      errorCode: null,
      message: "Yêu cầu đã bị hủy.",
      isAborted: true,
      cause: error,
    });
  }

  if (error instanceof TypeError) {
    return new ApiError({
      status: 0,
      errorCode: null,
      message:
        "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.",
      isNetworkError: true,
      cause: error,
    });
  }

  return new ApiError({
    status: 0,
    errorCode: null,
    message: "Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.",
    cause: error,
  });
}

export function getErrorMessage(
  error: unknown,
  fallback = "Đã xảy ra lỗi. Vui lòng thử lại.",
): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  const normalized = toApiError(error);
  return normalized.message || fallback;
}

/**
 * Return specific backend field validation details when available, falling back to `getErrorMessage`.
 */
export function getDetailedErrorMessage(
  error: unknown,
  fallback = "Đã xảy ra lỗi. Vui lòng thử lại.",
): string {
  if (error instanceof ApiError && error.fieldErrors) {
    const details = Array.from(
      new Set(
        Object.values(error.fieldErrors)
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    );
    if (details.length > 0) {
      return details.join(" ");
    }
  }
  return getErrorMessage(error, fallback);
}

/**
 * Check whether an error represents a user/client-initiated abort (not a timeout).
 */
export function isAbortError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.isAborted;
  }
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}


