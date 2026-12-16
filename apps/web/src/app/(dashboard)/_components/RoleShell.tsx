'use client';

import { ROLE_LABELS, type Role } from '@jobbank/shared';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { toast } from '@/components/molecules';
import { DashboardLayout } from '@/components/templates';
import { apiFetch, friendlyApiError } from '@/lib/api/client';
import type { SelectOption } from '@/components/atoms';
import { IssueApplicantTokenDialog } from './applicants/IssueApplicantTokenDialog';
import { RegisterCompanyDialog } from './companies/RegisterCompanyDialog';
import { navigationFor } from './navigation';
import { useSignOut } from './SignOutButton';

const ALL_BRANCHES = '__all__';

/**
 * Watches the current session's expiry and warns before the silent
 * redirect to /login (BA-6: sessions used to drop with no warning).
 */
function SessionExpiryWarning() {
  useEffect(() => {
    let warned = false;
    async function check() {
      try {
        const { data } = await apiFetch<{
          sessions: { current: boolean; expiresAt: string }[];
        }>('/api/v1/auth/sessions');
        const current = data.sessions.find((s) => s.current);
        if (!current) return;
        const msLeft = new Date(current.expiresAt).getTime() - Date.now();
        if (msLeft <= 0) {
          toast.info('Your session has ended. Sign in again to continue.');
          return;
        }
        if (!warned && msLeft < 5 * 60 * 1000) {
          warned = true;
          toast.info('Your session expires in a few minutes — save your work.');
        }
      } catch {
        // Best-effort: a failed poll (or a session that is already gone)
        // is handled by the server's own redirect.
      }
    }
    void check();
    const interval = setInterval(() => void check(), 60_000);
    return () => clearInterval(interval);
  }, []);
  return null;
}

export interface RoleShellProps {
  role: Role;
  user: { name: string };
  /** Branch names shown in the sidebar footer. */
  branchNames: string[];
  /** Super Admin only: every branch, for the scope switcher. */
  switchableBranches?: { id: string; name: string }[];
  /** Branches this staff member may register applicants for. */
  registrationBranches?: SelectOption[];
  /** Active branches this role may register companies for. */
  companyRegistrationBranches?: SelectOption[];
  activeBranchId?: string | null;
  /** Applicants have no password/2FA settings. */
  showSecurity?: boolean;
  /** Employer with no own job postings: hide the Jobs nav item. */
  hideEmployerJobs?: boolean;
  children: ReactNode;
}

export function RoleShell({
  role,
  user,
  branchNames,
  switchableBranches,
  registrationBranches,
  companyRegistrationBranches,
  activeBranchId,
  showSecurity = true,
  hideEmployerJobs = false,
  children,
}: RoleShellProps) {
  const router = useRouter();
  const signOut = useSignOut();

  const switchBranch = async (value: string) => {
    try {
      await apiFetch('/api/v1/auth/scope', {
        method: 'PUT',
        body: { branchId: value === ALL_BRANCHES ? null : value },
      });
      router.refresh();
    } catch (err) {
      toast.error(friendlyApiError(err));
    }
  };

  return (
    <DashboardLayout
      navigation={navigationFor(role, { hideEmployerJobs })}
      sidebarAction={
        registrationBranches || companyRegistrationBranches ? (
          <div className="grid gap-2">
            {registrationBranches && (
              // Token-only first counter (2026-11-07 reversal): the sidebar
              // issues a numbered token from a CNIC + name. The lookup and
              // full-registration buttons were removed 2026-11-09 (user did
              // not ask for them); the dialogs still exist in code, unused.
              <IssueApplicantTokenDialog branches={registrationBranches} placement="sidebar" />
            )}
            {companyRegistrationBranches && (
              <RegisterCompanyDialog branches={companyRegistrationBranches} placement="sidebar" />
            )}
          </div>
        ) : undefined
      }
      sidebarFooter={
        <div
          className="mx-1 rounded-xl p-3"
          style={{
            background: 'linear-gradient(135deg, #0d7a3e 0%, #16a050 100%)',
          }}
        >
          {/* BA-13 / V-1: both lines wrap instead of clipping — the card is
              only ~192px wide inside the fixed sidebar, so long branch names
              and the role line used to overflow at 1118px viewports. */}
          <p className="mb-0.5 text-xs font-bold break-words" style={{ color: '#fff' }}>
            {switchableBranches
              ? 'All branches (oversight)'
              : branchNames.join(' · ') || ROLE_LABELS[role]}
          </p>
          <p className="text-[10px] whitespace-nowrap" style={{ color: 'rgba(255,255,255,0.75)' }}>
            {ROLE_LABELS[role]} · Saylani Job Bank
          </p>
        </div>
      }
      topBar={{
        user: { name: user.name, role: ROLE_LABELS[role] },
        role,
        notificationsHref: role === 'APPLICANT' ? '/applicant/notifications' : '/notifications',
        userMenuItems: [
          ...(showSecurity
            ? [
                {
                  label: 'Security',
                  icon: ShieldCheck,
                  onSelect: () => router.push('/account/security'),
                },
              ]
            : []),
          {
            label: 'Sign out',
            icon: LogOut,
            tone: 'danger' as const,
            onSelect: () => void signOut(),
          },
        ],
        branchSwitcher: switchableBranches
          ? {
              branches: [{ id: ALL_BRANCHES, name: 'All branches' }, ...switchableBranches],
              value: activeBranchId ?? ALL_BRANCHES,
              onChange: (id) => void switchBranch(id),
            }
          : undefined,
      }}
    >
      <SessionExpiryWarning />
      {children}
    </DashboardLayout>
  );
}
