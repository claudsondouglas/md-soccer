import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Notification, type NotificationType } from "~/lib/db";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "~/lib/notifications";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.notificacoes";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Notificações · Soccer" }];
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function NotificationsPage() {
  const { saveId } = useOutletContext<CarreiraOutletContext>();

  const notifications = useLiveQuery(
    async () => db.notifications.where({ saveId }).reverse().sortBy("date"),
    [saveId],
    [] as Notification[],
  );

  const pendingActions = notifications.filter(
    (n) => n.requiresAction && !n.actionResolved,
  );
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      <Link
        to={`/carreira/${saveId}/escritorio`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Escritório
      </Link>

      <header className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
            Notificações
          </h1>
          <p className="text-sm text-white/60 mt-1">
            {notifications.length} eventos
            {unreadCount > 0 && (
              <>
                {" · "}
                <span className="text-pink-300 font-bold">
                  {unreadCount} não lida{unreadCount === 1 ? "" : "s"}
                </span>
              </>
            )}
            {pendingActions.length > 0 && (
              <>
                {" · "}
                <span className="text-amber-300 font-bold">
                  {pendingActions.length} pendente
                  {pendingActions.length === 1 ? "" : "s"} de ação
                </span>
              </>
            )}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead(saveId)}
            className="px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-xs font-bold uppercase tracking-wider transition"
          >
            Marcar todas como lidas
          </button>
        )}
      </header>

      {pendingActions.length > 0 && (
        <div className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-3 py-2 text-xs text-amber-100">
          O calendário fica travado enquanto houver cartas aguardando resposta.
        </div>
      )}

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {notifications.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Sem notificações ainda.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {notifications.map((n) => {
              const isPending = n.requiresAction && !n.actionResolved;
              const isUnread = !n.read;
              const detailHref = `/carreira/${saveId}/escritorio/notificacoes/${n.id}`;
              return (
                <li key={n.id} className="relative">
                  {isUnread && (
                    <span className="absolute left-0 top-0 bottom-0 w-1 bg-pink-500" />
                  )}
                  <Link
                    to={detailHref}
                    onClick={() => {
                      if (!n.read) void markNotificationRead(n.id);
                    }}
                    className={`pl-5 pr-4 py-3 flex gap-3 transition ${
                      isPending ? "bg-amber-500/10 hover:bg-amber-500/15" : ""
                    } ${
                      isUnread
                        ? "bg-white/[0.02] hover:bg-white/[0.06]"
                        : "hover:bg-white/5 opacity-65"
                    }`}
                  >
                    <div className="mt-1 shrink-0 text-base leading-none">
                      {isUnread ? (
                        <span
                          className={`inline-block w-2.5 h-2.5 rounded-full ${dotColor(n.type)}`}
                          aria-label="Não lida"
                        />
                      ) : (
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full border border-white/30"
                          aria-label="Lida"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-white/50">
                        <span>{labelFor(n.type)}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {dateFmt.format(n.date)}
                        </span>
                        {isPending && (
                          <>
                            <span>·</span>
                            <span className="text-amber-300 font-bold">
                              Aguardando
                            </span>
                          </>
                        )}
                        {isUnread ? (
                          <>
                            <span>·</span>
                            <span className="text-pink-300 font-bold">
                              Não lida
                            </span>
                          </>
                        ) : (
                          <>
                            <span>·</span>
                            <span className="text-white/40">Lida</span>
                          </>
                        )}
                      </div>
                      <div
                        className={`mt-0.5 ${
                          isUnread
                            ? "font-extrabold text-white"
                            : "font-medium text-white/70"
                        }`}
                      >
                        {n.title}
                      </div>
                      {n.body && (
                        <div
                          className={`text-sm mt-0.5 truncate ${
                            isUnread ? "text-white/80" : "text-white/50"
                          }`}
                        >
                          {n.body}
                        </div>
                      )}
                    </div>
                    <div className="text-white/40 self-center">›</div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function dotColor(type: NotificationType) {
  if (type === "draw") return "bg-amber-400";
  if (type === "transfer") return "bg-emerald-400";
  if (type === "match") return "bg-pink-400";
  if (type === "sponsor_offer") return "bg-sky-400";
  if (type === "transfer_offer") return "bg-violet-400";
  return "bg-white/40";
}

function labelFor(type: NotificationType) {
  if (type === "draw") return "Sorteio";
  if (type === "transfer") return "Transferência";
  if (type === "match") return "Partida";
  if (type === "sponsor_offer") return "Carta · Patrocínio";
  if (type === "transfer_offer") return "Carta · Proposta de compra";
  return "Sistema";
}
