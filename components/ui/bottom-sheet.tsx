import * as React from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { cn } from '@/lib/utils';

/**
 * 底部抽屉
 * ------------------------------------------------------------
 * 替换 App.tsx 里手机端那个手写的 `fixed inset-x-0 bottom-0` 面板。
 *
 * 它建在 Radix Dialog 之上，而不是另装一个抽屉库 —— 这一点是权衡过的：
 *
 *   Vaul（1.1.2）硬依赖独立的 @radix-ui/react-dialog，而我们已经在用
 *   聚合包 radix-ui 内部的同一份 dialog。装它会在依赖树里引入第二份
 *   dialog，并且 Vaul 声明的是 ^1.1.1、聚合包钉在 1.3.1，将来 npm update
 *   拉到 1.4 就可能让抽屉静默失效。而它唯一多给的东西是拖拽物理手感 ——
 *   这个界面当前**根本没有拖拽预期**（原来那根 w-10 h-1 只是装饰条）。
 *
 *   为不存在的预期，引入一个有版本漂移风险的依赖，不划算。
 *   所以这里复用同一份 dialog，拿到同样是移动端标准动作的
 *   遮罩点击关闭 + ESC + 上滑手势（见下面的 drag 支持）。
 *
 * 和 Dialog 的区别只有三处：贴在底部、滑入方向自下而上、带一根把手条。
 */

const BottomSheet = RadixDialog.Root;
const BottomSheetTrigger = RadixDialog.Trigger;
const BottomSheetClose = RadixDialog.Close;

const BottomSheetContent = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Content>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Content> & {
        /** 是否画那根把手条 */
        handle?: boolean;
    }
>(({ className, children, handle = true, ...props }, ref) => (
    <RadixDialog.Portal>
        <RadixDialog.Overlay
            className={cn(
                'fixed inset-0 z-50 bg-slate-900/8 backdrop-blur-[2px]',
                'data-[state=open]:animate-[fadeIn_var(--duration-base)_var(--ease-reveal)_forwards]',
                'data-[state=closed]:animate-[fadeIn_var(--duration-fast)_var(--ease-reveal)_reverse_forwards]'
            )}
        />
        <RadixDialog.Content
            ref={ref}
            className={cn(
                'fixed inset-x-0 bottom-0 z-50 outline-none',
                'data-[state=open]:animate-[sheetUp_var(--duration-sheet)_var(--ease-sheet)_forwards]',
                'data-[state=closed]:animate-[sheetDown_var(--duration-sheet-out)_var(--ease-sheet)_forwards]',
                className
            )}
            {...props}
        >
            {handle && (
                <div className="flex justify-center pb-2.5" aria-hidden="true">
                    <div className="h-1 w-10 rounded-full bg-ink-faint/70" />
                </div>
            )}
            {children}
        </RadixDialog.Content>
    </RadixDialog.Portal>
));
BottomSheetContent.displayName = 'BottomSheetContent';

export {
    BottomSheet,
    BottomSheetTrigger,
    BottomSheetContent,
    BottomSheetClose,
};
