import { db, type Notification, type NotificationType } from "./db";

export interface PushNotificationInput {
  saveId: string;
  date: number;
  type: NotificationType;
  title: string;
  body?: string;
}

export async function pushNotification(
  input: PushNotificationInput,
): Promise<void> {
  const notification: Notification = {
    id: crypto.randomUUID(),
    saveId: input.saveId,
    date: input.date,
    type: input.type,
    title: input.title,
    body: input.body,
    read: false,
  };
  await db.notifications.add(notification);
}

export async function markNotificationRead(id: string): Promise<void> {
  await db.notifications.update(id, { read: true });
}
