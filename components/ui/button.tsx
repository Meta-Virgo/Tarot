import * as React from 'react';
import { Slot } from 'radix-ui';
import { cn } from '../../lib/utils';

/**
 * 按钮
 * ------------------------------------------------------------
 * 把 App.tsx 里 6 处各写一遍的按钮类名收拢成两个变体。
 *
 * 原来每个按钮都要自己重复：圆角、内边距、transition、active:scale-95、
 * 阴影值。改一处配色就得改六处，而且很容易漏掉某个状态（比如键盘聚焦），
 * 结果就是"有的按钮 Tab 过去有描边、有的没有"。
 *
 * 这里不做花哨变体，只收敛实际用到的那几档。
 */

type Variant = 'primary' | 'ghost' | 'icon';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
    /** 实心主行动：CONFIRM SPREAD / REVEAL PROPHECY / SAVE */
    primary:
        'bg-ink text-white hover:bg-accent shadow-[0_16px_40px_-16px_rgba(30,41,59,0.6)] disabled:bg-canvas disabled:text-ink-faint disabled:shadow-none',
    /** 无底色的文字按钮：牌组切换、说明入口 */
    ghost:
        'text-ink-soft hover:bg-accent/8 hover:text-accent',
    /** 圆形图标按钮：洗牌、钥匙、关闭 */
    icon: 'text-ink-soft hover:bg-accent/8 hover:text-accent',
};

const SIZE: Record<Size, string> = {
    sm: 'h-7 px-2 text-[10.5px] gap-1.5 rounded-full',
    md: 'h-9 px-3.5 text-[11px] gap-2 rounded-full',
    lg: 'h-11 px-11 text-[11px] gap-2.5 rounded-full',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    size?: Size;
    /** 用子元素作为按钮本体（例如把 <a> 渲染成按钮外观），沿用 Radix 的 Slot 约定 */
    asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = 'primary', size = 'md', asChild = false, ...props }, ref) => {
        /*
         * 注意 focus-visible 而不是 focus：
         * 鼠标点完不该留一圈描边，键盘 Tab 过来必须有 —— 这是两者的区别所在。
         */
        const Comp = asChild ? Slot.Root : 'button';
        return (
            <Comp
                ref={ref}
                className={cn(
                    'inline-flex items-center justify-center whitespace-nowrap select-none',
                    'transition-all duration-500 active:scale-95',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
                    'disabled:pointer-events-none disabled:active:scale-100',
                    VARIANT[variant],
                    SIZE[size],
                    variant === 'icon' && 'w-7 p-0 rounded-full',
                    className
                )}
                {...props}
            />
        );
    }
);
Button.displayName = 'Button';
