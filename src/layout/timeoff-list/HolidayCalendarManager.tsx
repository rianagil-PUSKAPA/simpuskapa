import { Drawer } from '@/components/Drawer'
import { CalendarCheck02Icon } from '@/components/icon/CalendarCheck02Icon'
import { getHolidayCalendarForAdmin, saveHolidayCalendarForAdmin } from '@/utils/apiRequestHelper'
import type {
  HolidayCalendarStatus,
  IndonesiaHoliday,
  IndonesiaHolidayCategory,
  SaveHolidayCalendarInput,
} from '@/utils/indonesia-holidays'
import { useEffect, useState } from 'react'

type Props = {
  isOpen: boolean
  setIsOpen: (isOpen: boolean) => void
  initialYear: number
  onSaved: () => void
}

const STATUS_OPTIONS: { value: HolidayCalendarStatus; label: string }[] = [
  { value: 'awaiting_official', label: 'Awaiting Official SKB' },
  { value: 'draft', label: 'Draft — under HR review' },
  { value: 'official', label: 'Official — visible to everyone' },
]

export const HolidayCalendarManager = ({ isOpen, setIsOpen, initialYear, onSaved }: Props) => {
  const [year, setYear] = useState(initialYear)
  const [yearInput, setYearInput] = useState(String(initialYear))
  const [status, setStatus] = useState<HolidayCalendarStatus>('awaiting_official')
  const [sourceDocumentName, setSourceDocumentName] = useState('')
  const [sourceDocumentUrl, setSourceDocumentUrl] = useState('')
  const [issuedAt, setIssuedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [events, setEvents] = useState<IndonesiaHoliday[]>([])
  const [newEventDate, setNewEventDate] = useState('')
  const [newEventName, setNewEventName] = useState('')
  const [newEventCategory, setNewEventCategory] = useState<IndonesiaHolidayCategory>('national_holiday')
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (isOpen) {
      setYear(initialYear)
      setYearInput(String(initialYear))
    }
  }, [isOpen, initialYear])

  useEffect(() => {
    if (!isOpen) return

    let cancelled = false
    setIsLoading(true)
    setErrorMessage('')
    setFeedback('')
    setStatus('awaiting_official')
    setSourceDocumentName('')
    setSourceDocumentUrl('')
    setIssuedAt('')
    setNotes('')
    setEvents([])

    getHolidayCalendarForAdmin(year)
      .then((calendar) => {
        if (cancelled) return
        setStatus(calendar.status)
        setSourceDocumentName(calendar.source_document_name || '')
        setSourceDocumentUrl(calendar.source_document_url || '')
        setIssuedAt(calendar.issued_at || '')
        setNotes(calendar.notes || '')
        setEvents(calendar.events || [])
        setNewEventDate('')
        setNewEventName('')
      })
      .catch((error: any) => {
        if (cancelled) return
        setErrorMessage(error?.response?.data?.message || error?.message || 'Unable to load this calendar year.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, year])

  const addEvent = () => {
    setErrorMessage('')
    if (!newEventDate || !newEventName.trim()) {
      setErrorMessage('Enter the event date and name before adding it.')
      return
    }
    if (!newEventDate.startsWith(`${year}-`)) {
      setErrorMessage(`The event date must belong to calendar year ${year}.`)
      return
    }
    if (events.some((event) => event.date === newEventDate && event.category === newEventCategory)) {
      setErrorMessage('An event with this category already exists on the selected date.')
      return
    }

    const nextEvent: IndonesiaHoliday = {
      id: `draft-${newEventDate}-${newEventCategory}`,
      date: newEventDate,
      name: newEventName.trim(),
      category: newEventCategory,
      year,
      source: sourceDocumentName,
      sourceUrl: sourceDocumentUrl,
    }
    setEvents((current) => [...current, nextEvent].sort((a, b) => a.date.localeCompare(b.date)))
    setNewEventDate('')
    setNewEventName('')
    if (status !== 'draft') setStatus('draft')
  }

  const removeEvent = (eventToRemove: IndonesiaHoliday) => {
    setEvents((current) =>
      current.filter(
        (event) =>
          !(event.date === eventToRemove.date && event.category === eventToRemove.category && event.name === eventToRemove.name),
      ),
    )
    if (status !== 'draft') setStatus('draft')
  }

  const saveCalendar = async () => {
    setErrorMessage('')
    setFeedback('')

    if (status === 'official') {
      if (!sourceDocumentName.trim() || !sourceDocumentUrl.trim() || !issuedAt) {
        setErrorMessage('An Official calendar requires the SKB name, official document URL, and issue date.')
        return
      }
      if (!/^https:\/\/([a-z0-9-]+\.)*go\.id(\/|$)/i.test(sourceDocumentUrl.trim())) {
        setErrorMessage('The official SKB document URL must use an HTTPS government .go.id domain.')
        return
      }
      if (events.length === 0) {
        setErrorMessage('Add the verified holiday and collective-leave dates before publishing.')
        return
      }
    }
    if (status === 'awaiting_official' && events.length > 0) {
      setErrorMessage('Move this calendar to Draft while entering unverified dates.')
      return
    }

    const payload: SaveHolidayCalendarInput = {
      status,
      source_document_name: sourceDocumentName.trim(),
      source_document_url: sourceDocumentUrl.trim(),
      issued_at: issuedAt,
      notes: notes.trim(),
      events: events.map(({ date, name, category }) => ({ date, name, category })),
    }

    setIsSaving(true)
    try {
      const saved = await saveHolidayCalendarForAdmin(year, payload)
      setStatus(saved.status)
      setSourceDocumentName(saved.source_document_name || '')
      setSourceDocumentUrl(saved.source_document_url || '')
      setIssuedAt(saved.issued_at || '')
      setNotes(saved.notes || '')
      setEvents(saved.events || [])
      setFeedback('Holiday calendar saved successfully.')
      onSaved()
    } catch (error: any) {
      setErrorMessage(error?.response?.data?.message || error?.message || 'Unable to save this calendar.')
    } finally {
      setIsSaving(false)
    }
  }

  const orderedEvents = [...events].sort((a, b) => a.date.localeCompare(b.date))

  return (
    <Drawer
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      title="Manage Holiday Calendar"
      description="Maintain government holiday data by year"
      icon={<CalendarCheck02Icon className="h-5 w-5 stroke-primary-600" />}
      drawerWidth="w-[min(100vw,48rem)]"
      usingFooter={false}
    >
      <div className="space-y-5 pb-4">
        <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Only calendars marked <strong>Official</strong> are displayed to employees. Keep dates in Draft until they
          have been checked against the signed government document.
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="holiday-calendar-year" className="input-label">
              Calendar year
            </label>
            <input
              id="holiday-calendar-year"
              type="number"
              min={1900}
              max={2200}
              value={yearInput}
              onChange={(event) => setYearInput(event.target.value)}
              onBlur={() => {
                const nextYear = Number(yearInput)
                if (Number.isInteger(nextYear) && nextYear >= 1900 && nextYear <= 2200) {
                  setYear(nextYear)
                } else {
                  setYearInput(String(year))
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
              className="input-form w-full"
              disabled={isLoading || isSaving}
            />
          </div>
          <div>
            <label htmlFor="holiday-calendar-status" className="input-label">
              Publication status
            </label>
            <select
              id="holiday-calendar-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as HolidayCalendarStatus)}
              className="input-form w-full"
              disabled={isLoading || isSaving}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-4 rounded-lg border border-gray-200 p-4">
          <h3 className="text-sm font-semibold text-gray-900">Official SKB reference</h3>
          <div>
            <label htmlFor="holiday-calendar-document-name" className="input-label">
              Document name / SKB number
            </label>
            <input
              id="holiday-calendar-document-name"
              type="text"
              value={sourceDocumentName}
              onChange={(event) => setSourceDocumentName(event.target.value)}
              placeholder="SKB 3 Menteri Nomor ..."
              className="input-form w-full"
              disabled={isLoading || isSaving}
            />
          </div>
          <div>
            <label htmlFor="holiday-calendar-document-url" className="input-label">
              Official document URL
            </label>
            <input
              id="holiday-calendar-document-url"
              type="url"
              value={sourceDocumentUrl}
              onChange={(event) => setSourceDocumentUrl(event.target.value)}
              placeholder="https://..."
              className="input-form w-full"
              disabled={isLoading || isSaving}
            />
          </div>
          <div>
            <label htmlFor="holiday-calendar-issued-at" className="input-label">
              SKB issue date
            </label>
            <input
              id="holiday-calendar-issued-at"
              type="date"
              value={issuedAt}
              onChange={(event) => setIssuedAt(event.target.value)}
              className="input-form w-full"
              disabled={isLoading || isSaving}
            />
          </div>
          <div>
            <label htmlFor="holiday-calendar-notes" className="input-label">
              Internal notes <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <textarea
              id="holiday-calendar-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              className="input-form w-full"
              placeholder="Notes for HR verification or handover"
              disabled={isLoading || isSaving}
            />
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-gray-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Holiday dates</h3>
              <p className="text-xs text-gray-500">{events.length} event(s) in {year}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[8.5rem_minmax(0,1fr)_12rem]">
            <input
              aria-label="Holiday date"
              type="date"
              value={newEventDate}
              onChange={(event) => setNewEventDate(event.target.value)}
              className="input-form w-full"
              disabled={isLoading || isSaving}
            />
            <input
              aria-label="Holiday name"
              type="text"
              value={newEventName}
              onChange={(event) => setNewEventName(event.target.value)}
              placeholder="Holiday / collective leave name"
              className="input-form w-full"
              disabled={isLoading || isSaving}
            />
            <select
              aria-label="Holiday category"
              value={newEventCategory}
              onChange={(event) => setNewEventCategory(event.target.value as IndonesiaHolidayCategory)}
              className="input-form w-full"
              disabled={isLoading || isSaving}
            >
              <option value="national_holiday">National Holiday</option>
              <option value="collective_leave">Collective Leave</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={addEvent}
              disabled={isLoading || isSaving}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add date
            </button>
          </div>

          {isLoading ? (
            <p className="py-8 text-center text-sm text-gray-500">Loading calendar year…</p>
          ) : orderedEvents.length > 0 ? (
            <div className="max-h-72 overflow-auto rounded-lg border border-gray-100">
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Event</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right"> </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {orderedEvents.map((event) => (
                    <tr key={event.id || `${event.date}-${event.category}-${event.name}`}>
                      <td className="whitespace-nowrap px-3 py-2 text-gray-600">{event.date}</td>
                      <td className="px-3 py-2 font-medium text-gray-800">{event.name}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-gray-600">
                        {event.category === 'national_holiday' ? 'National Holiday' : 'Collective Leave'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeEvent(event)}
                          className="text-xs font-medium text-red-600 hover:text-red-700"
                          disabled={isSaving}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">
              No holiday dates have been entered for {year}.
            </p>
          )}
        </div>

        {errorMessage && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</p>}
        {feedback && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{feedback}</p>}

        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={saveCalendar}
            disabled={isLoading || isSaving}
            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Saving…' : 'Save Calendar'}
          </button>
        </div>
      </div>
    </Drawer>
  )
}
