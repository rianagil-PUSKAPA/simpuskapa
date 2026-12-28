import { Injectable } from '@nestjs/common'
import { CommonPrismaClient } from '@server/common/prisma.client'

const EMAIL_NOTIFICATIONS_SETTING_KEY = 'email_notifications_enabled'

@Injectable()
export class EmailNotificationSettingsRepository {
  constructor(private readonly prisma: CommonPrismaClient) {}

  async isEmailNotificationsEnabled(): Promise<boolean> {
    try {
      const setting = await this.prisma.system_settings.findUnique({
        where: { key: EMAIL_NOTIFICATIONS_SETTING_KEY },
      })

      // Preserve the current behavior until an administrator explicitly turns notifications OFF.
      return setting?.value ?? true
    } catch (error) {
      // Fail closed: if the global setting cannot be read, do not deliver notification emails.
      console.error('Unable to read the global email notification setting; suppressing delivery.', error)
      return false
    }
  }

  async setEmailNotificationsEnabled(enabled: boolean, updatedBy: string): Promise<boolean> {
    const setting = await this.prisma.system_settings.upsert({
      where: { key: EMAIL_NOTIFICATIONS_SETTING_KEY },
      create: {
        key: EMAIL_NOTIFICATIONS_SETTING_KEY,
        value: enabled,
        updated_by: updatedBy,
      },
      update: {
        value: enabled,
        updated_by: updatedBy,
      },
    })

    return setting.value
  }
}
