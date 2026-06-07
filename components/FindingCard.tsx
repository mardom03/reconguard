// Song owns this file.
type Sev = 'critical' | 'high' | 'medium' | 'low';
type Act = 'auto_fixed' | 'flagged_for_review' | 'escalated';

export type ActionResult = {
  id: string;
  type: string;
  row: number;
  column: string;
  description: string;
  rawValue: string;
  severity: Sev;
  rankReason: string;
  action: Act;
  actionDetail: string;
  actionReason: string;
};

const SEV_STYLES: Record<Sev, string> = {
  critical: 'border-red-300 bg-red-50',
  high:     'border-orange-300 bg-orange-50',
  medium:   'border-yellow-300 bg-yellow-50',
  low:      'border-gray-200 bg-gray-50',
};

const SEV_BADGE: Record<Sev, string> = {
  critical: 'bg-red-100 text-red-800',
  high:     'bg-orange-100 text-orange-800',
  medium:   'bg-yellow-100 text-yellow-800',
  low:      'bg-gray-100 text-gray-600',
};

const ACT_LABEL: Record<Act, string> = {
  auto_fixed:        '✅ Auto-fixed',
  flagged_for_review:'🔍 Flagged',
  escalated:         '⚠️ Escalated',
};

export function FindingCard({ finding: f }: { finding: ActionResult }) {
  return (
    <div className={`border rounded-xl p-4 ${SEV_STYLES[f.severity]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${SEV_BADGE[f.severity]}`}>
              {f.severity}
            </span>
            <span className="text-xs text-gray-500">
              Row {f.row} — <code className="font-mono">{f.column}</code>
            </span>
          </div>
          <p className="text-sm font-medium text-gray-900">{f.description}</p>
          <p className="text-xs text-gray-500 mt-1">{f.actionDetail}</p>
        </div>
        <span className="text-xs font-semibold whitespace-nowrap shrink-0">{ACT_LABEL[f.action]}</span>
      </div>

      <details className="mt-3">
        <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-600">Why this action?</summary>
        <p className="text-xs text-gray-600 mt-1 italic leading-relaxed">{f.actionReason}</p>
      </details>
    </div>
  );
}
