import * as React from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

/**
 * ORACLE 本地化按钮原语
 *
 * 1. 主按钮采用浅雾白 + 冷靛文字与细边，悬停柔和转为冷靛，融入冷紫画布；
 *    避免深黑药丸在浅色场景里显得突兀。
 * 2. 字号使用标准 text-[11px] / text-xs，避免自定义 text-xs-plus 被 tailwind-merge
 *    误判为颜色类而覆盖 text-*。
 */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    default:
        'bg-white/95 text-indigo-700 border border-indigo-200/90 shadow-[0_12px_28px_-14px_rgba(99,102,241,0.42)] hover:bg-indigo-600 hover:text-white hover:border-indigo-600 hover:shadow-[0_14px_30px_-12px_rgba(99,102,241,0.52)] active:scale-[0.97]',
    secondary:
        'bg-indigo-50/75 text-indigo-600 border border-indigo-100/80 hover:bg-indigo-100/80 active:scale-[0.98]',
    outline:
        'border border-white/95 bg-white/75 text-slate-600 backdrop-blur-md shadow-[0_8px_22px_-14px_rgba(30,41,59,0.2)] hover:bg-white hover:text-indigo-600 hover:border-indigo-100 active:scale-[0.98]',
    ghost:
        'text-slate-500 hover:bg-indigo-50/60 hover:text-indigo-600',
    destructive:
        'text-slate-400 hover:bg-rose-50/80 hover:text-rose-500',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
    default: 'h-10 px-5 py-2 text-[11px] rounded-full',
    sm: 'h-8 px-3 text-[11px] rounded-full',
    lg: 'h-11 px-8 text-[11px] rounded-full',
    icon: 'h-9 w-9 rounded-full',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = 'default', size = 'default', type = 'button', ...props }, ref) => (
        <button
            ref={ref}
            type={type}
            className={cn(
                'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-300',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60',
                'disabled:pointer-events-none disabled:opacity-40',
                VARIANT_CLASSES[variant],
                SIZE_CLASSES[size],
                className
            )}
            {...props}
        />
    )
);
Button.displayName = 'Button';
