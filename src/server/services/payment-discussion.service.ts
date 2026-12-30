import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { CommonPrismaClient } from '@server/common/prisma.client'
import { RoleDefinition } from '@/shared/role.access'
import { EmployeeRepository } from '../repositories/employee.repository'
import { MailRepository } from '../repositories/mail.repository'
import { UserRepository } from '../repositories/user.repository'

@Injectable()
export class PaymentDiscussionService {
  constructor(
    private prisma: CommonPrismaClient,
    private employeeRepository: EmployeeRepository,
    private userRepository: UserRepository,
    private mailRepository: MailRepository,
  ) {}

  private async getSubmittedPaymentRequest(paymentRequestId: string) {
    const payment = await this.prisma.payment_request.findUnique({
      where: { id: paymentRequestId },
      include: {
        requisition_form: {
          include: {
            programs: true,
          },
        },
      },
    })

    if (!payment) {
      throw new NotFoundException('Payment Request not found')
    }

    if (!payment.requested_at || !payment.requested_by) {
      throw new BadRequestException('Discussion is available only after the Payment Request is submitted')
    }

    return payment
  }

  private async getParticipantSnapshot(payment: any): Promise<Array<{ employee_id: string; role_snapshot: string }>> {
    const rolesByEmployee = new Map<string, Set<string>>()
    const add = (employeeId: string | null | undefined, role: string) => {
      if (!employeeId) return
      const roles = rolesByEmployee.get(employeeId) || new Set<string>()
      roles.add(role)
      rolesByEmployee.set(employeeId, roles)
    }

    add(payment.requested_by, 'REQUESTER')

    const financeMembers = (await this.employeeRepository.getActiveFinanceMembers()) || []
    for (const employee of financeMembers) {
      add(employee.id, 'FINANCE')
    }

    const program = payment.requisition_form?.programs
    if (program?.program_ownership_type === 'INTERNAL') {
      const generalManagerUser = await this.userRepository.getUserByRole(RoleDefinition.GENERAL_MANAGER)
      if (generalManagerUser) {
        const generalManagerEmployees = await this.employeeRepository.getEmployeeByUserId(generalManagerUser.id)
        add(generalManagerEmployees?.[0]?.id, 'GENERAL_MANAGER')
      }
    } else if (program?.program_manager) {
      add(program.program_manager, 'PROJECT_MANAGER')
    }

    return Array.from(rolesByEmployee.entries()).map(([employee_id, roles]) => ({
      employee_id,
      role_snapshot: Array.from(roles).join('|'),
    }))
  }

  private async createThreadIfMissing(
    paymentRequestId: string,
    participants: Array<{ employee_id: string; role_snapshot: string }>,
  ) {
    return this.prisma.payment_discussion_threads.upsert({
      where: { payment_request_id: paymentRequestId },
      update: {},
      create: {
        payment_request_id: paymentRequestId,
        participants: {
          create: participants,
        },
      },
    })
  }

  async ensureThreadForPaymentRequest(paymentRequestId: string): Promise<void> {
    const payment = await this.getSubmittedPaymentRequest(paymentRequestId)
    const participants = await this.getParticipantSnapshot(payment)

    if (participants.length === 0) {
      throw new BadRequestException('No eligible discussion participants were found')
    }

    await this.createThreadIfMissing(paymentRequestId, participants)
  }

  private async getAccessContext(paymentRequestId: string, userId: string) {
    const employees = await this.employeeRepository.getEmployeeByUserId(userId)
    const employee = employees?.[0]

    if (
      !employee ||
      employee.deleted_at ||
      employee.user?.deleted_at ||
      employee.user?.status !== true
    ) {
      throw new ForbiddenException('An active employee profile is required to access this discussion')
    }

    const payment = await this.getSubmittedPaymentRequest(paymentRequestId)

    // Once created, the participant list is immutable. A later Project Manager or
    // Finance roster change must not silently grant or revoke access to old messages.
    const existingThread = await this.prisma.payment_discussion_threads.findUnique({
      where: { payment_request_id: paymentRequestId },
      include: { participants: true },
    })

    if (existingThread) {
      const isStoredParticipant = existingThread.participants.some(
        (participant) => participant.employee_id === employee.id,
      )

      if (!isStoredParticipant) {
        throw new ForbiddenException('You are not a participant in this Payment Request discussion')
      }

      return { employee, payment, thread: existingThread }
    }

    // Legacy submitted requests without a chat thread get a one-time participant snapshot
    // when an eligible requester, Finance member, or assigned manager first opens the chat.
    const participantSnapshot = await this.getParticipantSnapshot(payment)

    if (!participantSnapshot.some((participant) => participant.employee_id === employee.id)) {
      throw new ForbiddenException('You are not a participant in this Payment Request discussion')
    }

    const thread = await this.createThreadIfMissing(paymentRequestId, participantSnapshot)
    const storedParticipant = await this.prisma.payment_discussion_participants.findFirst({
      where: {
        thread_id: thread.id,
        employee_id: employee.id,
      },
    })

    if (!storedParticipant) {
      throw new ForbiddenException('You are not a participant in this Payment Request discussion')
    }

    return { employee, payment, thread }
  }

  async getAccess(paymentRequestId: string, userId: string) {
    const { thread, payment } = await this.getAccessContext(paymentRequestId, userId)

    return {
      can_access: true,
      can_write: true,
      thread_id: thread.id,
      request_number: payment.request_number,
    }
  }

  private getPaymentRequestLabel(paymentType?: string | null): string {
    return (
      {
        'payment-request': 'Payment Request',
        'advance-payment-request': 'Advance Payment Request',
        'travel-expense': 'Travel Expense',
        'advance-perdiem-fee': 'Advance Perdiem Fee',
        'advance-payment-statement': 'Advance Payment Statement',
      }[paymentType || ''] || 'Payment Request'
    )
  }

  private getPaymentRequestUrl(paymentRequestId: string, paymentType?: string | null): string {
    if (paymentType === 'travel-expense') {
      return `https://sim.puskapa.org/dashboard/finance/travel-expenses/${paymentRequestId}`
    }

    if (paymentType === 'advance-perdiem-fee') {
      return `https://sim.puskapa.org/dashboard/finance/advance-perdiem-fee/${paymentRequestId}`
    }

    if (paymentType === 'advance-payment-statement') {
      return `https://sim.puskapa.org/dashboard/finance/advance-payment-statement/${paymentRequestId}`
    }

    return `https://sim.puskapa.org/dashboard/finance/payment-request/${paymentRequestId}`
  }

  async getConversation(paymentRequestId: string, userId: string) {
    const { employee, payment, thread } = await this.getAccessContext(paymentRequestId, userId)

    await this.prisma.payment_discussion_participants.updateMany({
      where: {
        thread_id: thread.id,
        employee_id: employee.id,
      },
      data: {
        last_read_at: new Date(),
      },
    })

    const storedThread = await this.prisma.payment_discussion_threads.findUnique({
      where: { id: thread.id },
      include: {
        participants: true,
        messages: {
          orderBy: { created_at: 'desc' },
          take: 100,
        },
      },
    })

    const participants = await Promise.all(
      (storedThread?.participants || []).map(async (participant) => {
        const profile = await this.employeeRepository.getEmployeeById(participant.employee_id)

        return {
          employee_id: participant.employee_id,
          name: profile?.full_name || 'Former employee',
          role: participant.role_snapshot,
        }
      }),
    )

    return {
      id: thread.id,
      payment_request_id: payment.id,
      request_number: payment.request_number,
      description: payment.description,
      payment_type: payment.payment_type,
      program_name: payment.requisition_form?.programs?.program_name || '',
      participants,
      messages: (storedThread?.messages || []).reverse().map((message) => ({
        id: message.id,
        sender_employee_id: message.sender_employee_id,
        sender_name: message.sender_name_snapshot,
        body: message.body,
        created_at: message.created_at,
      })),
      can_write: true,
    }
  }

  async sendMessage(paymentRequestId: string, userId: string, rawMessage: string) {
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : ''

    if (!message) {
      throw new BadRequestException('Message cannot be empty')
    }

    if (message.length > 2000) {
      throw new BadRequestException('Message cannot exceed 2,000 characters')
    }

    const { employee, payment, thread } = await this.getAccessContext(paymentRequestId, userId)

    const createdMessage = await this.prisma.payment_discussion_messages.create({
      data: {
        thread_id: thread.id,
        sender_employee_id: employee.id,
        sender_name_snapshot: employee.full_name,
        body: message,
      },
    })

    await this.prisma.payment_discussion_participants.updateMany({
      where: {
        thread_id: thread.id,
        employee_id: employee.id,
      },
      data: {
        last_read_at: new Date(),
      },
    })

    await this.prisma.payment_discussion_threads.update({
      where: { id: thread.id },
      data: { updated_at: new Date() },
    })

    const recipients = await this.prisma.payment_discussion_participants.findMany({
      where: {
        thread_id: thread.id,
        employee_id: { not: employee.id },
      },
      select: { employee_id: true },
    })

    const label = this.getPaymentRequestLabel(payment.payment_type)
    const buttonUrl = this.getPaymentRequestUrl(payment.id, payment.payment_type)

    try {
      await this.mailRepository.sendWorkflowToEmployees(
        recipients.map((recipient) => recipient.employee_id),
        `Pesan baru - ${payment.request_number}`,
        `${employee.full_name} mengirim pesan baru pada diskusi ${label} ${payment.request_number}. Silakan buka SIM PUSKAPA untuk membaca dan membalas pesan.`,
        buttonUrl,
        'Buka Diskusi Payment',
      )
    } catch (error) {
      // Email delivery must never roll back a message already saved in the database.
      console.error('Payment discussion email notification failed:', paymentRequestId, error)
    }

    return {
      id: createdMessage.id,
      sender_employee_id: createdMessage.sender_employee_id,
      sender_name: createdMessage.sender_name_snapshot,
      body: createdMessage.body,
      created_at: createdMessage.created_at,
    }
  }

  async getRecentDiscussions(userId: string) {
    const employees = await this.employeeRepository.getEmployeeByUserId(userId)
    const employeeId = employees?.[0]?.id || null

    const threads = await this.prisma.payment_discussion_threads.findMany({
      orderBy: { updated_at: 'desc' },
      take: 100,
      include: {
        payment_request: {
          include: {
            requisition_form: {
              include: {
                programs: true,
              },
            },
          },
        },
        participants: true,
        messages: {
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    })

    return threads.map((thread) => {
      const payment = thread.payment_request
      const currentParticipant = thread.participants.find(
        (participant) => participant.employee_id === employeeId,
      )
      const lastMessage = thread.messages[0]
      const hasUnread =
        !!currentParticipant &&
        !!lastMessage &&
        lastMessage.sender_employee_id !== employeeId &&
        (!currentParticipant.last_read_at ||
          currentParticipant.last_read_at.getTime() < lastMessage.created_at.getTime())

      return {
        id: thread.id,
        payment_request_id: payment.id,
        request_number: payment.request_number,
        description: payment.description,
        payment_type: payment.payment_type,
        program_name: payment.requisition_form?.programs?.program_name || '',
        last_message_preview: lastMessage?.body?.slice(0, 160) || '',
        last_message_sender: lastMessage?.sender_name_snapshot || '',
        last_message_at: lastMessage?.created_at || thread.created_at,
        unread_count: hasUnread ? 1 : 0,
        can_access: !!currentParticipant,
        detail_url: this.getPaymentRequestUrl(payment.id, payment.payment_type).replace(
          'https://sim.puskapa.org',
          '',
        ),
      }
    })
  }
}
