import { useEffect, useMemo, useState } from 'react'
import {
  FILTER_CONTROL,
  ReportFilterBar,
  ReportKpi,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from '@/components/reports/ReportParts'
import Button from '@/components/ui/Button'
import FieldLabel from '@/components/ui/FieldLabel'
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from '@/components/ui/Icon'
import Modal from '@/components/ui/Modal'
import { Notice } from '@/components/ui/Notice'
import Pagination from '@/components/ui/Pagination'
import TextInput from '@/components/ui/TextInput'
import { AUDIT_EVENT, AUDIT_KEY, readSecurityAudit } from '@/utils/inpatient'

interface Props {
  enableForensics?: boolean
}

interface AuditEntry {
  id: string
  time: string
  actor: string
  workstation: string
  action: string
  actionTone: 'amber' | 'blue' | 'slate' | 'cyan'
  object: string
  result: 'Thành công' | 'Thất bại'
}

const AUDIT_ENTRIES: AuditEntry[] = [
  {
    id: 'LOG-92810',
    time: '05/10/2026 15:30:22',
    actor: 'BS. CK1 Nguyễn Hữu Đạt',
    workstation: '192.168.1.45 (Trạm 102)',
    action: 'Ghi đè cảnh báo thuốc CPOE',
    actionTone: 'amber',
    object: 'Đơn thuốc: DT-2026-0812',
    result: 'Thành công',
  },
  {
    id: 'LOG-92809',
    time: '05/10/2026 15:28:06',
    actor: 'KTV. Nguyễn Thị Mai',
    workstation: '192.168.2.18 (Phòng XN-03)',
    action: 'Xác nhận kết quả CLS',
    actionTone: 'blue',
    object: 'Phiếu CLS: CLS-2026-4419',
    result: 'Thành công',
  },
  {
    id: 'LOG-92808',
    time: '05/10/2026 15:25:41',
    actor: 'ĐD. Trần Thị Hoa',
    workstation: '192.168.3.77 (Trạm Nội A3)',
    action: 'Đăng nhập',
    actionTone: 'slate',
    object: 'Phiên: SESS-8809',
    result: 'Thành công',
  },
  {
    id: 'LOG-92807',
    time: '05/10/2026 15:21:13',
    actor: 'BS. Lê Minh Tuấn',
    workstation: '192.168.1.52 (Trạm 108)',
    action: 'Kê đơn thuốc',
    actionTone: 'cyan',
    object: 'Đơn thuốc: DT-2026-0811',
    result: 'Thành công',
  },
  {
    id: 'LOG-92806',
    time: '05/10/2026 15:18:54',
    actor: 'Quản trị viên Trần Thị Lan',
    workstation: '10.0.0.8 (Máy chủ quản trị)',
    action: 'Đăng nhập',
    actionTone: 'slate',
    object: 'Phiên: SESS-8806',
    result: 'Thất bại',
  },
  {
    id: 'LOG-92805',
    time: '05/10/2026 15:14:02',
    actor: 'BS. Phạm Quốc Anh',
    workstation: '192.168.1.44 (Trạm Tim mạch)',
    action: 'Tạo bệnh án',
    actionTone: 'cyan',
    object: 'Bệnh án: BA-2026-1140',
    result: 'Thành công',
  },
]

const EXPORTS = [
  {
    id: 'EXP-20261005-003',
    time: '05/10/2026 14:10:25',
    actor: 'Nguyễn Văn Hệ Thống',
    format: 'JSON ký số RSA',
    scope: '01/10/2026 - 05/10/2026',
    checksum: '8e91a34f…d410c2b8',
    status: 'Hoàn tất',
  },
  {
    id: 'EXP-20261003-002',
    time: '03/10/2026 09:42:18',
    actor: 'Nguyễn Văn Hệ Thống',
    format: 'ZIP mã hóa AES-256',
    scope: '01/09/2026 - 30/09/2026',
    checksum: 'b74c092d…83fc170a',
    status: 'Hoàn tất',
  },
  {
    id: 'EXP-20260930-001',
    time: '30/09/2026 17:05:44',
    actor: 'Phan Huỳnh Hưng',
    format: 'JSON ký số RSA',
    scope: '01/07/2026 - 30/09/2026',
    checksum: '4aa18b97…991d82ef',
    status: 'Hoàn tất',
  },
]

function parseAuditDateToIso(displayTime: string): string | null {
  const m = displayTime.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  if (!m) return null
  return `${m[3]}-${m[2]}-${m[1]}`
}

function AuditDrawer({ entry, onClose }: { entry: AuditEntry; onClose: () => void }) {
  return (
    <Modal
      titleId="audit-drawer-title"
      onClose={onClose}
      overlayClass="z-[var(--z-modal)] !justify-end !p-0 bg-text-primary/35 backdrop-blur-[2px]"
      panelClass="ml-auto flex h-full w-full max-w-3xl flex-col border-l border-border-subtle bg-surface shadow-clinical-xl"
    >
      <div className="flex items-start justify-between border-b border-border-subtle px-6 py-5">
        <div>
          <div className="mb-1 flex items-center gap-2 font-heading text-xs font-semibold text-brand-deep">
            <FileText aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
            Bản ghi kiểm toán bất biến
          </div>
          <h2 className="heading-page text-text-primary" id="audit-drawer-title">
            Chi tiết nhật ký #{entry.id}
          </h2>
          <p className="caption-meta mt-1 text-text-muted">{entry.time} · {entry.actor}</p>
        </div>
        <Button
          aria-label="Đóng ngăn chi tiết"
          variant="ghost"
          size="sm"
          onClick={onClose}
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Mã phiên', 'SESS-8812'],
            ['Phân hệ', 'CPOE'],
            ['Quy tắc', 'BR-RX-02'],
            ['Băm', 'SHA256-VALID'],
          ].map(([label, value]) => (
            <div className="admin-card-interactive rounded-xl border border-border-subtle bg-subsurface p-3" key={label}>
              <div className="caption-meta font-medium text-text-muted">{label}</div>
              <div className={`mt-1 text-sm font-semibold ${label === 'Băm' ? 'text-normal-deep' : 'text-text-primary'}`}>
                {value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="heading-card text-text-primary">So sánh dữ liệu JSON</h3>
            <span className="rounded-full border border-warning/30 bg-warning-bg px-2.5 py-1 text-xs font-medium text-warning">
              Có thay đổi dữ liệu
            </span>
          </div>
          <div className="grid overflow-hidden rounded-xl border border-border-subtle lg:grid-cols-2">
            <div className="border-b border-border-subtle bg-critical-bg/50 p-4 lg:border-b-0 lg:border-r">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-critical-text">
                <span className="h-2 w-2 rounded-full bg-critical" />
                Dữ liệu trước (giá trị cũ)
              </div>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
{`{
  "trangThai": "ChoDuyet",
  "canhBao": "Major"
}`}
              </pre>
            </div>
            <div className="bg-normal-bg/50 p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-normal-deep">
                <span className="h-2 w-2 rounded-full bg-normal" />
                Dữ liệu sau (giá trị mới)
              </div>
              <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-canvas p-4 font-mono text-xs leading-6 text-text-primary">
{`{
  "trangThai": "DaKyGhiDe",
  "lyDo": "Lợi ích lâm sàng vượt trội,
           theo dõi sát ECG"
}`}
              </pre>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end border-t border-border-subtle bg-subsurface px-6 py-4">
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </Modal>
  )
}

function AuditTable() {
  const [securityEntries, setSecurityEntries] = useState(readSecurityAudit)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(6)

  const [selectedEntry, setSelectedEntry] = useState<AuditEntry | null>(null)
  const [fromDate, setFromDate] = useState('2026-10-01')
  const [toDate, setToDate] = useState('2026-10-31')
  const [actor, setActor] = useState('Tất cả')
  const [action, setAction] = useState('Tất cả')
  const [result, setResult] = useState('Tất cả')
  const [query, setQuery] = useState('')

  const allEvents = useMemo(() => [...securityEntries, ...AUDIT_ENTRIES], [securityEntries])

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allEvents.filter((entry) => {
      const isoDate = parseAuditDateToIso(entry.time)
      if (isoDate && fromDate && isoDate < fromDate) return false
      if (isoDate && toDate && isoDate > toDate) return false
      if (actor !== 'Tất cả') {
        const actorLower = entry.actor.toLowerCase()
        if (actor === 'Bác sĩ' && !actorLower.includes('bs')) return false
        if (actor === 'Điều dưỡng' && !actorLower.includes('đd')) return false
        if (actor === 'KTV CLS' && !actorLower.includes('ktv')) return false
        if (actor === 'Admin' && !actorLower.includes('quản trị')) return false
      }
      if (action !== 'Tất cả') {
        const map: Record<string, string> = {
          DangNhap: 'đăng nhập',
          TaoBenhAn: 'tạo bệnh án',
          KeDonThuoc: 'kê đơn',
          GhiDeCanhBaoThuoc: 'ghi đè cảnh báo',
          XacNhanKetQuaCLS: 'kết quả cls',
        }
        const expected = map[action]
        if (expected && !entry.action.toLowerCase().includes(expected)) return false
      }
      if (result !== 'Tất cả' && entry.result !== result) return false
      if (
        q &&
        ![entry.id, entry.actor, entry.workstation, entry.action, entry.object].some((v) =>
          v.toLowerCase().includes(q),
        )
      ) {
        return false
      }
      return true
    })
  }, [allEvents, fromDate, toDate, actor, action, result, query])

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize))
  const paginatedEvents = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredEvents.slice(start, start + pageSize)
  }, [filteredEvents, page, pageSize])

  const successCount = filteredEvents.filter((e) => e.result === 'Thành công').length
  const failedCount = filteredEvents.filter((e) => e.result === 'Thất bại').length

  useEffect(() => {
    const refresh = () => setSecurityEntries(readSecurityAudit())
    const storage = (event: StorageEvent) => { if (event.key === AUDIT_KEY) refresh() }
    window.addEventListener(AUDIT_EVENT, refresh)
    window.addEventListener('storage', storage)
    return () => {
      window.removeEventListener(AUDIT_EVENT, refresh)
      window.removeEventListener('storage', storage)
    }
  }, [])

  const resetFilters = () => {
    setFromDate('2026-10-01')
    setToDate('2026-10-31')
    setActor('Tất cả')
    setAction('Tất cả')
    setResult('Tất cả')
    setQuery('')
    setPage(1)
  }

  return (
    <>
      <div className="mb-5">
        <div className="flex items-center gap-2 font-heading text-xs font-semibold text-brand-deep">
          <FileText aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
          Báo cáo tuân thủ và truy vết
        </div>
        <h1 className="heading-page mt-1 text-2xl font-bold text-text-primary">
          Nhật ký kiểm toán hệ thống (RPT-05)
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Tra cứu toàn bộ hoạt động nghiệp vụ và sự kiện truy cập có lưu vết.
        </p>
      </div>

      {/* Audit summary cards consistent with other Admin views */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportKpi
          compact
          label="Sự kiện khớp bộ lọc"
          value={String(filteredEvents.length)}
          tone="blue"
          note={`${allEvents.length} bản ghi gần nhất · 1.482 toàn kỳ`}
          icon={<Activity aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Thao tác thành công"
          value={String(successCount)}
          tone="green"
          note="Tuân thủ phân quyền RBAC"
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Thất bại / Cảnh báo"
          value={String(failedCount)}
          tone="red"
          note="Cần rà soát truy cập bất thường"
          icon={<AlertTriangle aria-hidden="true" className="size-4" />}
        />
        <ReportKpi
          compact
          label="Toàn vẹn chuỗi băm"
          value="100%"
          tone="green"
          note="Append-Only · SHA-256 hợp lệ"
          icon={<ShieldCheck aria-hidden="true" className="size-4" />}
        />
      </div>

      <ReportFilterBar>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <FieldLabel htmlFor="audit-from-date">Từ ngày</FieldLabel>
            <input
              id="audit-from-date"
              type="date"
              className={FILTER_CONTROL}
              onChange={(event) => {
                setFromDate(event.target.value)
                setPage(1)
              }}
              value={fromDate}
              aria-label="Từ ngày"
            />
          </div>
          <div>
            <FieldLabel htmlFor="audit-to-date">Đến ngày</FieldLabel>
            <input
              id="audit-to-date"
              type="date"
              className={FILTER_CONTROL}
              onChange={(event) => {
                setToDate(event.target.value)
                setPage(1)
              }}
              value={toDate}
              aria-label="Đến ngày"
            />
          </div>
          <div>
            <FieldLabel htmlFor="audit-actor">Người thực hiện</FieldLabel>
            <select
              id="audit-actor"
              className={FILTER_CONTROL}
              onChange={(event) => {
                setActor(event.target.value)
                setPage(1)
              }}
              value={actor}
            >
              <option>Tất cả</option>
              <option>Bác sĩ</option>
              <option>Điều dưỡng</option>
              <option>KTV CLS</option>
              <option>Admin</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="audit-action">Hành động</FieldLabel>
            <select
              id="audit-action"
              className={FILTER_CONTROL}
              onChange={(event) => {
                setAction(event.target.value)
                setPage(1)
              }}
              value={action}
            >
              <option>Tất cả</option>
              <option>DangNhap</option>
              <option>TaoBenhAn</option>
              <option>KeDonThuoc</option>
              <option>GhiDeCanhBaoThuoc</option>
              <option>XacNhanKetQuaCLS</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="audit-result">Kết quả</FieldLabel>
            <select
              id="audit-result"
              className={FILTER_CONTROL}
              onChange={(event) => {
                setResult(event.target.value)
                setPage(1)
              }}
              value={result}
            >
              <option>Tất cả</option>
              <option>Thành công</option>
              <option>Thất bại</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3 border-t border-border-subtle pt-4 xl:flex-row xl:items-end">
          <div className="min-w-0 flex-1">
            <FieldLabel htmlFor="audit-query">Từ khóa / Mã đối tượng</FieldLabel>
            <div className="relative">
              <Search aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <TextInput
                id="audit-query"
                className="pl-9"
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(1)
                }}
                placeholder="Nhập mã bệnh án, đơn thuốc, IP..."
                value={query}
              />
            </div>
          </div>
          <div className="flex h-10 items-center whitespace-nowrap rounded-lg bg-subsurface px-3 text-xs text-text-muted">
            Hiển thị: <strong className="ml-1 font-mono text-text-primary">{filteredEvents.length}</strong> / 1,482 sự kiện
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="secondary" onClick={resetFilters}>
              Đặt lại bộ lọc
            </Button>
            <Button variant="primary" onClick={() => setPage(1)}>
              <Search aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
              Tra cứu nhật ký
            </Button>
          </div>
        </div>
      </ReportFilterBar>

      <div className="admin-panel-elevate overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] text-sm">
            <thead>
              <tr className="bg-subsurface">
                {['Mã nhật ký', 'Thời gian ghi nhận', 'Người thực hiện', 'Địa chỉ IP / Máy trạm', 'Hành động', 'Đối tượng & Mã ID', 'Kết quả', 'Chi tiết'].map((heading) => (
                  <th className={TH} key={heading}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedEvents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-text-muted">
                    Không có sự kiện nhật ký nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                paginatedEvents.map((entry) => (
                  <tr className={`${TR_HOVER} last:border-0`} key={entry.id}>
                    <td className={`${TD} font-mono text-xs font-semibold text-brand-deep`}>{entry.id}</td>
                    <td className={`${TD} whitespace-nowrap font-mono text-xs text-text-muted`}>{entry.time}</td>
                    <td className={`${TD} font-medium text-text-primary`}>{entry.actor}</td>
                    <td className={`${TD} text-xs text-text-secondary`}>{entry.workstation}</td>
                    <td className={TD}>
                      <span className={`inline-flex rounded-full border px-2 py-1 text-xs font-medium ${
                        entry.actionTone === 'amber'
                          ? 'border-warning/30 bg-warning-bg text-warning'
                          : entry.actionTone === 'blue'
                            ? 'border-info/25 bg-info-bg text-info'
                            : entry.actionTone === 'cyan'
                              ? 'border-brand-primary/30 bg-brand-surface text-brand-deep'
                              : 'border-border-strong bg-subsurface text-text-secondary'
                      }`}>
                        {entry.action}
                      </span>
                    </td>
                    <td className={`${TD} font-mono text-xs text-text-secondary`}>{entry.object}</td>
                    <td className={TD}>
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium ${
                        entry.result === 'Thành công'
                          ? 'border-normal/30 bg-normal-bg text-normal-deep'
                          : 'border-critical-border bg-critical-bg text-critical-text'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${entry.result === 'Thành công' ? 'bg-normal' : 'bg-critical'}`} />
                        {entry.result}
                      </span>
                    </td>
                    <td className={TD}>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="whitespace-nowrap"
                        onClick={() => setSelectedEntry(entry)}
                      >
                        <Eye aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
                        Xem Diff JSON
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-border-subtle p-3">
          <Notice tone="info">
            <strong>Quy tắc an ninh:</strong> Nhật ký kiểm toán có tính bất biến Append-Only, không thể sửa xóa.
          </Notice>
        </div>
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={filteredEvents.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setPage(1)
          }}
          pageSizeOptions={[6, 12, 24, 48]}
          itemLabel="sự kiện"
        />
      </div>

      {selectedEntry && <AuditDrawer entry={selectedEntry} onClose={() => setSelectedEntry(null)} />}
    </>
  )
}

function ForensicExport() {
  const [exportType, setExportType] = useState('json')
  const [scanComplete, setScanComplete] = useState(true)
  const [scanFrom, setScanFrom] = useState('2026-10-01')
  const [scanTo, setScanTo] = useState('2026-10-05')
  const [exportPage, setExportPage] = useState(1)
  const [exportPageSize, setExportPageSize] = useState(5)
  const totalExportPages = Math.max(1, Math.ceil(EXPORTS.length / exportPageSize))
  const paginatedExports = useMemo(() => {
    const start = (exportPage - 1) * exportPageSize
    return EXPORTS.slice(start, start + exportPageSize)
  }, [exportPage, exportPageSize])

  return (
    <div>
      <div className="mb-5">
        <div className="flex items-center gap-2 font-heading text-xs font-semibold text-role-paraclinical">
          <ShieldCheck aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
          Công cụ pháp y dành cho Quản trị viên
        </div>
        <h1 className="heading-page mt-1 text-2xl font-bold text-text-primary">
          Giám định bảo mật chuỗi băm &amp; Xuất dữ liệu kiểm toán
        </h1>
        <p className="mt-1 text-sm text-text-muted">Xác minh tính toàn vẹn và tạo gói chứng cứ kiểm toán có ký số.</p>
      </div>

      <div className="space-y-4">
        <section className="admin-panel-elevate rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
          <div className="mb-4">
            <h2 className="heading-section text-text-primary">Giám định chuỗi băm liên hoàn</h2>
            <p className="caption-meta mt-1 text-text-muted">Đối chiếu từng khối nhật ký với mã băm của khối liền trước.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Calendar aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="date"
                className={`${FILTER_CONTROL} pl-9`}
                value={scanFrom}
                onChange={(e) => setScanFrom(e.target.value)}
                aria-label="Từ ngày quét chuỗi băm"
              />
            </div>
            <div className="relative flex-1">
              <Calendar aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="date"
                className={`${FILTER_CONTROL} pl-9`}
                value={scanTo}
                onChange={(e) => setScanTo(e.target.value)}
                aria-label="Đến ngày quét chuỗi băm"
              />
            </div>
            <Button variant="primary" onClick={() => setScanComplete(true)}>
              <RefreshCw aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
              Bắt đầu quét toàn vẹn chuỗi
            </Button>
          </div>
          {scanComplete && (
            <div className="mt-4">
              <Notice tone="success">
                <div className="font-semibold">Trạng thái: 100% Chuỗi toàn vẹn</div>
                <p className="mt-1 text-sm leading-6">
                  Đã kiểm tra 34.520 khối liên hoàn theo công thức{' '}
                  <span className="font-mono text-xs font-semibold">Hash[n] = SHA256(Payload[n] || Hash[n-1])</span>.
                </p>
              </Notice>
            </div>
          )}
        </section>

        <section className="admin-panel-elevate rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs">
          <div className="mb-4">
            <h2 className="heading-section text-text-primary">Xuất gói dữ liệu pháp y</h2>
            <p className="caption-meta mt-1 text-text-muted">Mọi lần xuất đều được ghi nhận và gắn mã kiểm tra SHA-256.</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
            <div>
              <FieldLabel>Định dạng bảo mật</FieldLabel>
              <div className="flex min-h-10 flex-wrap items-center gap-4 rounded-lg border border-border-strong bg-surface px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-text-secondary">
                  <input checked={exportType === 'json'} name="export-type" onChange={() => setExportType('json')} type="radio" />
                  JSON có ký số RSA
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-text-secondary">
                  <input checked={exportType === 'zip'} name="export-type" onChange={() => setExportType('zip')} type="radio" />
                  ZIP mã hóa AES-256
                </label>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="forensic-reason">Mục đích xuất</FieldLabel>
              <TextInput id="forensic-reason" placeholder="Nhập lý do hoặc mã yêu cầu..." />
            </div>
            <Button variant="primary">
              <Download aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
              Ký số &amp; Tải về bảo mật
            </Button>
          </div>
        </section>

        <ReportPanel
          title="Các gói xuất gần đây"
          subtitle="Lịch sử tệp kiểm toán đã ký số hoặc mã hóa."
        >
          <table className="w-full min-w-[920px] text-sm">
            <thead>
              <tr className="bg-subsurface">
                {['Mã gói xuất', 'Thời gian', 'Người thực hiện', 'Định dạng', 'Khoảng dữ liệu', 'Mã kiểm tra SHA-256', 'Trạng thái'].map((heading) => (
                  <th className={TH} key={heading}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedExports.map((item) => (
                <tr className={`${TR_HOVER} last:border-0`} key={item.id}>
                  <td className={`${TD} font-mono text-xs font-semibold text-brand-deep`}>{item.id}</td>
                  <td className={`${TD} font-mono text-xs text-text-muted`}>{item.time}</td>
                  <td className={`${TD} font-medium text-text-primary`}>{item.actor}</td>
                  <td className={`${TD} text-xs text-text-secondary`}>{item.format}</td>
                  <td className={`${TD} font-mono text-xs text-text-secondary`}>{item.scope}</td>
                  <td className={`${TD} font-mono text-xs text-role-paraclinical`}>{item.checksum}</td>
                  <td className={TD}>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-normal/30 bg-normal-bg px-2 py-1 text-xs font-medium text-normal-deep">
                      <span className="h-1.5 w-1.5 rounded-full bg-normal" />
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination
            currentPage={exportPage}
            totalPages={totalExportPages}
            totalItems={EXPORTS.length}
            pageSize={exportPageSize}
            onPageChange={setExportPage}
            onPageSizeChange={(size) => {
              setExportPageSize(size)
              setExportPage(1)
            }}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="gói xuất"
          />
        </ReportPanel>
      </div>
    </div>
  )
}

export default function AuditLogPage({ enableForensics = false }: Props) {
  const [section, setSection] = useState<'logs' | 'forensic'>('logs')

  return (
    <section>
      {enableForensics && (
        <div className="mb-5 inline-flex rounded-lg border border-border-subtle bg-surface p-1 shadow-clinical-xs">
          <button
            className={`cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition-colors ${section === 'logs' ? 'bg-brand-surface text-brand-deep' : 'text-text-muted hover:text-text-primary'}`}
            onClick={() => setSection('logs')}
            type="button"
          >
            Nhật ký kiểm toán
          </button>
          <button
            className={`cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition-colors ${section === 'forensic' ? 'bg-brand-surface text-brand-deep' : 'text-text-muted hover:text-text-primary'}`}
            onClick={() => setSection('forensic')}
            type="button"
          >
            Giám định &amp; Xuất pháp y
          </button>
        </div>
      )}
      {section === 'logs' ? <AuditTable /> : <ForensicExport />}
    </section>
  )
}
