import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  Compass,
  ExternalLink,
  FileCheck2,
  Github,
  Layers3,
  Library,
  Link2,
  LoaderCircle,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { Claim, Guide, Job } from '../shared/schema';
import { safeUrl } from '../shared/url';
import './styles.css';

type Health = {
  liveResearch: boolean;
  accessCodeRequired: boolean;
  provider?: string;
  keyVariable?: string;
};
async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data as T;
}
function External({
  href,
  children,
  className = '',
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return safeUrl(href) ? (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <span className={className}>{children}</span>
  );
}
function AppIcon({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span className={`app-icon ${name.toLowerCase()} ${large ? 'large' : ''}`} aria-hidden="true">
      {name === 'GitHub' ? (
        <Github />
      ) : name === 'Slack' ? (
        <span className="slack-mark">✣</span>
      ) : name === 'Gmail' ? (
        <span className="gmail-mark">M</span>
      ) : name === 'Notion' ? (
        <span className="notion-mark">N</span>
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
function Difficulty({ value }: { value: Guide['difficulty'] }) {
  return (
    <span className={`difficulty ${value.toLowerCase()}`}>
      <span className="bars">
        <i />
        <i />
        <i />
      </span>
      {value === 'Low'
        ? 'Low complexity'
        : value === 'Moderate'
          ? 'Some moving parts'
          : value === 'High'
            ? 'Review intensive'
            : 'Needs investigation'}
    </span>
  );
}

function App() {
  const [guides, setGuides] = useState<Guide[]>([]);
  const [health, setHealth] = useState<Health>({ liveResearch: false, accessCodeRequired: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [path, setPath] = useState(window.location.pathname);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All apps');
  const [modal, setModal] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const navigate = (next: string) => {
    window.history.pushState({}, '', next);
    setPath(next);
    setMobileMenu(false);
    window.scrollTo(0, 0);
  };
  const refresh = async () => {
    try {
      const [g, h] = await Promise.all([api<Guide[]>('/api/guides'), api<Health>('/api/health')]);
      setGuides(g);
      setHealth(h);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void refresh();
    const pop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const id = path.startsWith('/guides/') ? path.split('/')[2] : undefined;
  const guide = guides.find((g) => g.id === id);
  const view = path === '/how-it-works' ? 'method' : path === '/evidence' ? 'evidence' : 'library';
  useEffect(() => {
    document.title = guide
      ? `${guide.name} OAuth guide · OAuth Atlas`
      : 'OAuth Atlas — A clearer path to connected apps';
  }, [guide]);
  const filtered = guides.filter(
    (g) =>
      `${g.name} ${g.category} ${g.website}`.toLowerCase().includes(query.toLowerCase()) &&
      (filter === 'All apps' ||
        (filter === 'Low complexity' && g.difficulty === 'Low') ||
        (filter === 'Review required' && ['Moderate', 'High'].includes(g.difficulty)) ||
        (filter === 'Generated' && g.origin === 'live')),
  );

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
        <button className="brand" onClick={() => navigate('/')} aria-label="OAuth Atlas home">
          <span className="brand-icon">
            <Compass size={24} />
          </span>
          <span>
            OAuth<span className="brand-light">Atlas</span>
            <small>THE INTEGRATION FIELD GUIDE</small>
          </span>
        </button>
        <div className="workspace">
          <span className="workspace-avatar">W</span>
          <span>
            Developer workspace<small>Personal workspace</small>
          </span>
          <span className="workspace-dots">···</span>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          <button className={view === 'library' ? 'selected' : ''} onClick={() => navigate('/')}>
            <Library size={18} />
            Guide library<span className="nav-count">{guides.length || '—'}</span>
          </button>
          <button onClick={() => setModal(true)}>
            <Sparkles size={18} />
            Research an app
            <Plus size={15} className="nav-end" />
          </button>
          <button
            className={view === 'evidence' ? 'selected' : ''}
            onClick={() => navigate('/evidence')}
          >
            <ShieldCheck size={18} />
            Evidence & validation
          </button>
        </nav>
        <div className="nav-label resources-label">RESOURCES</div>
        <nav aria-label="Resources">
          <button
            className={view === 'method' ? 'selected' : ''}
            onClick={() => navigate('/how-it-works')}
          >
            <BookOpen size={18} />
            How it works
          </button>
          <External href="https://docs.composio.dev/toolkits/managed-auth">
            <Layers3 size={18} />
            Composio directory
            <ArrowUpRight size={14} className="nav-end" />
          </External>
        </nav>
        <div className="sidebar-bottom">
          <div className="field-note">
            <span className="tiny-label">
              <Compass size={14} /> A NOTE FROM THE FIELD
            </span>
            <p>App approval shouldn’t be a guessing game.</p>
            <span>Know the path before you build.</span>
          </div>
          <div className="build-label">
            <span className="status-dot" />
            Built for builders<span>v0.1</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              aria-label="Toggle navigation"
              onClick={() => setMobileMenu(!mobileMenu)}
            >
              <Menu size={20} />
            </button>
            <button className="breadcrumb-home" onClick={() => navigate('/')}>Workspace</button>
            <ChevronRight size={14} />
            <strong>
              {guide
                ? guide.name
                : view === 'method'
                  ? 'How it works'
                  : view === 'evidence'
                    ? 'Evidence & validation'
                    : 'Guide library'}
            </strong>
          </div>
          <span className="top-status">
            <span className={`status-dot ${health.liveResearch ? '' : 'muted'}`} />
            {health.liveResearch
              ? 'Live research configured'
              : 'Library ready · research needs API key'}
          </span>
        </header>
        <main id="main">
          {error ? (
            <div className="error-box" role="alert">
              {error}
              <button onClick={() => void refresh()}>Retry</button>
            </div>
          ) : null}
          {loading ? (
            <div className="loading">
              <LoaderCircle className="spin" />
              Loading your field guides…
            </div>
          ) : id ? (
            guide ? (
              <GuideView
                key={guide.id}
                guide={guide}
                back={() => navigate('/')}
                research={() => setModal(true)}
              />
            ) : (
              <div className="empty-state">
                <Compass />
                <h1>Guide not found</h1>
                <p>This link may be incorrect, or its saved data may no longer be available.</p>
                <button className="button primary" onClick={() => navigate('/')}>
                  Back to library
                </button>
              </div>
            )
          ) : view === 'method' ? (
            <Method />
          ) : view === 'evidence' ? (
            <Evidence guides={guides} open={(g) => navigate(`/guides/${g.id}`)} />
          ) : (
            <>
              <section className="hero">
                <div className="hero-content">
                  <span className="eyebrow">
                    <span />
                    FROM “CAN WE CONNECT?” TO “HERE’S HOW.”
                  </span>
                  <h1>
                    Your next integration,
                    <br />
                    <span>without the unknowns.</span>
                  </h1>
                  <p>
                    Clear, source-backed guides to setting up OAuth apps.
                    <br className="desktop-break" /> Know the effort, the approval gates, and your
                    next step.
                  </p>
                  <button className="button primary" onClick={() => setModal(true)}>
                    <Sparkles size={16} />
                    Research an app
                    <ArrowRight size={16} />
                  </button>
                  <div className="hero-caption">Any app name or website. One actionable guide.</div>
                </div>
                <div className="hero-map" aria-hidden="true">
                  <div className="orbit orbit-one" />
                  <div className="orbit orbit-two" />
                  <div className="map-axis" />
                  <div className="map-path" />
                  <span className="map-point point-one" />
                  <span className="map-point point-two" />
                  <div className="map-label label-one">
                    <Check size={13} />
                    Understand the setup
                  </div>
                  <div className="map-label label-two">
                    <Clock3 size={13} />
                    Plan for approval
                  </div>
                  <div className="map-center">
                    <Compass size={44} />
                  </div>
                  <div className="map-label label-three">
                    <ArrowUpRight size={13} />
                    Know your next step
                  </div>
                  <span className="map-coordinate">A CLEARER ROUTE TO LAUNCH</span>
                </div>
              </section>
              <section className="benefits" aria-label="Guide features">
                <div>
                  <FileCheck2 />
                  <span>
                    <strong>Grounded in real sources</strong>
                    <small>Trace requirements to provider docs</small>
                  </span>
                </div>
                <div>
                  <Clock3 />
                  <span>
                    <strong>Effort, not just instructions</strong>
                    <small>Setup time and waiting time, separated</small>
                  </span>
                </div>
                <div>
                  <Link2 />
                  <span>
                    <strong>Made to move work forward</strong>
                    <small>Check off steps and share the plan</small>
                  </span>
                </div>
              </section>
              <section className="library-section">
                <div className="section-heading">
                  <div>
                    <div className="eyebrow muted-text">THE FIELD GUIDES</div>
                    <h2>
                      Find your starting point <span>{guides.length}</span>
                    </h2>
                    <p>A small, considered library. A different path for every provider.</p>
                  </div>
                  <label className="search-box">
                    <Search size={17} />
                    <input
                      aria-label="Search guides"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Find an app…"
                    />
                    <kbd>/</kbd>
                  </label>
                </div>
                <div className="filter-row">
                  <div className="filters" aria-label="Filter guides">
                    {['All apps', 'Low complexity', 'Review required', 'Generated'].map((f) => (
                      <button
                        key={f}
                        aria-pressed={filter === f}
                        className={filter === f ? 'active' : ''}
                        onClick={() => setFilter(f)}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <span className="library-note">4 curated examples · latest research run shown per app and scenario</span>
                </div>
                <div className="guide-grid">
                  {filtered.map((g) => (
                    <button
                      key={g.id}
                      className="guide-card"
                      onClick={() => navigate(`/guides/${g.id}`)}
                    >
                      <div className="card-top">
                        <AppIcon name={g.name} />
                        <Difficulty value={g.difficulty} />
                      </div>
                      <h3>
                        {g.name}
                        <ArrowUpRight size={18} />
                      </h3>
                      <span className="category">{g.category}</span>
                      <p>{g.summary}</p>
                      <div className="card-facts">
                        <span>
                          <Clock3 size={14} />
                          {g.effort.text.split(' for ')[0]}
                          <small>estimated setup</small>
                        </span>
                        <span>
                          <FileCheck2 size={14} />
                          {g.steps.length} steps<small>practical checklist</small>
                        </span>
                      </div>
                      <div className="card-footer">
                        <span>
                          <span className="evidence-dot" />
                          {g.origin === 'library' ? 'Docs reviewed' : 'AI-researched draft'}
                        </span>
                        <span>
                          {g.sources.length} sources
                          <ArrowRight size={14} />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
                {!filtered.length && (
                  <div className="empty-state">
                    <Search />
                    <h3>No guides found</h3>
                    <p>Try another search, or research this app to create its guide.</p>
                    <button className="button primary" onClick={() => setModal(true)}>
                      Research an app
                    </button>
                  </div>
                )}
                <div className="request-banner">
                  <span className="banner-icon">
                    <Sparkles size={22} />
                  </span>
                  <div>
                    <h3>Your app isn’t on the map yet?</h3>
                    <p>Let the research agent find the requirements and chart a path.</p>
                  </div>
                  <button className="button secondary" onClick={() => setModal(true)}>
                    Generate a guide
                    <ArrowRight size={16} />
                  </button>
                </div>
              </section>
              <footer className="page-footer">
                <span>
                  <Compass size={15} /> Less guesswork. More building.
                </span>
                <button onClick={() => navigate('/evidence')}>
                  How we verify our guides
                  <ArrowUpRight size={13} />
                </button>
              </footer>
            </>
          )}
        </main>
      </div>
      {modal && (
        <ResearchModal
          health={health}
          initialApp={query}
          onClose={() => setModal(false)}
          onComplete={async (id) => {
            await refresh();
            setModal(false);
            navigate(`/guides/${id}`);
          }}
        />
      )}
    </div>
  );
}

function Citations({ ids, guide }: { ids: string[]; guide: Guide }) {
  return (
    <span className="citations">
      {ids.map((id) => {
        const s = guide.sources.find((s) => s.id === id);
        return s ? (
          <a key={id} href={`#source-${id}`} title={s.title}>
            [{guide.sources.indexOf(s) + 1}]
          </a>
        ) : null;
      })}
    </span>
  );
}
function ClaimText({ value, guide }: { value: Claim; guide: Guide }) {
  return (
    <>
      <p>
        {value.text} <Citations ids={value.sourceIds} guide={guide} />
      </p>
      <span className={`evidence-label ${value.evidence}`}>
        {value.evidence === 'documented'
          ? 'Documented'
          : value.evidence === 'estimate'
            ? 'Planning estimate'
            : 'Not verified'}
      </span>
    </>
  );
}

function GuideView({
  guide: g,
  back,
  research,
}: {
  guide: Guide;
  back: () => void;
  research: () => void;
}) {
  const [tab, setTab] = useState('Setup checklist');
  const [notice, setNotice] = useState('');
  const [completed, setCompleted] = useState<number[]>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(`atlas-${g.id}`) || '[]');
      return Array.isArray(v)
        ? v.filter((x): x is number => typeof x === 'number' && x >= 0 && x < g.steps.length)
        : [];
    } catch {
      return [];
    }
  });
  const toggle = (index: number) => {
    const next = completed.includes(index)
      ? completed.filter((i) => i !== index)
      : [...completed, index];
    setCompleted(next);
    try {
      localStorage.setItem(`atlas-${g.id}`, JSON.stringify(next));
    } catch {
      setNotice('Progress could not be saved in this browser.');
    }
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice('Guide link copied. Anyone with access to this server can open it.');
    } catch {
      setNotice(`Copy this URL: ${window.location.href}`);
    }
  };
  return (
    <article className="guide-page">
      <button className="back-link" onClick={back}>
        <ArrowLeft size={16} />
        All guides
      </button>
      <div className="guide-title-row">
        <div className="guide-title">
          <AppIcon name={g.name} large />
          <div>
            <span className="eyebrow muted-text">{g.category} / OAUTH FIELD GUIDE</span>
            <h1>{g.name}</h1>
          </div>
        </div>
        <div className="guide-actions">
          <a className="button secondary" href={`/api/guides/${g.id}/export`}>
            <ArrowDownToLine size={16} />
            Export guide
          </a>
          <button className="button primary" onClick={() => void share()}>
            <Link2 size={16} />
            Share guide
          </button>
        </div>
      </div>
      <p className="guide-summary">{g.summary}</p>
      <div className="guide-meta">
        <Difficulty value={g.difficulty} />
        <span>
          Researched{' '}
          {new Date(g.researchedAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
        <span>
          {g.origin === 'library' ? 'Curated · docs reviewed' : 'AI-researched · needs review'}
        </span>
      </div>
      {notice && (
        <div className="notice" role="status">
          {notice}
          <button
            className="icon-button"
            aria-label="Dismiss message"
            onClick={() => setNotice('')}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div className="scenario">
        <Compass size={18} />
        <div>
          <strong>This guide’s scenario</strong>
          <span>{g.scenario}</span>
        </div>
        <button onClick={research}>
          Different use case?
          <ArrowUpRight size={14} />
        </button>
      </div>
      <div className="guide-stats">
        <div>
          <span className="tiny-label">
            <Clock3 size={15} />
            HANDS-ON EFFORT
          </span>
          <ClaimText value={g.effort} guide={g} />
        </div>
        <div>
          <span className="tiny-label">
            <FileCheck2 size={15} />
            APPROVAL & WAIT TIME
          </span>
          <ClaimText value={g.approval} guide={g} />
        </div>
      </div>
      <div className="managed-callout">
        <Layers3 size={22} />
        <div>
          <h3>Before you register: is managed OAuth enough?</h3>
          <ClaimText value={g.managed} guide={g} />
          <p className="managed-footnote">
            Your provider app is the identity users authorize. A connection is one user’s consent
            and credentials. Managed OAuth changes who owns the provider app; it doesn’t remove user
            consent or customer admin controls.
          </p>
        </div>
      </div>
      <div className="guide-layout">
        <div>
          <div className="tabs" role="tablist" aria-label="Guide sections">
            {['Setup checklist', 'Blockers & handoffs', 'Evidence'].map((t, i) => (
              <button
                key={t}
                id={`guide-tab-${i}`}
                role="tab"
                aria-selected={tab === t}
                aria-controls="guide-panel"
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="guide-panel"
            aria-labelledby={`guide-tab-${['Setup checklist', 'Blockers & handoffs', 'Evidence'].indexOf(tab)}`}
          >
            {tab === 'Setup checklist' ? (
              <>
                <h2>Before you start</h2>
                <ul className="prerequisites">
                  {g.prerequisites.map((p, i) => (
                    <li key={i}>
                      <CheckCircle2 size={16} />
                      <div>
                        <ClaimText value={p} guide={g} />
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="checklist-heading">
                  <h2>Your path to a working connection</h2>
                  <span>
                    {completed.length}/{g.steps.length}
                  </span>
                </div>
                <p className="section-description">
                  Check off your own progress. This is saved only in this browser.
                </p>
                <div className="steps">
                  {g.steps.map((s, i) => (
                    <div className={`step ${completed.includes(i) ? 'done' : ''}`} key={i}>
                      <button
                        className="step-check"
                        aria-label={`${completed.includes(i) ? 'Mark incomplete' : 'Complete'}: ${s.title}`}
                        aria-pressed={completed.includes(i)}
                        onClick={() => toggle(i)}
                      >
                        {completed.includes(i) ? (
                          <Check size={17} />
                        ) : (
                          <span>{String(i + 1).padStart(2, '0')}</span>
                        )}
                      </button>
                      <div>
                        <div className="step-heading">
                          <h3>{s.title}</h3>
                          <span className={`owner ${s.owner.toLowerCase()}`}>
                            {s.owner === 'Agent' ? <Sparkles size={12} /> : null}
                            {s.owner}
                          </span>
                        </div>
                        <p>
                          {s.detail} <Citations ids={s.sourceIds} guide={g} />
                        </p>
                        <div className="step-bottom">
                          <span className={`evidence-label ${s.evidence}`}>
                            {s.evidence === 'documented'
                              ? 'Documented'
                              : s.evidence === 'estimate'
                                ? 'Suggested action'
                                : 'Not verified'}
                          </span>
                          {s.actionUrl && (
                            <External href={s.actionUrl}>
                              Open source page
                              <ArrowUpRight size={13} />
                            </External>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {completed.length === g.steps.length && (
                  <div className="notice">
                    <CheckCircle2 size={18} />
                    Checklist complete in this browser. Provider approval and connection success
                    must still be verified independently.
                  </div>
                )}
              </>
            ) : tab === 'Blockers & handoffs' ? (
              <>
                <h2>When you get stuck</h2>
                {g.blockers.map((b, i) => (
                  <div className="blocker" key={i}>
                    <h3>{b.title}</h3>
                    <p>
                      {b.resolution} <Citations ids={b.sourceIds} guide={g} />
                    </p>
                  </div>
                ))}
                <div className="handoff-grid">
                  <div>
                    <h3>
                      <Sparkles size={17} />
                      An agent can prepare
                    </h3>
                    <ul>
                      {g.agentCan.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>
                      <ShieldCheck size={17} />
                      You take over here
                    </h3>
                    <ul>
                      {g.humanMust.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            ) : (
              <>
                <h2>What the evidence establishes</h2>
                <div className="validation-box">
                  <ShieldCheck size={19} />
                  <p>{g.validation}</p>
                </div>
                <h3>Research activity</h3>
                <ul className="activity-list">
                  {g.researchLog.map((l, i) => (
                    <li key={i}>
                      <Check size={15} />
                      {l}
                    </li>
                  ))}
                </ul>
                <h3>Still uncertain</h3>
                <ul className="unknown-list">
                  {g.unknowns.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <section className="sources">
            <h2>
              Go straight to the source <span>{g.sources.length}</span>
            </h2>
            <p className="section-description">
              Links support specific claims above. Policies can change after the research date.
            </p>
            {g.sources.map((s, i) => (
              <div className="source" id={`source-${s.id}`} key={s.id}>
                <span className="source-number">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <External href={s.url}>
                    {s.title}
                    <ExternalLink size={13} />
                  </External>
                  <p>{s.note}</p>
                </div>
              </div>
            ))}
            {g.searchSuggestionsHtml && (
              <iframe
                title="Google Search suggestions"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                srcDoc={g.searchSuggestionsHtml}
                style={{ width: '100%', minHeight: 180, border: 0, marginTop: 16 }}
              />
            )}
          </section>
        </div>
        <aside className="guide-aside">
          <div className="next-step">
            <span className="tiny-label">YOUR NEXT STEP</span>
            <span className="next-step-icon">
              <ArrowUpRight size={25} />
            </span>
            <h3>
              {g.steps.find((_, i) => !completed.includes(i))?.title ||
                'Verify the real connection'}
            </h3>
            <p>
              {g.steps.find((_, i) => !completed.includes(i))?.detail ||
                'Confirm a real user can authorize the app and access only the intended data.'}
            </p>
            <div className="progress-track">
              <span
                style={{
                  width: `${g.steps.length ? (completed.length / g.steps.length) * 100 : 0}%`,
                }}
              />
            </div>
            <small>
              {completed.length} of {g.steps.length} steps checked
            </small>
          </div>
          <div className="aside-note">
            <ShieldCheck size={19} />
            <h4>Evidence, with boundaries</h4>
            <p>{g.validation}</p>
            <button onClick={() => setTab('Evidence')}>
              See research notes
              <ArrowRight size={13} />
            </button>
          </div>
        </aside>
      </div>
    </article>
  );
}

function ResearchModal({
  health,
  initialApp,
  onClose,
  onComplete,
}: {
  health: Health;
  initialApp: string;
  onClose: () => void;
  onComplete: (id: string) => Promise<void>;
}) {
  const [app, setApp] = useState(initialApp);
  const [scenario, setScenario] = useState('Public SaaS');
  const [useCase, setUseCase] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [job, setJob] = useState<Job>();
  const dialog = useRef<HTMLDialogElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    dialog.current?.showModal();
    return () => {
      mounted.current = false;
    };
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    setJob(undefined);
    try {
      const started = await api<{ id?: string; status?: string; guideId?: string }>('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-generation-code': code },
        body: JSON.stringify({ app, scenario, useCase }),
      });
      if (started.status === 'complete' && started.guideId) {
        await onComplete(started.guideId);
        return;
      }
      if (!started.id) throw new Error('Research could not be started.');
      const { id } = started;
      const deadline = Date.now() + 300_000;
      while (mounted.current) {
        const next = await api<Job>(`/api/research/${id}`);
        if (!mounted.current) return;
        setJob(next);
        if (next.status === 'failed') throw new Error(next.error);
        if (next.status === 'complete' && next.guideId) {
          await onComplete(next.guideId);
          return;
        }
        if (Date.now() > deadline)
          throw new Error(
            'Research is taking longer than expected. Check the library shortly; the server may still finish this job.',
          );
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <dialog
      ref={dialog}
      className="research-modal"
      aria-labelledby="research-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-top">
        <span className="modal-icon">
          <Sparkles size={23} />
        </span>
        <button className="icon-button" aria-label="Close research dialog" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <span className="eyebrow muted-text">RESEARCH A NEW CONNECTION</span>
      <h2 id="research-title">Put your next app on the map.</h2>
      <p>
        The agent investigates public documentation and creates a guide for your use case, with
        sources and open questions.
      </p>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          App name or website
          <input
            autoFocus
            required
            minLength={2}
            maxLength={180}
            value={app}
            onChange={(e) => setApp(e.target.value)}
            placeholder="e.g. Linear or https://linear.app"
            disabled={busy}
          />
        </label>
        <label>
          Who will connect?
          <select value={scenario} onChange={(e) => setScenario(e.target.value)} disabled={busy}>
            <option>Public SaaS</option>
            <option>Internal team</option>
            <option>Personal prototype</option>
          </select>
        </label>
        <label>
          What should your integration do? <span>Optional</span>
          <textarea
            maxLength={600}
            value={useCase}
            onChange={(e) => setUseCase(e.target.value)}
            placeholder="e.g. Read issues and create tasks on behalf of customers"
            rows={3}
            disabled={busy}
          />
        </label>
        {health.accessCodeRequired && (
          <label>
            Demo access code
            <input
              type="password"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              disabled={busy}
            />
          </label>
        )}
        {!health.liveResearch && (
          <div className="config-notice">
            <strong>Live research needs a server API key.</strong>
            <p>
              Add {health.keyVariable || 'GEMINI_API_KEY or OPENAI_API_KEY'} to .env and restart the
              server. The four curated guides are ready to explore. No simulated generation is
              shown.
            </p>
          </div>
        )}
        {job && (
          <div className="research-progress" role="status" aria-live="polite">
            {job.events.map((e, i) => (
              <div key={i}>
                {i === job.events.length - 1 && busy ? (
                  <LoaderCircle className="spin" size={15} />
                ) : (
                  <Check size={15} />
                )}
                <span>{e.message}</span>
              </div>
            ))}
          </div>
        )}
        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}
        <button className="button primary generate-button" disabled={busy || !health.liveResearch}>
          {busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}{' '}
          {busy
            ? 'Investigating the OAuth path…'
            : error
              ? 'Retry research'
              : 'Research & generate guide'}
          {!busy && <ArrowRight size={16} />}
        </button>
        <p className="modal-footnote">
          Usually takes 30–120 seconds. Uses the configured API account. Don’t include secrets;
          research inputs are sent to the model provider and saved guides are shareable.
        </p>
      </form>
    </dialog>
  );
}

function Method() {
  return (
    <article className="info-page">
      <span className="eyebrow muted-text">HOW IT WORKS</span>
      <h1>A map, with the unknowns marked.</h1>
      <p className="intro">
        OAuth setup is a sequence of decisions, permissions, and handoffs. Atlas makes that path
        visible before you commit to an integration.
      </p>
      <div className="concept-flow">
        <div>
          <span>01</span>
          <h3>Your product</h3>
          <p>The agent or application you are building.</p>
        </div>
        <ArrowRight />
        <div>
          <span>02</span>
          <h3>The provider OAuth app</h3>
          <p>
            The registered identity and permissions users authorize. You or Composio can own it.
          </p>
        </div>
        <ArrowRight />
        <div>
          <span>03</span>
          <h3>A user connection</h3>
          <p>An individual consent grant and credentials for the chosen account.</p>
        </div>
      </div>
      <h2>Start with the ownership decision</h2>
      <p>
        Composio can provide a managed OAuth app for supported methods. Your own app gives you
        control over consent branding, requested scopes, and provider quota. Both still need each
        user’s authorization.{' '}
        <External href="https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app">
          Read the ownership trade-offs ↗
        </External>
      </p>
      <h2>One research agent, two stages</h2>
      <ol className="method-list">
        <li>
          <strong>Investigate the provider.</strong> The agent searches the public web, preferring
          official OAuth and distribution documentation. Your audience and feature shape the
          research.
        </li>
        <li>
          <strong>Build the guide.</strong> A separate structured-output pass turns research into
          prerequisites, steps, blockers, and handoffs. Source URLs must come from the research
          tool’s output.
        </li>
        <li>
          <strong>Check and save.</strong> The server validates the schema and citation references,
          then saves the guide behind a stable URL. This verifies provenance, not factual
          correctness.
        </li>
        <li>
          <strong>Make progress.</strong> Follow official setup links, track your own checklist,
          export Markdown, and hand off the plan. An agent doesn’t sign in, grant consent, or submit
          reviews here.
        </li>
      </ol>
      <h2>Small scope, deliberate differences</h2>
      <p>
        GitHub demonstrates organization access gates; Slack demonstrates commercial distribution
        policy; Gmail demonstrates scope-based review; Notion demonstrates installation scope and
        optional marketplace listing. Four useful examples are a stronger starting point than a
        hundred unchecked summaries.
      </p>
      <div className="validation-box">
        <ShieldCheck />
        <p>
          Library guides were checked against public documentation. Generated guides need human
          review. Neither a source citation nor a checked box proves that a provider setup was
          completed.
        </p>
      </div>
    </article>
  );
}

function Evidence({ guides, open }: { guides: Guide[]; open: (g: Guide) => void }) {
  return (
    <article className="info-page">
      <span className="eyebrow muted-text">EVIDENCE & VALIDATION</span>
      <h1>
        Show the work.
        <br />
        <span className="muted-text">Keep the uncertainty.</span>
      </h1>
      <p className="intro">
        Each guide separates documented requirements, planning estimates, and unresolved questions.
        An authenticated setup is a different level of evidence.
      </p>
      <div className="evidence-legend">
        <div>
          <span className="evidence-label documented">Documented</span>
          <p>Supported by linked documentation. A policy can still change.</p>
        </div>
        <div>
          <span className="evidence-label estimate">Planning estimate</span>
          <p>Our estimate or proposed action, not a provider guarantee.</p>
        </div>
        <div>
          <span className="evidence-label unverified">Not verified</span>
          <p>Unknown, account-dependent, or not independently established.</p>
        </div>
      </div>
      <h2>What changed after checking the sources</h2>
      <div className="learning">
        <strong>Slack: a pilot is not the whole launch path.</strong>
        <p>
          The distribution guide distinguishes unlisted pilots from commercial distribution. The
          guide now makes that review gate explicit.{' '}
          <External href="https://docs.slack.dev/app-management/distribution/">Source ↗</External>
        </p>
      </div>
      <div className="learning">
        <strong>Gmail: read-only does not mean low review effort.</strong>
        <p>
          gmail.readonly is restricted, while gmail.send is sensitive. The guide makes scope choice
          the first decision.{' '}
          <External href="https://developers.google.com/workspace/gmail/api/auth/scopes">
            Source ↗
          </External>
        </p>
      </div>
      <div className="learning">
        <strong>Notion: listing and connection availability differ.</strong>
        <p>
          The current guide permits public connections without a Marketplace listing. Installation
          audience is a separate, fixed-at-creation decision.{' '}
          <External href="https://developers.notion.com/guides/connections-and-tokens/public-integrations/overview">
            Source ↗
          </External>
        </p>
      </div>
      <h2>Guide evidence register</h2>
      <div className="evidence-table">
        <div className="table-header">
          <span>PROVIDER</span>
          <span>EVIDENCE LEVEL</span>
          <span>RESEARCHED</span>
        </div>
        {guides.map((g) => (
          <button key={g.id} onClick={() => open(g)}>
            <span>
              <AppIcon name={g.name} />
              <strong>{g.name}</strong>
            </span>
            <span>
              {g.origin === 'library' ? 'Official docs reviewed' : 'AI draft · provenance checked'}
            </span>
            <span>
              {g.researchedAt.slice(0, 10)}
              <ArrowUpRight size={14} />
            </span>
          </button>
        ))}
      </div>
      <div className="validation-box">
        <ShieldCheck size={24} />
        <div>
          <h3>What hasn’t been tested</h3>
          <p>
            No provider account was authenticated, no app was registered, and no OAuth token was
            exchanged. Approval outcomes and setup estimates are untested. Public portal probes and
            source checks are recorded separately in the repository’s evidence folder.
          </p>
        </div>
      </div>
      <h2>How this scales to 100 guides</h2>
      <p>
        The same schema and generation flow accept unfamiliar providers. Before adding a generated
        guide to a trusted library, review its identity, claims, and source relevance. Track source
        dates and recheck review gates when policies change. This prototype does not run automatic
        refreshes.
      </p>
    </article>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
