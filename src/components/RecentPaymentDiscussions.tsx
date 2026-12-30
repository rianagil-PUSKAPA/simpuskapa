import { getRecentPaymentDiscussions, PaymentDiscussionRecentItem } from '@/utils/paymentDiscussionApi'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MessageCircle, MessageSquare, LockKeyhole } from 'lucide-react'

const paymentTypeLabel = (paymentType?: string) => {
  return (
    {
      'payment-request': 'Payment Request',
      'advance-payment-request': 'Advance Payment Request',
      'travel-expense': 'Travel Expenses',
      'advance-perdiem-fee': 'Advance Perdiem Fee',
      'advance-payment-statement': 'Advance Payment Statement',
    }[paymentType || ''] || 'Payment Request'
  )
}

export const RecentPaymentDiscussions = () => {
  const [items, setItems] = useState<PaymentDiscussionRecentItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const result = await getRecentPaymentDiscussions()
        setItems(Array.isArray(result) ? result : [])
        setErrorMessage('')
      } catch (error) {
        console.error('Could not load recent payment discussions:', error)
        setErrorMessage('Recent Chat belum dapat dimuat. Silakan coba kembali.')
      } finally {
        setIsLoading(false)
      }
    }

    load()
    const interval = window.setInterval(load, 30000)
    return () => window.clearInterval(interval)
  }, [])

  if (isLoading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Memuat Recent Chat...</div>
  }

  if (errorMessage) {
    return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{errorMessage}</div>
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
        <MessageCircle className="mx-auto mb-3 h-9 w-9 text-gray-300" />
        <p className="font-semibold text-gray-700">Belum ada percakapan pembayaran</p>
        <p className="mt-1 text-sm text-gray-500">Diskusi akan muncul setelah Payment Request diajukan.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const content = (
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-gray-900">{item.request_number}</p>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                  {paymentTypeLabel(item.payment_type)}
                </span>
                {item.unread_count > 0 ? (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">Pesan baru</span>
                ) : null}
              </div>
              <p className="mt-1 truncate text-sm text-gray-600">{item.description || item.program_name}</p>
              <p className="mt-1 text-xs text-gray-400">{item.program_name}</p>
              <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2">
                {item.last_message_preview ? (
                  <>
                    <p className="mb-0.5 text-[11px] font-semibold text-gray-500">{item.last_message_sender}</p>
                    <p className="line-clamp-2 whitespace-pre-wrap text-sm text-gray-700">{item.last_message_preview}</p>
                  </>
                ) : (
                  <p className="text-sm italic text-gray-500">Belum ada pesan di percakapan ini.</p>
                )}
              </div>
              <p className="mt-2 text-[11px] text-gray-400">{new Date(item.last_message_at).toLocaleString('id-ID')}</p>
            </div>
            <div className="shrink-0 pt-1">
              {item.can_access ? (
                <span className="text-xs font-semibold text-primary-700">Buka diskusi</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                  <LockKeyhole className="h-3.5 w-3.5" />
                  Preview
                </span>
              )}
            </div>
          </div>
        )

        return item.can_access ? (
          <Link
            key={item.id}
            href={`${item.detail_url}?openDiscussion=1`}
            className="block rounded-xl border border-gray-200 bg-white p-4 transition hover:border-primary-300 hover:shadow-sm sm:p-5"
          >
            {content}
          </Link>
        ) : (
          <div key={item.id} className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
            {content}
            <p className="mt-2 pl-[52px] text-[11px] text-gray-400">
              Hanya peserta yang ditunjuk dapat membuka isi percakapan dan mengirim pesan.
            </p>
          </div>
        )
      })}
    </div>
  )
}
