import { BadRequestException, Injectable } from '@nestjs/common'
import { HolidayCalendarStatus, HolidayEventCategory } from '@prisma/client'
import { CommonPrismaClient } from '@server/common/prisma.client'
import { v4 as uuidv4 } from 'uuid'

export type HolidayCalendarEventInput = {
  date: string
  name: string
  category: HolidayEventCategory
}

export type SaveHolidayCalendarInput = {
  status: HolidayCalendarStatus
  source_document_name?: string | null
  source_document_url?: string | null
  issued_at?: string | null
  notes?: string | null
  events: HolidayCalendarEventInput[]
}

@Injectable()
export class HolidayCalendarService {
  constructor(private readonly prisma: CommonPrismaClient) {}

  private parseDateOnly(value: string, fieldName: string): Date {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(`Invalid ${fieldName}. Use YYYY-MM-DD.`)
    }

    const parsed = new Date(`${value}T00:00:00.000Z`)
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException(`Invalid ${fieldName}.`)
    }
    return parsed
  }

  private validateYear(year: number): number {
    if (!Number.isInteger(year) || year < 1900 || year > 2200) {
      throw new BadRequestException('Calendar year must be between 1900 and 2200')
    }
    return year
  }

  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10)
  }

  private mapEvent(event: any, calendar: any) {
    return {
      id: event.id,
      date: this.formatDate(event.date),
      name: event.name,
      category: event.category,
      year: calendar.year,
      source: calendar.source_document_name || 'Official government calendar',
      sourceUrl: calendar.source_document_url || '',
    }
  }

  async getPublicCalendar(startDate: string, endDate: string) {
    const start = this.parseDateOnly(startDate, 'start_date')
    const end = this.parseDateOnly(endDate, 'end_date')
    if (start.getTime() > end.getTime()) {
      throw new BadRequestException('start_date must be before or equal to end_date')
    }

    const startYear = start.getUTCFullYear()
    const endYear = end.getUTCFullYear()
    if (endYear - startYear > 1) {
      throw new BadRequestException('Holiday calendar range cannot exceed two calendar years')
    }

    const calendars = await this.prisma.holiday_calendar_year.findMany({
      where: { year: { gte: startYear, lte: endYear } },
      include: {
        events: {
          where: { date: { gte: start, lte: end } },
          orderBy: { date: 'asc' },
        },
      },
      orderBy: { year: 'asc' },
    })

    const calendarByYear = new Map<number, (typeof calendars)[number]>()
    calendars.forEach((calendar) => calendarByYear.set(calendar.year, calendar))
    const years = Array.from({ length: endYear - startYear + 1 }, (_, index) => {
      const year = startYear + index
      const calendar = calendarByYear.get(year)
      const isOfficial = calendar?.status === HolidayCalendarStatus.official
      return {
        year,
        status: calendar?.status || HolidayCalendarStatus.awaiting_official,
        source_document_name: isOfficial ? calendar?.source_document_name || null : null,
        source_document_url: isOfficial ? calendar?.source_document_url || null : null,
        issued_at: isOfficial && calendar?.issued_at ? this.formatDate(calendar.issued_at) : null,
        verified_at: isOfficial && calendar?.verified_at ? calendar.verified_at.toISOString() : null,
      }
    })

    const events = calendars
      .filter((calendar) => calendar.status === HolidayCalendarStatus.official)
      .flatMap((calendar) => calendar.events.map((event) => this.mapEvent(event, calendar)))

    return { years, events }
  }

  async getYearForAdmin(year: number) {
    this.validateYear(year)
    const calendar = await this.prisma.holiday_calendar_year.findUnique({
      where: { year },
      include: { events: { orderBy: { date: 'asc' } } },
    })

    if (!calendar) {
      return {
        year,
        status: HolidayCalendarStatus.awaiting_official,
        source_document_name: null,
        source_document_url: null,
        issued_at: null,
        verified_at: null,
        notes: null,
        events: [],
      }
    }

    return {
      year: calendar.year,
      status: calendar.status,
      source_document_name: calendar.source_document_name,
      source_document_url: calendar.source_document_url,
      issued_at: calendar.issued_at ? this.formatDate(calendar.issued_at) : null,
      verified_at: calendar.verified_at ? calendar.verified_at.toISOString() : null,
      notes: calendar.notes,
      events: calendar.events.map((event) => this.mapEvent(event, calendar)),
    }
  }

  async saveYear(year: number, input: SaveHolidayCalendarInput, actorId?: string) {
    this.validateYear(year)
    if (!input || !Object.values(HolidayCalendarStatus).includes(input.status)) {
      throw new BadRequestException('A valid holiday calendar status is required')
    }
    if (!Array.isArray(input.events)) {
      throw new BadRequestException('events must be an array')
    }

    const sourceName = typeof input.source_document_name === 'string' ? input.source_document_name.trim() : ''
    const sourceUrl = typeof input.source_document_url === 'string' ? input.source_document_url.trim() : ''
    if (sourceUrl) {
      let sourceHost = ''
      try {
        sourceHost = new URL(sourceUrl).hostname
      } catch {
        throw new BadRequestException('The official document URL is invalid')
      }
      if (!/^https:\/\//i.test(sourceUrl) || !/(^|\\.)go\\.id$/i.test(sourceHost)) {
        throw new BadRequestException('The official document URL must use an HTTPS government .go.id domain')
      }
    }

    let issuedAt: Date | null = null
    if (input.issued_at) {
      issuedAt = this.parseDateOnly(input.issued_at, 'issued_at')
    }

    if (input.status === HolidayCalendarStatus.official) {
      if (!sourceName || !sourceUrl || !issuedAt) {
        throw new BadRequestException(
          'An Official calendar requires the SKB document name, HTTPS source URL, and issue date',
        )
      }
      if (input.events.length === 0) {
        throw new BadRequestException('An Official calendar must contain at least one holiday event')
      }
    }

    if (input.status === HolidayCalendarStatus.awaiting_official && input.events.length > 0) {
      throw new BadRequestException('Save unverified dates as Draft until the official SKB is confirmed')
    }

    const normalizedEvents = input.events.map((event) => {
      if (!event || typeof event !== 'object') {
        throw new BadRequestException('Every event must be a valid object')
      }
      const eventDate = this.parseDateOnly(event.date, 'event date')
      if (eventDate.getUTCFullYear() !== year) {
        throw new BadRequestException(`Event date ${event.date} does not belong to year ${year}`)
      }
      if (typeof event.name !== 'string' || !event.name.trim() || event.name.trim().length > 255) {
        throw new BadRequestException('Every event must have a name between 1 and 255 characters')
      }
      if (!Object.values(HolidayEventCategory).includes(event.category)) {
        throw new BadRequestException('Every event must use a supported holiday category')
      }
      return {
        date: eventDate,
        name: event.name.trim(),
        category: event.category,
      }
    })

    const uniqueEvents = new Set(normalizedEvents.map((event) => `${this.formatDate(event.date)}:${event.category}`))
    if (uniqueEvents.size !== normalizedEvents.length) {
      throw new BadRequestException('A holiday category cannot be entered more than once on the same date')
    }

    await this.prisma.$transaction(async (transaction) => {
      const calendar = await transaction.holiday_calendar_year.upsert({
        where: { year },
        create: {
          year,
          status: input.status,
          source_document_name: sourceName || null,
          source_document_url: sourceUrl || null,
          issued_at: issuedAt,
          verified_at: input.status === HolidayCalendarStatus.official ? new Date() : null,
          verified_by: input.status === HolidayCalendarStatus.official ? actorId || null : null,
          notes: typeof input.notes === 'string' ? input.notes.trim() || null : null,
        },
        update: {
          status: input.status,
          source_document_name: sourceName || null,
          source_document_url: sourceUrl || null,
          issued_at: issuedAt,
          verified_at: input.status === HolidayCalendarStatus.official ? new Date() : null,
          verified_by: input.status === HolidayCalendarStatus.official ? actorId || null : null,
          notes: input.notes?.trim() || null,
        },
      })

      await transaction.holiday_calendar_event.deleteMany({ where: { calendar_id: calendar.id } })
      if (normalizedEvents.length > 0) {
        await transaction.holiday_calendar_event.createMany({
          data: normalizedEvents.map((event) => ({
            id: uuidv4(),
            calendar_id: calendar.id,
            date: event.date,
            name: event.name,
            category: event.category,
          })),
        })
      }
    })

    return this.getYearForAdmin(year)
  }
}
