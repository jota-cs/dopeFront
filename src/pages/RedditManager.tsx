import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '../services/api';
import type {
  ExtractorBatchPost,
  ExtractorJsonBatch,
  RedditStoryItem,
} from '../types/studio.types';
import { formatCompactCount } from '../utils/timelineSync';

interface RedditManagerProps {
  onSelectPostForStudio?: (post: RedditStoryItem) => void;
}

type FilterMode = 'all' | 'popular' | 'discussed' | 'with_text';

function normalizeSubreddit(raw?: string): string {
  const cleaned = (raw ?? 'r/stories').trim();
  if (!cleaned) return 'r/stories';
  if (cleaned.startsWith('r/')) return cleaned;
  return `r/${cleaned.replace(/^\/+/, '')}`;
}

function sanitizeTopComments(raw: unknown): RedditStoryItem['top_comments'] {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((c) => {
      const author = typeof c.author === 'string' && c.author.trim() ? c.author.trim().slice(0, 120) : 'u/anonimo';
      const body = typeof c.body === 'string' ? c.body.trim().slice(0, 800) : '';
      const ups = typeof c.ups === 'number' && Number.isFinite(c.ups) && c.ups >= 0 ? Math.floor(c.ups) : 0;
      return { author, body, ups };
    })
    .filter((c) => c.body.length > 0)
    .slice(0, 5);
  return cleaned.length > 0 ? cleaned : undefined;
}

function parseExtractorJson(raw: unknown): RedditStoryItem[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .slice(0, 50)
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim().slice(0, 100)
            : `json_arr_${Date.now()}_${idx}`,
        subreddit: normalizeSubreddit(
          typeof item.subreddit === 'string' ? item.subreddit : 'r/reddit',
        ).slice(0, 100),
        title: (typeof item.title === 'string' ? item.title.trim() : 'Sem título').slice(0, 400),
        author: (typeof item.author === 'string' && item.author.trim() ? item.author.trim() : 'u/anonimo').slice(0, 120),
        ups: typeof item.ups === 'number' && Number.isFinite(item.ups) ? Math.max(0, Math.floor(item.ups)) : 0,
        num_comments:
          typeof item.num_comments === 'number' && Number.isFinite(item.num_comments)
            ? Math.max(0, Math.floor(item.num_comments))
            : 0,
        permalink: typeof item.permalink === 'string' ? item.permalink : 'https://www.reddit.com',
        selftext: (typeof item.selftext === 'string' ? item.selftext.trim() : '').slice(0, 12000),
        top_comments: sanitizeTopComments(item.top_comments),
      }));
  }

  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Formato JSON inválido. Esperado objeto com "posts_relevantes" ou array de posts.');
  }

  const batch = raw as ExtractorJsonBatch;
  if (!Array.isArray(batch.posts_relevantes)) {
    throw new Error('O arquivo JSON não contém o campo "posts_relevantes" esperado do extrator Python.');
  }

  const subreddit = normalizeSubreddit(batch.subreddit).slice(0, 100);

  return batch.posts_relevantes.slice(0, 50).map((post: ExtractorBatchPost, idx: number) => ({
    id: post.reddit_id?.trim().slice(0, 100) || `extractor_${Date.now()}_${idx}`,
    subreddit,
    title: (post.titulo?.trim() || 'História sem título').slice(0, 400),
    author: (post.autor?.trim() || 'u/anonimo').slice(0, 120),
    ups: typeof post.upvotes === 'number' && Number.isFinite(post.upvotes) ? Math.max(0, Math.floor(post.upvotes)) : 0,
    num_comments:
      typeof post.comentarios === 'number' && Number.isFinite(post.comentarios)
        ? Math.max(0, Math.floor(post.comentarios))
        : 0,
    permalink: post.link?.trim() || `https://www.reddit.com/${subreddit}`,
    selftext: (post.texto_apoio?.trim() || '').slice(0, 12000),
    top_comments: sanitizeTopComments(post.top_comments),
  }));
}

export function RedditManager({ onSelectPostForStudio }: RedditManagerProps) {
  const [url, setUrl] = useState('');
  const [posts, setPosts] = useState<RedditStoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFetchReddit(event: FormEvent) {
    event.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError('');
    setStatusMessage('');
    try {
      const data = await api.post<RedditStoryItem[]>('/reddit/fetch', { url: url.trim() });
      setPosts(data);
      setStatusMessage(`${data.length} história(s) carregada(s) da URL.`);
      if (data.length === 0) {
        setError('Nenhum post encontrado para essa URL.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao buscar dados do Reddit.');
    } finally {
      setLoading(false);
    }
  }

  async function handleImportJsonFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError('');
    setStatusMessage('');
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const imported = parseExtractorJson(parsed);
      setPosts(imported);
      setFilter('with_text');
      setStatusMessage(`Lote importado: ${imported.length} história(s) de "${file.name}".`);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `Erro ao ler JSON: ${err.message}`
          : 'Não foi possível importar o arquivo JSON selecionado.',
      );
    } finally {
      event.target.value = '';
    }
  }

  const filteredPosts = useMemo(() => {
    const base =
      filter === 'with_text'
        ? posts.filter((p) => p.selftext.trim().length > 40)
        : [...posts];

    if (filter === 'popular') {
      return base.sort((a, b) => b.ups - a.ups);
    }
    if (filter === 'discussed') {
      return base.sort((a, b) => b.num_comments - a.num_comments);
    }
    if (filter === 'with_text') {
      return base.sort((a, b) => b.selftext.length - a.selftext.length);
    }
    return base;
  }, [filter, posts]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho & Formulário */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl shadow-black/30 backdrop-blur">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-400 ring-1 ring-orange-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
              Curadoria de Histórias
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
              Módulo Reddit: Busca &amp; Lotes JSON
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Cole um link de subreddit/post ou importe o lote JSON gerado pelo{' '}
              <span className="font-mono text-xs text-slate-300">
                RedditUltimateContentExtractor
              </span>
              .
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-orange-500/60 hover:bg-slate-700"
            >
              <span>📥</span>
              Importar Lote JSON (Extrator Python)
            </button>
          </div>
        </div>

        <form onSubmit={handleFetchReddit} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            placeholder="https://www.reddit.com/r/MaliciousCompliance"
            required
            disabled={loading}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 transition outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading}
            className="cursor-pointer rounded-xl bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-950/50 transition hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Coletando...' : 'Coletar da URL'}
          </button>
        </form>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300">
            {error}
          </div>
        )}

        {statusMessage && !error && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">
            {statusMessage}
          </div>
        )}
      </section>

      {/* Filtros & Lista */}
      {posts.length > 0 ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Ordenar / Filtrar:
              </span>
              {(
                [
                  { id: 'all', label: 'Padrão' },
                  { id: 'popular', label: '🔥 Mais Populares' },
                  { id: 'discussed', label: '💬 Mais Discutidos' },
                  { id: 'with_text', label: '📝 Com Texto' },
                ] as Array<{ id: FilterMode; label: string }>
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFilter(option.id)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    filter === option.id
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-medium text-slate-400">
              Exibindo {filteredPosts.length} de {posts.length}
            </span>
          </div>

          <div className="grid gap-4">
            {filteredPosts.map((post) => {
              const isExpanded = expandedPostId === post.id;
              const hasSelftext = post.selftext.trim().length > 0;
              const previewText = hasSelftext
                ? isExpanded
                  ? post.selftext
                  : post.selftext.slice(0, 260) + (post.selftext.length > 260 ? '...' : '')
                : '';

              return (
                <article
                  key={post.id}
                  className="group rounded-2xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-slate-700 hover:bg-slate-900"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 font-semibold text-orange-400">
                          {post.subreddit}
                        </span>
                        <span className="text-slate-400">{post.author}</span>
                        <span className="text-slate-600">•</span>
                        <span className="font-medium text-slate-300">
                          ▲ {formatCompactCount(post.ups)}
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="font-medium text-slate-300">
                          💬 {formatCompactCount(post.num_comments)}
                        </span>
                        {!hasSelftext && (
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                            Apenas título
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold leading-snug text-slate-100">
                        <a
                          href={post.permalink}
                          target="_blank"
                          rel="noreferrer"
                          className="transition hover:text-orange-400"
                        >
                          {post.title}
                        </a>
                      </h3>

                      {hasSelftext && (
                        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-sm leading-relaxed text-slate-300">
                          <p className="whitespace-pre-wrap">{previewText}</p>
                          {post.selftext.length > 260 && (
                            <button
                              type="button"
                              onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                              className="mt-2 cursor-pointer text-xs font-semibold text-orange-400 hover:text-orange-300"
                            >
                              {isExpanded ? 'Recolher texto' : 'Ler história completa'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-row gap-2 lg:flex-col lg:items-end">
                      {onSelectPostForStudio && (
                        <button
                          type="button"
                          onClick={() => onSelectPostForStudio(post)}
                          className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-950/40 transition hover:brightness-110"
                        >
                          🎬 Criar Vídeo no Studio
                        </button>
                      )}
                      <a
                        href={post.permalink}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-slate-700 px-3.5 py-2 text-center text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
                      >
                        Abrir no Reddit ↗
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-12 text-center">
          <p className="text-3xl">🔥</p>
          <h3 className="mt-2 text-base font-semibold text-slate-200">
            Nenhuma história carregada ainda
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
            Busque um subreddit acima ou importe um arquivo JSON do extrator Python para enviar
            histórias direto ao Video Studio com 1 clique.
          </p>
        </div>
      )}
    </div>
  );
}
