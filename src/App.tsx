import { useCallback, useState } from 'react';
import { Chatbot } from './components/Chatbot';
import { Auth } from './pages/Auth';
import { RedditManager } from './pages/RedditManager';
import { VideoStudio } from './pages/VideoStudio';
import type { RedditStoryItem } from './types/studio.types';

type AppTab = 'studio' | 'reddit' | 'chat' | 'home';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: string }> = [
  { id: 'studio', label: 'Video Studio', icon: '🎬' },
  { id: 'reddit', label: 'Curadoria Reddit', icon: '🔥' },
  { id: 'chat', label: 'Assistente IA', icon: '💬' },
  { id: 'home', label: 'Visão Geral', icon: '⚡' },
];

export default function App() {
  const [token, setToken] = useState<string | null>(
    localStorage.getItem('@GeraEntretenimento:token'),
  );
  const [userName, setUserName] = useState<string>(
    localStorage.getItem('@GeraEntretenimento:userName') || 'Criador',
  );
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [selectedRedditPost, setSelectedRedditPost] = useState<RedditStoryItem | null>(null);

  function handleAuthSuccess(newToken: string, userId: string, name: string) {
    localStorage.setItem('@GeraEntretenimento:token', newToken);
    localStorage.setItem('@GeraEntretenimento:userId', userId);
    localStorage.setItem('@GeraEntretenimento:userName', name);
    setToken(newToken);
    setUserName(name);
    setActiveTab('studio');
  }

  function handleLogout() {
    localStorage.removeItem('@GeraEntretenimento:token');
    localStorage.removeItem('@GeraEntretenimento:userId');
    localStorage.removeItem('@GeraEntretenimento:userName');
    setToken(null);
    setSelectedRedditPost(null);
    setActiveTab('studio');
  }

  const handleSelectPostForStudio = useCallback((post: RedditStoryItem) => {
    setSelectedRedditPost(post);
    setActiveTab('studio');
  }, []);

  const handleIncomingPostConsumed = useCallback(() => {
    setSelectedRedditPost(null);
  }, []);

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <Auth onAuthSuccess={handleAuthSuccess} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Studio Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-lg font-black text-white shadow-lg shadow-orange-950/50">
                D
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight text-white">
                  Dope AI Video Studio
                </h1>
                <p className="text-xs text-slate-400">
                  Criador: <strong className="text-orange-400">{userName.toLocaleUpperCase()}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/20 lg:hidden"
            >
              Sair
            </button>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  activeTab === item.id
                    ? 'bg-orange-600 text-white shadow-lg shadow-orange-950/50'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                <span className="mr-1.5">{item.icon}</span>
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleLogout}
              className="ml-2 hidden cursor-pointer rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/20 lg:inline-flex"
            >
              Sair
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'studio' && (
          <VideoStudio
            incomingPost={selectedRedditPost}
            onIncomingPostConsumed={handleIncomingPostConsumed}
          />
        )}

        {activeTab === 'reddit' && (
          <RedditManager onSelectPostForStudio={handleSelectPostForStudio} />
        )}

        {activeTab === 'chat' && (
          <div className="mx-auto max-w-4xl">
            <Chatbot activeTab={activeTab} token={token} />
          </div>
        )}

        {activeTab === 'home' && (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 md:col-span-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-400">
                Pipeline Reddit → Vídeo Viral
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
                Bem-vindo ao Dope AI Studio
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
                Transforme histórias do Reddit em vídeos de alta retenção (9:16 ou 16:9) com
                roteiro gerado por IA, narração dramática Gemini TTS ou microfone com teleprompter,
                backgrounds procedurais offline e exportação direta no navegador a 30 FPS.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('studio')}
                  className="cursor-pointer rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-orange-500"
                >
                  🎬 Abrir Video Studio
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reddit')}
                  className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-bold text-slate-100 hover:bg-slate-700"
                >
                  🔥 Importar Histórias do Reddit
                </button>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
              <h3 className="text-sm font-bold text-white">Fluxo Recomendado</h3>
              <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
                <li>
                  <strong className="text-orange-400">1.</strong> Importe um post em{' '}
                  <em>Curadoria Reddit</em> ou use a história de exemplo.
                </li>
                <li>
                  <strong className="text-orange-400">2.</strong> Gere o roteiro com tensão em{' '}
                  <em>Roteiro &amp; Tensão</em>.
                </li>
                <li>
                  <strong className="text-orange-400">3.</strong> Gere a narração com Gemini TTS ou
                  grave com teleprompter.
                </li>
                <li>
                  <strong className="text-orange-400">4.</strong> Escolha o modo visual e clique em{' '}
                  <em>Renderizar &amp; Baixar Vídeo</em>.
                </li>
              </ol>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
