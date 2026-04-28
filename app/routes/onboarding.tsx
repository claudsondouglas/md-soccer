import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "~/lib/db";
import { useGame } from "~/lib/store";
import { LEAGUES } from "~/lib/leagues";
import { Stars } from "~/components/stars";
import type { Route } from "./+types/onboarding";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Escolher time · Soccer" }];
}

export default function Onboarding() {
  const navigate = useNavigate();
  const activeSaveId = useGame((s) => s.activeSaveId);
  const createTeam = useGame((s) => s.createTeam);

  const save = useLiveQuery(
    async () =>
      activeSaveId ? (await db.saves.get(activeSaveId)) ?? null : null,
    [activeSaveId],
  );
  const team = useLiveQuery(
    async () =>
      activeSaveId
        ? (await db.teams.where({ saveId: activeSaveId }).first()) ?? null
        : null,
    [activeSaveId],
  );

  const [leagueId, setLeagueId] = useState(LEAGUES[0]?.id ?? "");
  const [clubId, setClubId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const league = LEAGUES.find((l) => l.id === leagueId);
  const selectedClub = league?.clubs.find((c) => c.id === clubId);

  useEffect(() => {
    if (!activeSaveId || save === null) {
      navigate("/", { replace: true });
    }
  }, [activeSaveId, save, navigate]);

  useEffect(() => {
    if (activeSaveId && team) {
      navigate(`/carreira/${activeSaveId}`, { replace: true });
    }
  }, [activeSaveId, team, navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSaveId || !clubId || submitting) return;
    setSubmitting(true);
    try {
      await createTeam({ saveId: activeSaveId, leagueId, clubId });
      navigate(`/carreira/${activeSaveId}`, { replace: true });
    } catch (err) {
      setSubmitting(false);
      alert(err instanceof Error ? err.message : "Erro ao criar time");
    }
  }

  if (!activeSaveId || save === undefined || team === undefined) {
    return (
      <main className="min-h-dvh bg-[#0a1f3a] text-white flex items-center justify-center p-6">
        <p className="text-sm text-white/60">Carregando…</p>
      </main>
    );
  }

  if (!save || team) return null;

  return (
    <main className="min-h-dvh bg-[#0a1f3a] text-white pb-24">
      <div className="mx-auto max-w-5xl p-6 flex flex-col gap-6">
        <header className="pt-6">
          <Link
            to="/"
            className="text-sm text-white/60 hover:text-white transition"
          >
            ← Voltar
          </Link>
          <div className="mt-8">
            <div className="text-[10px] uppercase tracking-[0.3em] text-pink-400 font-bold">
              Etapa 2 de 2
            </div>
            <h1 className="text-3xl font-extrabold italic tracking-tighter mt-1">
              ESCOLHA SEU TIME
            </h1>
            <p className="text-sm text-white/60 mt-2">{save.name}</p>
          </div>
        </header>

        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <label className="flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
              Liga
            </span>
            <select
              value={leagueId}
              onChange={(e) => {
                setLeagueId(e.target.value);
                setClubId(null);
              }}
              className="rounded-xl bg-[#3d1d4a]/80 border border-white/10 px-4 py-3 outline-none focus:border-pink-500 focus:bg-[#3d1d4a] transition appearance-none"
            >
              {LEAGUES.map((l) => (
                <option key={l.id} value={l.id} className="text-white bg-[#3d1d4a]">
                  {l.name} ({l.country})
                </option>
              ))}
            </select>
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 mb-2">
              Clube
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {league?.clubs.map((club) => {
                const selected = clubId === club.id;
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => setClubId(club.id)}
                    aria-pressed={selected}
                    className={`flex flex-col items-stretch rounded-xl overflow-hidden transition text-left border ${
                      selected
                        ? "ring-2 ring-pink-500 bg-[#4a2658] border-transparent"
                        : "bg-[#3d1d4a]/80 hover:bg-[#4a2658] border-white/5"
                    }`}
                  >
                    <div className="flex h-10">
                      <div
                        className="flex-1"
                        style={{ backgroundColor: club.primaryColor }}
                      />
                      <div
                        className="flex-1"
                        style={{ backgroundColor: club.secondaryColor }}
                      />
                    </div>
                    <div className="px-3 py-2 flex flex-col gap-1">
                      <div className="text-sm font-semibold truncate">
                        {club.name}
                      </div>
                      <Stars rating={club.rating} className="text-[10px]" />
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="sticky bottom-0 -mx-6 px-6 pt-4 pb-6 bg-gradient-to-t from-[#0a1f3a] via-[#0a1f3a] to-transparent">
            <button
              type="submit"
              disabled={!clubId || submitting}
              className="w-full rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-40 disabled:cursor-not-allowed transition font-bold uppercase tracking-wider py-4 text-sm flex items-center justify-center gap-2"
            >
              {submitting
                ? "Salvando…"
                : selectedClub
                  ? `Confirmar ${selectedClub.name} →`
                  : "Selecione um clube"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
