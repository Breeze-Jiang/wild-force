import * as React from 'react';
import { cn } from './utils';
import styles from './primitives.module.css';

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span aria-hidden="true" className={cn(styles.skeleton, className)} {...props} data-slot="skeleton" />;
}
export { Skeleton };
