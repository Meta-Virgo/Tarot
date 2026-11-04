import * as React from 'react';
import { Tooltip as RadixTooltip } from 'radix-ui';
import { cn } from '../../lib/utils';

/**
 * 悬停提示
 * ------------------------------------------------------------
 * 原来这三处用的是原生 `title=`：
 *   - App.tsx 钥匙按钮（显示已存的 API Key 掩码）
 *   - App.tsx 牌组说明按钮
 *   - App.tsx 洗牌按钮
 *
 * 原生 title 的问题：样式完全不可控（跟随系统，浅色深色都不一样）、
 * 只响应鼠标悬停（键盘 Tab 过去不显示）、延迟约 1 秒且不可调。
 *
 * Radix 版把触发条件扩到"悬停 + 键盘聚焦"，并把外观交回给我们。
 */

const TooltipProvider = RadixTooltip.Provider;
const Tooltip = RadixTooltip.Root;
const TooltipTrigger = RadixTooltip.Trigger;

const TooltipContent = React.forwardRef<
    React.ComponentRef<typeof RadixTooltip.Content>,
    React.ComponentPropsWithoutRef<typeof RadixTooltip.Content>
>(({ className, sideOffset = 8, ...props }, ref) => (
    <RadixTooltip.Portal>
        <RadixTooltip.Content
            ref={ref}
            sideOffset={sideOffset}
            className={cn(
                'z-[70] max-w-[240px] rounded-lg px-2.5 py-1.5',
                'bg-ink/92 text-white text-[10.5px] leading-relaxed tracking-wide',
                'shadow-[0_10px_30px_-12px_rgba(15,23,42,0.55)] backdrop-blur-sm',
                // 从触发元素方向轻微淡入，和全局那条引入曲线同源
                'data-[state=delayed-open]:animate-[fadeIn_var(--duration-fast)_var(--ease-reveal)_forwards]',
                className
            )}
            {...props}
        />
    </RadixTooltip.Portal>
));
TooltipContent.displayName = 'TooltipContent';

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
