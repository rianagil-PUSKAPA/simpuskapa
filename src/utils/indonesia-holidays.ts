export type IndonesiaHolidayCategory = 'national_holiday' | 'collective_leave'
export type HolidayCalendarStatus = 'awaiting_official' | 'draft' | 'official'

export type IndonesiaHoliday = {
  id: string
  date: string
  name: string
  category: IndonesiaHolidayCategory
  year: number
  source: string
  sourceUrl: string
}

export type HolidayCalendarYear = {
  year: number
  status: HolidayCalendarStatus
  source_document_name: string | null
  source_document_url: string | null
  issued_at: string | null
  verified_at: string | null
  notes?: string | null
}

export type HolidayCalendarEventInput = {
  date: string
  name: string
  category: IndonesiaHolidayCategory
}

export type SaveHolidayCalendarInput = {
  status: HolidayCalendarStatus
  source_document_name: string
  source_document_url: string
  issued_at: string
  notes: string
  events: HolidayCalendarEventInput[]
}

export type HolidayCalendarResponse = {
  years: HolidayCalendarYear[]
  events: IndonesiaHoliday[]
}

export type HolidayCalendarAdminResponse = HolidayCalendarYear & {
  events: IndonesiaHoliday[]
}
