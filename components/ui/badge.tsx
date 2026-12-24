import * as React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'default' | 'secondary' | 'outline' | 'upright' | 'reversed';

/**
 * ORACLE 本地化徽章原语（与星轮雾靛体系保持统一）
 */
const VARIANT_CLASSES: Record<BadgeVariant, string> = {
    default: 'border-transparent bg-[#4b5d9e] text-white',
    secondary: 'border-[#d5dced] bg-[#eef1fa]/80 text-[#4b5d9e]',
    outline: 'border-[#d5dced] bg-[#fdfcff]/80 text-slate-500',
    upright: 'border-emerald-200/80 bg-emerald-50/80 text-emerald-700',
    reversed: 'border-rose-200/80 bg-rose-50/80 text-rose-600',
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
