/* eslint-disable tailwindcss/no-custom-classname */
import { AvatarLabelGroup } from '@/components/AvatarLabelGroup'
import { Badge } from '@/components/Badge'
import { Drawer } from '@/components/Drawer'
import { FilePreview } from '@/components/FilePreview'
import { AlarmClockOffIcon } from '@/components/icon/AlarmClockOffIcon'
import { ChevronLeftIcon } from '@/components/icon/ChevronLeftIcon'
import { ChevronRightIcon } from '@/components/icon/ChevronRightIcon'
import { Combobox } from '@/components/ui/combobox'
import { cn } from '@/lib/utils'
import { TimeoffCalendarView } from '@/layout/timeoff-list/TimeoffCalendarView'
import { DEPARTMENT_OPTIONS, LEAVE_TYPE } from '@/utils/constant'
import { getHolidayCalendar } from '@/utils/apiRequestHelper'
import type { HolidayCalendarYear, IndonesiaHoliday } from '@/utils/indonesia-holidays'
import { titleCase } from '@/utils/globalHelper'
import { HolidayCalendarManager } from './HolidayCalendarManager'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import { Dispatch, SetStateAction, useEffect, useMemo, useRef, useState } from 'react'
import { TimeOffRow } from 'sdk/api'

type CalendarView = 'month' | 'week' | 'list'
type Props = {
  employeeTimeoffData: TimeOffRow[]
  employeeTimeoffIsMutating: boolean
  handleDateRangePicker: (date: Date[]) => void
  filtrationDate: Date[]
  setFiltrationDate: Dispatch<SetStateAction<Date[]>>
  wallFilterStart: string
  canManageHolidayCalendar?: boolean
}
type CalendarListEvent =
  | { type: 'holiday'; date: string; holiday: IndonesiaHoliday }
  | { type: 'timeoff'; date: string; item: TimeOffRow }

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const LEAVE_OPTIONS = [...Object.keys(LEAVE_TYPE), 'joint_holiday']
const getMonthRange = (date: Dayjs): Date[] => [date.startOf('month').toDate(), date.endOf('month').toDate()]
const getWeekRange = (date: Dayjs): Date[] => {
  const monday = date.startOf('day').subtract((date.day() + 6) % 7, 'day')
  return [monday.toDate(), monday.add(4, 'day').toDate()]
}
const getCalendarStart = (date: Dayjs): Dayjs => {
  const firstDay = date.startOf('month')
  return firstDay.subtract((firstDay.day() + 6) % 7, 'day')
}
const dateKey = (date: Dayjs): string => date.format('YYYY-MM-DD')
const getHolidayColor = (category: IndonesiaHoliday['category']): string =>
  category === 'national_holiday'
    ? 'border-rose-200 bg-rose-50 text-rose-700'
    : 'border-violet-200 bg-violet-50 text-violet-700'

const getTimeOffColor = (leaveType: string | null | undefined): string => {
  const colors: Record<string, string> = {
    annual: 'border-orange-200 bg-orange-50 text-orange-800',
    sick_certified: 'border-red-200 bg-red-50 text-red-700',
    sick_uncertified: 'border-amber-200 bg-amber-50 text-amber-800',
    special: 'border-sky-200 bg-sky-50 text-sky-700',
    compensatory: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    maternity: 'border-pink-200 bg-pink-50 text-pink-700',
    paternity: 'border-cyan-200 bg-cyan-50 text-cyan-700',
    work_remotely: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    isolation: 'border-purple-200 bg-purple-50 text-purple-700',
    caregiving: 'border-lime-200 bg-lime-50 text-lime-800',
    joint_holiday: 'border-teal-200 bg-teal-50 text-teal-800',
  }

  return colors[leaveType || ''] || 'border-gray-200 bg-gray-50 text-gray-700'
}

const getFileReference = (value: unknown): string => {
  if (typeof value === 'string') return value.trim()

  if (Array.isArray(value)) {
    for (const item of value) {
      const reference = getFileReference(item)
      if (reference) return reference
    }
    return ''
  }

  if (value && typeof value === 'object') {
    const file = value as Record<string, unknown>
    for (const key of ['file_path', 'path', 'url', 'file_name', 'filename', 'name']) {
      const reference = getFileReference(file[key])
      if (reference) return reference
    }
  }

  return ''
}

export const IntegratedTimeoffCalendar = ({
  employeeTimeoffData,
  employeeTimeoffIsMutating,
  handleDateRangePicker,
  filtrationDate,
  setFiltrationDate,
  wallFilterStart,
  canManageHolidayCalendar = false,
}: Props) => {
  const [activeView, setActiveView] = useState<CalendarView>('month')
  const [selectedDate, setSelectedDate] = useState<Dayjs>(dayjs())
  const [department, setDepartment] = useState('')
  const [leaveType, setLeaveType] = useState('')
  const [employeeKeyword, setEmployeeKeyword] = useState('')
  const [showEmployeeTimeOff, setShowEmployeeTimeOff] = useState(true)
  const [showNationalHolidays, setShowNationalHolidays] = useState(true)
  const [showCollectiveLeave, setShowCollectiveLeave] = useState(true)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isMoreEventsDrawerOpen, setIsMoreEventsDrawerOpen] = useState(false)
  const [moreEventsDate, setMoreEventsDate] = useState<Dayjs | null>(null)
  const [selectedTimeOff, setSelectedTimeOff] = useState<TimeOffRow | null>(null)
  const [selectedHoliday, setSelectedHoliday] = useState<IndonesiaHoliday | null>(null)
  const [holidays, setHolidays] = useState<IndonesiaHoliday[]>([])
  const [holidayCalendarYears, setHolidayCalendarYears] = useState<HolidayCalendarYear[]>([])
  const [holidayCalendarLoading, setHolidayCalendarLoading] = useState(false)
  const [holidayCalendarError, setHolidayCalendarError] = useState('')
  const [isHolidayCalendarManagerOpen, setIsHolidayCalendarManagerOpen] = useState(false)
  const [holidayCalendarReloadKey, setHolidayCalendarReloadKey] = useState(0)
  const loadedHolidayRangeKey = useRef('')

  useEffect(() => {
    const refreshHolidayCalendar = () => setHolidayCalendarReloadKey((current) => current + 1)
    const intervalId = window.setInterval(refreshHolidayCalendar, 5 * 60 * 1000)

    window.addEventListener('focus', refreshHolidayCalendar)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshHolidayCalendar)
    }
  }, [])

  const monthDate = activeView === 'week' ? selectedDate : dayjs(filtrationDate[0] || selectedDate.toDate())
  const monthStart = monthDate.startOf('month')
  const monthKey = monthStart.format('YYYY-MM')
  const calendarStartKey = getCalendarStart(monthDate).format('YYYY-MM-DD')
  const calendarStart = dayjs(calendarStartKey)
  const calendarDates = useMemo(
    () => Array.from({ length: 42 }, (_, index) => calendarStart.add(index, 'day')),
    [calendarStartKey],
  )

  useEffect(() => {
    let cancelled = false
    setHolidayCalendarLoading(true)
    setHolidayCalendarError('')
    if (loadedHolidayRangeKey.current !== calendarStartKey) {
      setHolidays([])
      setHolidayCalendarYears([])
    }

    getHolidayCalendar(dateKey(calendarStart), dateKey(calendarStart.add(41, 'day')))
      .then((calendar) => {
        if (cancelled) return
        setHolidays(calendar.events || [])
        setHolidayCalendarYears(calendar.years || [])
        loadedHolidayRangeKey.current = calendarStartKey
      })
      .catch((error: any) => {
        if (cancelled) return
        setHolidays([])
        setHolidayCalendarYears([])
        setHolidayCalendarError(
          error?.response?.data?.message || 'Unable to load the official holiday calendar. Please refresh the page.',
        )
      })
      .finally(() => {
        if (!cancelled) setHolidayCalendarLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [calendarStartKey, holidayCalendarReloadKey])

  const holidayByDate = useMemo(
    () =>
      holidays.reduce<Record<string, IndonesiaHoliday[]>>((result, holiday) => {
        if (!result[holiday.date]) result[holiday.date] = []
        result[holiday.date].push(holiday)
        return result
      }, {}),
    [holidays],
  )

  const filteredTimeOff = useMemo(
    () =>
      (employeeTimeoffData || []).filter((item) => {
        const employee = item.employee as any
        const itemDepartment = employee?.contract?.department || ''
        const employeeName = employee?.full_name || ''
        const departmentMatches = !department || itemDepartment === department
        const leaveMatches = !leaveType || item.leave_type === leaveType
        const employeeMatches =
          !employeeKeyword || employeeName.toLowerCase().includes(employeeKeyword.toLowerCase())
        return departmentMatches && leaveMatches && employeeMatches
      }),
    [employeeTimeoffData, department, leaveType, employeeKeyword],
  )

  const monthTimeOff = useMemo(() => {
    const start = dateKey(monthStart)
    const end = dateKey(monthStart.endOf('month'))
    return filteredTimeOff.filter((item) => {
      const itemStart = dayjs(item.start_date).format('YYYY-MM-DD')
      const itemEnd = dayjs(item.end_date).format('YYYY-MM-DD')
      return itemStart <= end && itemEnd >= start
    })
  }, [filteredTimeOff, monthKey])

  const monthHolidays = useMemo(
    () => holidays.filter((holiday) => holiday.date.startsWith(monthKey)),
    [holidays, monthKey],
  )
  const visibleMonthHolidays = monthHolidays.filter((holiday) =>
    holiday.category === 'national_holiday' ? showNationalHolidays : showCollectiveLeave,
  )
  const visibleMonthTimeOff = showEmployeeTimeOff ? monthTimeOff : []

  const calendarListEvents: CalendarListEvent[] = [
    ...visibleMonthHolidays.map((holiday) => ({ type: 'holiday' as const, date: holiday.date, holiday })),
    ...visibleMonthTimeOff.map((item) => {
      const itemStart = dayjs(item.start_date).format('YYYY-MM-DD')
      return {
        type: 'timeoff' as const,
        date: itemStart < monthKey + '-01' ? monthKey + '-01' : itemStart,
        item,
      }
    }),
  ].sort((a, b) => a.date.localeCompare(b.date))

  const employeeCount = new Set(monthTimeOff.map((item) => item.employee_id)).size
  const nationalHolidayCount = monthHolidays.filter((holiday) => holiday.category === 'national_holiday').length
  const collectiveLeaveCount = monthHolidays.filter((holiday) => holiday.category === 'collective_leave').length
  const holidayCalendarYear = holidayCalendarYears.find((calendar) => calendar.year === monthStart.year())
  const holidayCalendarStatus = holidayCalendarYear?.status || 'awaiting_official'
  const hasHolidayCalendar = holidayCalendarStatus === 'official'

  useEffect(() => {
    if (activeView !== 'week' || !filtrationDate[0] || !filtrationDate[1]) return

    const rangeStart = dayjs(filtrationDate[0]).startOf('day')
    const rangeEnd = dayjs(filtrationDate[1]).endOf('day')
    if (selectedDate.isBefore(rangeStart) || selectedDate.isAfter(rangeEnd)) {
      setSelectedDate(rangeStart)
    }
  }, [activeView, filtrationDate, selectedDate])

  const changePeriod = (offset: number) => {
    const nextDate = activeView === 'week' ? selectedDate.add(offset, 'week') : selectedDate.add(offset, 'month')
    setSelectedDate(nextDate)
    setFiltrationDate(activeView === 'week' ? getWeekRange(nextDate) : getMonthRange(nextDate))
  }
  const changeMiniCalendarMonth = (offset: number) => {
    const nextDate = selectedDate.add(offset, 'month')
    setSelectedDate(nextDate)
    setFiltrationDate(activeView === 'week' ? getWeekRange(nextDate) : getMonthRange(nextDate))
  }
  const goToToday = () => {
    const today = dayjs()
    setSelectedDate(today)
    setFiltrationDate(activeView === 'week' ? getWeekRange(today) : getMonthRange(today))
  }
  const switchToMonth = () => {
    setActiveView('month')
    setFiltrationDate(getMonthRange(selectedDate))
  }
  const switchToWeek = () => {
    setActiveView('week')
    setFiltrationDate(getWeekRange(selectedDate))
  }
  const switchToList = () => {
    setActiveView('list')
    setFiltrationDate(getMonthRange(selectedDate))
  }
  const selectCalendarDate = (date: Dayjs) => {
    setSelectedDate(date)
    setFiltrationDate(activeView === 'week' ? getWeekRange(date) : getMonthRange(date))
  }
  const openMoreEvents = (date: Dayjs) => {
    setMoreEventsDate(date)
    setIsMoreEventsDrawerOpen(true)
  }
  const openTimeOff = (item: TimeOffRow) => {
    setIsMoreEventsDrawerOpen(false)
    setSelectedHoliday(null)
    setSelectedTimeOff(item)
    setIsDrawerOpen(true)
  }
  const openHoliday = (holiday: IndonesiaHoliday) => {
    setIsMoreEventsDrawerOpen(false)
    setSelectedTimeOff(null)
    setSelectedHoliday(holiday)
    setIsDrawerOpen(true)
  }
  const eventsForDate = (date: Dayjs) => {
    const key = dateKey(date)
    const holidayEvents = (holidayByDate[key] || []).filter((holiday) =>
      holiday.category === 'national_holiday' ? showNationalHolidays : showCollectiveLeave,
    )
    const timeOffEvents = showEmployeeTimeOff
      ? filteredTimeOff.filter((item) => {
          const start = dayjs(item.start_date).format('YYYY-MM-DD')
          const end = dayjs(item.end_date).format('YYYY-MM-DD')
          return start <= key && end >= key
        })
      : []
    return { holidayEvents, timeOffEvents }
  }

  const weekStartKey = dateKey(dayjs(filtrationDate[0]))
  const weekEndKey = dateKey(dayjs(filtrationDate[1]))
  const weekHolidayEvents = holidays.filter(
    (holiday) =>
      holiday.date >= weekStartKey &&
      holiday.date <= weekEndKey &&
      (holiday.category === 'national_holiday' ? showNationalHolidays : showCollectiveLeave),
  )
  const calendarTitle =
    activeView === 'week'
      ? dayjs(filtrationDate[0]).format('DD MMM') + ' – ' + dayjs(filtrationDate[1]).format('DD MMM YYYY')
      : monthStart.format('MMMM YYYY')

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-gray-900">Integrated HR Calendar</p>
          <p className="text-sm text-gray-500">Employee availability, Indonesian public holidays, and collective leave</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageHolidayCalendar && (
            <button
              type="button"
              onClick={() => setIsHolidayCalendarManagerOpen(true)}
              className="rounded-lg border border-primary-200 bg-white px-3 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-50"
            >
              Manage Holiday Calendar
            </button>
          )}
          <button
            type="button"
            onClick={goToToday}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Today
          </button>
          <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white p-1">
            {([
              { value: 'month', label: 'Month', onClick: switchToMonth },
              { value: 'week', label: 'Week', onClick: switchToWeek },
              { value: 'list', label: 'List', onClick: switchToList },
            ] as const).map((view) => (
              <button
                key={view.value}
                type="button"
                onClick={view.onClick}
                aria-pressed={activeView === view.value}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                  activeView === view.value
                    ? 'bg-primary-600 font-semibold text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-50',
                )}
              >
                {view.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-900">{selectedDate.format('MMMM YYYY')}</p>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => changeMiniCalendarMonth(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-700 shadow-sm hover:bg-gray-50"
              >
                <ChevronLeftIcon className="h-5 w-5 stroke-gray-700" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => changeMiniCalendarMonth(1)}
                className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100"
              >
                <ChevronRightIcon className="h-5 w-5 stroke-gray-700" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {WEEK_DAYS.map((day) => (
              <span key={day} className="py-1 text-center text-[10px] font-semibold uppercase text-gray-400">
                {day.slice(0, 1)}
              </span>
            ))}
            {Array.from({ length: 42 }, (_, index) => {
              const date = getCalendarStart(selectedDate).add(index, 'day')
              return (
                <button
                  type="button"
                  key={dateKey(date)}
                  onClick={() => selectCalendarDate(date)}
                  aria-label={date.format('DD MMMM YYYY')}
                  className={cn(
                    'mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs',
                    !date.isSame(selectedDate, 'month') && 'text-gray-300',
                    date.isSame(dayjs(), 'day') && 'font-bold text-primary-700 ring-1 ring-primary-300',
                    date.isSame(selectedDate, 'day') && 'bg-primary-600 font-semibold text-white',
                  )}
                >
                  {date.date()}
                </button>
              )
            })}
          </div>

          <div className="border-t border-gray-100 pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">My Calendars</p>
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={showEmployeeTimeOff} onChange={(event) => setShowEmployeeTimeOff(event.target.checked)} className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
                <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />
                Employee Time Off
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={showNationalHolidays} onChange={(event) => setShowNationalHolidays(event.target.checked)} className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                National Holidays
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={showCollectiveLeave} onChange={(event) => setShowCollectiveLeave(event.target.checked)} className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
                <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
                Government Collective Leave
              </label>
            </div>
          </div>
          <div className="border-t border-gray-100 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Calendar notes</p>
            <p className="text-xs leading-5 text-gray-500">
              Public holidays and collective leave are displayed from the published government calendar. PUSKAPA's
              working-day and annual-leave policies remain separate.
            </p>
          </div>
        </aside>

        <section className="min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">{calendarTitle}</h2>
              <p className="text-xs text-gray-500">{employeeTimeoffIsMutating ? 'Updating calendar…' : 'Indonesia · WIB'}</p>
            </div>
            {activeView !== 'week' && (
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Previous period" onClick={() => changePeriod(-1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-800 shadow-sm hover:border-gray-400 hover:bg-gray-50">
                  <ChevronLeftIcon className="h-5 w-5 stroke-gray-700" />
                </button>
                <button type="button" aria-label="Next period" onClick={() => changePeriod(1)} className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50">
                  <ChevronRightIcon className="h-5 w-5 stroke-gray-700" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 border-b border-gray-100 bg-gray-50/70 p-3 sm:grid-cols-3">
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Employees with time off</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{employeeCount}</p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">National holidays</p>
              <p className="mt-1 text-2xl font-semibold text-rose-600">{nationalHolidayCount}</p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Government collective leave</p>
              <p className="mt-1 text-2xl font-semibold text-violet-600">{collectiveLeaveCount}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3">
            <div className="w-full sm:w-48">
              <Combobox
                options={DEPARTMENT_OPTIONS.map((option) => ({ value: option.department, label: option.department }))}
                value={department}
                onValueChange={setDepartment}
                placeholder="All departments"
                searchPlaceholder="Search department..."
              />
            </div>
            <div className="w-full sm:w-48">
              <Combobox
                options={LEAVE_OPTIONS.map((option) => ({
                  value: option,
                  label: option === 'joint_holiday' ? 'Collective Leave (PUSKAPA)' : titleCase(option),
                }))}
                value={leaveType}
                onValueChange={setLeaveType}
                placeholder="All leave types"
                searchPlaceholder="Search leave type..."
              />
            </div>
            <input
              type="search"
              value={employeeKeyword}
              onChange={(event) => setEmployeeKeyword(event.target.value)}
              placeholder="Search employee..."
              aria-label="Search employee"
              className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm text-gray-700 outline-none placeholder:text-gray-400 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 sm:ml-auto sm:w-52"
            />
          </div>

          {holidayCalendarError ? (
            <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{holidayCalendarError}</div>
          ) : holidayCalendarLoading ? (
            <div className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-500">
              Loading government holiday calendar…
            </div>
          ) : !hasHolidayCalendar ? (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              <strong>{holidayCalendarStatus === 'draft' ? 'Calendar under HR review.' : 'Awaiting Official SKB.'}</strong>{' '}
              {holidayCalendarStatus === 'draft'
                ? 'The dates are hidden from the shared calendar until they are verified and published.'
                : `No verified government holiday data is available for ${monthStart.year()} yet. Employee time-off records remain available.`}
            </div>
          ) : null}

          {activeView === 'month' && (
            <>
              <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
                {WEEK_DAYS.map((day) => (
                  <div
                    key={day}
                    className={cn(
                      'border-r border-gray-200 px-1 py-2 text-center text-[11px] font-semibold uppercase last:border-r-0 sm:py-3 sm:text-xs',
                      day === 'Sun' ? 'bg-rose-50 text-rose-600' : 'bg-gray-50 text-gray-500',
                    )}
                  >
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {calendarDates.map((date) => {
                  const { holidayEvents, timeOffEvents } = eventsForDate(date)
                  const isCurrentMonth = date.isSame(monthStart, 'month')
                  const isSunday = date.day() === 0
                  const isSaturday = date.day() === 6
                  const visibleEventCount = holidayEvents.length + timeOffEvents.length
                  const eventsToShow = [
                    ...holidayEvents.map((holiday) => ({ type: 'holiday' as const, holiday })),
                    ...timeOffEvents.map((item) => ({ type: 'timeoff' as const, item })),
                  ].slice(0, 3)
                  return (
                    <div
                      key={dateKey(date)}
                      className={cn(
                        'min-h-[112px] border-b border-r border-gray-100 p-1.5 last:border-r-0 sm:min-h-[138px] sm:p-2',
                        !isCurrentMonth && 'bg-gray-50/70',
                        isSaturday && isCurrentMonth && 'bg-gray-50/70',
                        isSunday && 'bg-rose-50/70',
                        isSunday && isCurrentMonth && 'bg-rose-50',
                        date.isSame(selectedDate, 'day') && !isSunday && 'bg-orange-50/50',
                      )}
                    >
                      <button type="button" onClick={() => selectCalendarDate(date)} className={cn(
                        'mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                        !isCurrentMonth && 'text-gray-300',
                        date.isSame(dayjs(), 'day') && 'bg-primary-600 font-bold text-white',
                        date.isSame(selectedDate, 'day') && !date.isSame(dayjs(), 'day') && 'font-bold text-primary-700 ring-1 ring-primary-300',
                      )}>
                        {date.date()}
                      </button>
                      <div className="space-y-1">
                        {eventsToShow.map((event) =>
                          event.type === 'holiday' ? (
                            <button key={event.holiday.id} type="button" title={event.holiday.name} onClick={() => openHoliday(event.holiday)} className={cn(
                              'block w-full truncate rounded border px-1.5 py-1 text-left text-[10px] font-medium leading-tight sm:text-[11px]',
                              getHolidayColor(event.holiday.category),
                            )}>
                              {event.holiday.category === 'national_holiday' ? 'Holiday · ' : 'Joint leave · '}
                              {event.holiday.name}
                            </button>
                          ) : (
                            <button key={event.item.id} type="button" title={event.item.employee?.full_name || 'Employee time off'} onClick={() => openTimeOff(event.item)} className={cn(
                              'block w-full truncate rounded border px-1.5 py-1 text-left text-[10px] font-medium leading-tight sm:text-[11px]',
                              getTimeOffColor(event.item.leave_type),
                            )}>
                              {event.item.employee?.full_name || 'Employee'} · {titleCase(String(event.item.leave_type || ''))}
                            </button>
                          ),
                        )}
                        {visibleEventCount > 3 && (
                          <button
                            type="button"
                            onClick={() => openMoreEvents(date)}
                            aria-label={`View all ${visibleEventCount} events on ${date.format('DD MMMM YYYY')}`}
                            className="w-full rounded px-1 py-1 text-left text-[10px] font-semibold text-primary-700 transition-colors hover:bg-primary-50 hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
                          >
                            +{visibleEventCount - 3} more · View all
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {activeView === 'week' && (
            <div className="space-y-4 p-4">
              <TimeoffCalendarView
                employeeTimeoffData={showEmployeeTimeOff ? filteredTimeOff : []}
                employeeTimeoffIsMutating={employeeTimeoffIsMutating}
                handleDateRangePicker={handleDateRangePicker}
                filtrationDate={filtrationDate}
                setFiltrationDate={setFiltrationDate}
                wallFilterStart={wallFilterStart}
                hideFilters={true}
              />
              <div className="rounded-lg border border-gray-200 p-3">
                <p className="mb-2 text-sm font-semibold text-gray-800">Public holidays this week</p>
                {weekHolidayEvents.length > 0 ? (
                  <div className="space-y-2">
                    {weekHolidayEvents.map((holiday) => (
                      <button key={holiday.id} type="button" onClick={() => openHoliday(holiday)} className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm',
                        getHolidayColor(holiday.category),
                      )}>
                        <span className="font-medium">{holiday.name}</span>
                        <span className="shrink-0 text-xs">{dayjs(holiday.date).format('ddd, DD MMM')}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">No public holiday or collective leave in this week.</p>
                )}
              </div>
            </div>
          )}

          {activeView === 'list' && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="border-b border-gray-200 px-4 py-3 font-semibold">Date</th>
                    <th className="border-b border-gray-200 px-4 py-3 font-semibold">Event</th>
                    <th className="border-b border-gray-200 px-4 py-3 font-semibold">Category</th>
                    <th className="border-b border-gray-200 px-4 py-3 font-semibold">Department</th>
                    <th className="border-b border-gray-200 px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {calendarListEvents.map((event) => (
                    <tr key={event.type === 'holiday' ? event.holiday.id : event.item.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap border-b border-gray-100 px-4 py-3 text-gray-600">
                        {event.type === 'holiday'
                          ? dayjs(event.date).format('DD MMM YYYY')
                          : dayjs(event.item.start_date).format('DD MMM YYYY') + ' – ' + dayjs(event.item.end_date).format('DD MMM YYYY')}
                      </td>
                      <td className="border-b border-gray-100 px-4 py-3">
                        {event.type === 'holiday' ? (
                          <button type="button" onClick={() => openHoliday(event.holiday)} className="text-left font-medium text-gray-900 hover:text-primary-700">
                            {event.holiday.name}
                          </button>
                        ) : (
                          <button type="button" onClick={() => openTimeOff(event.item)} className="text-left font-medium text-gray-900 hover:text-primary-700">
                            {event.item.employee?.full_name || 'Employee'}
                          </button>
                        )}
                      </td>
                      <td className="border-b border-gray-100 px-4 py-3">
                        {event.type === 'holiday' ? (
                          <span className={cn('inline-flex rounded-full border px-2 py-1 text-xs font-medium', getHolidayColor(event.holiday.category))}>
                            {event.holiday.category === 'national_holiday' ? 'National Holiday' : 'Collective Leave'}
                          </span>
                        ) : (
                          <span
                            className={cn(
                              'inline-flex rounded-full border px-2 py-1 text-xs font-medium',
                              getTimeOffColor(event.item.leave_type),
                            )}
                          >
                            {event.item.leave_type === 'joint_holiday'
                              ? 'PUSKAPA Collective Leave'
                              : titleCase(String(event.item.leave_type || ''))}
                          </span>
                        )}
                      </td>
                      <td className="border-b border-gray-100 px-4 py-3 text-gray-600">
                        {event.type === 'holiday' ? 'Indonesia' : (event.item.employee as any)?.contract?.department || '-'}
                      </td>
                      <td className="border-b border-gray-100 px-4 py-3">
                        {event.type === 'holiday' ? (
                          <span className="text-xs text-gray-400">Official calendar</span>
                        ) : (
                          <Badge size="sm" color={
                            event.item.status === 'approved' ? 'success' :
                            event.item.status === 'requested' ? 'blue-light' :
                            event.item.status === 'cancelled' ? 'warning' : 'error'
                          } icon="none">
                            {event.item.status || 'Unknown'}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                  {calendarListEvents.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-500">
                      No calendar events match the selected filters for this month.
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" /> Employee Annual Leave</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> National Holiday</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-violet-500" /> Government Collective Leave</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal-500" /> PUSKAPA Collective Leave</span>
          </div>
        </section>
      </div>

      <Drawer
        isOpen={isMoreEventsDrawerOpen}
        setIsOpen={setIsMoreEventsDrawerOpen}
        title={moreEventsDate ? `Events on ${moreEventsDate.format('DD MMMM YYYY')}` : 'Calendar events'}
        description="Select an employee or holiday to view its details"
        icon={<AlarmClockOffIcon className="h-5 w-5 stroke-primary-600" />}
        usingFooter={false}
        drawerWidth="w-[min(100vw,32rem)]"
      >
        {moreEventsDate ? (
          <div className="space-y-3">
            {(() => {
              const { holidayEvents, timeOffEvents } = eventsForDate(moreEventsDate)
              const hasEvents = holidayEvents.length > 0 || timeOffEvents.length > 0

              if (!hasEvents) {
                return <p className="rounded-lg bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">No events on this date.</p>
              }

              return (
                <div className="space-y-2">
                  {holidayEvents.map((holiday) => (
                    <button
                      key={holiday.id}
                      type="button"
                      onClick={() => openHoliday(holiday)}
                      className={cn(
                        'flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-colors hover:shadow-sm',
                        getHolidayColor(holiday.category),
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold uppercase tracking-wide">
                          {holiday.category === 'national_holiday' ? 'National Holiday' : 'Government Collective Leave'}
                        </span>
                        <span className="mt-1 block text-sm font-semibold">{holiday.name}</span>
                      </span>
                      <span className="shrink-0 text-xs">{dayjs(holiday.date).format('DD MMM')}</span>
                    </button>
                  ))}
                  {timeOffEvents.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openTimeOff(item)}
                      className={cn(
                        'flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-3 text-left transition-colors hover:shadow-sm',
                        getTimeOffColor(item.leave_type),
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">
                          {item.employee?.full_name || 'Employee'}
                        </span>
                        <span className="mt-1 block text-xs">
                          {item.leave_type === 'joint_holiday'
                            ? 'PUSKAPA Collective Leave'
                            : titleCase(String(item.leave_type || 'Time Off'))}
                          {' · '}
                          {item.status || 'Unknown status'}
                        </span>
                        <span className="mt-1 block text-xs opacity-80">
                          {dayjs(item.start_date).format('DD MMM YYYY')} – {dayjs(item.end_date).format('DD MMM YYYY')}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold">View details →</span>
                    </button>
                  ))}
                </div>
              )
            })()}
          </div>
        ) : null}
      </Drawer>

      <Drawer
        isOpen={isDrawerOpen}
        setIsOpen={setIsDrawerOpen}
        title={selectedHoliday ? selectedHoliday.name : 'Time Off'}
        description={
          selectedHoliday
            ? selectedHoliday.category === 'national_holiday'
              ? 'Indonesian National Holiday'
              : 'Government Collective Leave'
            : selectedTimeOff?.employee?.full_name
        }
        icon={<AlarmClockOffIcon className="h-5 w-5 stroke-primary-600" />}
        usingFooter={false}
      >
        {selectedHoliday ? (
          <div className="space-y-4">
            <Badge size="md" color={selectedHoliday.category === 'national_holiday' ? 'error' : 'blue-light'} icon="none">
              {selectedHoliday.category === 'national_holiday' ? 'National Holiday' : 'Collective Leave'}
            </Badge>
            <div>
              <label className="input-label">Date</label>
              <p className="text-gray-700">{dayjs(selectedHoliday.date).format('dddd, DD MMMM YYYY')}</p>
            </div>
            <div className="border-t border-gray-100 pt-4">
              <label className="input-label">Official reference</label>
              <p className="text-sm text-gray-600">{selectedHoliday.source}</p>
              <a href={selectedHoliday.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-sm font-semibold text-primary-600 underline underline-offset-2">
                View official SKB
              </a>
              <p className="mt-2 text-xs text-gray-500">
                This event is informational. PUSKAPA's operational calendar and annual-leave policy determine whether
                the date is treated as a non-working day.
              </p>
            </div>
          </div>
        ) : selectedTimeOff ? (
          <div className="flex flex-col gap-5">
            <div>
              <label className="input-label">Employee</label>
              <AvatarLabelGroup size="md"
                image={getFileReference(selectedTimeOff.employee?.pass_photo_path) || getFileReference(selectedTimeOff.employee?.avatar)}
                text={selectedTimeOff.employee?.full_name || 'Unknown employee'}
                supportingText={selectedTimeOff.employee?.contract?.position}
                statusIcon={false}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="input-label">Type of Leave</label>
                <p className="capitalize text-gray-700">
                  {selectedTimeOff.leave_type === 'joint_holiday'
                    ? 'PUSKAPA Collective Leave'
                    : titleCase(String(selectedTimeOff.leave_type || ''))}
                </p>
              </div>
              <div>
                <label className="input-label">Status</label>
                <Badge size="sm" color={
                  selectedTimeOff.status === 'approved' ? 'success' :
                  selectedTimeOff.status === 'requested' ? 'blue-light' :
                  selectedTimeOff.status === 'cancelled' ? 'warning' : 'error'
                } icon="none">
                  {selectedTimeOff.status || 'Unknown'}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="input-label">Start Date</label>
                <p className="text-sm text-gray-700">{dayjs(selectedTimeOff.start_date).format('DD MMMM YYYY')}</p>
              </div>
              <div>
                <label className="input-label">End Date</label>
                <p className="text-sm text-gray-700">{dayjs(selectedTimeOff.end_date).format('DD MMMM YYYY')}</p>
              </div>
            </div>
            <div>
              <label className="input-label">Total Days</label>
              <p className="text-sm text-gray-700">{selectedTimeOff.duration || 0} days</p>
            </div>
            <div>
              <label className="input-label">Person in Charge</label>
              <AvatarLabelGroup size="sm"
                image={getFileReference(selectedTimeOff.pic_employee?.pass_photo_path) || getFileReference(selectedTimeOff.pic_employee?.avatar)}
                text={selectedTimeOff.pic_employee?.full_name || 'Not assigned'}
                supportingText={selectedTimeOff.pic_employee?.email}
                statusIcon={false}
              />
            </div>
            <div>
              <label className="input-label">Notes</label>
              <p className="whitespace-pre-wrap text-sm text-gray-700">{selectedTimeOff.notes || '-'}</p>
            </div>
            <div>
              <label className="input-label">Files</label>
              {getFileReference(selectedTimeOff.doc_path) ? (
                <FilePreview fileName={getFileReference(selectedTimeOff.doc_path)} />
              ) : (
                <p className="text-sm text-gray-400">No file attached</p>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>

      {canManageHolidayCalendar && (
        <HolidayCalendarManager
          isOpen={isHolidayCalendarManagerOpen}
          setIsOpen={setIsHolidayCalendarManagerOpen}
          initialYear={monthStart.year()}
          onSaved={() => setHolidayCalendarReloadKey((current) => current + 1)}
        />
      )}
    </div>
  )
}
