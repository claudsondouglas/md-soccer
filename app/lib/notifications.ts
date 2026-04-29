import {
  db,
  hasTable,
  type Notification,
  type NotificationType,
  type SponsorOffer,
  type TransferOffer,
} from "./db";
import { formatCompact } from "./finance";

export interface PushNotificationInput {
  saveId: string;
  date: number;
  type: NotificationType;
  title: string;
  body?: string;
  requiresAction?: boolean;
  actionLink?: string;
  offerId?: string;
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
    requiresAction: input.requiresAction ?? undefined,
    actionResolved: input.requiresAction ? false : undefined,
    actionLink: input.actionLink,
    offerId: input.offerId,
  };
  await db.notifications.add(notification);
}

export async function pushTransferOfferLetter(input: {
  saveId: string;
  date: number;
  offer: TransferOffer;
  buyerName: string;
}): Promise<void> {
  await pushNotification({
    saveId: input.saveId,
    date: input.date,
    type: "transfer_offer",
    title: `${input.buyerName} quer ${input.offer.playerName}`,
    body: `Proposta de ${formatCompact(input.offer.amount)} · contrato de ${input.offer.durationYears} ano${
      input.offer.durationYears === 1 ? "" : "s"
    }.`,
    requiresAction: true,
    actionLink: "/escritorio/notificacoes",
    offerId: input.offer.id,
  });
}

export async function pushSponsorOfferLetter(input: {
  saveId: string;
  date: number;
  offer: SponsorOffer;
}): Promise<void> {
  const { offer } = input;
  let body: string;
  let title: string;
  if (offer.isRenewal) {
    title = `Renovação · ${offer.brandName}`;
    body = `${offer.brandName} quer renovar o contrato — proposta com bônus de fidelidade.`;
  } else if (offer.searched) {
    title = `Resposta · ${offer.brandName}`;
    body = `Resposta da ${offer.brandName} ao seu contato — proposta abaixo do mercado.`;
  } else {
    title = `Nova proposta · ${offer.brandName}`;
    body = `${offer.brandName} enviou uma carta com proposta de patrocínio.`;
  }
  await pushNotification({
    saveId: input.saveId,
    date: input.date,
    type: "sponsor_offer",
    title,
    body,
    requiresAction: true,
    actionLink: "/escritorio/patrocinios",
    offerId: offer.id,
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  await db.notifications.update(id, { read: true });
}

export async function markAllNotificationsRead(saveId: string): Promise<void> {
  if (!hasTable("notifications")) return;
  const unread = await db.notifications
    .where({ saveId })
    .filter((n) => !n.read)
    .toArray();
  if (unread.length === 0) return;
  await db.transaction("rw", db.notifications, async () => {
    for (const n of unread) {
      await db.notifications.update(n.id, { read: true });
    }
  });
}

export async function resolveNotificationsForOffer(
  saveId: string,
  offerId: string,
): Promise<void> {
  if (!hasTable("notifications")) return;
  const matching = await db.notifications
    .where({ saveId })
    .filter((n) => n.offerId === offerId)
    .toArray();
  for (const n of matching) {
    await db.notifications.update(n.id, {
      actionResolved: true,
      read: true,
    });
  }
}

export async function countPendingActionNotifications(
  saveId: string,
): Promise<number> {
  if (!hasTable("notifications")) return 0;
  const all = await db.notifications.where({ saveId }).toArray();
  return all.filter((n) => n.requiresAction && !n.actionResolved).length;
}
