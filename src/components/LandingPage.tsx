import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  FileText,
  Menu,
  Moon,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { AetherLogoMark } from './AetherLogo.tsx';
import type { BillingCycle, PlanId } from '../types/aether.ts';

interface LandingPageProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenWorkspace: (options?: { openBilling?: boolean; plan?: PlanId; initialPrompt?: string }) => void;
  onOpenAuth: () => void;
  isSignedIn: boolean;
}

type PreviewTab = 'conversation' | 'project' | 'file';

interface PreviewThread {
  id: string;
  title: string;
  project: string;
  model: string;
  tokens: string;
  prompt: string;
  response: string;
  codeLang?: string;
  codeFile?: string;
  code?: string;
}

const PREVIEW_THREADS: PreviewThread[] = [
  {
    id: 'rate-limiter',
    title: 'Sliding-window rate limiter',
    project: 'API Architecture Review',
    model: 'Aether Standard',
    tokens: '318 tokens',
    prompt: 'Write a sliding-window rate limiter in TypeScript with key trade-offs.',
    response:
      'Prune expired timestamps per caller key before admitting a new request. That eliminates burst spikes at minute boundaries while keeping admission checks predictable under load.',
    codeLang: 'typescript',
    codeFile: 'rateLimiter.ts',
    code: `const cutoff = nowMs - this.windowMs;
const active = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
if (active.length >= this.maxRequests) {
  return { allowed: false, remaining: 0 };
}
active.push(nowMs);
this.hits.set(key, active);`,
  },
  {
    id: 'release-notes',
    title: 'Q1 platform release notes',
    project: 'Product Changelog',
    model: 'Aether Fast',
    tokens: '194 tokens',
    prompt: 'Tighten these release notes for our engineering customers. Plain language, no hype.',
    response:
      'We shipped streaming server-sent responses with instant cancel control, project-scoped system instructions, and append-only audit logs across every workspace. All provider credentials remain strictly server-side.',
  },
  {
    id: 'webhook-hmac',
    title: 'Webhook HMAC verification',
    project: 'Security Hardening',
    model: 'Aether Deep',
    tokens: '276 tokens',
    prompt: 'Show a timing-safe signature check for incoming webhook payloads in Node.js.',
    response:
      'Always hash the raw unparsed request body and compare digests with timingSafeEqual after checking equal byte length to avoid early-return timing leaks.',
    codeLang: 'typescript',
    codeFile: 'verifyWebhook.ts',
    code: `const digest = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
const expected = Buffer.from(digest, 'utf8');
const actual = Buffer.from(signature, 'utf8');
return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);`,
  },
];

const PREVIEW_MODELS = ['Aether Standard', 'Aether Fast', 'Aether Deep'] as const;

const FEATURES = [
  {
    index: '01',
    title: 'Smart conversations',
    summary:
      'Stream structured answers with full multi-turn context, crisp Markdown, copyable code blocks, and immediate cancel or regenerate controls.',
    detailTitle: 'Built for sustained reasoning',
    detailPoints: [
      'Real-time server-sent streaming with instant stop control mid-response.',
      'Switch between Fast, Standard, and Deep reasoning tiers inside any thread.',
      'Pin, search, rename, and organize conversations without breaking focus.',
    ],
    sampleLabel: 'Response excerpt',
    sampleText:
      'Use a sliding window backed by monotonic timestamps to prevent boundary bursts. Return HTTP 429 with Retry-After so clients back off cleanly.',
  },
  {
    index: '02',
    title: 'Knowledge workspace',
    summary:
      'Group related conversations, reference documents, and custom instructions inside scoped projects so you never repeat your conventions.',
    detailTitle: 'Context that carries across threads',
    detailPoints: [
      'Assign tailored system instructions per initiative, codebase, or editorial track.',
      'Separate architecture specs, product voice guides, and open reviews cleanly.',
      'Open new threads already anchored to the right project context.',
    ],
    sampleLabel: 'Project instruction',
    sampleText:
      'Favor explicit TypeScript interfaces, edge-case coverage, and concise trade-off summaries. Avoid speculative abstractions.',
  },
  {
    index: '03',
    title: 'File understanding',
    summary:
      'Drop Markdown specs, source files, CSV exports, JSON schemas, or text-based PDFs directly into your prompt context with live excerpt preview.',
    detailTitle: 'Grounded in your actual documents',
    detailPoints: [
      'Drag-and-drop indexing for Markdown, code, JSON, CSV, plain text, and PDFs.',
      'Inspect the exact text excerpt before attaching it to any prompt.',
      'Client-side size limits keep uploads fast and predictable.',
    ],
    sampleLabel: 'Indexed attachment',
    sampleText:
      'service-boundaries.md · 4.2 KB · Linked to API Architecture Review and ready across conversations.',
  },
  {
    index: '04',
    title: 'Clear writing & editing',
    summary:
      'Turn rough notes into crisp product specs, release announcements, customer replies, and technical documentation without inflated phrasing.',
    detailTitle: 'Editorial restraint by default',
    detailPoints: [
      'Refine tone, structure, and length directly from raw bullet points.',
      'Use Aether Fast for rapid rewriting, summarization, and classification.',
      'Copy formatted Markdown or plain text in a single click.',
    ],
    sampleLabel: 'Edited draft',
    sampleText:
      'Shipped streaming responses, project-scoped instructions, and immutable audit logs across all workspaces.',
  },
  {
    index: '05',
    title: 'Engineering partner',
    summary:
      'Review architecture trade-offs, trace subtle bugs, and draft strongly typed modules inside clean, ligature-free monospace code frames.',
    detailTitle: 'Precision code review & synthesis',
    detailPoints: [
      'Typed output across TypeScript, Python, SQL, configuration, and shell scripts.',
      'Adjustable thinking depth lets you trade speed for deeper root-cause reasoning.',
      'Dedicated code blocks with language headers and one-click copy feedback.',
    ],
    sampleLabel: 'TypeScript snippet',
    sampleText:
      'const decision = limiter.check(`uid:${req.uid}`); if (!decision.allowed) return res.status(429).end();',
  },
] as const;

const ARCHITECTURE_STEPS = [
  { label: 'Browser Client', detail: 'React + TypeScript SPA' },
  { label: 'Transport & CSP', detail: 'TLS, nonces & strict headers' },
  { label: 'API Gateway', detail: 'Origin check & Zod schema' },
  { label: 'Rate Limiter', detail: 'Bounded LRU sliding window' },
  { label: 'Auth Verification', detail: 'Google ID token & email check' },
  { label: 'AI & Data Layer', detail: 'Server keys & isolated storage' },
] as const;

const PRICING_PLANS: Array<{
  id: PlanId;
  name: string;
  audience: string;
  monthlyPrice: string;
  annualPrice: string;
  note: string;
  cta: string;
  featured?: boolean;
  limits: string[];
}> = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For individuals exploring Aether AI',
    monthlyPrice: '$0',
    annualPrice: '$0',
    note: 'No credit card required',
    cta: 'Start free',
    limits: [
      'Aether Fast and Aether Standard models',
      'Up to 3 active knowledge projects',
      'File attachments up to 32 KB excerpt',
      'Streaming Markdown and code copy',
      'Personal audit log & Google sign-in',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For builders, writers, and engineers',
    monthlyPrice: '$20',
    annualPrice: '$16',
    note: 'Per user / month',
    cta: 'Open Pro overview',
    featured: true,
    limits: [
      'Includes Aether Deep reasoning model',
      'Unlimited knowledge projects and chats',
      'Priority streaming throughput',
      'Higher daily request and token budgets',
      'Full usage ledger and custom defaults',
    ],
  },
  {
    id: 'enterprise',
    name: 'Scale',
    audience: 'For teams requiring strict governance',
    monthlyPrice: '$99',
    annualPrice: '$79',
    note: 'Per user / month',
    cta: 'Open Scale overview',
    limits: [
      'SSO and role-based workspace controls',
      'Dedicated throughput and rate-limit policies',
      'Extended audit log retention and export',
      'Data-handling and security reviews',
      'Dedicated architecture onboarding',
    ],
  },
];

const COMPARISON_ROWS = [
  { label: 'Context window', free: '1M tokens', pro: '1M tokens', scale: '1M tokens' },
  { label: 'Active projects', free: '3', pro: 'Unlimited', scale: 'Unlimited' },
  { label: 'File excerpt limit', free: '32 KB / file', pro: '32 KB / file', scale: '32 KB / file' },
  { label: 'Available models', free: 'Fast, Standard', pro: 'Fast, Standard, Deep', scale: 'All models + priority' },
  { label: 'Audit log retention', free: 'Personal timeline', pro: 'Full history', scale: 'Extended + export' },
  { label: 'Account isolation', free: 'Owner-isolated', pro: 'Owner-isolated', scale: 'SSO & RBAC controls' },
] as const;

export function LandingPage({
  isDark,
  onToggleTheme,
  onOpenWorkspace,
  onOpenAuth,
  isSignedIn,
}: LandingPageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('conversation');
  const [activeThreadId, setActiveThreadId] = useState<string>(PREVIEW_THREADS[0].id);
  const [previewModel, setPreviewModel] = useState<string>(PREVIEW_THREADS[0].model);
  const [draftPrompt, setDraftPrompt] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [streamedChars, setStreamedChars] = useState<number | null>(null);
  const [activeFeature, setActiveFeature] = useState<number>(0);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const streamTimerRef = useRef<number | null>(null);

  const activeThread = PREVIEW_THREADS.find((t) => t.id === activeThreadId) ?? PREVIEW_THREADS[0];
  const selectedFeature = FEATURES[activeFeature];

  useEffect(() => {
    return () => {
      if (streamTimerRef.current !== null) {
        window.clearInterval(streamTimerRef.current);
      }
    };
  }, []);

  const stopStream = () => {
    if (streamTimerRef.current !== null) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setStreamedChars(null);
  };

  const handleSelectThread = (thread: PreviewThread) => {
    stopStream();
    setActiveThreadId(thread.id);
    setPreviewModel(thread.model);
    setPreviewTab('conversation');
  };

  const handleReplayStream = () => {
    if (prefersReducedMotion) {
      setStreamedChars(null);
      return;
    }
    stopStream();
    const total = activeThread.response.length;
    let cursor = 0;
    setStreamedChars(0);
    streamTimerRef.current = window.setInterval(() => {
      cursor = Math.min(total, cursor + 4);
      setStreamedChars(cursor);
      if (cursor >= total && streamTimerRef.current !== null) {
        window.clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
        setStreamedChars(null);
      }
    }, 18);
  };

  const handleCopyCode = async () => {
    if (!activeThread.code) return;
    try {
      await navigator.clipboard.writeText(activeThread.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleLaunchFromPreview = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftPrompt.trim();
    onOpenWorkspace(trimmed ? { initialPrompt: trimmed } : undefined);
  };

  const displayedResponse =
    streamedChars !== null ? activeThread.response.slice(0, streamedChars) : activeThread.response;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-zinc-950 transition-colors duration-200 dark:bg-[#090B0E] dark:text-zinc-100">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#090B0E]/90">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6 lg:border-x lg:border-zinc-200/70 lg:dark:border-zinc-800/70">
          {/* Zone 1: Brand wordmark only */}
          <a
            href="#top"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-display text-[15px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-100"
          >
            <AetherLogoMark className="h-[18px] w-[18px] text-zinc-950 dark:text-zinc-100" />
            <span>Aether AI</span>
          </a>

          {/* Zone 2: 4 clean single-line nav links */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-8 text-[13px] font-medium text-zinc-600 md:flex dark:text-zinc-400"
          >
            <a href="#product" className="shrink-0 whitespace-nowrap transition-colors hover:text-zinc-950 dark:hover:text-white">
              Product
            </a>
            <a href="#features" className="shrink-0 whitespace-nowrap transition-colors hover:text-zinc-950 dark:hover:text-white">
              Capabilities
            </a>
            <a href="#security" className="shrink-0 whitespace-nowrap transition-colors hover:text-zinc-950 dark:hover:text-white">
              Security
            </a>
            <a href="#pricing" className="shrink-0 whitespace-nowrap transition-colors hover:text-zinc-950 dark:hover:text-white">
              Pricing
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="hidden shrink-0 whitespace-nowrap rounded-lg bg-zinc-950 px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-zinc-800 md:inline-flex md:items-center dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Open Workspace
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 md:hidden dark:border-zinc-800 dark:text-zinc-300"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation sheet */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile"
            className="border-t border-zinc-200 bg-white px-6 py-4 md:hidden dark:border-zinc-800 dark:bg-[#090B0E]"
          >
            <div className="flex flex-col gap-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
              <a href="#product" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Product
              </a>
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Capabilities
              </a>
              <a href="#security" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Security
              </a>
              <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Pricing
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenWorkspace();
                }}
                className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              >
                Open Workspace
              </button>
            </div>
          </nav>
        )}
      </header>

      <main id="top">
        {/* Hero — Swiss Architectural Grid Frame */}
        <section className="mx-auto max-w-[1200px] px-6 pb-20 pt-14 md:pb-24 md:pt-20 lg:border-x lg:border-zinc-200/70 lg:px-10 lg:dark:border-zinc-800/70">
          <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-8"
            >
              <h1 className="font-display text-[clamp(2.75rem,5.4vw,4.75rem)] font-semibold leading-[1.03] tracking-[-0.04em] text-zinc-950 dark:text-white">
                Intelligence that works with you.
              </h1>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-4 lg:pb-1.5"
            >
              <p className="text-[15px] leading-[1.6] text-zinc-600 dark:text-zinc-400">
                A calm AI workspace for deep engineering, structured writing, and document-grounded
                research. Private by design, built for daily work.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenWorkspace()}
                  className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-zinc-950 px-4.5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Start Using Aether
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href="#features"
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-transparent dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  Explore Features
                </a>
              </div>
            </motion.div>
          </div>

          {/* Interactive Live Product Frame */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="aether-frame-shadow mt-12 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-[#0E1116]"
          >
            {/* Workspace top toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/90 bg-[#FAFAFB] px-4 py-2.5 sm:px-5 dark:border-zinc-800 dark:bg-[#12161D]">
              <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <AetherLogoMark className="h-3.5 w-3.5 shrink-0 text-zinc-950 dark:text-zinc-100" />
                <span className="font-medium text-zinc-950 dark:text-zinc-100">Aether</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeThread.project}</span>
              </div>

              <div className="flex items-center gap-3">
                <div
                  role="tablist"
                  aria-label="Workspace preview views"
                  className="inline-flex items-center gap-0.5 rounded-lg bg-zinc-200/60 p-0.5 dark:bg-zinc-900"
                >
                  {(
                    [
                      { id: 'conversation', label: 'Conversation' },
                      { id: 'project', label: 'Project' },
                      { id: 'file', label: 'File Context' },
                    ] as const
                  ).map((tab) => {
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPreviewTab(tab.id)}
                        className={`relative whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'text-zinc-950 dark:text-zinc-100'
                            : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="heroPreviewTab"
                            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-zinc-800"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Interactive Preview Body */}
            <div className="grid min-h-[400px] grid-cols-1 md:grid-cols-12">
              {/* Clickable Thread Switcher Sidebar */}
              <aside className="hidden flex-col justify-between border-r border-zinc-200/80 bg-[#F7F7F8] p-3.5 md:col-span-3 md:flex dark:border-zinc-800 dark:bg-[#0B0E12]">
                <div>
                  <div className="px-2 pb-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-500">
                    Threads
                  </div>
                  <div className="space-y-0.5">
                    {PREVIEW_THREADS.map((thread) => {
                      const active = thread.id === activeThreadId;
                      return (
                        <button
                          key={thread.id}
                          type="button"
                          onClick={() => handleSelectThread(thread)}
                          className={`w-full rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                            active
                              ? 'bg-white font-medium text-zinc-950 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-zinc-200/80 dark:bg-zinc-800/80 dark:text-zinc-100 dark:ring-zinc-700/60'
                              : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <div className="truncate">{thread.title}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-6 px-2 pb-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-500">
                    Model tier
                  </div>
                  <div className="space-y-0.5">
                    {PREVIEW_MODELS.map((modelName) => {
                      const selected = previewModel === modelName;
                      return (
                        <button
                          key={modelName}
                          type="button"
                          onClick={() => setPreviewModel(modelName)}
                          className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                            selected
                              ? 'font-medium text-zinc-950 dark:text-zinc-100'
                              : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                          }`}
                        >
                          <span>{modelName}</span>
                          {selected && (
                            <Check className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-zinc-200/80 px-2 pt-3 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-500">
                  <span>Command palette</span>
                  <span className="inline-flex items-center gap-0.5">
                    <kbd className="aether-kbd">⌘</kbd>
                    <kbd className="aether-kbd">K</kbd>
                  </span>
                </div>
              </aside>

              {/* Main Preview Pane + Functional Prompt Launch Composer */}
              <div className="flex flex-col justify-between md:col-span-9">
                <div className="flex-1 p-5 sm:p-7">
                  {previewTab === 'conversation' && (
                    <div className="mx-auto max-w-[640px] space-y-5">
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-zinc-100 px-4 py-2.5 text-[14px] leading-relaxed text-zinc-950 dark:bg-zinc-800 dark:text-zinc-100">
                          {activeThread.prompt}
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-[#141820]">
                          <AetherLogoMark className="h-3.5 w-3.5 text-zinc-950 dark:text-zinc-100" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-3 text-[14px] leading-[1.65] text-zinc-700 dark:text-zinc-300">
                          <p>
                            {displayedResponse}
                            {streamedChars !== null && (
                              <span
                                aria-hidden="true"
                                className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-[2px] bg-blue-600 align-baseline dark:bg-blue-400"
                              />
                            )}
                          </p>

                          {activeThread.code && (
                            <div className="overflow-hidden rounded-lg border border-zinc-200 bg-[#0D1014] text-zinc-100 dark:border-zinc-800 dark:bg-[#07090C]">
                              <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-3.5 py-1.5 font-mono text-[11px] text-zinc-400">
                                <span className="min-w-0 truncate whitespace-nowrap">
                                  {activeThread.codeLang} · {activeThread.codeFile}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyCode()}
                                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-zinc-400 transition-colors hover:text-zinc-100"
                                >
                                  {copiedCode ? (
                                    <>
                                      <Check className="h-3 w-3 text-blue-400" />
                                      Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      Copy
                                    </>
                                  )}
                                </button>
                              </div>
                              <pre className="overflow-x-auto p-3.5 font-mono text-[12px] leading-relaxed text-zinc-200">
                                {activeThread.code}
                              </pre>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                            <span>{previewModel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{activeThread.tokens}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={handleReplayStream}
                              className="inline-flex items-center gap-1 font-medium text-zinc-700 transition-colors hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Replay stream
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'project' && (
                    <div className="mx-auto max-w-[640px] space-y-5">
                      <div className="border-b border-zinc-200 pb-4 dark:border-zinc-800">
                        <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100">
                          {activeThread.project}
                        </h3>
                        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                          Shared context, system instructions, and scoped threads kept together.
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          System instruction
                        </div>
                        <p className="font-mono text-[12px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                          Focus on explicit interfaces, security invariants, edge cases, and concise
                          architectural trade-offs. Avoid speculative abstractions.
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-6 border-t border-zinc-200 pt-4 text-sm tabular-nums dark:border-zinc-800">
                        <div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">Threads</div>
                          <div className="mt-1 font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100">
                            4
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">Attached files</div>
                          <div className="mt-1 font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100">
                            2
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">Default model</div>
                          <div className="mt-1 font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100">
                            {previewModel.replace('Aether ', '')}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'file' && (
                    <div className="mx-auto max-w-[640px] space-y-4">
                      <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                          <span className="font-mono text-[13px] font-medium text-zinc-950 dark:text-zinc-100">
                            service-boundaries.md
                          </span>
                        </div>
                        <span className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                          4.2 KB · text/markdown
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-mono text-[12px] leading-[1.7] text-zinc-700 dark:text-zinc-300">
{`# Core Service Boundaries

## Gateway Layer
- Enforces sliding-window rate limits per authenticated user and IP.
- Validates payloads strictly before invoking downstream handlers.
- Applies nonce CSP headers and same-origin verification.

## Model Abstraction Layer
- Keeps provider credentials strictly server-side.
- Streams SSE events and accounts tokens per model tier.`}
                      </pre>
                    </div>
                  )}
                </div>

                {/* Live quick-launch composer */}
                <form
                  onSubmit={handleLaunchFromPreview}
                  className="border-t border-zinc-200/80 bg-[#FAFAFB] px-4 py-3 sm:px-6 dark:border-zinc-800 dark:bg-[#10141B]"
                >
                  <div className="mx-auto flex max-w-[640px] items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 transition-colors focus-within:border-zinc-400 dark:border-zinc-700/80 dark:bg-[#0B0D10] dark:focus-within:border-zinc-500">
                    <input
                      type="text"
                      value={draftPrompt}
                      onChange={(e) => setDraftPrompt(e.target.value)}
                      placeholder="Try a prompt in the live workspace…"
                      aria-label="Try a prompt in Aether AI"
                      className="min-w-0 flex-1 bg-transparent py-1 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
                    />
                    <button
                      type="submit"
                      aria-label="Open prompt in workspace"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-950 text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Studio Craft Band — Editorial Photography Anchor */}
        <section className="border-t border-zinc-200/80 bg-[#F7F7F8] dark:border-zinc-800/80 dark:bg-[#0D1014]">
          <div className="mx-auto max-w-[1200px] lg:border-x lg:border-zinc-200/70 lg:dark:border-zinc-800/70">
            <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
              <div className="relative overflow-hidden bg-zinc-200 lg:col-span-7 dark:bg-zinc-900">
                <img
                  src="/src/assets/images/aether_studio_workspace_1797749400845.jpg"
                  alt="Minimalist architectural studio desk with pale stone surface, linen notebook, and aluminum laptop in soft daylight"
                  referrerPolicy="no-referrer"
                  className="aspect-[16/9] h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-5 lg:p-12">
                <div>
                  <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                    Design philosophy
                  </div>
                  <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white">
                    Built to stay out of the way of serious thinking.
                  </h2>
                  <p className="mt-4 text-[15px] leading-[1.65] text-zinc-600 dark:text-zinc-400">
                    Most AI software competes for attention with visual noise. Aether AI is tuned
                    for clarity, predictable latency, and calm reading measure—closer to a finely
                    made editor than a chatbot.
                  </p>
                </div>

                <dl className="mt-10 divide-y divide-zinc-200 border-t border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-zinc-500 dark:text-zinc-400">Response model</dt>
                    <dd className="font-medium text-zinc-950 dark:text-zinc-100">
                      Real-time SSE streaming
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-zinc-500 dark:text-zinc-400">Context window</dt>
                    <dd className="font-mono text-[13px] font-medium text-zinc-950 tabular-nums dark:text-zinc-100">
                      1,000,000 tokens
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-zinc-500 dark:text-zinc-400">Data handling</dt>
                    <dd className="font-medium text-zinc-950 dark:text-zinc-100">
                      Stateless upstream calls
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Product Architectural Grid — Shared Hairlines (No Box Soup) */}
        <section id="product" className="border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] lg:border-x lg:border-zinc-200/70 lg:dark:border-zinc-800/70">
            <div className="px-6 py-16 lg:px-10">
              <div className="max-w-2xl">
                <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                  Product
                </div>
                <h2 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-zinc-950 sm:text-4xl dark:text-white">
                  One workspace for writing, engineering, and synthesis.
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-zinc-200/80 border-t border-zinc-200/80 md:grid-cols-12 md:divide-y-0 dark:divide-zinc-800/80 dark:border-zinc-800/80">
              <div className="flex flex-col justify-between p-7 md:col-span-7 md:border-b md:border-r md:border-zinc-200/80 lg:p-10 dark:md:border-zinc-800/80">
                <div>
                  <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-100">
                    Conversations built for depth
                  </h3>
                  <p className="mt-2.5 max-w-lg text-[15px] leading-[1.6] text-zinc-600 dark:text-zinc-400">
                    Multi-turn streaming answers rendered in balanced Markdown, framed code blocks
                    with instant copy, one-click regeneration, and per-message token accounting.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Multi-turn memory</span>
                  <span aria-hidden="true">·</span>
                  <span>Mid-stream cancel</span>
                  <span aria-hidden="true">·</span>
                  <span>3 reasoning tiers</span>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 md:col-span-5 md:border-b md:border-zinc-200/80 lg:p-10 dark:md:border-zinc-800/80">
                <div>
                  <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-100">
                    Scoped projects
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-[1.6] text-zinc-600 dark:text-zinc-400">
                    Keep system instructions, design decisions, and reference threads separated per
                    initiative so answers stay grounded in your conventions.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Shared instructions</span>
                  <span aria-hidden="true">·</span>
                  <span>Dedicated threads</span>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 md:col-span-5 md:border-r md:border-zinc-200/80 lg:p-10 dark:md:border-zinc-800/80">
                <div>
                  <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-100">
                    Document context
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-[1.6] text-zinc-600 dark:text-zinc-400">
                    Attach Markdown specs, CSV tables, JSON schemas, source files, or text-based
                    PDFs directly into any prompt with inline excerpt previewing.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Drag & drop upload</span>
                  <span aria-hidden="true">·</span>
                  <span>32 KB excerpt indexing</span>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 md:col-span-7 lg:p-10">
                <div>
                  <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-100">
                    Keyboard-first navigation
                  </h3>
                  <p className="mt-2.5 max-w-lg text-[15px] leading-[1.6] text-zinc-600 dark:text-zinc-400">
                    Switch models, jump across threads, toggle theme, or launch a new workspace
                    without touching the mouse.
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex gap-0.5">
                      <kbd className="aether-kbd">⌘</kbd>
                      <kbd className="aether-kbd">K</kbd>
                    </span>
                    Command palette
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex gap-0.5">
                      <kbd className="aether-kbd">⌘</kbd>
                      <kbd className="aether-kbd">N</kbd>
                    </span>
                    New chat
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex gap-0.5">
                      <kbd className="aether-kbd">⌘</kbd>
                      <kbd className="aether-kbd">B</kbd>
                    </span>
                    Sidebar
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities — Editorial Numbered Selector */}
        <section id="features" className="border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] px-6 py-20 lg:border-x lg:border-zinc-200/70 lg:px-10 dark:lg:border-zinc-800/70">
            <div className="max-w-2xl">
              <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                Capabilities
              </div>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-zinc-950 sm:text-4xl dark:text-white">
                Designed around real work.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="divide-y divide-zinc-200/80 border-y border-zinc-200/80 lg:col-span-6 dark:divide-zinc-800 dark:border-zinc-800">
                {FEATURES.map((feature, idx) => {
                  const isActive = idx === activeFeature;
                  return (
                    <button
                      key={feature.index}
                      type="button"
                      onClick={() => setActiveFeature(idx)}
                      className={`group flex w-full items-start gap-5 py-5 text-left transition-colors ${
                        isActive
                          ? 'text-zinc-950 dark:text-white'
                          : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      <span
                        className={`pt-0.5 font-mono text-xs tabular-nums transition-colors ${
                          isActive ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-400 dark:text-zinc-600'
                        }`}
                      >
                        {feature.index}.
                      </span>
                      <div>
                        <div className="font-display text-[15px] font-semibold tracking-[-0.015em]">
                          {feature.title}
                        </div>
                        <p className="mt-1 text-[13.5px] leading-[1.6] text-zinc-600 dark:text-zinc-400">
                          {feature.summary}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-6">
                <div className="sticky top-24 rounded-2xl bg-[#F7F7F8] p-8 sm:p-9 dark:bg-[#11151B]">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={selectedFeature.index}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="font-mono text-xs text-blue-600 tabular-nums dark:text-blue-400">
                        {selectedFeature.index}. {selectedFeature.title}
                      </div>
                      <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
                        {selectedFeature.detailTitle}
                      </h3>
                      <ul className="mt-6 space-y-3 text-[14px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {selectedFeature.detailPoints.map((point) => (
                          <li key={point} className="flex items-start gap-3">
                            <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-8 border-t border-zinc-200/90 pt-5 dark:border-zinc-800">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          {selectedFeature.sampleLabel}
                        </div>
                        <p className="mt-2 font-mono text-[12px] leading-[1.65] text-zinc-800 dark:text-zinc-200">
                          {selectedFeature.sampleText}
                        </p>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security & Infrastructure — Deep Obsidian Contrast Band */}
        <section
          id="security"
          className="border-t border-zinc-900 bg-[#090B0E] text-zinc-100 dark:border-zinc-800/80 dark:bg-[#06080A]"
        >
          <div className="mx-auto max-w-[1200px] lg:border-x lg:border-zinc-800/80">
            <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
              <div className="relative overflow-hidden bg-[#0B0D10] lg:col-span-5">
                <img
                  src="/src/assets/images/aether_security_material_1797749402006.jpg"
                  alt="Precision machined dark anodized aluminum and smoked optical glass sheets under crisp linear lighting"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-col justify-center p-8 sm:p-10 lg:col-span-7 lg:p-14">
                <div className="text-[12px] font-medium text-zinc-400">Security & architecture</div>
                <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
                  Every request stops at a verified boundary.
                </h2>
                <p className="mt-4 max-w-xl text-[15px] leading-[1.65] text-zinc-400">
                  API credentials never reach the browser. Every conversation, project, file, and
                  audit entry is cryptographically verified and isolated to its owning account.
                </p>

                <dl className="mt-10 grid grid-cols-1 gap-6 border-t border-zinc-800/90 pt-8 sm:grid-cols-3">
                  <div>
                    <dt className="font-display text-sm font-semibold text-white">
                      Stateless AI calls
                    </dt>
                    <dd className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
                      Server-side model routing with upstream storage disabled and secrets kept off
                      the client.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-display text-sm font-semibold text-white">
                      Hardened API edge
                    </dt>
                    <dd className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
                      Nonce-based CSP headers, same-origin checks, Zod validation, and bounded LRU
                      rate limits.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-display text-sm font-semibold text-white">
                      Immutable audit trail
                    </dt>
                    <dd className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
                      Verified Google sign-in, strict per-user rules, and append-only workspace
                      event records.
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Engineered Horizontal Request Lifecycle */}
            <div className="border-t border-zinc-800/80 px-6 py-10 lg:px-10">
              <div className="text-[12px] font-medium text-zinc-400">
                Request lifecycle boundaries
              </div>
              <ol className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-800 bg-zinc-800 sm:grid-cols-2 lg:grid-cols-6">
                {ARCHITECTURE_STEPS.map((step, i) => (
                  <li key={step.label} className="bg-[#0D1015] p-4">
                    <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      0{i + 1}
                    </div>
                    <div className="mt-2 font-display text-[13.5px] font-semibold text-zinc-100">
                      {step.label}
                    </div>
                    <div className="mt-1 text-xs leading-snug text-zinc-400">{step.detail}</div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Pricing — Architectural Grid + Concrete Comparison Ledger */}
        <section id="pricing" className="border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="mx-auto max-w-[1200px] lg:border-x lg:border-zinc-200/70 lg:dark:border-zinc-800/70">
            <div className="flex flex-col justify-between gap-6 px-6 pb-12 pt-20 sm:flex-row sm:items-end lg:px-10">
              <div className="max-w-xl">
                <div className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                  Pricing
                </div>
                <h2 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-zinc-950 sm:text-4xl dark:text-white">
                  Transparent plans for every stage.
                </h2>
              </div>

              <div
                role="group"
                aria-label="Billing cycle"
                className="inline-flex w-fit items-center gap-0.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900"
              >
                {(
                  [
                    { id: 'monthly', label: 'Monthly' },
                    { id: 'annual', label: 'Annual · Save 20%' },
                  ] as const
                ).map((option) => {
                  const active = billingCycle === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setBillingCycle(option.id)}
                      className={`relative whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'text-zinc-950 dark:text-zinc-100'
                          : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="billingCyclePill"
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-zinc-800"
                        />
                      )}
                      <span className="relative z-10">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y divide-zinc-200/80 border-y border-zinc-200/80 lg:grid-cols-3 lg:divide-x lg:divide-y-0 dark:divide-zinc-800 dark:border-zinc-800">
              {PRICING_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between p-7 lg:p-10 ${
                    plan.featured
                      ? 'bg-[#F7F7F8] dark:bg-[#11151B]'
                      : 'bg-white dark:bg-[#090B0E]'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-100">
                        {plan.name}
                      </h3>
                      {plan.featured && (
                        <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                          Most popular
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{plan.audience}</p>

                    <div className="mt-7 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-semibold tracking-[-0.03em] text-zinc-950 tabular-nums dark:text-white">
                        {billingCycle === 'monthly' ? plan.monthlyPrice : plan.annualPrice}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{plan.note}</p>

                    <ul className="mt-7 space-y-3 border-t border-zinc-200/80 pt-6 text-[13.5px] text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                      {plan.limits.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenWorkspace({
                        openBilling: plan.id !== 'free',
                        plan: plan.id,
                      })
                    }
                    className={`mt-8 w-full rounded-lg px-4 py-2.5 text-[13px] font-medium transition-colors ${
                      plan.featured
                        ? 'bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
                        : 'border border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-transparent dark:text-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {plan.cta}
                  </button>
                </div>
              ))}
            </div>

            {/* Compact plan specification comparison table */}
            <div className="overflow-x-auto px-6 py-12 lg:px-10">
              <table className="w-full min-w-[540px] table-fixed text-left text-[13px]">
                <thead className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <tr>
                    <th className="w-[34%] py-2.5 pr-4">Capability</th>
                    <th className="w-[22%] px-4 py-2.5">Free</th>
                    <th className="w-[22%] px-4 py-2.5">Pro</th>
                    <th className="w-[22%] py-2.5 pl-4">Scale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 tabular-nums dark:divide-zinc-800/80">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.label}>
                      <td className="py-3 pr-4 font-medium text-zinc-900 dark:text-zinc-200">
                        {row.label}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{row.free}</td>
                      <td className="px-4 py-3 text-zinc-900 dark:text-zinc-100">{row.pro}</td>
                      <td className="py-3 pl-4 text-zinc-600 dark:text-zinc-400">{row.scale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Quiet Closing CTA */}
        <section className="border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-6 py-20 sm:flex-row sm:items-center lg:border-x lg:border-zinc-200/70 lg:px-10 dark:lg:border-zinc-800/70">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-zinc-950 sm:text-3xl dark:text-white">
                Ready to think with clarity?
              </h2>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Open the workspace immediately or sign in with Google to sync across sessions.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="whitespace-nowrap rounded-lg border border-zinc-200 px-4 py-2.5 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  Sign in
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenWorkspace()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-zinc-950 px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Start Using Aether
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-zinc-200/80 bg-[#FAFAFB] dark:border-zinc-800/80 dark:bg-[#07090C]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-6 py-10 sm:flex-row sm:items-center lg:border-x lg:border-zinc-200/70 lg:px-10 dark:lg:border-zinc-800/70">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
            <AetherLogoMark className="h-4 w-4 text-zinc-950 dark:text-zinc-100" />
            <span>Aether AI</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-600 dark:text-zinc-400">
            <a href="#product" className="hover:text-zinc-950 dark:hover:text-white">
              Product
            </a>
            <a href="#features" className="hover:text-zinc-950 dark:hover:text-white">
              Capabilities
            </a>
            <a href="#security" className="hover:text-zinc-950 dark:hover:text-white">
              Security
            </a>
            <a href="#pricing" className="hover:text-zinc-950 dark:hover:text-white">
              Pricing
            </a>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 hover:text-zinc-950 dark:hover:text-white"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
            </button>
          </div>

          <div className="text-xs text-zinc-500 dark:text-zinc-500">© 2026 Aether AI</div>
        </div>
      </footer>
    </div>
  );
}
