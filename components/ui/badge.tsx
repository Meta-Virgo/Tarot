import * as React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'default' | 'secondary' | 'outline' | 'upright' | 'reversed';

/**
 * ORACLE 本地化徽章原语：柔和雾感圆胶囊，与纸面和冷紫画布融为一体。
 */
const VARIANT_CLASSES: Record<BadgeVariant, string> = {
    default: 'border-transparent bg-slate-800 text-white',
    secondary: 'border-indigo-100/60 bg-indigo-50/50 text-indigo-500/90',
    outline: 'border-slate-200/70 bg-white/70 text-slate-400',
    upright: 'border-emerald-100/80 bg-emerald-50/75 text-emerald-600',
    reversed: 'border-rose-100/80 bg-rose-50/75 text-rose-500',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
    variant?: BadgeVariant;
}

export const Badge: React.FC<BadgeProps> = ({
    className,
    variant = 'secondary',
    ...props
}) => (
    <span
        className={cn(
            'inline-flex items-center rounded-full border px-2.5 py-0.5 text-micro font-medium uppercase tracking-[0.16em] transition-colors',
            VARIANT_CLASSES[variant],
            className
        )}
        {...props}
    />
);
