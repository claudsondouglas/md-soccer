import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  hasTable,
  safeReadAllCompositions,
  type FinanceEntry,
  type Player,
  type PlayerPosition,
  type ScoutKnowledge,
  type ScoutReport,
} from "~/lib/db";
import {
  findClub,
  findClubAnywhere,
  findLeague,
  homeLeagueOf,
} from "~/lib/leagues";
import { formatCompact } from "~/lib/finance";
import { useGame } from "~/lib/store";
import { effectivePrice } from "~/lib/values";
import { ContractModal } from "~/components/contract-modal";
import type { ContractOffer } from "~/lib/salary";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.transferencias.mercado";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Mercado · Soccer" }];
}

const POSITIONS: ("ALL" | PlayerPosition)[] = ["ALL", "GK", "DF", "MF", "FW"];
const POSITION_LABEL: Record<"ALL" | PlayerPosition, string> = {
  ALL: "Todas",
  GK: "GK",
  DF: "DF",
  MF: "MF",
  FW: "FW",
};

type LeagueFilter = "all" | "mine" | string;
type Listing = "listed" | "all";
type SortKey = "ovr" | "price" | "age";

interface FilterState {
  pos: "ALL" | PlayerPosition;
  listing: Listing;
  leagueFilter: LeagueFilter;
  nationality: string;
  search: string;
  ageMin: number;
  ageMax: number;
  ovrMin: number;
  ovrMax: number;
  priceMax: number | null;
}

const DEFAULT_FILTERS: FilterState = {
  pos: "ALL",
  listing: "listed",
  leagueFilter: "mine",
  nationality: "ALL",
  search: "",
  ageMin: 16,
  ageMax: 40,
  ovrMin: 50,
  ovrMax: 99,
  priceMax: null,
};

interface PlayerRow {
  player: Player;
  price: number;
  clubName: string;
  clubPrimary: string;
  clubSecondary: string;
  leagueId?: string;
  leagueName: string;
}

function shortLeagueName(leagueId: string): string {
  const name = findLeague(leagueId)?.name ?? leagueId;
  return name
    .replace(/^Brasileirão\s+/, "")
    .replace(/^Liga Profesional\s+/, "")
    .replace(/^Premier League\s+/, "")
    .replace(/^La Liga\s+/, "");
}

const PRICE_PRESETS: { label: string; value: number | null }[] = [
  { label: "Sem máx.", value: null },
  { label: "1M", value: 1_000_000 },
  { label: "5M", value: 5_000_000 },
  { label: "20M", value: 20_000_000 },
  { label: "50M", value: 50_000_000 },
  { label: "100M", value: 100_000_000 },
];

export default function MarketPage() {
  const { saveId, team } = useOutletContext<CarreiraOutletContext>();
  const buyPlayer = useGame((s) => s.buyPlayer);

  const [draft, setDraft] = useState<FilterState>(DEFAULT_FILTERS);
  const [applied, setApplied] = useState<FilterState>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortKey>("ovr");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [negotiating, setNegotiating] = useState<{
    player: Player;
    price: number;
  } | null>(null);
  const [rejection, setRejection] = useState<string | null>(null);

  const dirty = useMemo(
    () =>
      draft.pos !== applied.pos ||
      draft.listing !== applied.listing ||
      draft.leagueFilter !== applied.leagueFilter ||
      draft.nationality !== applied.nationality ||
      draft.search !== applied.search ||
      draft.ageMin !== applied.ageMin ||
      draft.ageMax !== applied.ageMax ||
      draft.ovrMin !== applied.ovrMin ||
      draft.ovrMax !== applied.ovrMax ||
      draft.priceMax !== applied.priceMax,
    [draft, applied],
  );

  function patchDraft(patch: Partial<FilterState>) {
    setDraft((d) => ({ ...d, ...patch }));
  }

  const finance = useLiveQuery(
    async () => db.finance.where({ saveId }).toArray(),
    [saveId],
    [] as FinanceEntry[],
  );
  const players = useLiveQuery(
    async () =>
      db.players
        .where({ saveId })
        .filter((p) => !p.category || p.category === "pro")
        .toArray(),
    [saveId],
    [] as Player[],
  );
  const compositions = useLiveQuery(
    async () => safeReadAllCompositions(saveId),
    [saveId],
    [],
  );
  const reports = useLiveQuery(
    async () => {
      if (!hasTable("scoutReports")) return [];
      return db.scoutReports
        .where("[saveId+clubId]")
        .equals([saveId, team.clubId])
        .toArray();
    },
    [saveId, team.clubId],
    [] as ScoutReport[],
  );
  const reportByPlayerId = useMemo(() => {
    const map = new Map<string, ScoutReport>();
    for (const r of reports) map.set(r.playerId, r);
    return map;
  }, [reports]);
  const [showUnknown, setShowUnknown] = useState(false);

  const cash = finance.reduce((s, e) => s + e.amount, 0);
  const myClub = findClub(team.leagueId, team.clubId);
  const myRating = myClub?.rating ?? 0.5;

  // Map clubId → leagueId based on current compositions
  const clubLeague = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of compositions) {
      for (const id of c.clubIds) map.set(id, c.leagueId);
    }
    return map;
  }, [compositions]);

  // Distinct leagues that exist for this save
  const leaguesAvailable = useMemo(() => {
    const set = new Set(compositions.map((c) => c.leagueId));
    return Array.from(set);
  }, [compositions]);

  // Distinct nationalities present in the player pool
  const nationalitiesAvailable = useMemo(() => {
    const set = new Set<string>();
    for (const p of players) if (p.nationality) set.add(p.nationality);
    return Array.from(set).sort();
  }, [players]);

  const rows: PlayerRow[] = useMemo(() => {
    return players
      .filter((p) => p.clubId !== team.clubId)
      .map((p) => {
        const club = findClubAnywhere(p.clubId);
        const leagueId = clubLeague.get(p.clubId) ?? homeLeagueOf(p.clubId)?.id;
        const leagueName = leagueId ? shortLeagueName(leagueId) : "—";
        const price = effectivePrice({
          player: p,
          sellerRating: club?.rating ?? 0.5,
          buyerRating: myRating,
        });
        return {
          player: p,
          price,
          clubName: club?.name ?? p.clubId,
          clubPrimary: club?.primaryColor ?? "#888",
          clubSecondary: club?.secondaryColor ?? "#888",
          leagueId,
          leagueName,
        };
      });
  }, [players, team.clubId, myRating, clubLeague]);

  const filtered = useMemo(() => {
    const q = applied.search.trim().toLowerCase();
    return rows.filter((r) => {
      // Filtro de scout: por padrão esconde quem o clube não conhece (nível 0).
      const level = (reportByPlayerId.get(r.player.id)?.knowledgeLevel ?? 0) as
        | ScoutKnowledge;
      if (!showUnknown && level === 0) return false;
      if (applied.listing === "listed" && !r.player.listed) return false;
      if (applied.pos !== "ALL" && r.player.position !== applied.pos)
        return false;
      if (applied.leagueFilter === "mine" && r.leagueId !== team.leagueId)
        return false;
      if (
        applied.leagueFilter !== "all" &&
        applied.leagueFilter !== "mine" &&
        r.leagueId !== applied.leagueFilter
      )
        return false;
      if (r.player.age < applied.ageMin || r.player.age > applied.ageMax)
        return false;
      if (
        r.player.overall < applied.ovrMin ||
        r.player.overall > applied.ovrMax
      )
        return false;
      if (applied.priceMax != null && r.price > applied.priceMax) return false;
      if (
        applied.nationality !== "ALL" &&
        r.player.nationality !== applied.nationality
      )
        return false;
      if (q && !r.player.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, applied, team.leagueId, reportByPlayerId, showUnknown]);

  const sorted = useMemo(() => {
    const out = [...filtered];
    out.sort((a, b) => {
      const al = a.player.listed ? 1 : 0;
      const bl = b.player.listed ? 1 : 0;
      if (applied.listing === "all" && al !== bl) return bl - al;
      if (sort === "ovr") return b.player.overall - a.player.overall;
      if (sort === "price") return a.price - b.price;
      if (sort === "age") return a.player.age - b.player.age;
      return 0;
    });
    return out;
  }, [filtered, applied.listing, sort]);

  function startNegotiation(player: Player, price: number) {
    setRejection(null);
    setFeedback(null);
    setNegotiating({ player, price });
  }

  async function submitOffer(offer: ContractOffer) {
    if (!negotiating) return;
    setBusyId(negotiating.player.id);
    const result = await buyPlayer(negotiating.player.id, offer);
    setBusyId(null);
    if (result.ok) {
      setNegotiating(null);
      setRejection(null);
      setFeedback(
        `${negotiating.player.name} contratado por ${formatCompact(result.price ?? 0)} + ${formatCompact(offer.salary)}/ano.`,
      );
      return;
    }
    if (result.rejectedByPlayer) {
      setRejection(result.reason ?? "Jogador recusou a oferta");
      return;
    }
    setNegotiating(null);
    setFeedback(result.reason ?? "Não foi possível comprar.");
  }

  function resetFilters() {
    setDraft(DEFAULT_FILTERS);
    setApplied(DEFAULT_FILTERS);
    setSort("ovr");
  }

  function applyFilters() {
    setApplied(draft);
  }

  return (
    <>
      <Link
        to={`/carreira/${saveId}/transferencias`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Transferências
      </Link>

      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
            Mercado
          </h1>
          <p className="text-sm text-white/60 mt-1">
            {sorted.length} jogador{sorted.length === 1 ? "" : "es"} encontrado
            {sorted.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
            Caixa
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCompact(cash)}
          </div>
        </div>
      </header>

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
            Filtros
          </h2>
          <button
            type="button"
            onClick={resetFilters}
            className="text-[10px] uppercase tracking-wider text-white/50 hover:text-white transition"
          >
            Limpar filtros
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters();
          }}
          className="flex flex-col gap-4"
        >
          <input
            type="search"
            value={draft.search}
            onChange={(e) => patchDraft({ search: e.target.value })}
            placeholder="Buscar jogador por nome…"
            className="rounded-lg bg-black/20 border border-white/10 px-3 py-2 text-sm outline-none focus:border-pink-500 transition placeholder:text-white/30"
          />

          <FilterGroup label="Liga">
            <PillButton
              label="Minha liga"
              active={draft.leagueFilter === "mine"}
              onClick={() => patchDraft({ leagueFilter: "mine" })}
            />
            {leaguesAvailable.map((id) => (
              <PillButton
                key={id}
                label={shortLeagueName(id)}
                active={draft.leagueFilter === id}
                onClick={() => patchDraft({ leagueFilter: id })}
              />
            ))}
            <PillButton
              label="Todas"
              active={draft.leagueFilter === "all"}
              onClick={() => patchDraft({ leagueFilter: "all" })}
            />
          </FilterGroup>

          <FilterGroup label="Posição">
            {POSITIONS.map((p) => (
              <PillButton
                key={p}
                label={POSITION_LABEL[p]}
                active={draft.pos === p}
                onClick={() => patchDraft({ pos: p })}
              />
            ))}
          </FilterGroup>

          {nationalitiesAvailable.length > 0 && (
            <FilterGroup label="Nacionalidade">
              <PillButton
                label="Todas"
                active={draft.nationality === "ALL"}
                onClick={() => patchDraft({ nationality: "ALL" })}
              />
              {nationalitiesAvailable.map((n) => (
                <PillButton
                  key={n}
                  label={n}
                  active={draft.nationality === n}
                  onClick={() => patchDraft({ nationality: n })}
                />
              ))}
            </FilterGroup>
          )}

          <FilterGroup label="Disponibilidade">
            <PillButton
              label="À venda"
              active={draft.listing === "listed"}
              onClick={() => patchDraft({ listing: "listed" })}
            />
            <PillButton
              label="Todos"
              active={draft.listing === "all"}
              onClick={() => patchDraft({ listing: "all" })}
            />
          </FilterGroup>

          <FilterGroup label="Olheiros">
            <PillButton
              label="Conhecidos"
              active={!showUnknown}
              onClick={() => setShowUnknown(false)}
            />
            <PillButton
              label="Mostrar todos"
              active={showUnknown}
              onClick={() => setShowUnknown(true)}
            />
          </FilterGroup>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <RangeInput
              label="Idade"
              min={16}
              max={40}
              valueMin={draft.ageMin}
              valueMax={draft.ageMax}
              onChange={(min, max) => patchDraft({ ageMin: min, ageMax: max })}
            />
            <RangeInput
              label="Overall"
              min={40}
              max={99}
              valueMin={draft.ovrMin}
              valueMax={draft.ovrMax}
              onChange={(min, max) => patchDraft({ ovrMin: min, ovrMax: max })}
            />
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
              Preço máximo
            </span>
            <div className="flex flex-wrap gap-1">
              {PRICE_PRESETS.map((p) => (
                <PillButton
                  key={p.label}
                  label={p.label}
                  active={draft.priceMax === p.value}
                  onClick={() => patchDraft({ priceMax: p.value })}
                />
              ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-lg bg-pink-500 hover:bg-pink-400 transition font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2"
            >
              {dirty ? "Pesquisar" : "Atualizado"}
              {dirty && <span>→</span>}
            </button>
            {dirty && (
              <span className="text-[10px] uppercase tracking-wider text-pink-300/80">
                · Filtros não aplicados
              </span>
            )}
          </div>
        </form>

        <FilterGroup label="Ordenar por">
          <PillButton
            label="Overall"
            active={sort === "ovr"}
            onClick={() => setSort("ovr")}
          />
          <PillButton
            label="Preço ↑"
            active={sort === "price"}
            onClick={() => setSort("price")}
          />
          <PillButton
            label="Idade ↑"
            active={sort === "age"}
            onClick={() => setSort("age")}
          />
        </FilterGroup>
      </section>

      {feedback && (
        <div className="rounded-lg bg-pink-500/15 border border-pink-500/30 px-3 py-2 text-sm">
          {feedback}
        </div>
      )}

      <section className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden">
        {sorted.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-white/40">
            Nenhum jogador atende aos filtros atuais.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-white/60">
                <tr>
                  <th className="text-left px-3 py-3 font-bold w-12">Pos</th>
                  <th className="text-left px-3 py-3 font-bold">Jogador</th>
                  <th className="text-left px-3 py-3 font-bold">Clube</th>
                  <th className="text-left px-3 py-3 font-bold w-20">Liga</th>
                  <th className="text-right px-2 py-3 font-bold w-12">Idade</th>
                  <th className="text-right px-2 py-3 font-bold w-12">OVR</th>
                  <th className="text-right px-3 py-3 font-bold w-28">Preço</th>
                  <th className="text-right px-3 py-3 font-bold w-24"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const p = r.player;
                  const busy = busyId === p.id;
                  const cantAfford = cash < r.price;
                  return (
                    <tr
                      key={p.id}
                      className="border-t border-white/5 hover:bg-white/5 transition"
                    >
                      <td className="px-3 py-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                          {p.position}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{p.name}</span>
                          {p.nationality && (
                            <span
                              className="text-[9px] uppercase tracking-wider font-bold text-white/60 bg-white/10 border border-white/15 px-1.5 py-0.5 rounded"
                              title={p.nationality}
                            >
                              {p.nationality}
                            </span>
                          )}
                          {p.listed && (
                            <span className="text-[9px] uppercase tracking-wider font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                              À venda
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 rounded-full border border-white/20 overflow-hidden flex shrink-0">
                            <div
                              className="flex-1"
                              style={{ backgroundColor: r.clubPrimary }}
                            />
                            <div
                              className="flex-1"
                              style={{ backgroundColor: r.clubSecondary }}
                            />
                          </div>
                          <span className="text-xs text-white/70 truncate">
                            {r.clubName}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="text-[10px] uppercase tracking-wider text-white/50">
                          {r.leagueName}
                        </span>
                      </td>
                      <td className="text-right px-2 py-2.5 tabular-nums text-white/70">
                        {p.age}
                      </td>
                      <td className="text-right px-2 py-2.5 font-bold tabular-nums">
                        <ScoutedOvrCell
                          player={p}
                          report={reportByPlayerId.get(p.id) ?? null}
                        />
                      </td>
                      <td
                        className={`text-right px-3 py-2.5 tabular-nums ${
                          cantAfford ? "text-rose-400" : "text-emerald-300"
                        }`}
                      >
                        {formatCompact(r.price)}
                      </td>
                      <td className="text-right px-3 py-2.5">
                        <button
                          type="button"
                          disabled={busy || cantAfford}
                          onClick={() => startNegotiation(p, r.price)}
                          className="px-3 py-1 rounded-md bg-pink-500 hover:bg-pink-400 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-bold uppercase tracking-wider transition"
                        >
                          {busy ? "…" : "Negociar"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {negotiating && (
        <ContractModal
          player={negotiating.player}
          transferPrice={negotiating.price}
          cash={cash}
          onConfirm={submitOffer}
          onCancel={() => {
            setNegotiating(null);
            setRejection(null);
          }}
          busy={busyId === negotiating.player.id}
          rejectionReason={rejection}
        />
      )}
    </>
  );
}

function ScoutedOvrCell({
  player,
  report,
}: {
  player: Player;
  report: ScoutReport | null;
}) {
  const level = (report?.knowledgeLevel ?? 0) as ScoutKnowledge;
  if (level === 0) {
    return <span className="text-white/30 text-xs">??</span>;
  }
  if (level === 3) {
    return (
      <div className="flex items-center justify-end gap-1.5">
        <span>{player.overall}</span>
        {player.potential != null && player.potential > player.overall && (
          <span
            className="text-[9px] uppercase tracking-wider font-bold text-emerald-300 tabular-nums"
            title={`Potencial ${player.potential}`}
          >
            ↑{player.potential}
          </span>
        )}
      </div>
    );
  }
  // Nível 1/2: mostra OVR percebido + potential como faixa.
  const ovr = report?.perceivedOverall ?? player.overall;
  const pot = report?.perceivedPotential ?? null;
  const potentialBand =
    pot != null
      ? level === 1
        ? `${Math.max(50, pot - 5)}–${Math.min(99, pot + 5)}`
        : `${Math.max(50, pot - 2)}–${Math.min(99, pot + 2)}`
      : null;
  return (
    <div className="flex items-center justify-end gap-1.5">
      <span className="text-white/85" title={`Conhecimento nível ${level}`}>
        ~{ovr}
      </span>
      {potentialBand && (
        <span
          className="text-[9px] uppercase tracking-wider font-bold text-emerald-300/80 tabular-nums"
          title="Faixa de potencial percebida"
        >
          ↑{potentialBand}
        </span>
      )}
    </div>
  );
}

function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
        {label}
      </span>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function PillButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition ${
        active
          ? "bg-pink-500 text-white"
          : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
      }`}
    >
      {label}
    </button>
  );
}

function RangeInput({
  label,
  min,
  max,
  valueMin,
  valueMax,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  valueMin: number;
  valueMax: number;
  onChange: (min: number, max: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
        {label}{" "}
        <span className="text-pink-300 ml-1">
          {valueMin}–{valueMax}
        </span>
      </span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={min}
          max={max}
          value={valueMin}
          onChange={(e) => {
            const v = Math.max(min, Math.min(valueMax, Number(e.target.value)));
            onChange(v, valueMax);
          }}
          className="w-16 rounded-md bg-black/20 border border-white/10 px-2 py-1 text-sm outline-none focus:border-pink-500 transition tabular-nums"
        />
        <span className="text-white/40 text-xs">–</span>
        <input
          type="number"
          min={min}
          max={max}
          value={valueMax}
          onChange={(e) => {
            const v = Math.min(max, Math.max(valueMin, Number(e.target.value)));
            onChange(valueMin, v);
          }}
          className="w-16 rounded-md bg-black/20 border border-white/10 px-2 py-1 text-sm outline-none focus:border-pink-500 transition tabular-nums"
        />
      </div>
    </div>
  );
}
