import axios, { AxiosRequestConfig, Method } from 'axios'
import { getCookie } from 'typescript-cookie'
import { MAIN_URL_BE } from './constant'

export type PaymentDiscussionMessage = {
  id: string
  sender_employee_id: string
  sender_name: string
  body: string
  created_at: string
}

export type PaymentDiscussionParticipant = {
  employee_id: string
  name: string
  role: string
}

export type PaymentDiscussionConversation = {
  id: string
  payment_request_id: string
  request_number: string
  description?: string
  payment_type?: string
  program_name: string
  participants: PaymentDiscussionParticipant[]
  messages: PaymentDiscussionMessage[]
  can_write: boolean
}

export type PaymentDiscussionRecentItem = {
  id: string
  payment_request_id: string
  request_number: string
  description?: string
  payment_type?: string
  program_name: string
  last_message_preview: string
  last_message_sender: string
  last_message_at: string
  unread_count: number
  can_access: boolean
  detail_url: string
}

async function paymentDiscussionRequest<T>(
  url: string,
  method: Method = 'GET',
  data?: unknown,
): Promise<T> {
  const token = getCookie('auth_token')
  const config: AxiosRequestConfig = {
    baseURL: MAIN_URL_BE,
    url,
    method,
    data,
    headers: {
      Authorization: token ? `Bearer ${token}` : '',
      'Content-Type': 'application/json',
    },
  }

  try {
    const response = await axios.request(config)
    return (response.data?.data ?? response.data) as T
  } catch (error: any) {
    if (error?.response?.status === 401 && typeof window !== 'undefined') {
      window.location.href = '/refresh'
    }
    throw error
  }
}

export const getPaymentDiscussionAccess = (paymentRequestId: string) =>
  paymentDiscussionRequest<{ can_access: boolean; can_write: boolean; thread_id: string; request_number: string }>(
    `/v1/payment-discussions/${encodeURIComponent(paymentRequestId)}/access`,
  )

export const getPaymentDiscussion = (paymentRequestId: string) =>
  paymentDiscussionRequest<PaymentDiscussionConversation>(
    `/v1/payment-discussions/${encodeURIComponent(paymentRequestId)}`,
  )

export const sendPaymentDiscussionMessage = (paymentRequestId: string, message: string) =>
  paymentDiscussionRequest<PaymentDiscussionMessage>(
    `/v1/payment-discussions/${encodeURIComponent(paymentRequestId)}/messages`,
    'POST',
    { message },
  )

export const getRecentPaymentDiscussions = () =>
  paymentDiscussionRequest<PaymentDiscussionRecentItem[]>('/v1/payment-discussions/recent')
