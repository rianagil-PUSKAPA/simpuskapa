import { INestApplication, Injectable, OnModuleInit } from '@nestjs/common'
import { MailtrapClient } from 'mailtrap'
import { notificationMessage } from '../../shared/app-links.cjs'
import { EmailNotificationSettingsRepository } from '@server/repositories/email-notification-settings.repository'

@Injectable()
export class MailTransporter implements OnModuleInit {
  public client: MailtrapClient
  constructor(private readonly emailNotificationSettings: EmailNotificationSettingsRepository) {}
  async onModuleInit() {
    this.client = new MailtrapClient({
      token: process.env['MAILTRAP_TOKEN'] || '<YOUR_API_TOKEN>',
    })
    // All workflow notifications, including AAR attachments, share this transport.
    const send = this.client.send.bind(this.client)
    this.client.send = async (message) => {
      const category = String((message as any)?.category || '').trim().toLowerCase()
      const isSecurityEmail = category === 'security'

      if (!isSecurityEmail && !(await this.emailNotificationSettings.isEmailNotificationsEnabled())) {
        console.info('SIM PUSKAPA email notification suppressed by the global admin setting.', { category })
        return { suppressedByMaintenance: true } as any
      }

      return send(notificationMessage(message))
    }
  }

  async enableShutdownHooks(app: INestApplication) {}
}
