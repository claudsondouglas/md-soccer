import { Link, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "~/lib/db";
import { useGame } from "~/lib/store";
import type { Route } from "./+types/home";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Soccer" }];
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function Home() {
  const navigate = useNavigate();
  const setActiveSave = useGame((s) => s.setActiveSave);
  const deleteSave = useGame((s) => s.deleteSave);

  const saves = useLiveQuery(
    () => db.saves.orderBy("updatedAt").reverse().toArray(),
    [],
  );

  return (
    <main className="min-h-dvh bg-[#0a1f3a] text-white">
      <div className="mx-auto max-w-3xl p-6 flex flex-col gap-6">
        <header className="pt-10 pb-2">
          <div className="text-[10px] uppercase tracking-[0.3em] text-pink-400 font-bold">
            Modo Carreira
          </div>
          <h1 className="text-5xl font-extrabold italic tracking-tighter mt-1">
            SOCCER
          </h1>
          <p className="text-sm text-white/60 mt-3 max-w-sm">
            Comande um clube no Brasileirão. Avance pelas temporadas e construa
            uma dinastia.
          </p>
        </header>

        <Link
          to="/carreira/new"
          className="block w-full text-center rounded-xl bg-pink-500 hover:bg-pink-400 transition font-bold uppercase tracking-wider py-4 text-sm"
        >
          + Nova Carreira
        </Link>

        <section className="flex flex-col gap-2">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 italic px-1">
            Suas carreiras
          </h2>

          {saves === undefined ? (
            <div className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-4 text-sm text-white/40">
              Carregando…
            </div>
          ) : saves.length === 0 ? (
            <div className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-8 text-center text-sm text-white/40">
              Nenhuma carreira ainda. Crie a primeira acima.
            </div>
          ) : (
            saves.map((save) => (
              <div
                key={save.id}
                className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 hover:bg-[#4a2658] transition flex items-stretch overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveSave(save.id);
                    navigate(`/carreira/${save.id}`);
                  }}
                  className="flex-1 text-left px-4 py-3 min-w-0"
                >
                  <div className="font-bold truncate">{save.name}</div>
                  <div className="text-xs text-white/50 mt-0.5">
                    Atualizado {dateFmt.format(save.updatedAt)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Apagar carreira "${save.name}"?`)) {
                      void deleteSave(save.id);
                    }
                  }}
                  className="px-4 text-[10px] uppercase tracking-wider font-bold text-white/40 hover:text-rose-400 hover:bg-rose-500/10 transition"
                >
                  Apagar
                </button>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  );
}
