import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db,
  hasTable,
  type SponsorOffer,
  type Sponsorship,
  type SponsorSlot,
} from "~/lib/db";
import { formatCompact } from "~/lib/finance";
import {
  ALL_SLOTS,
  acceptSponsorOffer,
  declineSponsorOffer,
  isContractActive,
  SLOT_CATEGORY_HINT,
  SLOT_LABEL,
  TIER_COLOR,
  TIER_LABEL,
} from "~/lib/sponsors";
import type { CarreiraOutletContext } from "./carreira.layout";
import type { Route } from "./+types/carreira.$saveId.escritorio.patrocinios";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Patrocínios · Soccer" }];
}

export default function PatrociniosPage() {
  const { saveId, save, team } = useOutletContext<CarreiraOutletContext>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const sponsorships = useLiveQuery(
    async () => {
      if (!hasTable("sponsorships")) return [];
      try {
        return await db.sponsorships
          .where("[saveId+clubId]")
          .equals([saveId, team.clubId])
          .toArray();
      } catch {
        return [];
      }
    },
    [saveId, team.clubId],
    [] as Sponsorship[],
  );

  const offers = useLiveQuery(
    async () => {
      if (!hasTable("sponsorOffers")) return [];
      try {
        return await db.sponsorOffers
          .where("[saveId+clubId]")
          .equals([saveId, team.clubId])
          .toArray();
      } catch {
        return [];
      }
    },
    [saveId, team.clubId],
    [] as SponsorOffer[],
  );

  const currentYear = new Date(save.currentDate).getUTCFullYear();
  const totalAnnualIncome = sponsorships
    .filter((c) => isContractActive(c, currentYear))
    .reduce((sum, c) => sum + c.annualValue, 0);

  const sponsorshipsBySlot = new Map<SponsorSlot, Sponsorship | null>();
  for (const slot of ALL_SLOTS) sponsorshipsBySlot.set(slot, null);
  for (const c of sponsorships) {
    if (isContractActive(c, currentYear)) {
      sponsorshipsBySlot.set(c.slot, c);
    }
  }

  const offersBySlot = new Map<SponsorSlot, SponsorOffer[]>();
  for (const o of offers) {
    const list = offersBySlot.get(o.slot) ?? [];
    list.push(o);
    offersBySlot.set(o.slot, list);
  }

  async function onAccept(offer: SponsorOffer) {
    setBusyId(offer.id);
    setFeedback(null);
    await acceptSponsorOffer(offer.id);
    setBusyId(null);
    setFeedback(
      `Contrato assinado com ${offer.brandName} por ${offer.durationYears} ano${
        offer.durationYears > 1 ? "s" : ""
      } · ${formatCompact(offer.annualValue)}/ano`,
    );
  }

  async function onDecline(offer: SponsorOffer) {
    setBusyId(offer.id);
    setFeedback(null);
    await declineSponsorOffer(offer.id);
    setBusyId(null);
  }

  return (
    <>
      <Link
        to={`/carreira/${saveId}/escritorio`}
        className="text-sm text-white/60 hover:text-white transition w-fit"
      >
        ← Escritório
      </Link>

      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-extrabold italic tracking-tight uppercase">
            Patrocínios
          </h1>
          <p className="text-sm text-white/60 mt-1">
            6 slots · receita anual atual
          </p>
        </div>
        <div className="rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
            Receita anual
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCompact(totalAnnualIncome)}
          </div>
        </div>
      </header>

      {feedback && (
        <div className="rounded-lg bg-pink-500/15 border border-pink-500/30 px-3 py-2 text-sm">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ALL_SLOTS.map((slot) => {
          const contract = sponsorshipsBySlot.get(slot);
          const slotOffers = offersBySlot.get(slot) ?? [];
          return (
            <section
              key={slot}
              className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 overflow-hidden flex flex-col"
            >
              <div className="px-4 pt-3 pb-2 border-b border-white/5">
                <div className="text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
                  {SLOT_LABEL[slot]}
                </div>
                <div className="text-[10px] text-white/40">
                  {SLOT_CATEGORY_HINT[slot]}
                </div>
              </div>

              {contract ? (
                <ActiveContractRow
                  contract={contract}
                  currentYear={currentYear}
                />
              ) : (
                <div className="px-4 py-3 text-xs text-white/50">
                  Slot livre · sem contrato ativo.
                </div>
              )}

              {slotOffers.length > 0 && (
                <div className="px-4 pb-4 pt-2 border-t border-white/5 bg-black/15 flex flex-col gap-2">
                  <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                    {slotOffers.length} oferta
                    {slotOffers.length === 1 ? "" : "s"} pendente
                    {slotOffers.length === 1 ? "" : "s"}
                  </div>
                  {slotOffers.map((o) => {
                    const busy = busyId === o.id;
                    return (
                      <div
                        key={o.id}
                        className="rounded-lg bg-white/5 border border-white/10 px-3 py-2 flex items-center gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-sm truncate">
                            {o.brandName}
                          </div>
                          <div
                            className={`text-[10px] uppercase tracking-wider ${TIER_COLOR[o.tier]}`}
                          >
                            {TIER_LABEL[o.tier]}
                          </div>
                          <div className="text-xs text-white/70 mt-1">
                            {formatCompact(o.annualValue)}/ano ·{" "}
                            {o.durationYears} ano
                            {o.durationYears > 1 ? "s" : ""}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onAccept(o)}
                            className="px-3 py-1 rounded-md bg-pink-500 hover:bg-pink-400 disabled:opacity-30 text-xs font-bold uppercase tracking-wider transition"
                          >
                            Assinar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onDecline(o)}
                            className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/15 disabled:opacity-30 text-xs font-bold uppercase tracking-wider transition"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {sponsorships.length === 0 && offers.length === 0 && (
        <div className="rounded-xl bg-[#3d1d4a]/80 border border-white/5 px-4 py-8 text-center text-sm text-white/40">
          Sem dados de patrocínios. Comece uma carreira nova ou avance a
          temporada para gerar contratos.
        </div>
      )}
    </>
  );
}

function ActiveContractRow({
  contract,
  currentYear,
}: {
  contract: Sponsorship;
  currentYear: number;
}) {
  const yearsLeft = contract.yearSigned + contract.durationYears - currentYear;
  return (
    <div className="px-4 py-3 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="font-bold text-base truncate">{contract.brandName}</div>
        <div
          className={`text-[10px] uppercase tracking-wider ${TIER_COLOR[contract.tier]}`}
        >
          {TIER_LABEL[contract.tier]}
        </div>
        <div className="text-xs text-white/60 mt-0.5">
          {yearsLeft} ano{yearsLeft === 1 ? "" : "s"} restante
          {yearsLeft === 1 ? "" : "s"}
        </div>
      </div>
      <div className="text-right">
        <div className="text-lg font-extrabold tabular-nums">
          {formatCompact(contract.annualValue)}
        </div>
        <div className="text-[10px] uppercase tracking-wider text-white/50">
          /ano
        </div>
      </div>
    </div>
  );
}
