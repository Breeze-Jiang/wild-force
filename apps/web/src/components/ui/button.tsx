'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';
import styles from './primitives.module.css';

const buttonVariants = cva(styles.button, {
  variants: {
    variant: { primary: styles.primary, outline: styles.outline, ghost: styles.ghost, danger: styles.danger },
    size: { sm: styles.sm, md: '', icon: styles.icon },
  },
  defaultVariants: { variant: 'outline', size: 'md' },
});

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), styles.focus, className)} {...props} data-slot="button" data-variant={variant ?? 'outline'} />;
});
Button.displayName = 'Button';

export { Button, buttonVariants };
