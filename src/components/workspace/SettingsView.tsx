import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Lock, ShieldCheck } from 'lucide-react';
import type {
  AuditLogEntry,
  BillingCycle,
  DailyUsage,
  ModelDescriptor,
  ModelId,
  SettingsTab,
  Subscription,
  ThemePreference,
  ThinkingLevel,
  UserProfile,
} from '../../types/aether.ts';
import {
  LIMITS,
  formatCompactNumber,
  formatRelativeDate,
} from '../../utils/validation.ts';

interface SettingsViewProps {
  activeTab: SettingsTab;
  onChangeTab: (tab: SettingsTab) => void;
  profile: UserProfile;
  models: readonly ModelDescriptor[];
  usage: DailyUsage[];
  subscription: Subscription;
  auditLogs: AuditLogEntry[];
  isSignedIn: boolean;
  onSaveProfile: (updates: {
    displayName: string;
    workspaceRole: string;
    defaultModelId: ModelId;
    thinkingLevel: ThinkingLevel;
    customSystemPrompt: string;
    themePreference: ThemePreference;
  }) => void;
  onChangeBillingCycle: (cycle: BillingCycle) => void;
  onOpenAuth: () => void;
}

interface BillingPlanSummary {
  id: 'free' | 'pro' | 'enterprise';
  name: string;
  monthlyUsd: number;
  annualUsd: number;
}

interface BillingStatusResponse {
  plans: BillingPlanSummary[];
  checkoutConfigured: boolean;
}

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'profile', label: 'Profile' },
  { id: 'preferences', label: 'AI Preferences' },
  { id: 'billing', label: 'Usage & Billing' },
  { id: 'security', label: 'Security & Audit' },
];

export function SettingsView({
  activeTab,
  onChangeTab,
  profile,
  models,
  usage,
  subscription,
  auditLogs,
  isSignedIn,
  onSaveProfile,
  onChangeBillingCycle,
  onOpenAuth,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [workspaceRole, setWorkspaceRole] = useState(profile.workspaceRole);
  const [defaultModelId, setDefaultModelId] = useState<ModelId>(profile.defaultModelId);
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>(profile.thinkingLevel);
  const [customSystemPrompt, setCustomSystemPrompt] = useState(profile.customSystemPrompt);
  const [themePreference, setThemePreference] = useState<ThemePreference>(profile.themePreference);
  const [savedNotice, setSavedNotice] = useState(false);
  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setWorkspaceRole(profile.workspaceRole);
    setDefaultModelId(profile.defaultModelId);
    setThinkingLevel(profile.thinkingLevel);
    setCustomSystemPrompt(profile.customSystemPrompt);
    setThemePreference(profile.themePreference);
  }, [profile]);

  useEffect(() => {
    if (activeTab !== 'billing' || billingStatus !== null) return;
    let cancelled = false;
    fetch('/api/billing/plans')
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load billing plan availability.');
        return (await res.json()) as BillingStatusResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setBillingStatus(data);
          setBillingError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBillingError('Unable to check live checkout readiness from the server.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, billingStatus]);

  const totalRequests = usage.reduce((sum, d) => sum + d.requestsCount, 0);
  const totalPromptTokens = usage.reduce((sum, d) => sum + d.promptTokens, 0);
  const totalCompletionTokens = usage.reduce((sum, d) => sum + d.completionTokens, 0);
  const totalTokens = usage.reduce((sum, d) => sum + d.totalTokens, 0);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      displayName: displayName.trim() || profile.displayName,
      workspaceRole: workspaceRole.trim() || profile.workspaceRole,
      defaultModelId,
      thinkingLevel,
      customSystemPrompt,
      themePreference,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <div className="border-b border-zinc-200/80 pb-6 dark:border-zinc-800/80">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
            Settings
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Manage your profile, AI defaults, usage tracking, and workspace audit trail.
          </p>

          <div
            role="tablist"
            aria-label="Settings sections"
            className="mt-6 flex w-fit flex-wrap items-center gap-0.5 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeTab(tab.id)}
                  className={`relative whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'text-zinc-950 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="settingsActiveTab"
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-zinc-800"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Profile Tab */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSave} className="mt-8 max-w-xl space-y-5">
            {!isSignedIn && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-300">
                <span>Sign in with Google to persist your profile and chats across devices.</span>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="shrink-0 font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Sign in
                </button>
              </div>
            )}

            <div>
              <label htmlFor="settings-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Display name
              </label>
              <input
                id="settings-name"
                type="text"
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100"
              />
            </div>

            <div>
              <label htmlFor="settings-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Email
              </label>
              <input
                id="settings-email"
                type="email"
                value={profile.email}
                disabled
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-[#0D1014] dark:text-zinc-500"
              />
            </div>

            <div>
              <label htmlFor="settings-role" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Workspace role
              </label>
              <input
                id="settings-role"
                type="text"
                maxLength={LIMITS.ROLE_MAX}
                value={workspaceRole}
                onChange={(e) => setWorkspaceRole(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100"
              />
            </div>

            <div>
              <label htmlFor="settings-theme" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Appearance
              </label>
              <select
                id="settings-theme"
                value={themePreference}
                onChange={(e) => setThemePreference(e.target.value as ThemePreference)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System default</option>
              </select>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Save profile
              </button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                  <Check className="h-3.5 w-3.5" />
                  Saved
                </span>
              )}
            </div>
          </form>
        )}

        {/* AI Preferences Tab */}
        {activeTab === 'preferences' && (
          <form onSubmit={handleSave} className="mt-8 max-w-xl space-y-5">
            <div>
              <label htmlFor="pref-model" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Default model
              </label>
              <select
                id="pref-model"
                value={defaultModelId}
                onChange={(e) => setDefaultModelId(e.target.value as ModelId)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.tierLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pref-thinking" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Default reasoning depth
              </label>
              <select
                id="pref-thinking"
                value={thinkingLevel}
                onChange={(e) => setThinkingLevel(e.target.value as ThinkingLevel)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100"
              >
                <option value="minimal">Minimal (fastest)</option>
                <option value="low">Low</option>
                <option value="medium">Medium (balanced)</option>
                <option value="high">High (deepest)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-prompt" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Global workspace instructions
              </label>
              <textarea
                id="pref-prompt"
                rows={4}
                maxLength={LIMITS.CUSTOM_PROMPT_MAX}
                value={customSystemPrompt}
                onChange={(e) => setCustomSystemPrompt(e.target.value)}
                placeholder="Describe preferred formatting, tone, or engineering conventions…"
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#12151B] dark:text-zinc-100"
              />
              <p className="mt-1 text-right text-xs text-zinc-500 tabular-nums">
                {customSystemPrompt.length} / {LIMITS.CUSTOM_PROMPT_MAX}
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Save preferences
              </button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                  <Check className="h-3.5 w-3.5" />
                  Saved
                </span>
              )}
            </div>
          </form>
        )}

        {/* Billing & Usage Tab */}
        {activeTab === 'billing' && (
          <div className="mt-8 space-y-8">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: 'Requests', value: formatCompactNumber(totalRequests) },
                { label: 'Prompt tokens', value: formatCompactNumber(totalPromptTokens) },
                { label: 'Completion tokens', value: formatCompactNumber(totalCompletionTokens) },
                { label: 'Total tokens', value: formatCompactNumber(totalTokens) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#12151B]"
                >
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{stat.label}</div>
                  <div className="mt-1.5 font-display text-2xl font-semibold text-zinc-950 tabular-nums dark:text-white">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Active Plan */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-[#12151B]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Current plan
                  </div>
                  <h2 className="mt-1 font-display text-xl font-semibold capitalize text-zinc-950 dark:text-white">
                    {subscription.plan} tier
                  </h2>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    {billingError
                      ? billingError
                      : billingStatus?.checkoutConfigured
                        ? 'Server billing key detected. Connect Stripe price IDs and webhooks to activate live checkout sessions.'
                        : 'Billing checkout is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET on the server to enable upgrades.'}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Billing cycle preference"
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900"
                >
                  <button
                    type="button"
                    onClick={() => onChangeBillingCycle('monthly')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      subscription.billingCycle === 'monthly'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeBillingCycle('annual')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      subscription.billingCycle === 'annual'
                        ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                        : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400'
                    }`}
                  >
                    Annual
                  </button>
                </div>
              </div>

              {billingStatus && billingStatus.plans.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {billingStatus.plans.map((plan) => {
                    const isCurrent = plan.id === subscription.plan;
                    const price =
                      subscription.billingCycle === 'annual' ? plan.annualUsd : plan.monthlyUsd;
                    return (
                      <div
                        key={plan.id}
                        className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D1014]"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                              {plan.name}
                            </span>
                            {isCurrent && (
                              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 font-display text-xl font-semibold text-zinc-950 tabular-nums dark:text-white">
                            ${price}
                            <span className="ml-1 font-sans text-xs font-normal text-zinc-500">
                              / mo
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled
                          className="mt-4 w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-500 cursor-not-allowed dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500"
                        >
                          {isCurrent
                            ? 'Current plan'
                            : billingStatus.checkoutConfigured
                              ? 'Pending webhook setup'
                              : 'Checkout not configured'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Usage ledger */}
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Daily usage history
              </h3>
              <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#12151B]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5">Date (UTC)</th>
                      <th className="px-4 py-2.5 text-right">Requests</th>
                      <th className="px-4 py-2.5 text-right">Prompt</th>
                      <th className="px-4 py-2.5 text-right">Completion</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 font-mono text-xs tabular-nums dark:divide-zinc-800/80">
                    {usage.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center font-sans text-zinc-500">
                          No usage recorded yet.
                        </td>
                      </tr>
                    ) : (
                      usage.map((row) => (
                        <tr key={row.dateKey}>
                          <td className="px-4 py-2.5 text-zinc-900 dark:text-zinc-100">
                            {row.dateKey}
                          </td>
                          <td className="px-4 py-2.5 text-right text-zinc-600 dark:text-zinc-400">
                            {row.requestsCount}
                          </td>
                          <td className="px-4 py-2.5 text-right text-zinc-600 dark:text-zinc-400">
                            {row.promptTokens.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right text-zinc-600 dark:text-zinc-400">
                            {row.completionTokens.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium text-zinc-950 dark:text-zinc-100">
                            {row.totalTokens.toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Security & Audit Log Tab */}
        {activeTab === 'security' && (
          <div className="mt-8 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#12151B]">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                  <Lock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Session protection</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {isSignedIn
                    ? 'Signed in with verified Google credentials. All reads and writes are isolated strictly to your account ID.'
                    : 'Running in local workspace preview mode. Sign in with Google to enable cloud persistence and verified session tokens.'}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#12151B]">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                  <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>API boundary protections</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Server-side model calls, stateless upstream storage, sliding-window rate limits,
                  strict payload validation, and append-only audit logging.
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Audit log
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Immutable record of recent workspace events.
              </p>

              <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#12151B]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5">Event</th>
                      <th className="hidden px-4 py-2.5 sm:table-cell">Category</th>
                      <th className="px-4 py-2.5">Summary</th>
                      <th className="px-4 py-2.5 text-right">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800/80">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                          No audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2.5 font-mono text-zinc-900 dark:text-zinc-100">
                            {log.action}
                          </td>
                          <td className="hidden px-4 py-2.5 capitalize text-zinc-600 sm:table-cell dark:text-zinc-400">
                            {log.resourceType}
                          </td>
                          <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">
                            {log.summary}
                          </td>
                          <td className="px-4 py-2.5 text-right text-zinc-500 tabular-nums dark:text-zinc-400">
                            {formatRelativeDate(log.createdAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
