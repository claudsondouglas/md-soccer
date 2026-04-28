import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db, hasTable, type ClubFans, type Match } from "~/lib/db";
import { findClubAnywhere, stadiumCapacity } from "~/lib/leagues";
import {
  computeAttendance,
  MAX_TICKET_PRICE,
  supportLevel,
  ticketPrice,
  totalFans,
} from "~/lib/fans";
import { computeForm } from "~/lib/form";
import { formatCompact } from "~/lib/finance";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.estadio";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Estádio · Soccer" }];
}

export default function StadiumPage() {
  const { saveId, save, team } = useOutletContext<CarreiraOutletContext>();
  const club = findClubAnywhere(team.clubId);

  const fans = useLiveQuery(
    async () => {
      if (!hasTable("clubFans")) return null;
      try {
        return (
          (await db.clubFans
            .where("[saveId+clubId]")
            .equals([saveId, team.clubId])
            .first()) ?? null
        );
      } catch {
        return null;
      }
    },
    [saveId, team.clubId],
    null as ClubFans | null,
  );

  const playedMatches = useLiveQuery(
    async () =>
      db.matches
        .where({ saveId })
        .filter((m) => m.played)
        .toArray(),
    [saveId],
    [] as Match[],
  );

  const capacity = club ? stadiumCapacity(club) : 20_000;
  const currentForm = useMemo(
    () => computeForm(playedMatches, team.clubId, save.currentDate),
    [playedMatches, team.clubId, save.currentDate],
  );
  const autoPrice = ticketPrice({ fans, form: currentForm });
  const supportPct = fans ? Math.round(supportLevel(fans, currentForm) * 100) : 0;

  const [price, setPrice] = useState<number>(team.ticketPrice ?? autoPrice);
  const [isManual, setIsManual] = useState<boolean>(team.ticketPrice != null);
  const [savedFlash, setSavedFlash] = useState<boolean>(false);

  useEffect(() => {
    setIsManual(team.ticketPrice != null);
    setPrice(team.ticketPrice ?? autoPrice);
  }, [team.ticketPrice, autoPrice]);

  const projectedAttendance = useMemo(() => {
    if (!fans) return null;
    const att = computeAttendance({
      homeFans: fans,
      awayFans: null,
      capacity,
      homeForm: currentForm,
      ticketPrice: price,
    });
    return att;
  }, [fans, capacity, currentForm, price]);

  const projectedRevenue = projectedAttendance
    ? projectedAttendance.attendance * price
    : 0;

  async function persist(value: number | null) {
    await db.teams.update(team.id, {
      ticketPrice: value ?? undefined,
    });
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1200);
  }

  function applyManual() {
    setIsManual(true);
    void persist(price);
  }

  function applyAuto() {
    setIsManual(false);
    setPrice(autoPrice);
    void persist(null);
  }

  const fillPct = projectedAttendance
    ? Math.round(projectedAttendance.fillPct * 100)
    : 0;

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
          Estádio
        </h1>
        <p className="text-sm text-white/60 mt-1">
          {club?.name ?? team.name} · {formatCount(capacity)} lugares
        </p>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Capacidade" value={formatCount(capacity)} />
        <Kpi
          label="Adeptos"
          value={fans ? formatCount(totalFans(fans)) : "—"}
        />
        <Kpi
          label="Apoio"
          value={fans ? `${supportPct}%` : "—"}
          hint={supportLabel(supportPct)}
        />
        <Kpi
          label="Forma do clube"
          value={`${Math.round(currentForm * 100)}%`}
          hint={formLabel(currentForm)}
        />
      </section>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-5 flex flex-col gap-4">
        <div className="flex items-baseline justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-white/80 italic">
              Preço do ingresso
            </h2>
            <p className="text-xs text-white/50 mt-0.5">
              R$ 0–{MAX_TICKET_PRICE} · cobrado por torcedor em jogos como mandante
            </p>
          </div>
          <div
            className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded border transition ${
              isManual
                ? "bg-pink-500/15 text-pink-300 border-pink-500/30"
                : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
            }`}
          >
            {isManual ? "Manual" : "Automático"}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="text-4xl font-extrabold tabular-nums">
              R$ {price}
            </span>
            <span className="text-xs text-white/50 tabular-nums">
              sugerido: R$ {autoPrice} (forma {Math.round(currentForm * 100)}%)
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={MAX_TICKET_PRICE}
            step={5}
            value={price}
            onChange={(e) => {
              const v = Number(e.target.value);
              setPrice(v);
              setIsManual(true);
            }}
            className="w-full accent-pink-500"
          />
          <div className="flex items-center justify-between text-[10px] text-white/40 tabular-nums">
            <span>R$ 0</span>
            <span>R$ {Math.round(MAX_TICKET_PRICE / 2)}</span>
            <span>R$ {MAX_TICKET_PRICE}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Cell
            label="Público estimado"
            value={
              projectedAttendance
                ? `${formatCount(projectedAttendance.attendance)} (${fillPct}%)`
                : "—"
            }
          />
          <Cell
            label="Renda estimada"
            value={projectedRevenue ? formatCompact(projectedRevenue) : "—"}
            hint="por jogo como mandante"
          />
        </div>

        <div className="flex items-center gap-2 pt-1 flex-wrap">
          <button
            type="button"
            onClick={applyManual}
            disabled={isManual && team.ticketPrice === price}
            className="px-4 py-2.5 rounded-lg bg-pink-500 hover:bg-pink-400 disabled:opacity-30 disabled:cursor-not-allowed transition font-bold uppercase tracking-wider text-sm"
          >
            Salvar preço
          </button>
          <button
            type="button"
            onClick={applyAuto}
            disabled={!isManual}
            className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition font-bold uppercase tracking-wider text-sm"
          >
            Voltar ao automático
          </button>
          {savedFlash && (
            <span className="text-xs text-emerald-300 uppercase tracking-wider font-bold">
              ✓ Salvo
            </span>
          )}
        </div>

        <div className="rounded-lg bg-black/20 border border-white/5 px-3 py-2 text-[11px] text-white/60 leading-relaxed">
          Preços altos afastam público — torcida pondera o preço pela forma do
          clube e pelo apoio. Em modo automático, o jogo escolhe um valor
          balanceado entre forma e tamanho da torcida.
        </div>
      </section>
    </>
  );
}

function Kpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold">
        {label}
      </div>
      <div className="text-xl font-extrabold tabular-nums mt-1">{value}</div>
      {hint && <div className="text-[10px] text-white/50 mt-0.5">{hint}</div>}
    </div>
  );
}

function Cell({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg bg-black/20 border border-white/5 px-3 py-2">
      <div className="text-[9px] uppercase tracking-wider text-white/50 font-bold">
        {label}
      </div>
      <div className="text-sm font-bold tabular-nums">{value}</div>
      {hint && <div className="text-[10px] text-white/40 mt-0.5">{hint}</div>}
    </div>
  );
}

function supportLabel(pct: number): string {
  if (pct >= 75) return "Apoio total";
  if (pct >= 55) return "Apoio firme";
  if (pct >= 35) return "Apoio dividido";
  return "Apoio em queda";
}

function formLabel(form: number): string {
  if (form >= 0.75) return "Embalado";
  if (form >= 0.55) return "Boa fase";
  if (form >= 0.4) return "Instável";
  return "Em baixa";
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return n.toString();
}
