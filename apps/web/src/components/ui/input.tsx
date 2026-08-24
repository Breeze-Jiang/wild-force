import * as React from 'react';
import { cn } from './utils';
import styles from './primitives.module.css';

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, type, ...props }, ref) => (
  <input ref={ref} type={type} className={cn(styles.input, styles.focus, className)} {...props} data-slot="input" />
));
Input.displayName = 'Input';
export { Input };
