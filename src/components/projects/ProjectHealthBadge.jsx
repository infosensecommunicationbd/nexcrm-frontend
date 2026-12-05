import Badge from '../ui/Badge';
import { PROJECT_HEALTH, projectHealthTitle } from '../../constants/projectHealth';

/** Health pill for a project row/header. `health` is the API object; a null
    label renders a muted "—" so an uncomputed project never looks broken. */
export default function ProjectHealthBadge({ health, showScore = false, className = '' }) {
  const meta = health?.label ? PROJECT_HEALTH[health.label] : null;
  if (!meta) return <span className="text-slate-400">—</span>;
  const title = projectHealthTitle(health) || (health.score != null ? `Score ${health.score}/100` : undefined);
  return (
    <span title={title} className={`inline-flex items-center ${className}`}>
      <Badge color={meta.color} dot>
        {meta.label}
        {showScore && health.score != null ? <span className="font-medium opacity-70">{health.score}</span> : null}
      </Badge>
    </span>
  );
}
