import { Button } from '@/components/Button'
import { Drawer } from '@/components/Drawer'
import { useDashboardContext } from '@/providers/DashboardProvider'
import {
  DiscussionPreview,
  getPaymentDiscussion,
  getPaymentDiscussionAccess,
  getPaymentDiscussionPreview,
  getRequisitionDiscussion,
  getRequisitionDiscussionAccess,
  getRequisitionDiscussionPreview,
  PaymentDiscussionConversation,
  sendPaymentDiscussionMessage,
  sendRequisitionDiscussionMessage,
} from '@/utils/paymentDiscussionApi'
import { LockKeyhole, MessageCircle, Send } from 'lucide-react'
import { FormEvent, useEffect, useRef, useState } from 'react'

type Props = {
  resourceId?: string
  resourceType: 'PAYMENT_REQUEST' | 'REQUISITION_FORM'
  isSubmitted: boolean
}

export const SubmissionDiscussionLauncher = ({ resourceId, resourceType, isSubmitted }: Props) => {
  const { userLoggedinInformation } = useDashboardContext()
  const [accessChecked, setAccessChecked] = useState(false)
  const [canAccess, setCanAccess] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [conversation, setConversation] = useState<PaymentDiscussionConversation | null>(null)
  const [preview, setPreview] = useState<DiscussionPreview | null>(null)
  const [draft, setDraft] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  const loadAccess = async () => {
    if (!resourceId) return false
    try {
      const result =
        resourceType === 'REQUISITION_FORM'
          ? await getRequisitionDiscussionAccess(resourceId)
          : await getPaymentDiscussionAccess(resourceId)
      return result?.can_access === true
    } catch (error: any) {
      if (error?.response?.status !== 403 && error?.response?.status !== 404) {
        console.error('Could not check discussion access:', error)
      }
      return false
    }
  }

  const loadContent = async (participant: boolean) => {
    if (!resourceId) return
    setIsLoading(true)
    setErrorMessage('')
    try {
      if (participant) {
        const result =
          resourceType === 'REQUISITION_FORM'
            ? await getRequisitionDiscussion(resourceId)
            : await getPaymentDiscussion(resourceId)
        setConversation(result)
        setPreview(null)
      } else {
        const result =
          resourceType === 'REQUISITION_FORM'
            ? await getRequisitionDiscussionPreview(resourceId)
            : await getPaymentDiscussionPreview(resourceId)
        setPreview(result)
        setConversation(null)
      }
    } catch (error: any) {
      setErrorMessage(
        error?.response?.status === 403
          ? 'Akses percakapan penuh hanya tersedia untuk peserta yang ditunjuk.'
          : 'Informasi percakapan belum dapat dimuat. Silakan coba kembali.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let mounted = true
    setAccessChecked(false)
    setCanAccess(false)
    setConversation(null)
    setPreview(null)

    if (!resourceId || !isSubmitted) {
      setAccessChecked(true)
      return
    }

    loadAccess().then((value) => {
      if (mounted) {
        setCanAccess(value)
        setAccessChecked(true)
      }
    })

    return () => {
      mounted = false
    }
  }, [resourceId, resourceType, isSubmitted])

  const openDiscussion = async () => {
    setIsOpen(true)
    await loadContent(canAccess)
  }

  useEffect(() => {
    if (!isOpen || !resourceId) return
    const interval = window.setInterval(() => loadContent(canAccess), 15000)
    return () => window.clearInterval(interval)
  }, [isOpen, resourceId, resourceType, canAccess])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversation?.messages?.length])

  const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const message = draft.trim()
    if (!message || !resourceId || !canAccess || isSending) return

    setIsSending(true)
    setErrorMessage('')
    try {
      if (resourceType === 'REQUISITION_FORM') {
        await sendRequisitionDiscussionMessage(resourceId, message)
      } else {
        await sendPaymentDiscussionMessage(resourceId, message)
      }
      setDraft('')
      await loadContent(true)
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

  if (!isSubmitted || !resourceId || !accessChecked) return null

  const drawerTitle = resourceType === 'REQUISITION_FORM' ? 'Diskusi Requisition Form' : 'Diskusi Pembayaran'
  const drawerDescription = conversation?.request_number || preview?.request_number || 'Percakapan pengajuan'

  return (
    <>
      <div className="flex justify-end border-b border-gray-100 bg-white px-7 py-3 xl:px-10">
        <Button btnType="normal" type="button" size="sm" variant="secondary" onClick={openDiscussion}>
          <MessageCircle className="h-4 w-4" />
          {canAccess ? 'Buka Diskusi' : 'Lihat Preview Diskusi'}
        </Button>
      </div>

      <Drawer
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        title={drawerTitle}
        description={drawerDescription}
        icon={<MessageCircle className="h-6 w-6 stroke-primary-700" />}
        usingFooter={false}
        drawerWidth="w-full sm:w-[32rem]"
      >
        <div className="flex min-h-[65vh] flex-col">
          {canAccess && conversation?.participants?.length ? (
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

          {!canAccess ? (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
              <div>
                <p className="text-xs font-semibold text-gray-700">Pratinjau saja</p>
                <p className="mt-0.5 text-xs leading-5 text-gray-500">
                  Isi percakapan lengkap dan fitur balas pesan hanya tersedia bagi requester, Finance, dan Project
                  Manager/General Manager yang ditunjuk.
                </p>
              </div>
            </div>
          ) : null}

          <div className="mb-3 flex-1 space-y-3 overflow-y-auto rounded-lg border border-gray-100 bg-gray-50 p-3">
            {isLoading && !conversation && !preview ? (
              <p className="py-8 text-center text-sm text-gray-500">Memuat percakapan...</p>
            ) : null}

            {canAccess && !isLoading && conversation?.messages?.length === 0 ? (
              <div className="py-8 text-center">
                <MessageCircle className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                <p className="text-sm font-medium text-gray-600">Belum ada pesan</p>
                <p className="mt-1 text-xs text-gray-500">Mulai diskusi untuk menindaklanjuti pengajuan ini.</p>
              </div>
            ) : null}

            {canAccess
              ? conversation?.messages?.map((message) => {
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
                })
              : preview?.has_messages ? (
                  <div className="flex justify-start">
                    <div className="max-w-[95%] rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm">
                      <p className="mb-1 text-[11px] font-semibold text-gray-500">{preview.last_message_sender}</p>
                      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-gray-800">
                        {preview.last_message_preview}
                      </p>
                      <p className="mt-1 text-right text-[10px] text-gray-400">
                        {new Date(preview.last_message_at).toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>
                ) : !isLoading && preview ? (
                  <p className="py-8 text-center text-sm text-gray-500">Belum ada pesan di percakapan ini.</p>
                ) : null}
            <div ref={messagesEndRef} />
          </div>

          {errorMessage ? (
            <p role="alert" className="mb-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMessage}
            </p>
          ) : null}

          {canAccess ? (
            <>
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
            </>
          ) : null}
        </div>
      </Drawer>
    </>
  )
}
