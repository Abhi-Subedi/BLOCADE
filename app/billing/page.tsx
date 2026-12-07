'use client';

import { useState } from 'react';
import {
  Check,
  CreditCard,
  Download,
  Info,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { AvatarBadge } from '@/components/ui/avatar-badge';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { apiFetch } from '@/services/workspace-service';
import { paymentCardSchema } from '@/lib/validations';
import { cn } from '@/lib/utils';
import type { InvoiceRecord, PaymentMethodRecord, TeamMember, WorkspaceRole } from '@/types/blocera';

type BillingTab =
  | 'overview'
  | 'plans'
  | 'members'
  | 'permissions'
  | 'payment-methods'
  | 'invoices'
  | 'workspace';

export default function BillingTeamPage() {
  const user = useWorkspaceStore((state) => state.user);
  const authStatus = useWorkspaceStore((state) => state.authStatus);
  const capabilities = useWorkspaceStore((state) => state.capabilities);
  const workspaceName = useWorkspaceStore((state) => state.workspaceName);
  const workspaceSlug = useWorkspaceStore((state) => state.workspaceSlug);
  const currentPlan = useWorkspaceStore((state) => state.currentPlan);
  const billingCycle = useWorkspaceStore((state) => state.billingCycle);
  const teamMembers = useWorkspaceStore((state) => state.teamMembers);
  const invoices = useWorkspaceStore((state) => state.invoices);
  const paymentMethods = useWorkspaceStore((state) => state.paymentMethods);
  const pages = useWorkspaceStore((state) => state.pages);

  const setBillingCycle = useWorkspaceStore((state) => state.setBillingCycle);
  const setPlan = useWorkspaceStore((state) => state.setPlan);
  const completeDemoCheckout = useWorkspaceStore((state) => state.completeDemoCheckout);
  const inviteTeamMember = useWorkspaceStore((state) => state.inviteTeamMember);
  const updateMemberRole = useWorkspaceStore((state) => state.updateMemberRole);
  const removeTeamMember = useWorkspaceStore((state) => state.removeTeamMember);
  const addPaymentMethod = useWorkspaceStore((state) => state.addPaymentMethod);
  const setDefaultPaymentMethod = useWorkspaceStore((state) => state.setDefaultPaymentMethod);
  const removePaymentMethod = useWorkspaceStore((state) => state.removePaymentMethod);
  const updateWorkspaceSettings = useWorkspaceStore((state) => state.updateWorkspaceSettings);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [tab, setTab] = useState<BillingTab>('overview');
  const [usagePreviewState, setUsagePreviewState] = useState<'normal' | 'approaching' | 'limit'>('normal');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'All' | 'Paid' | 'Refunded'>('All');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<WorkspaceRole, 'Owner'>>('Editor');
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  const [addCardOpen, setAddCardOpen] = useState(false);
  const [cardholder, setCardholder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [cardError, setCardError] = useState<string | null>(null);

  const [demoPlanTarget, setDemoPlanTarget] = useState<'Pro' | 'Team' | null>(null);
  const [demoUseSavedCard, setDemoUseSavedCard] = useState(true);
  const [demoCardholder, setDemoCardholder] = useState('');
  const [demoCardNumber, setDemoCardNumber] = useState('');
  const [demoCardExpiry, setDemoCardExpiry] = useState('');
  const [demoCardCvc, setDemoCardCvc] = useState('');
  const [demoCheckoutError, setDemoCheckoutError] = useState<string | null>(null);
  const [demoSubmitting, setDemoSubmitting] = useState(false);

  const [wsName, setWsName] = useState(workspaceName);
  const [wsSlug, setWsSlug] = useState(workspaceSlug);

  const usagePercent =
    usagePreviewState === 'limit' ? 100 : usagePreviewState === 'approaching' ? 86 : 42;

  const filteredInvoices = invoices.filter(
    (inv) => invoiceStatusFilter === 'All' || inv.status === invoiceStatusFilter
  );

  const handleInviteMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim().includes('@')) {
      setInviteError('Please enter a valid teammate email address.');
      return;
    }
    inviteTeamMember(inviteEmail.trim(), inviteRole);
    pushToast(`Added pending team invitation for ${inviteEmail.trim()}`, 'success');
    setInviteEmail('');
    setInviteError(null);
    setInviteOpen(false);
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = paymentCardSchema.safeParse({
      cardholder,
      cardNumber,
      expiry: cardExpiry,
      cvc: cardCvc,
    });
    if (!parsed.success) {
      setCardError(parsed.error.issues[0]?.message ?? 'Invalid card fields');
      return;
    }

    if (authStatus === 'authenticated') {
      const res = await apiFetch<{ ok: boolean; paymentMethod?: PaymentMethodRecord }>(
        '/api/billing',
        {
          method: 'POST',
          body: { action: 'add-card', ...parsed.data },
        }
      );
      if (!res.ok) {
        setCardError(res.error || 'Could not save payment method.');
        return;
      }
    }

    const digits = parsed.data.cardNumber.replace(/\s+/g, '');
    addPaymentMethod({
      cardholder: parsed.data.cardholder,
      last4: digits.slice(-4),
      expiry: parsed.data.expiry,
      brand: digits.startsWith('5') ? 'Mastercard' : 'Visa',
    });
    pushToast('Saved card reference (only last 4 digits stored)', 'success');
    setCardholder('');
    setCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setCardError(null);
    setAddCardOpen(false);
  };

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Billing & Team Management' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">
              Billing & Team Management
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Manage plans, seat limits, team permissions, and workspace billing records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite Member
          </button>
        </div>

        {/* Honest Billing Mode Notice */}
        <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary-container/40 px-4 py-3 text-xs text-on-surface">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <p>
            <strong className="font-semibold">
              {capabilities.stripeConfigured ? 'Stripe live checkout enabled:' : 'Demo payment process active:'}
            </strong>{' '}
            {capabilities.stripeConfigured
              ? 'Selecting Pro or Team initiates a Stripe Checkout session and records paid invoices via webhook.'
              : 'Upgrading to Pro or Team opens a simulated demo checkout flow and logs a persisted demo Paid invoice with no real payment gateway charge.'}
          </p>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-border pb-3">
          {(
            [
              ['overview', 'Overview'],
              ['plans', 'Plans & Usage'],
              ['members', `Team Members (${teamMembers.length})`],
              ['permissions', 'Permissions'],
              ['payment-methods', 'Payment Methods'],
              ['invoices', 'Billing History'],
              ['workspace', 'Workspace'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                tab === id
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-border bg-surface p-5">
                <p className="text-xs text-on-surface-muted">Current Plan</p>
                <p className="mt-1 text-2xl font-bold text-on-surface">{currentPlan}</p>
                <p className="mt-1 text-xs text-on-surface-muted">
                  {billingCycle === 'yearly' ? '$12/mo billed yearly' : '$15/mo billed monthly'}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface p-5">
                <p className="text-xs text-on-surface-muted">Active Team Seats</p>
                <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
                  {teamMembers.length} / 10
                </p>
                <p className="mt-1 text-xs text-on-surface-muted">
                  {teamMembers.filter((m) => m.status === 'Pending').length} pending invitations
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface p-5">
                <p className="text-xs text-on-surface-muted">Documents Stored</p>
                <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
                  {pages.length} pages
                </p>
                <p className="mt-1 text-xs text-on-surface-muted">Unlimited blocks on Pro</p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-on-surface">Need higher seat limits or SSO?</h2>
                <p className="mt-0.5 text-xs text-on-surface-muted">
                  Compare Free, Pro, and Team tiers or preview usage thresholds.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('plans')}
                className="rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-subtle whitespace-nowrap"
              >
                Compare Plans & Usage
              </button>
            </div>
          </div>
        )}

        {/* Plans & Usage Tab */}
        {tab === 'plans' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={cn(
                    'rounded-md px-3 py-1.5 font-medium',
                    billingCycle === 'monthly'
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-muted'
                  )}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  className={cn(
                    'rounded-md px-3 py-1.5 font-medium',
                    billingCycle === 'yearly'
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-muted'
                  )}
                >
                  Yearly (Save 20%)
                </button>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface p-1 text-xs">
                <span className="px-2 text-[11px] text-on-surface-muted">Usage State:</span>
                {(['normal', 'approaching', 'limit'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUsagePreviewState(u)}
                    className={cn(
                      'rounded-md px-2 py-1 capitalize',
                      usagePreviewState === u
                        ? 'bg-primary-container text-on-primary-container font-semibold'
                        : 'text-on-surface-muted'
                    )}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {/* Usage Meter */}
            <div className="rounded-xl border border-border bg-surface p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface">Workspace Storage Quota</span>
                <span className="tabular-nums font-medium text-on-surface-muted">
                  {usagePercent}% used ({usagePreviewState === 'limit' ? '500 / 500 MB' : usagePreviewState === 'approaching' ? '430 / 500 MB' : '210 / 500 MB'})
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  style={{ width: `${usagePercent}%` }}
                  className={cn(
                    'h-full rounded-full transition-all',
                    usagePreviewState === 'limit'
                      ? 'bg-danger'
                      : usagePreviewState === 'approaching'
                        ? 'bg-warning'
                        : 'bg-primary'
                  )}
                />
              </div>
              {usagePreviewState !== 'normal' && (
                <p className="text-xs text-warning">
                  {usagePreviewState === 'limit'
                    ? 'Storage limit reached — upgrade or archive older attachments to upload more files.'
                    : 'Approaching plan storage limit (86% used).'}
                </p>
              )}
            </div>

            {/* Pricing Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    name: 'Free',
                    price: '$0',
                    desc: 'For individual students & personal note-taking.',
                    features: ['Up to 3 notebooks', '100 pages', 'All 14 block types', 'Markdown export'],
                  },
                  {
                    name: 'Pro',
                    price: billingCycle === 'yearly' ? '$12' : '$15',
                    desc: 'For power users, researchers, and small creators.',
                    features: ['Unlimited notebooks & pages', 'Custom templates', 'Version history preview', 'Priority collaboration'],
                  },
                  {
                    name: 'Team',
                    price: billingCycle === 'yearly' ? '$24' : '$29',
                    desc: 'For engineering teams & collaborative knowledge hubs.',
                    features: ['10+ workspace seats', 'Granular RBAC permissions', 'Audit logs & admin controls', 'Dedicated workspace support'],
                  },
                ] as const
              ).map((tier) => {
                const active = currentPlan === tier.name;
                return (
                  <div
                    key={tier.name}
                    className={cn(
                      'flex flex-col justify-between rounded-xl border bg-surface p-5',
                      active ? 'border-primary ring-1 ring-primary/30' : 'border-border'
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-on-surface">{tier.name}</h3>
                        {active && (
                          <span className="rounded-md bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-2xl font-bold text-on-surface tabular-nums">
                        {tier.price}
                        <span className="text-xs font-normal text-on-surface-muted">/mo</span>
                      </p>
                      <p className="mt-1 text-xs text-on-surface-muted">{tier.desc}</p>
                      <ul className="mt-4 space-y-2 text-xs">
                        {tier.features.map((f) => (
                          <li key={f} className="flex items-center gap-2 text-on-surface">
                            <Check className="h-3.5 w-3.5 text-success shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={active}
                      onClick={async () => {
                        if (tier.name === 'Free') {
                          setPlan('Free');
                          pushToast('Switched workspace plan to Free', 'success');
                          return;
                        }
                        if (authStatus === 'authenticated' && capabilities.stripeConfigured) {
                          const res = await apiFetch<{ mode: string; checkoutUrl?: string }>('/api/billing', {
                            method: 'POST',
                            body: { action: 'select-plan', plan: tier.name, billingCycle },
                          });
                          if (res.ok && res.data?.checkoutUrl) {
                            window.location.assign(res.data.checkoutUrl);
                            return;
                          }
                          pushToast(res.error || 'Could not open Stripe Checkout', 'warning');
                          return;
                        }
                        setDemoCheckoutError(null);
                        setDemoUseSavedCard(paymentMethods.length > 0);
                        setDemoPlanTarget(tier.name);
                      }}
                      className={cn(
                        'mt-5 w-full rounded-lg py-2 text-xs font-semibold transition-colors',
                        active
                          ? 'border border-border bg-background text-on-surface-muted cursor-default'
                          : 'bg-primary text-on-primary hover:opacity-95'
                      )}
                    >
                      {active
                        ? 'Current Plan'
                        : tier.name === 'Free'
                          ? 'Switch to Free'
                          : capabilities.stripeConfigured
                            ? `Select ${tier.name}`
                            : `Demo Checkout (${tier.name})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Team Members Tab */}
        {tab === 'members' && (
          <div className="rounded-xl border border-border bg-surface overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {teamMembers.map((member) => (
                  <tr key={member.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <AvatarBadge
                          name={member.name}
                          useOwnerPhoto={member.role === 'Owner'}
                          size="sm"
                        />
                        <div>
                          <p className="font-semibold text-on-surface">{member.name}</p>
                          <p className="text-[11px] text-on-surface-muted">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-md px-2 py-0.5 text-[11px] font-medium',
                          member.status === 'Active'
                            ? 'bg-success/15 text-success'
                            : 'bg-warning/15 text-warning'
                        )}
                      >
                        {member.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {member.role === 'Owner' ? (
                        <span className="font-semibold text-on-surface">Owner</span>
                      ) : (
                        <select
                          aria-label={`Role for ${member.name}`}
                          value={member.role}
                          onChange={(e) => {
                            updateMemberRole(member.id, e.target.value as WorkspaceRole);
                            pushToast(`Updated ${member.name} to ${e.target.value}`);
                          }}
                          className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                        >
                          <option value="Admin">Admin</option>
                          <option value="Editor">Editor</option>
                          <option value="Commenter">Commenter</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {member.role !== 'Owner' && (
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(member)}
                          className="rounded-md p-1.5 text-on-surface-muted hover:text-danger"
                          aria-label={`Remove ${member.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Roles & Permissions Matrix */}
        {tab === 'permissions' && (
          <div className="rounded-xl border border-border bg-surface overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                  <th className="px-4 py-3">Capability</th>
                  <th className="px-4 py-3 text-center">Owner</th>
                  <th className="px-4 py-3 text-center">Admin</th>
                  <th className="px-4 py-3 text-center">Editor</th>
                  <th className="px-4 py-3 text-center">Commenter</th>
                  <th className="px-4 py-3 text-center">Viewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {[
                  ['View pages & notebooks', true, true, true, true, true],
                  ['Post document comments', true, true, true, true, false],
                  ['Create & edit blocks', true, true, true, false, false],
                  ['Invite & manage members', true, true, false, false, false],
                  ['Billing & plan ownership', true, false, false, false, false],
                ].map(([cap, ...roles]) => (
                  <tr key={String(cap)}>
                    <td className="px-4 py-3 font-medium text-on-surface">{cap}</td>
                    {roles.map((allowed, idx) => (
                      <td key={idx} className="px-4 py-3 text-center">
                        {allowed ? (
                          <Check className="mx-auto h-4 w-4 text-success" />
                        ) : (
                          <span className="text-on-surface-muted">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Payment Methods Tab */}
        {tab === 'payment-methods' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-on-surface">Saved Payment Methods</h2>
              <button
                type="button"
                onClick={() => setAddCardOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Card
              </button>
            </div>

            <div className="space-y-2.5">
              {paymentMethods.map((pm) => (
                <div
                  key={pm.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border bg-surface p-4 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <CreditCard className="h-5 w-5 text-primary shrink-0" />
                    <div>
                      <p className="font-semibold text-on-surface">
                        {pm.brand} ending in {pm.last4}{' '}
                        {pm.isDefault && (
                          <span className="ml-1.5 rounded bg-primary-container px-1.5 py-0.5 text-[10px] text-on-primary-container">
                            Default
                          </span>
                        )}
                      </p>
                      <p className="text-on-surface-muted">
                        {pm.cardholder} · Expires {pm.expiry}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!pm.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefaultPaymentMethod(pm.id)}
                        className="rounded-lg border border-border px-3 py-1.5 font-medium hover:bg-surface-subtle"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        removePaymentMethod(pm.id);
                        pushToast('Removed payment method');
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 font-medium text-danger hover:bg-surface-subtle"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Billing History Tab */}
        {tab === 'invoices' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-on-surface">Invoices</h2>
              <select
                aria-label="Filter invoices"
                value={invoiceStatusFilter}
                onChange={(e) => setInvoiceStatusFilter(e.target.value as 'All' | 'Paid' | 'Refunded')}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
              >
                <option value="All">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Refunded">Refunded</option>
              </select>
            </div>

            <div className="rounded-xl border border-border bg-surface overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                    <th className="px-4 py-3">Invoice ID</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono font-medium">{inv.id}</td>
                      <td className="px-4 py-3 text-on-surface-muted tabular-nums">{inv.date}</td>
                      <td className="px-4 py-3">{inv.description}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{inv.amount}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-md px-2 py-0.5 text-[11px] font-medium',
                            inv.status === 'Paid'
                              ? 'bg-success/15 text-success'
                              : 'bg-surface-subtle text-on-surface-muted'
                          )}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const receiptText = [
                              'BLOCERA BILLING RECEIPT',
                              `Invoice ID: ${inv.id}`,
                              `Date: ${inv.date}`,
                              `Workspace: ${workspaceName}`,
                              `Description: ${inv.description}`,
                              `Amount: ${inv.amount}`,
                              `Status: ${inv.status}`,
                            ].join('\n');
                            const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${inv.id.toLowerCase()}-receipt.txt`;
                            a.click();
                            URL.revokeObjectURL(url);
                            pushToast(`Downloaded receipt ${inv.id}`, 'success');
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 hover:bg-surface-subtle"
                        >
                          <Download className="h-3 w-3" />
                          Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Workspace Quick Tab */}
        {tab === 'workspace' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateWorkspaceSettings({
                workspaceName: wsName.trim() || workspaceName,
                workspaceSlug: wsSlug.trim() || workspaceSlug,
              });
              pushToast('Updated workspace billing profile', 'success');
            }}
            className="rounded-xl border border-border bg-surface p-5 space-y-4 max-w-xl"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Shield className="h-4 w-4 text-primary" />
              Workspace Billing Identity
            </div>
            <div>
              <label htmlFor="bill-ws-name" className="block text-xs font-medium mb-1">
                Workspace Display Name
              </label>
              <input
                id="bill-ws-name"
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bill-ws-slug" className="block text-xs font-medium mb-1">
                Workspace Slug
              </label>
              <input
                id="bill-ws-slug"
                type="text"
                value={wsSlug}
                onChange={(e) => setWsSlug(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Save Workspace Info
            </button>
          </form>
        )}
      </div>

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        description="Assign an initial workspace role and queue a team seat."
      >
        <form onSubmit={handleInviteMember} className="space-y-4">
          <div>
            <label htmlFor="tm-email" className="block text-xs font-medium mb-1">
              Email Address
            </label>
            <input
              id="tm-email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="tm-role" className="block text-xs font-medium mb-1">
              Role
            </label>
            <select
              id="tm-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<WorkspaceRole, 'Owner'>)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="Admin">Admin</option>
              <option value="Editor">Editor</option>
              <option value="Commenter">Commenter</option>
              <option value="Viewer">Viewer</option>
            </select>
          </div>
          {inviteError && <p className="text-xs text-danger">{inviteError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Send Invite
            </button>
          </div>
        </form>
      </Modal>

      {/* Remove Member Confirm */}
      <Modal
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        title={`Remove ${removeTarget?.name ?? ''}?`}
        description="They will lose workspace seat access in your local roster."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setRemoveTarget(null)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!removeTarget) return;
              removeTeamMember(removeTarget.id);
              pushToast(`Removed ${removeTarget.name}`);
              setRemoveTarget(null);
            }}
            className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger"
          >
            Remove Member
          </button>
        </div>
      </Modal>

      {/* Add Card Modal */}
      <Modal
        open={addCardOpen}
        onClose={() => setAddCardOpen(false)}
        title="Add Payment Method (Preview)"
        description="Inputs are validated locally; no real payment gateway is connected."
      >
        <form onSubmit={handleAddCard} className="space-y-3">
          <input
            type="text"
            value={cardholder}
            onChange={(e) => setCardholder(e.target.value)}
            placeholder="Cardholder full name"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={cardNumber}
            onChange={(e) => setCardNumber(e.target.value)}
            placeholder="4242 4242 4242 4242"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={cardExpiry}
              onChange={(e) => setCardExpiry(e.target.value)}
              placeholder="MM/YY"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
            />
            <input
              type="text"
              value={cardCvc}
              onChange={(e) => setCardCvc(e.target.value)}
              placeholder="CVC"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
            />
          </div>
          {cardError && <p className="text-xs text-danger">{cardError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddCardOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Save Preview Card
            </button>
          </div>
        </form>
      </Modal>

      {/* Demo Payment Checkout Modal */}
      <Modal
        open={!!demoPlanTarget}
        onClose={() => {
          if (!demoSubmitting) setDemoPlanTarget(null);
        }}
        title={demoPlanTarget ? `Demo Checkout — Blocera ${demoPlanTarget}` : 'Demo Checkout'}
        description="Simulated payment confirmation for testing plan upgrades and invoices. No real payment gateway is charged."
      >
        {demoPlanTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setDemoCheckoutError(null);
              const defaultCard = paymentMethods.find((pm) => pm.isDefault) ?? paymentMethods[0];
              const useSaved = demoUseSavedCard && !!defaultCard;

              if (!useSaved) {
                const parsedCard = paymentCardSchema.safeParse({
                  cardholder: demoCardholder,
                  cardNumber: demoCardNumber,
                  expiry: demoCardExpiry,
                  cvc: demoCardCvc,
                });
                if (!parsedCard.success) {
                  setDemoCheckoutError(
                    parsedCard.error.issues[0]?.message ?? 'Enter valid demo card fields or fill the test card.'
                  );
                  return;
                }
              }

              setDemoSubmitting(true);

              if (authStatus === 'authenticated') {
                const res = await apiFetch<{
                  ok: boolean;
                  plan: 'Pro' | 'Team';
                  billingCycle: 'monthly' | 'yearly';
                  invoice: InvoiceRecord;
                  paymentMethod?: PaymentMethodRecord;
                }>('/api/billing', {
                  method: 'POST',
                  body: {
                    action: 'demo-checkout',
                    plan: demoPlanTarget,
                    billingCycle,
                    ...(useSaved
                      ? { paymentMethodId: defaultCard.id }
                      : {
                          cardholder: demoCardholder.trim(),
                          cardNumber: demoCardNumber.trim(),
                          expiry: demoCardExpiry.trim(),
                          cvc: demoCardCvc.trim(),
                        }),
                  },
                });
                setDemoSubmitting(false);

                if (!res.ok || !res.data?.invoice) {
                  setDemoCheckoutError(res.error || 'Could not complete demo checkout.');
                  return;
                }

                completeDemoCheckout({
                  plan: demoPlanTarget,
                  billingCycle,
                  invoice: res.data.invoice,
                  paymentMethod: res.data.paymentMethod,
                });
              } else {
                const amount =
                  demoPlanTarget === 'Pro'
                    ? billingCycle === 'yearly'
                      ? '$144.00'
                      : '$15.00'
                    : billingCycle === 'yearly'
                      ? '$288.00'
                      : '$29.00';
                const digits = demoCardNumber.replace(/\s+/g, '');
                const demoPm: PaymentMethodRecord | undefined = useSaved
                  ? undefined
                  : {
                      id: `pm-${Date.now()}`,
                      brand: digits.startsWith('5') ? 'Mastercard' : 'Visa',
                      last4: digits.slice(-4) || '4242',
                      expiry: demoCardExpiry || '09/29',
                      isDefault: true,
                      cardholder: demoCardholder || user.name || 'Demo Member',
                    };
                const demoInv: InvoiceRecord = {
                  id: `INV-DEMO-${Date.now().toString().slice(-6)}`,
                  date: new Date().toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  }),
                  description: `Blocera ${demoPlanTarget} Plan (${billingCycle} · Demo Checkout)`,
                  amount,
                  status: 'Paid',
                };
                completeDemoCheckout({
                  plan: demoPlanTarget,
                  billingCycle,
                  invoice: demoInv,
                  paymentMethod: demoPm,
                });
                setDemoSubmitting(false);
              }

              pushToast(`Demo payment completed — upgraded to ${demoPlanTarget} Plan`, 'success');
              setDemoPlanTarget(null);
              setDemoCardholder('');
              setDemoCardNumber('');
              setDemoCardExpiry('');
              setDemoCardCvc('');
            }}
            className="space-y-4"
          >
            <div className="rounded-xl border border-border bg-background p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between font-semibold text-on-surface">
                <span>
                  Blocera {demoPlanTarget} ({billingCycle})
                </span>
                <span className="tabular-nums">
                  {demoPlanTarget === 'Pro'
                    ? billingCycle === 'yearly'
                      ? '$144.00 / yr'
                      : '$15.00 / mo'
                    : billingCycle === 'yearly'
                      ? '$288.00 / yr'
                      : '$29.00 / mo'}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-muted">
                Simulated demo charge · Instant workspace upgrade · Generates Paid demo invoice
              </p>
            </div>

            {paymentMethods.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDemoUseSavedCard(true)}
                  className={cn(
                    'flex-1 rounded-lg border px-3 py-2 font-medium text-left',
                    demoUseSavedCard
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-border bg-background'
                  )}
                >
                  Use saved card ({(paymentMethods.find((p) => p.isDefault) ?? paymentMethods[0]).brand} ·••• {(paymentMethods.find((p) => p.isDefault) ?? paymentMethods[0]).last4})
                </button>
                <button
                  type="button"
                  onClick={() => setDemoUseSavedCard(false)}
                  className={cn(
                    'rounded-lg border px-3 py-2 font-medium',
                    !demoUseSavedCard
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-border bg-background'
                  )}
                >
                  New Demo Card
                </button>
              </div>
            )}

            {(!demoUseSavedCard || paymentMethods.length === 0) && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-on-surface-muted">
                    Demo Card Details (only last 4 digits stored)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoCardholder(user.name || 'Demo Member');
                      setDemoCardNumber('4242 4242 4242 4242');
                      setDemoCardExpiry('09/29');
                      setDemoCardCvc('424');
                      setDemoCheckoutError(null);
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    Fill Demo Test Card (4242)
                  </button>
                </div>
                <input
                  type="text"
                  value={demoCardholder}
                  onChange={(e) => setDemoCardholder(e.target.value)}
                  placeholder="Cardholder full name"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={demoCardNumber}
                  onChange={(e) => setDemoCardNumber(e.target.value)}
                  placeholder="4242 4242 4242 4242"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={demoCardExpiry}
                    onChange={(e) => setDemoCardExpiry(e.target.value)}
                    placeholder="MM/YY"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
                  />
                  <input
                    type="text"
                    value={demoCardCvc}
                    onChange={(e) => setDemoCardCvc(e.target.value)}
                    placeholder="CVC"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            )}

            {demoCheckoutError && (
              <p role="alert" className="text-xs text-danger">
                {demoCheckoutError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={demoSubmitting}
                onClick={() => setDemoPlanTarget(null)}
                className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={demoSubmitting}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary disabled:opacity-60"
              >
                {demoSubmitting ? 'Processing Demo Payment...' : 'Complete Demo Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </WorkspaceShell>
  );
}
