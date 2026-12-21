import * as React from 'react'

import { cn } from '@/lib/utils'

import { anilloFoco } from './foco'

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-none transition-colors motion-reduce:transition-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
        anilloFoco,
        className,
      )}
      {...props}
    />
  ),
)
Input.displayName = 'Input'

export { Input }
