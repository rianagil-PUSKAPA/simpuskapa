import Excel from 'exceljs'
import saveAs from 'file-saver'
import { paymentRequestApi, programApi, vendorExternalApi } from '@/utils/apiRequestHelper'
import { PRDetailResponse } from '@sdk'

type DynamicRecord = Record<string, any>
type OwnershipType = 'PROGRAM' | 'INTERNAL'

type ProgramInfo = {
  ownership: OwnershipType
  projectName: string
}

type SummaryRow = {
  activityNumber: string
  activityName: string
  vendorName: string
  totalPaymentRequest: number
  tax: number
  totalAmount: number
}

type ProjectSummaryGroup = {
  programId: string
  projectName: string
  rows: SummaryRow[]
}

type LookupCache = {
  programs: Map<string, Promise<ProgramInfo>>
  vendors: Map<string, Promise<string>>
  travelExpenses: Map<string, Promise<boolean>>
}

const createLookupCache = (): LookupCache => ({
  programs: new Map(),
  vendors: new Map(),
  travelExpenses: new Map(),
})

const getCached = <T>(cache: Map<string, Promise<T>>, key: string, loader: () => Promise<T>): Promise<T> => {
  const existing = cache.get(key)
  if (existing) return existing

  const request = loader().catch((error) => {
    cache.delete(key)
    throw error
  })

  cache.set(key, request)
  return request
}

const toNumber = (value: unknown): number => {
  const numberValue = Number(value)
  return Number.isFinite(numberValue) ? numberValue : 0
}

const parseAdditionalData = (value: unknown): DynamicRecord => {
  if (value && typeof value === 'object') return value as DynamicRecord

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }

  return {}
}

const mapWithConcurrency = async <T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const results = new Array<R>(items.length)
  let cursor = 0

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = cursor++
      if (index >= items.length) return
      results[index] = await mapper(items[index], index)
    }
  })

  await Promise.all(workers)
  return results
}

const getProgramInfo = (programId: string, cache: LookupCache): Promise<ProgramInfo> =>
  getCached(cache.programs, programId, async () => {
    const response = await programApi.programControllerGetProgramDetail(programId)
    const program = response.data?.data

    const ownership = String(program?.program_ownership_type || '').toUpperCase()
    const projectName = String(program?.program_name || '').trim()

    if (ownership !== 'PROGRAM' && ownership !== 'INTERNAL') {
      throw new Error(`Program ${programId} memiliki jenis kepemilikan yang tidak dikenali.`)
    }

    if (!projectName) {
      throw new Error(`Nama Project tidak ditemukan untuk program ${programId}.`)
    }

    return {
      ownership: ownership as OwnershipType,
      projectName,
    }
  })

const getVendorName = (vendorId: string, cache: LookupCache): Promise<string> => {
  if (!vendorId) return Promise.resolve('-')

  return getCached(cache.vendors, vendorId, async () => {
    const response = await vendorExternalApi.vendorControllerGetVendorDetail(vendorId)
    const information = response.data?.data?.vendor_information as Record<string, unknown> | undefined

    const name = information?.name
    return typeof name === 'string' && name.trim() ? name.trim() : '-'
  })
}

const hasTravelExpense = (rfId: string, cache: LookupCache): Promise<boolean> => {
  if (!rfId) return Promise.resolve(false)

  return getCached(cache.travelExpenses, rfId, async () => {
    const response = await paymentRequestApi.pRControllerGetListPaymentRequest(undefined, rfId, 'travel-expense')
    return (response.data?.data || []).length > 0
  })
}

/**
 * Mengikuti perhitungan transfer_amount di backend pr.service.ts.
 * Nilai request di sini merupakan nilai sebelum pajak yang dipisahkan
 * ke kolom Pajak.
 */
const calculateBudget = (
  paymentType: string,
  budget: DynamicRecord,
  rfHasTravelExpense: boolean,
): { request: number; tax: number } => {
  const qty = toNumber(budget.qty)
  const pkgQty = toNumber(budget.pkg_qty)
  const unitCost = toNumber(budget.unit_cost_value)
  const baseAmount = qty * pkgQty * unitCost
  const taxAmount = toNumber(budget.tax_amount)
  const additional = parseAdditionalData(budget.additional_data)

  switch (paymentType) {
    case 'payment-request':
      return { request: baseAmount, tax: taxAmount }

    case 'advance-payment-request':
      return {
        request: toNumber(budget.advance_payment_total),
        tax: 0,
      }

    case 'advance-perdiem-fee':
      return {
        request: toNumber(budget.advance_payment_total) + (rfHasTravelExpense ? 0 : baseAmount),
        tax: 0,
      }

    case 'advance-payment-statement':
      return {
        request: baseAmount - toNumber(budget.advance_payment_total),
        tax: 0,
      }

    case 'travel-expense': {
      if (Object.prototype.hasOwnProperty.call(additional, 'total_expenses_real')) {
        return {
          request: toNumber(additional.total_expenses_real),
          tax: taxAmount,
        }
      }

      if (Object.prototype.hasOwnProperty.call(additional, 'static_data')) {
        const staticData = additional.static_data
        const staticRows: DynamicRecord[] = Array.isArray(staticData)
          ? staticData
          : staticData && typeof staticData === 'object'
          ? Object.values(staticData as DynamicRecord)
          : []

        const totalExpenses =
          toNumber(budget.total_expenses) + staticRows.reduce((sum, item) => sum + toNumber(item?.total), 0)

        const apf = toNumber(additional.apf)
        const thirdItem = staticData && typeof staticData === 'object' ? (staticData as DynamicRecord)['3'] : undefined

        const travellerTaxRate = toNumber(additional.traveller_perdiem_tax)
        const taxBenchmark = toNumber(additional.tax_benchmark)

        const matchesTaxBenchmark = thirdItem && Math.abs(toNumber(thirdItem.tax)) === Math.abs(taxBenchmark)

        const perdiemTax = matchesTaxBenchmark
          ? qty * unitCost * (pkgQty - toNumber(thirdItem.pkg_qty)) * (travellerTaxRate / 100)
          : qty * unitCost * pkgQty * (travellerTaxRate / 100)

        return {
          request: totalExpenses - apf,
          tax: taxAmount + perdiemTax,
        }
      }

      return {
        request: toNumber(budget.total_expenses),
        tax: taxAmount,
      }
    }

    default:
      throw new Error(`Tipe pembayaran ${paymentType || '(kosong)'} belum didukung oleh export.`)
  }
}

const buildActivityRows = (
  payment: PRDetailResponse['data'],
  vendorName: string,
  rfHasTravelExpense: boolean,
): SummaryRow[] => {
  const paymentType = String(payment.payment_type || '')
  const projects = (payment.projects || []) as unknown as DynamicRecord[]
  const rows: SummaryRow[] = []

  for (const project of projects) {
    const activities = Array.isArray(project.activities) ? project.activities : []

    for (const activity of activities) {
      const budgets = Array.isArray(activity.budgets) ? activity.budgets : []
      if (budgets.length === 0) continue

      let totalPaymentRequest = 0
      let tax = 0

      for (const budget of budgets) {
        const amount = calculateBudget(paymentType, budget, rfHasTravelExpense)
        totalPaymentRequest += amount.request
        tax += amount.tax
      }

      rows.push({
        activityNumber: String(activity.code || activity.id || '-'),
        activityName: String(payment.description || activity.description || '-'),
        vendorName,
        totalPaymentRequest,
        tax,
        totalAmount: totalPaymentRequest - tax,
      })
    }
  }

  if (rows.length === 0) {
    throw new Error(`Payment ${payment.number || payment.id} tidak memiliki rincian activity/budget.`)
  }

  const calculatedTotal = rows.reduce((sum, row) => sum + row.totalAmount, 0)
  const expectedTotal = toNumber(payment.transfer_amount)

  if (
    payment.transfer_amount !== undefined &&
    payment.transfer_amount !== null &&
    Math.abs(calculatedTotal - expectedTotal) > 0.000001
  ) {
    throw new Error(
      `Rekonsiliasi gagal untuk ${payment.number || payment.id}. ` +
        `Hasil rincian activity=${calculatedTotal}; nilai backend=${expectedTotal}. ` +
        `File tidak dibuat agar laporan tidak keliru.`,
    )
  }

  return rows
}

const loadPaidPaymentDetails = async (programId?: string): Promise<PRDetailResponse[]> => {
  const response = await paymentRequestApi.pRControllerGetListPaymentRequest(
    programId,
    undefined,
    undefined,
    undefined,
    undefined,
    'paid',
  )

  const paidPayments = (response.data?.data || []).filter((payment) => Boolean(payment.paid_at))

  if (paidPayments.length === 0) {
    throw new Error('Tidak ada payment berstatus Paid untuk diexport.')
  }

  return mapWithConcurrency(paidPayments, 6, async (payment) => {
    const detailResponse = await paymentRequestApi.pRControllerGetDetailPaymentRequest(payment.id)

    const detail = detailResponse.data

    if (!detail?.data?.paid_at) {
      throw new Error(`Payment ${payment.id} tidak memiliki status Paid pada detail.`)
    }

    return detail
  })
}

const buildPaymentResult = async (detail: PRDetailResponse, cache: LookupCache, fallbackProgramId?: string) => {
  const payment = detail.data
  const programId = payment.program_id || fallbackProgramId

  if (!programId) {
    throw new Error(`Program ID tidak ditemukan pada payment ${payment.number || payment.id}.`)
  }

  const programInfo = await getProgramInfo(programId, cache)
  const vendorName = await getVendorName(payment.vendor_id, cache)

  const rfHasTravelExpense =
    payment.payment_type === 'advance-perdiem-fee' ? await hasTravelExpense(payment.rf_id, cache) : false

  const rows = buildActivityRows(payment, vendorName, rfHasTravelExpense)

  return {
    programId,
    projectName: programInfo.projectName,
    ownership: programInfo.ownership,
    rows,
  }
}

const addWorksheet = (
  workbook: Excel.Workbook,
  sheetName: string,
  title: string,
  groups: ProjectSummaryGroup[],
  showProjectSections: boolean,
) => {
  const worksheet = workbook.addWorksheet(sheetName)

  worksheet.columns = [{ width: 19 }, { width: 55 }, { width: 32 }, { width: 27 }, { width: 21 }, { width: 25 }]

  // Main title appears once at the very top of the worksheet.
  const titleRow = worksheet.addRow([title])
  worksheet.mergeCells(`A${titleRow.number}:F${titleRow.number}`)
  titleRow.height = 32
  titleRow.font = {
    bold: true,
    size: 15,
    color: { argb: 'FF333333' },
  }
  titleRow.alignment = {
    vertical: 'middle',
    horizontal: 'left',
  }
  titleRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFE7C2' },
  }

  const headerRow = worksheet.addRow([
    'No Activity',
    'Activity Name',
    'Nama Vendor',
    'Total Payment Request',
    'Pajak',
    'Total Amount',
  ])

  headerRow.height = 30
  headerRow.font = { bold: true, color: { argb: 'FF333333' } }
  headerRow.alignment = {
    vertical: 'middle',
    horizontal: 'center',
    wrapText: true,
  }
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFF0C6' },
  }

  let totalRequest = 0
  let totalTax = 0
  let totalAmount = 0

  for (const group of groups) {
    // Global export contains multiple projects. Show each project name
    // once as a merged section heading instead of repeating it per row.
    if (showProjectSections) {
      const projectTitleRow = worksheet.addRow([group.projectName])
      worksheet.mergeCells(`A${projectTitleRow.number}:F${projectTitleRow.number}`)
      projectTitleRow.font = { bold: true, color: { argb: 'FF333333' } }
      projectTitleRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFE7C2' },
      }
      projectTitleRow.alignment = { vertical: 'middle' }
    }

    for (const item of group.rows) {
      worksheet.addRow([
        item.activityNumber,
        item.activityName,
        item.vendorName,
        item.totalPaymentRequest,
        item.tax,
        item.totalAmount,
      ])

      totalRequest += item.totalPaymentRequest
      totalTax += item.tax
      totalAmount += item.totalAmount
    }
  }

  const totalRow = worksheet.addRow(['', 'TOTAL', '', totalRequest, totalTax, totalAmount])

  totalRow.font = { bold: true, color: { argb: 'FF333333' } }
  totalRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFE7C2' },
  }
  totalRow.alignment = { vertical: 'middle' }

  // Preserve numeric precision while displaying Rupiah.
  for (const column of [4, 5, 6]) {
    worksheet.getColumn(column).numFmt = '"Rp" #,##0.########;[Red]-"Rp" #,##0.########'
    worksheet.getColumn(column).alignment = {
      vertical: 'middle',
      horizontal: 'right',
    }
  }

  worksheet.getColumn(1).alignment = {
    vertical: 'middle',
    horizontal: 'center',
  }

  worksheet.getColumn(2).alignment = {
    vertical: 'middle',
    wrapText: true,
  }

  worksheet.getColumn(3).alignment = {
    vertical: 'middle',
    wrapText: true,
  }

  worksheet.views = [{ state: 'frozen', ySplit: 2 }]

  worksheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      }
    })
  })

  return worksheet
}

const saveWorkbook = async (workbook: Excel.Workbook, fileName: string) => {
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  saveAs(blob, fileName)
}

const dateStamp = () => new Date().toISOString().slice(0, 10)

export const exportAllPaidPaymentSummary = async () => {
  const details = await loadPaidPaymentDetails()
  const cache = createLookupCache()

  const results = await mapWithConcurrency(details, 6, (detail) => buildPaymentResult(detail, cache))

  const projectGroups: ProjectSummaryGroup[] = []
  const internalGroups: ProjectSummaryGroup[] = []

  const appendGroup = (target: ProjectSummaryGroup[], result: Awaited<ReturnType<typeof buildPaymentResult>>) => {
    let group = target.find((item) => item.programId === result.programId)

    if (!group) {
      group = {
        programId: result.programId,
        projectName: result.projectName,
        rows: [],
      }
      target.push(group)
    }

    group.rows.push(...result.rows)
  }

  for (const result of results) {
    if (result.ownership === 'INTERNAL') {
      appendGroup(internalGroups, result)
    } else {
      appendGroup(projectGroups, result)
    }
  }

  const workbook = new Excel.Workbook()
  workbook.creator = 'SIM PUSKAPA'

  // Required order: PROJECT first, INTERNAL second.
  addWorksheet(workbook, 'PROJECT', 'PROJECT — PAID PAYMENT SUMMARY', projectGroups, true)

  addWorksheet(workbook, 'INTERNAL', 'INTERNAL — PAID PAYMENT SUMMARY', internalGroups, true)

  await saveWorkbook(workbook, `Paid_Payment_Summary_All_Projects_${dateStamp()}.xlsx`)
}

export const exportProjectPaidPaymentSummary = async (programId: string) => {
  if (!programId) throw new Error('Project ID tidak ditemukan.')

  const details = await loadPaidPaymentDetails(programId)
  const cache = createLookupCache()
  const projectInfo = await getProgramInfo(programId, cache)

  const results = await mapWithConcurrency(details, 6, (detail) => buildPaymentResult(detail, cache, programId))

  const rows: SummaryRow[] = []

  for (const result of results) {
    if (result.ownership !== projectInfo.ownership || result.projectName !== projectInfo.projectName) {
      throw new Error('Klasifikasi atau nama program tidak konsisten pada data payment.')
    }

    rows.push(...result.rows)
  }

  const workbook = new Excel.Workbook()
  workbook.creator = 'SIM PUSKAPA'

  const sheetName = projectInfo.ownership === 'INTERNAL' ? 'INTERNAL' : 'PROJECT'

  // The project name is displayed once at the top, not as a table column.
  addWorksheet(
    workbook,
    sheetName,
    projectInfo.projectName,
    [
      {
        programId,
        projectName: projectInfo.projectName,
        rows,
      },
    ],
    false,
  )

  const safeProjectName = projectInfo.projectName
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 100)

  await saveWorkbook(workbook, `Paid_Payment_Summary_${safeProjectName}_${dateStamp()}.xlsx`)
}
