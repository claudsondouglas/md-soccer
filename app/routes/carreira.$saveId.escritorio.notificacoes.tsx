import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Notification, type NotificationType } from "~/lib/db";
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

  return (
    <>
      <Link
        to={`/carreira/${saveId}/escritorio`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Escritório
      </Link>

      <header>
        <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
          Notificações
        </h1>
        <p className="text-sm text-white/60 mt-1">
          {notifications.length} eventos
        </p>
      </header>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {notifications.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Sem notificações ainda.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {notifications.map((n) => (
              <li key={n.id} className="px-4 py-3 flex gap-3">
                <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${dotColor(n.type)}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-white/50">
                    <span>{labelFor(n.type)}</span>
                    <span>·</span>
                    <span className="tabular-nums">{dateFmt.format(n.date)}</span>
                  </div>
                  <div className="font-semibold mt-0.5">{n.title}</div>
                  {n.body && (
                    <div className="text-sm text-white/70 mt-0.5">{n.body}</div>
                  )}
                </div>
              </li>
            ))}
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
  return "bg-white/40";
}

function labelFor(type: NotificationType) {
  if (type === "draw") return "Sorteio";
  if (type === "transfer") return "Transferência";
  if (type === "match") return "Partida";
  return "Sistema";
}
