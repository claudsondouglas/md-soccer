import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, hasTable, type NotificationType } from "~/lib/db";
import { formatCompact } from "~/lib/finance";
import { findClubAnywhere } from "~/lib/leagues";
import { markNotificationRead } from "~/lib/notifications";
import {
  acceptSponsorOffer,
  declineSponsorOffer,
  SLOT_LABEL,
  TIER_COLOR,
  TIER_LABEL,
} from "~/lib/sponsors";
import {
  acceptTransferOffer,
  declineTransferOffer,
} from "~/lib/transfers";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.notificacoes.$notificationId";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Carta · Soccer" }];
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function NotificationDetailPage() {
  const { saveId, save } = useOutletContext<CarreiraOutletContext>();
  const { notificationId } = useParams<{ notificationId: string }>();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const notification = useLiveQuery(
    async () =>
      notificationId
        ? ((await db.notifications.get(notificationId)) ?? null)
        : null,
    [notificationId],
  );

  const sponsorOffer = useLiveQuery(
    async () => {
      if (!notification?.offerId) return null;
      if (notification.type !== "sponsor_offer") return null;
      if (!hasTable("sponsorOffers")) return null;
      return (await db.sponsorOffers.get(notification.offerId)) ?? null;
    },
    [notification?.offerId, notification?.type],
  );

  const transferOffer = useLiveQuery(
    async () => {
      if (!notification?.offerId) return null;
      if (notification.type !== "transfer_offer") return null;
      if (!hasTable("transferOffers")) return null;
      return (await db.transferOffers.get(notification.offerId)) ?? null;
    },
    [notification?.offerId, notification?.type],
  );

  useEffect(() => {
    if (notification && notification.id && !notification.read) {
      void markNotificationRead(notification.id);
    }
  }, [notification?.id, notification?.read]);

  async function onAcceptSponsor() {
    if (!sponsorOffer) return;
    setBusy(true);
    setError(null);
    try {
      await acceptSponsorOffer(sponsorOffer.id);
      navigate(`/carreira/${saveId}/escritorio/notificacoes`);
    } catch (err) {
      setError("Não foi possível assinar. Tente novamente.");
      setBusy(false);
    }
  }

  async function onDeclineSponsor() {
    if (!sponsorOffer) return;
    setBusy(true);
    setError(null);
    try {
      await declineSponsorOffer(sponsorOffer.id);
      navigate(`/carreira/${saveId}/escritorio/notificacoes`);
    } catch (err) {
      setError("Não foi possível recusar. Tente novamente.");
      setBusy(false);
    }
  }

  async function onAcceptTransfer() {
    if (!transferOffer) return;
    setBusy(true);
    setError(null);
    const result = await acceptTransferOffer(transferOffer.id);
    if (!result.ok) {
      setError(result.reason ?? "Não foi possível concluir a venda.");
      setBusy(false);
      return;
    }
    navigate(`/carreira/${saveId}/escritorio/notificacoes`);
  }

  async function onDeclineTransfer() {
    if (!transferOffer) return;
    setBusy(true);
    setError(null);
    try {
      await declineTransferOffer(transferOffer.id);
      navigate(`/carreira/${saveId}/escritorio/notificacoes`);
    } catch (err) {
      setError("Não foi possível recusar. Tente novamente.");
      setBusy(false);
    }
  }

  if (notification === undefined) {
    return <p className="text-sm text-white/60">Carregando…</p>;
  }

  if (notification === null) {
    return (
      <>
        <Link
          to={`/carreira/${saveId}/escritorio/notificacoes`}
          className="text-sm text-white/60 hover:text-white transition w-fit"
        >
          ← Notificações
        </Link>
        <p className="text-sm text-white/60">Notificação não encontrada.</p>
      </>
    );
  }

  const isPendingAction =
    !!notification.requiresAction && !notification.actionResolved;
  const isSponsorOffer = notification.type === "sponsor_offer";
  const isTransferOffer = notification.type === "transfer_offer";

  const sponsorExpiresInDays =
    sponsorOffer?.expiresAt != null
      ? Math.max(
          0,
          Math.ceil(
            (sponsorOffer.expiresAt - save.currentDate) / (24 * 60 * 60 * 1000),
          ),
        )
      : null;
  const transferExpiresInDays =
    transferOffer?.expiresAt != null
      ? Math.max(
          0,
          Math.ceil(
            (transferOffer.expiresAt - save.currentDate) /
              (24 * 60 * 60 * 1000),
          ),
        )
      : null;
  const transferBuyer = transferOffer
    ? findClubAnywhere(transferOffer.toClubId)
    : null;

  return (
    <>
      <Link
        to={`/carreira/${saveId}/escritorio/notificacoes`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Notificações
      </Link>

      <header>
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
          <span>{labelFor(notification.type)}</span>
          <span>·</span>
          <span className="tabular-nums">{dateFmt.format(notification.date)}</span>
          {isPendingAction && (
            <>
              <span>·</span>
              <span className="text-amber-300">Aguardando resposta</span>
            </>
          )}
        </div>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase mt-1">
          {notification.title}
        </h1>
        {notification.body && (
          <p className="text-sm text-white/70 mt-2">{notification.body}</p>
        )}
      </header>

      {isSponsorOffer && sponsorOffer && (
        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/5">
            <div className="text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
              Proposta
            </div>
            <div className="text-lg font-extrabold italic tracking-tight uppercase mt-0.5">
              {sponsorOffer.brandName}
            </div>
            <div
              className={`text-[11px] uppercase tracking-wider ${TIER_COLOR[sponsorOffer.tier]}`}
            >
              {TIER_LABEL[sponsorOffer.tier]} · {SLOT_LABEL[sponsorOffer.slot]}
            </div>
          </div>

          <dl className="px-4 py-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Valor anual
              </dt>
              <dd className="text-lg font-extrabold tabular-nums">
                {formatCompact(sponsorOffer.annualValue)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Duração
              </dt>
              <dd className="text-lg font-extrabold tabular-nums">
                {sponsorOffer.durationYears} ano
                {sponsorOffer.durationYears > 1 ? "s" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Total do contrato
              </dt>
              <dd className="text-base tabular-nums text-white/80">
                {formatCompact(
                  sponsorOffer.annualValue * sponsorOffer.durationYears,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Validade
              </dt>
              <dd className="text-base tabular-nums text-white/80">
                {sponsorExpiresInDays == null
                  ? "—"
                  : sponsorExpiresInDays === 0
                    ? "Hoje"
                    : `${sponsorExpiresInDays} dia${sponsorExpiresInDays === 1 ? "" : "s"}`}
              </dd>
            </div>
            {sponsorOffer.isRenewal && (
              <div className="col-span-2">
                <span className="inline-block text-[10px] uppercase tracking-wider text-emerald-200 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30">
                  Renovação · bônus de fidelidade
                </span>
              </div>
            )}
            {sponsorOffer.searched && (
              <div className="col-span-2">
                <span className="inline-block text-[10px] uppercase tracking-wider text-white/60 px-2 py-0.5 rounded bg-white/10">
                  Você procurou — proposta abaixo do mercado
                </span>
              </div>
            )}
          </dl>

          {error && (
            <div className="px-4 pb-2 text-xs text-rose-300">{error}</div>
          )}

          {isPendingAction ? (
            <div className="px-4 pb-4 flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onAcceptSponsor()}
                className="flex-1 px-3 py-2 rounded-md bg-pink-500 hover:bg-pink-400 disabled:opacity-30 text-sm font-bold uppercase tracking-wider transition"
              >
                Assinar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onDeclineSponsor()}
                className="flex-1 px-3 py-2 rounded-md bg-white/10 hover:bg-white/15 disabled:opacity-30 text-sm font-bold uppercase tracking-wider transition"
              >
                Recusar
              </button>
            </div>
          ) : (
            <div className="px-4 pb-4 text-xs text-white/50">
              Esta proposta já foi resolvida.
            </div>
          )}
        </section>
      )}

      {isTransferOffer && transferOffer && (
        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/5">
            <div className="text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
              Proposta de compra
            </div>
            <div className="text-lg font-extrabold italic tracking-tight uppercase mt-0.5">
              {transferBuyer?.name ?? transferOffer.toClubId}
            </div>
            <div className="text-[11px] uppercase tracking-wider text-white/60">
              Quer contratar {transferOffer.playerName}
            </div>
          </div>

          <dl className="px-4 py-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Valor da transferência
              </dt>
              <dd className="text-lg font-extrabold tabular-nums">
                {formatCompact(transferOffer.amount)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Salário ao jogador
              </dt>
              <dd className="text-base tabular-nums text-white/80">
                {formatCompact(transferOffer.salary)}/ano
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Contrato proposto
              </dt>
              <dd className="text-base tabular-nums text-white/80">
                {transferOffer.durationYears} ano
                {transferOffer.durationYears > 1 ? "s" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-white/50">
                Validade
              </dt>
              <dd className="text-base tabular-nums text-white/80">
                {transferExpiresInDays == null
                  ? "—"
                  : transferExpiresInDays === 0
                    ? "Hoje"
                    : `${transferExpiresInDays} dia${transferExpiresInDays === 1 ? "" : "s"}`}
              </dd>
            </div>
          </dl>

          {error && (
            <div className="px-4 pb-2 text-xs text-rose-300">{error}</div>
          )}

          {isPendingAction ? (
            <div className="px-4 pb-4 flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onAcceptTransfer()}
                className="flex-1 px-3 py-2 rounded-md bg-pink-500 hover:bg-pink-400 disabled:opacity-30 text-sm font-bold uppercase tracking-wider transition"
              >
                Vender
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onDeclineTransfer()}
                className="flex-1 px-3 py-2 rounded-md bg-white/10 hover:bg-white/15 disabled:opacity-30 text-sm font-bold uppercase tracking-wider transition"
              >
                Recusar
              </button>
            </div>
          ) : (
            <div className="px-4 pb-4 text-xs text-white/50">
              Esta proposta já foi resolvida.
            </div>
          )}
        </section>
      )}

      {isSponsorOffer && !sponsorOffer && (
        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 px-4 py-6 text-sm text-white/60">
          A oferta não está mais disponível — pode ter sido aceita, recusada ou
          expirada.
        </section>
      )}

      {isTransferOffer && !transferOffer && (
        <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 px-4 py-6 text-sm text-white/60">
          A proposta não está mais disponível — pode ter sido recusada ou
          expirada.
        </section>
      )}
    </>
  );
}

function labelFor(type: NotificationType) {
  if (type === "draw") return "Sorteio";
  if (type === "transfer") return "Transferência";
  if (type === "match") return "Partida";
  if (type === "sponsor_offer") return "Carta · Patrocínio";
  if (type === "transfer_offer") return "Carta · Proposta de compra";
  return "Sistema";
}
