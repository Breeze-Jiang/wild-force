import * as React from 'react';
import { cn } from './utils';
import styles from './primitives.module.css';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(styles.textarea, styles.focus, className)} {...props} data-slot="textarea" />
));
Textarea.displayName = 'Textarea';
export { Textarea };
