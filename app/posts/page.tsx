import { notFound } from "next/navigation";
import Image from "next/image";
import { listRecentPosts } from "@/lib/zernio";
import { CopyButton } from "./CopyButton";

// Página interna para consultar el `platformPostId` de tus videos recientes
// y armar las reglas en lib/keywords.ts. Protegida con un token simple por
// query param (?key=...) porque no requiere nada más sofisticado: solo
// expone contenido que ya es público en tu Instagram, junto con su ID.
export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const { key } = await searchParams;
  const adminToken = process.env.ADMIN_TOKEN;

  if (!adminToken || key !== adminToken) {
    notFound();
  }

  const posts = await listRecentPosts();

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-12 dark:bg-black">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-1 text-xl font-semibold text-black dark:text-zinc-50">
          Tus posts recientes
        </h1>
        <p className="mb-8 text-sm text-zinc-500 dark:text-zinc-400">
          Copia el ID del video para usarlo como <code>postId</code> en{" "}
          <code>lib/keywords.ts</code>.
        </p>

        {posts.length === 0 && (
          <p className="text-sm text-zinc-500">
            No hay posts sincronizados todavía. Publica algo en Instagram y
            espera unos minutos a que Zernio lo sincronice.
          </p>
        )}

        <ul className="flex flex-col gap-4">
          {posts.map((post) => (
            <li
              key={post.platformPostId}
              className="flex gap-4 rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.145] dark:bg-zinc-950"
            >
              {post.thumbnail ? (
                <Image
                  src={post.thumbnail}
                  alt=""
                  width={72}
                  height={72}
                  unoptimized
                  className="h-[72px] w-[72px] shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="h-[72px] w-[72px] shrink-0 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
              )}

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="line-clamp-2 text-sm text-zinc-700 dark:text-zinc-300">
                  {post.caption || "(sin descripción)"}
                </p>
                {post.url && (
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-zinc-500 underline dark:text-zinc-400"
                  >
                    Ver post
                  </a>
                )}
                <div className="flex items-center gap-2">
                  <code className="truncate rounded bg-zinc-100 px-2 py-1 text-xs dark:bg-zinc-900">
                    {post.platformPostId}
                  </code>
                  <CopyButton value={post.platformPostId} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
