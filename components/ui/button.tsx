import * as React from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

/**
 * ORACLE 本地化按钮原语（全站统一雾靛墨蓝 #4b5d9e 与冷白纸面 #fdfcff）
 */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    default:
        'bg-[#4b5d9e] text-white border border-[#4b5d9e] shadow-[0_12px_28px_-14px_rgba(75,93,158,0.52)] hover:bg-[#3d4e8a] hover:border-[#3d4e8a] hover:shadow-[0_14px_30px_-12px_rgba(61,78,138,0.58)] active:scale-[0.97]',
    secondary:
        'bg-[#eef1fa] text-[#4b5d9e] border border-[#d5dced] hover:bg-[#e3e8f6] active:scale-[0.98]',
    outline:
        'border border-[#d5dced] bg-[#fdfcff]/84 text-slate-600 backdrop-blur-md shadow-[0_8px_22px_-14px_rgba(55,67,117,0.2)] hover:bg-white hover:text-[#4b5d9e] hover:border-[#9fb0de] active:scale-[0.98]',
    ghost:
        'text-slate-600 hover:bg-[#eef1fa]/80 hover:text-[#4b5d9e]',
    destructive:
        'text-slate-400 hover:bg-rose-50/80 hover:text-rose-500',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
    default: 'h-10 px-5 py-2 text-[11px] rounded-full',
    sm: 'h-8 px-3.5 text-[11px] rounded-full',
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
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b7ec2]/50',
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
