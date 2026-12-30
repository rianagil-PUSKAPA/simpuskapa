import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { CommonPrismaClient } from '@server/common/prisma.client'
import { RoleDefinition } from '@/shared/role.access'
import { EmployeeRepository } from '../repositories/employee.repository'
import { UserRepository } from '../repositories/user.repository'
import { MailRepository } from '../repositories/mail.repository'

@Injectable()
export class RequisitionDiscussionService {
  constructor(
    private prisma: CommonPrismaClient,
    private employeeRepository: EmployeeRepository,
    private userRepository: UserRepository,
    private mailRepository: MailRepository,
  ) {}

  private async getSubmittedRf(rfId: string) {
    const rf = await this.prisma.requisition_form.findUnique({
      where: { id: rfId },
      include: { programs: true },
    })

    if (!rf) throw new NotFoundException('Requisition Form not found')
    if (!rf.requested_at || !rf.requested_by) {
      throw new BadRequestException('Discussion is available only after the Requisition Form is submitted')
    }

    return rf
  }

  private async getParticipantSnapshot(rf: any): Promise<Array<{ employee_id: string; role_snapshot: string }>> {
    const rolesByEmployee = new Map<string, Set<string>>()
    const add = (employeeId: string | null | undefined, role: string) => {
      if (!employeeId) return
      const roles = rolesByEmployee.get(employeeId) || new Set<string>()
      roles.add(role)
      rolesByEmployee.set(employeeId, roles)
    }

    add(rf.requested_by, 'REQUESTER')

    const financeMembers = (await this.employeeRepository.getActiveFinanceMembers()) || []
    for (const employee of financeMembers) add(employee.id, 'FINANCE')

    const program = rf.programs
    if (program?.program_ownership_type === 'INTERNAL') {
      const generalManagerUser = await this.userRepository.getUserByRole(RoleDefinition.GENERAL_MANAGER)
      if (generalManagerUser) {
        const employees = await this.employeeRepository.getEmployeeByUserId(generalManagerUser.id)
        add(employees?.[0]?.id, 'GENERAL_MANAGER')
      }
    } else {
      add(program?.program_manager, 'PROJECT_MANAGER')
    }

    return Array.from(rolesByEmployee.entries()).map(([employee_id, roles]) => ({
      employee_id,
      role_snapshot: Array.from(roles).join('|'),
    }))
  }

  private async createThreadIfMissing(
    rfId: string,
    participants: Array<{ employee_id: string; role_snapshot: string }>,
  ) {
    return this.prisma.requisition_discussion_threads.upsert({
      where: { requisition_form_id: rfId },
      update: {},
      create: {
        requisition_form_id: rfId,
        participants: { create: participants },
      },
    })
  }

  async ensureThreadForRequisitionForm(rfId: string): Promise<void> {
    const rf = await this.getSubmittedRf(rfId)
    const participants = await this.getParticipantSnapshot(rf)
    if (participants.length === 0) throw new BadRequestException('No eligible discussion participants were found')
    await this.createThreadIfMissing(rfId, participants)
  }

  private async getAccessContext(rfId: string, userId: string) {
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

    const rf = await this.getSubmittedRf(rfId)
    const existingThread = await this.prisma.requisition_discussion_threads.findUnique({
      where: { requisition_form_id: rfId },
      include: { participants: true },
    })

    if (existingThread) {
      const isStoredParticipant = existingThread.participants.some(
        (participant) => participant.employee_id === employee.id,
      )
      if (!isStoredParticipant) {
        throw new ForbiddenException('You are not a participant in this Requisition Form discussion')
      }
      return { employee, rf, thread: existingThread }
    }

    // One-time participant snapshot for legacy submitted RFs that predate this feature.
    const snapshot = await this.getParticipantSnapshot(rf)
    if (!snapshot.some((participant) => participant.employee_id === employee.id)) {
      throw new ForbiddenException('You are not a participant in this Requisition Form discussion')
    }

    const thread = await this.createThreadIfMissing(rfId, snapshot)
    const participant = await this.prisma.requisition_discussion_participants.findFirst({
      where: { thread_id: thread.id, employee_id: employee.id },
    })
    if (!participant) {
      throw new ForbiddenException('You are not a participant in this Requisition Form discussion')
    }

    return { employee, rf, thread }
  }

  async getAccess(rfId: string, userId: string) {
    try {
      const { thread } = await this.getAccessContext(rfId, userId)
      return { can_access: true, can_write: true, thread_id: thread.id }
    } catch (error) {
      if (error instanceof ForbiddenException) return { can_access: false, can_write: false }
      throw error
    }
  }

  async getPreview(rfId: string) {
    const rf = await this.getSubmittedRf(rfId)
    const thread = await this.prisma.requisition_discussion_threads.findUnique({
      where: { requisition_form_id: rfId },
      include: { messages: { orderBy: { created_at: 'desc' }, take: 1 } },
    })
    const lastMessage = thread?.messages?.[0]

    return {
      requisition_form_id: rf.id,
      request_number: rf.request_number,
      description: rf.about_request,
      rf_type: rf.rf_type,
      program_name: rf.programs?.program_name || '',
      last_message_preview: lastMessage?.body?.slice(0, 160) || '',
      last_message_sender: lastMessage?.sender_name_snapshot || '',
      last_message_at: lastMessage?.created_at || thread?.created_at || rf.requested_at,
      has_messages: Boolean(lastMessage),
    }
  }

  async getConversation(rfId: string, userId: string) {
    const { employee, rf, thread } = await this.getAccessContext(rfId, userId)

    await this.prisma.requisition_discussion_participants.updateMany({
      where: { thread_id: thread.id, employee_id: employee.id },
      data: { last_read_at: new Date() },
    })

    const storedThread = await this.prisma.requisition_discussion_threads.findUnique({
      where: { id: thread.id },
      include: {
        participants: true,
        messages: { orderBy: { created_at: 'desc' }, take: 100 },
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
      resource_type: 'REQUISITION_FORM',
      requisition_form_id: rf.id,
      request_number: rf.request_number,
      description: rf.about_request,
      rf_type: rf.rf_type,
      program_name: rf.programs?.program_name || '',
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

  async sendMessage(rfId: string, userId: string, rawMessage: string) {
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : ''
    if (!message) throw new BadRequestException('Message cannot be empty')
    if (message.length > 2000) throw new BadRequestException('Message cannot exceed 2,000 characters')

    const { employee, rf, thread } = await this.getAccessContext(rfId, userId)
    const createdMessage = await this.prisma.requisition_discussion_messages.create({
      data: {
        thread_id: thread.id,
        sender_employee_id: employee.id,
        sender_name_snapshot: employee.full_name,
        body: message,
      },
    })

    const now = new Date()
    await this.prisma.requisition_discussion_participants.updateMany({
      where: { thread_id: thread.id, employee_id: employee.id },
      data: { last_read_at: now },
    })
    await this.prisma.requisition_discussion_threads.update({
      where: { id: thread.id },
      data: { updated_at: now },
    })

    const recipients = await this.prisma.requisition_discussion_participants.findMany({
      where: { thread_id: thread.id, employee_id: { not: employee.id } },
      select: { employee_id: true },
    })

    const url = `https://sim.puskapa.org/dashboard/procurement/${rf.program_id}/detail/${rf.program_project_related_id}/${rf.id}`
    try {
      await this.mailRepository.sendWorkflowToEmployees(
        recipients.map((recipient) => recipient.employee_id),
        `Pesan baru - ${rf.request_number}`,
        `${employee.full_name} mengirim pesan baru pada diskusi Requisition Form ${rf.request_number}. Silakan buka SIM PUSKAPA untuk membaca dan membalas pesan.`,
        url,
        'Buka Diskusi RF',
      )
    } catch (error) {
      console.error('Requisition discussion email notification failed:', rfId, error)
    }

    return {
      id: createdMessage.id,
      sender_employee_id: createdMessage.sender_employee_id,
      sender_name: createdMessage.sender_name_snapshot,
      body: createdMessage.body,
      created_at: createdMessage.created_at,
    }
  }
}
