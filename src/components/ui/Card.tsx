import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
}

/** Clean, bordered surface container used across dashboard views. */
export function Card({ children, className = '', ...rest }: CardProps) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
