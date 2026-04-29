import { useEffect } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Save, type Team } from "~/lib/db";
import { useGame } from "~/lib/store";
import { findClub, type Club } from "~/lib/leagues";
import { Stars } from "~/components/stars";

export interface CarreiraOutletContext {
  saveId: string;
  save: Save;
  team: Team;
  club: Club | null;
}

export default function CarreiraLayout() {
  const { saveId } = useParams<{ saveId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const setActiveSave = useGame((s) => s.setActiveSave);

  const save = useLiveQuery(
    async () => (saveId ? (await db.saves.get(saveId)) ?? null : null),
    [saveId],
  );
  const team = useLiveQuery(
    async () =>
      saveId ? (await db.teams.where({ saveId }).first()) ?? null : null,
    [saveId],
  );

  useEffect(() => {
    if (saveId) setActiveSave(saveId);
  }, [saveId, setActiveSave]);

  useEffect(() => {
    if (save === null) navigate("/", { replace: true });
  }, [save, navigate]);

  useEffect(() => {
    if (saveId && save && team === null) {
      navigate("/onboarding", { replace: true });
    }
  }, [saveId, save, team, navigate]);

  if (!saveId || save === undefined || team === undefined) {
    return (
      <main className="min-h-dvh bg-[#0a1f3a] text-white flex items-center justify-center p-6">
        <p className="text-sm text-white/60">Carregando…</p>
      </main>
    );
  }

  if (!save || !team) return null;

  const club = findClub(team.leagueId, team.clubId) ?? null;
  const path = location.pathname;
  const base = `/carreira/${saveId}`;

  const context: CarreiraOutletContext = { saveId, save, team, club };

  return (
    <main className="min-h-dvh bg-[#0a1f3a] text-white">
      <div className="mx-auto max-w-5xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div className="select-none">
            <div className="text-[8px] uppercase tracking-[0.3em] text-pink-400 font-bold">
              Modo Carreira
            </div>
            <div className="text-2xl font-extrabold italic tracking-tighter leading-none">
              SOCCER
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-[#3d1d4a]/80 px-3 py-2 border border-white/5">
            <div className="w-9 h-9 rounded-full border border-white/20 overflow-hidden flex shrink-0">
              <div
                className="flex-1"
                style={{ backgroundColor: team.primaryColor }}
              />
              <div
                className="flex-1"
                style={{ backgroundColor: team.secondaryColor }}
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{save.name}</div>
              <div className="text-xs text-white/60 truncate">{team.name}</div>
              {club && (
                <Stars rating={club.rating} className="text-[10px] mt-0.5" />
              )}
            </div>
          </div>
        </div>

        <nav className="flex gap-6 border-b border-white/10 text-sm font-bold tracking-wider uppercase">
          <Link to={base} className={tabClass(path === base)}>
            Central
          </Link>
          <Link
            to={`${base}/elenco`}
            className={tabClass(
              path.startsWith(`${base}/elenco`) ||
                path.startsWith(`${base}/base`),
            )}
          >
            Elenco
          </Link>
          <Link
            to={`${base}/transferencias`}
            className={tabClass(path.startsWith(`${base}/transferencias`))}
          >
            Transferências
          </Link>
          <Link
            to={`${base}/escritorio`}
            className={tabClass(path.startsWith(`${base}/escritorio`))}
          >
            Escritório
          </Link>
          <Link
            to={`${base}/temporada`}
            className={tabClass(isTemporadaPath(path, base))}
          >
            Temporada
          </Link>
        </nav>

        <Outlet context={context} />
      </div>
    </main>
  );
}

function tabClass(active: boolean, disabled = false): string {
  const baseCls = "pb-3 -mb-px border-b-2";
  if (active) return `${baseCls} border-pink-500 text-white`;
  if (disabled)
    return `${baseCls} border-transparent text-white/40 cursor-not-allowed`;
  return `${baseCls} border-transparent text-white/70 hover:text-white hover:border-white/30 transition`;
}

function isTemporadaPath(path: string, base: string): boolean {
  return (
    path.startsWith(`${base}/temporada`) ||
    path.startsWith(`${base}/tabela`) ||
    path.startsWith(`${base}/status`) ||
    path.startsWith(`${base}/calendario`) ||
    path.startsWith(`${base}/copa`) ||
    path.startsWith(`${base}/libertadores`)
  );
}
