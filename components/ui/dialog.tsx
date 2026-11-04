import * as React from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

/**
 * 弹窗原语
 * ------------------------------------------------------------
 * 替换掉 App.tsx 里手写的 `fixed inset-0` 遮罩 + 面板。
 *
 * 手写版缺的不是样式，是这些行为：
 *   - ESC 关闭（原来只有点击遮罩，键盘用户出不去）
 *   - 打开时把焦点移进弹窗、关闭时还给触发它的那个按钮
 *   - 焦点陷阱：Tab 不会跑到背后那些牌上
 *   - 打开期间锁住背景滚动
 *   - role="dialog" + aria-modal，屏幕阅读器知道发生了什么
 *
 * 视觉上刻意保持与原实现一致：白底、rounded-2xl、white 描边、backdrop-blur、
 * 同一档阴影。A 阶段的目标是"行为变好、像素不变"，不是换皮。
 */

const Dialog = RadixDialog.Root;
const DialogTrigger = RadixDialog.Trigger;

/** 遮罩：与 App.tsx 原来那两个弹窗的 backdrop 参数逐项对齐 */
const DialogOverlay = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Overlay>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Overlay>
>(({ className, ...props }, ref) => (
    <RadixDialog.Overlay
        ref={ref}
        className={cn(
            'fixed inset-0 z-50 backdrop-blur-sm',
            // 进出场由 Radix 的 data-state 驱动，时长与曲线取自运动 token
            'data-[state=open]:animate-[fadeIn_var(--duration-base)_var(--ease-reveal)_forwards]',
            'data-[state=closed]:animate-[fadeIn_var(--duration-fast)_var(--ease-reveal)_reverse_forwards]',
            className
        )}
        {...props}
    />
));
DialogOverlay.displayName = 'DialogOverlay';

interface DialogContentProps
    extends React.ComponentPropsWithoutRef<typeof RadixDialog.Content> {
    /** 是否显示右上角的关闭按钮。默认显示 */
    showClose?: boolean;
}

const DialogContent = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Content>,
    DialogContentProps
>(({ className, children, showClose = true, ...props }, ref) => (
    <RadixDialog.Portal>
        <DialogOverlay />
        <RadixDialog.Content
            ref={ref}
            className={cn(
                'fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2',
                'bg-panel/95 backdrop-blur-xl rounded-2xl p-7 shadow-2xl border border-white',
                'outline-none',
                'data-[state=open]:animate-[fadeIn_var(--duration-base)_var(--ease-reveal)_forwards]',
                className
            )}
            {...props}
        >
            {children}
            {showClose && (
                <RadixDialog.Close
                    title="Close"
                    aria-label="Close"
                    className={cn(
                        'absolute right-4 top-4 w-7 h-7 flex items-center justify-center rounded-full',
                        'text-ink-faint transition-colors hover:text-ink hover:bg-canvas',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'
                    )}
                >
                    <X size={14} />
                </RadixDialog.Close>
            )}
        </RadixDialog.Content>
    </RadixDialog.Portal>
));
DialogContent.displayName = 'DialogContent';

/**
 * 标题与描述。
 *
 * Radix 要求每个弹窗都有 Title —— 没有它会往控制台打无障碍警告，
 * 而且屏幕阅读器只能报出"对话框"三个字。
 */
const DialogTitle = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Title>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Title>
>(({ className, ...props }, ref) => (
    <RadixDialog.Title
        ref={ref}
        className={cn('font-serif text-base text-ink tracking-[0.2em]', className)}
        {...props}
    />
));
DialogTitle.displayName = 'DialogTitle';

const DialogDescription = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Description>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Description>
>(({ className, ...props }, ref) => (
    <RadixDialog.Description
        ref={ref}
        className={cn('text-xs text-ink-soft leading-relaxed font-light', className)}
        {...props}
    />
));
DialogDescription.displayName = 'DialogDescription';

const DialogClose = RadixDialog.Close;

export {
    Dialog,
    DialogTrigger,
    DialogOverlay,
    DialogContent,
    DialogTitle,
    DialogDescription,
    DialogClose,
};
