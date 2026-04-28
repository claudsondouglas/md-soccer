import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useGame } from "~/lib/store";
import type { Route } from "./+types/carreira.new";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Nova carreira · Soccer" }];
}

export default function NewSave() {
  const navigate = useNavigate();
  const createSave = useGame((s) => s.createSave);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      await createSave(name);
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setSubmitting(false);
      alert(err instanceof Error ? err.message : "Erro ao criar carreira");
    }
  }

  return (
    <main className="min-h-dvh bg-[#0a1f3a] text-white">
      <div className="mx-auto max-w-md p-6 flex flex-col gap-6">
        <header className="pt-6">
          <Link
            to="/"
            className="text-sm text-white/60 hover:text-white transition"
          >
            ← Voltar
          </Link>
          <div className="mt-8">
            <div className="text-[10px] uppercase tracking-[0.3em] text-pink-400 font-bold">
              Etapa 1 de 2
            </div>
            <h1 className="text-3xl font-extrabold italic tracking-tighter mt-1">
              NOMEIE A CARREIRA
            </h1>
          </div>
        </header>

        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
              Nome do save
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
              maxLength={40}
              placeholder="Ex.: Carreira 2026"
              className="rounded-xl bg-[#3d1d4a]/80 border border-white/10 px-4 py-3 outline-none focus:border-pink-500 focus:bg-[#3d1d4a] transition placeholder:text-white/30"
            />
          </label>

          <button
            type="submit"
            disabled={!name.trim() || submitting}
            className="rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-40 disabled:cursor-not-allowed transition font-bold uppercase tracking-wider py-4 text-sm flex items-center justify-center gap-2"
          >
            {submitting ? "Criando…" : "Continuar →"}
          </button>
        </form>
      </div>
    </main>
  );
}
