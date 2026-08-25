const RULES_PREVIEW = [
  { keyword: "guía", dm: "Enlace a tu guía" },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <main className="flex w-full max-w-lg flex-col gap-6 rounded-2xl border border-black/[.08] bg-white p-10 text-center shadow-sm dark:border-white/[.145] dark:bg-zinc-950">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400">
          ✓
        </div>
        <h1 className="text-2xl font-semibold text-black dark:text-zinc-50">
          Automatización activa
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Este servicio escucha comentarios de Instagram vía Zernio en{" "}
          <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-sm dark:bg-white/[.08]">
            /api/zernio/webhook
          </code>{" "}
          y envía un DM automático cuando detecta una palabra clave.
        </p>
        <div className="text-left">
          <h2 className="mb-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            Palabras clave configuradas
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {RULES_PREVIEW.map((rule) => (
              <li
                key={rule.keyword}
                className="rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-900"
              >
                <span className="font-mono font-semibold">{rule.keyword}</span>
                {" → "}
                <span className="text-zinc-600 dark:text-zinc-400">
                  {rule.dm}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-zinc-400">
            Edita <code>lib/keywords.ts</code> para agregar o cambiar reglas.
          </p>
        </div>
      </main>
    </div>
  );
}
