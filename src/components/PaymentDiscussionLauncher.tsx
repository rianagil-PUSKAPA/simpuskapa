import { Button } from '@/components/Button'
import { Drawer } from '@/components/Drawer'
import { useDashboardContext } from '@/providers/DashboardProvider'
import {
  getPaymentDiscussion,
  getPaymentDiscussionAccess,
  PaymentDiscussionConversation,
  sendPaymentDiscussionMessage,
} from '@/utils/paymentDiscussionApi'
import { MessageCircle, Send } from 'lucide-react'
import { useRouter } from 'next/router'
import { FormEvent, useEffect, useRef, useState } from 'react'

type Props = {
  paymentRequestId?: string
}

export const PaymentDiscussionLauncher = ({ paymentRequestId }: Props) => {
  const { userLoggedinInformation } = useDashboardContext()
  const router = useRouter()
  const autoOpenHandled = useRef(false)
  const [accessChecked, setAccessChecked] = useState(false)
  const [hasAccess, setHasAccess] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [conversation, setConversation] = useState<PaymentDiscussionConversation | null>(null)
  const [draft, setDraft] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let mounted = true

    autoOpenHandled.current = false
    setAccessChecked(false)
    setHasAccess(false)
    setConversation(null)

    if (!paymentRequestId) {
      setAccessChecked(true)
      setHasAccess(false)
      return
    }

    getPaymentDiscussionAccess(paymentRequestId)
      .then((result) => {
        if (mounted) setHasAccess(result?.can_access === true)
      })
      .catch((error) => {
        if (error?.response?.status !== 403 && error?.response?.status !== 404) {
          console.error('Could not check payment discussion access:', error)
        }
        if (mounted) setHasAccess(false)
      })
      .finally(() => {
        if (mounted) setAccessChecked(true)
      })

    return () => {
      mounted = false
    }
  }, [paymentRequestId])

  useEffect(() => {
    if (
      !paymentRequestId ||
      !accessChecked ||
      !hasAccess ||
      router.query.openDiscussion !== '1' ||
      autoOpenHandled.current
    ) {
      return
    }

    autoOpenHandled.current = true
    setIsOpen(true)
    setIsLoading(true)
    getPaymentDiscussion(paymentRequestId)
      .then(setConversation)
      .catch(() => setErrorMessage('Percakapan belum dapat dimuat. Silakan coba kembali.'))
      .finally(() => setIsLoading(false))
  }, [paymentRequestId, accessChecked, hasAccess, router.query.openDiscussion])

  const loadConversation = async () => {
    if (!paymentRequestId) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      const result = await getPaymentDiscussion(paymentRequestId)
      setConversation(result)
    } catch (error: any) {
      setErrorMessage(
        error?.response?.status === 403
          ? 'Akses percakapan ini hanya tersedia untuk peserta yang ditunjuk.'
          : 'Percakapan belum dapat dimuat. Silakan coba kembali.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  const openConversation = async () => {
    setIsOpen(true)
    await loadConversation()
  }

  useEffect(() => {
    if (!isOpen || !paymentRequestId) return

    const interval = window.setInterval(() => {
      getPaymentDiscussion(paymentRequestId)
        .then(setConversation)
        .catch((error) => console.error('Could not refresh payment discussion:', error))
    }, 15000)

    return () => window.clearInterval(interval)
  }, [isOpen, paymentRequestId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversation?.messages?.length])

  const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const message = draft.trim()

    if (!message || !paymentRequestId || isSending) return

    setIsSending(true)
    setErrorMessage('')
    try {
      await sendPaymentDiscussionMessage(paymentRequestId, message)
      setDraft('')
      await loadConversation()
    } catch (error: any) {
      setErrorMessage(
        error?.response?.status === 403
          ? 'Anda tidak memiliki akses untuk mengirim pesan.'
          : 'Pesan belum berhasil dikirim. Silakan coba kembali.',
      )
    } finally {
      setIsSending(false)
    }
  }

  if (!accessChecked || !hasAccess) return null

  return (
    <>
      <div className="flex justify-end border-b border-gray-100 bg-white px-7 py-3 xl:px-10">
        <Button
          btnType="normal"
          type="button"
          size="sm"
          variant="secondary"
          onClick={openConversation}
        >
          <MessageCircle className="h-4 w-4" />
          Diskusi Pembayaran
          {conversation?.messages?.length ? (
            <span className="ml-1 rounded-full bg-primary-100 px-2 py-0.5 text-xs text-primary-700">
              {conversation.messages.length}
            </span>
          ) : null}
        </Button>
      </div>

      <Drawer
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        title="Diskusi Pembayaran"
        description={conversation?.request_number || 'Percakapan peserta pengajuan'}
        icon={<MessageCircle className="h-6 w-6 stroke-primary-700" />}
        usingFooter={false}
        drawerWidth="w-full sm:w-[32rem]"
      >
        <div className="flex min-h-[65vh] flex-col">
          {conversation?.participants?.length ? (
            <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Peserta diskusi</p>
              <div className="flex flex-wrap gap-1.5">
                {conversation.participants.map((participant) => (
                  <span
                    key={participant.employee_id}
                    className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-700 ring-1 ring-gray-200"
                  >
                    {participant.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mb-3 flex-1 space-y-3 overflow-y-auto rounded-lg border border-gray-100 bg-gray-50 p-3">
            {isLoading && !conversation ? (
              <p className="py-8 text-center text-sm text-gray-500">Memuat percakapan...</p>
            ) : null}

            {!isLoading && conversation?.messages?.length === 0 ? (
              <div className="py-8 text-center">
                <MessageCircle className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                <p className="text-sm font-medium text-gray-600">Belum ada pesan</p>
                <p className="mt-1 text-xs text-gray-500">Mulai diskusi untuk menindaklanjuti pengajuan ini.</p>
              </div>
            ) : null}

            {conversation?.messages?.map((message) => {
              const isOwnMessage = message.sender_employee_id === userLoggedinInformation?.employee_id

              return (
                <div key={message.id} className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 shadow-sm ${
                      isOwnMessage ? 'bg-primary-600 text-white' : 'border border-gray-200 bg-white text-gray-800'
                    }`}
                  >
                    <p
                      className={`mb-1 text-[11px] font-semibold ${
                        isOwnMessage ? 'text-primary-100' : 'text-gray-500'
                      }`}
                    >
                      {message.sender_name}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.body}</p>
                    <p
                      className={`mt-1 text-right text-[10px] ${
                        isOwnMessage ? 'text-primary-100' : 'text-gray-400'
                      }`}
                    >
                      {new Date(message.created_at).toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </div>

          {errorMessage ? (
            <p role="alert" className="mb-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMessage}
            </p>
          ) : null}

          <form onSubmit={handleSendMessage} className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Tulis pesan untuk peserta diskusi..."
              className="min-h-[76px] flex-1 resize-y rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100"
            />
            <Button
              btnType="normal"
              type="submit"
              size="lg"
              disabled={!draft.trim() || isSending}
              isLoading={isSending}
              aria-label="Kirim pesan"
            >
              <Send className="h-4 w-4" />
              Kirim
            </Button>
          </form>
          <p className="mt-1 text-right text-[11px] text-gray-400">{draft.length}/2000 karakter</p>
        </div>
      </Drawer>
    </>
  )
}
