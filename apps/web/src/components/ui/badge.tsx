import * as React from 'react';
import { cn } from './utils';
import styles from './primitives.module.css';

type BadgeKind = 'neutral' | 'energy' | 'danger' | 'supplement';
interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> { kind?: BadgeKind; }
const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(({ className, kind = 'neutral', ...props }, ref) => (
  <span ref={ref} className={cn(styles.badge, kind === 'danger' ? styles.dangerBadge : styles[kind], className)} {...props} data-slot="badge" data-kind={kind} />
));
Badge.displayName = 'Badge';
export { Badge };
