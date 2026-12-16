import { KeyValue } from '@/components/molecules';
import { requireRole } from '@/domains/auth';
import { listBranchSettings, listSettings, type SettingView } from '@/domains/settings';
import { WEEKDAY_LABELS } from '@jobbank/shared';
import { WorkflowSettings } from '../../_components/settings/WorkflowSettings';

export const metadata = { title: 'Branch settings' };

function display(setting: SettingView): string {
  const v = setting.value;
  if (setting.key === 'calendar.weekend_days') {
    return (v as number[]).map((d) => WEEKDAY_LABELS[d]).join(', ') || 'None';
  }
  if (typeof v === 'boolean') return v ? 'On' : 'Off';
  const text = Array.isArray(v) ? v.join(', ') : String(v);
  return setting.unit ? `${text} ${setting.unit}` : text;
}

export default async function BranchSettingsPage() {
  const { actor } = await requireRole('BRANCH_ADMIN');
  const [global, branch] = await Promise.all([listSettings(), listBranchSettings(actor)]);

  return (
    <div className="grid w-full gap-8">
      <header className="grid gap-1">
        <h1 className="text-fg text-2xl font-semibold">Branch settings</h1>
        <p className="text-fg-muted text-sm">
          Override workflow rules for your branch. Anything left at the default follows the
          system-wide rule.
        </p>
      </header>
      <section className="grid gap-4">
        <div className="grid gap-1">
          <h2 className="text-fg text-lg font-semibold">Branch overrides</h2>
          <p className="text-fg-muted text-sm">Every change is recorded in the audit log.</p>
        </div>
        <WorkflowSettings settings={branch} endpoint="/api/v1/settings/branch/" />
      </section>
      <section className="grid gap-4">
        <div className="grid gap-1">
          <h2 className="text-fg text-lg font-semibold">System rules</h2>
          <p className="text-fg-muted text-sm">Set by the Super Admin for every branch.</p>
        </div>
        <div className="border-border bg-surface shadow-card grid gap-4 rounded-xl border p-5">
          <KeyValue
            columns={1}
            items={global.map((s) => ({ label: s.label, value: display(s) }))}
          />
        </div>
      </section>
    </div>
  );
}
