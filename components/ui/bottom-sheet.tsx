import * as React from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { cn } from '@/lib/utils';

/**
 * 底部抽屉（基于 Radix Dialog）
 * ------------------------------------------------------------
 * 支持受控 open / onOpenChange，提供遮罩点击关闭、ESC 关闭、
 * 顶部把手下滑手势关闭以及点击把手快速收起，避免移动端锁定页面。
 */

const BottomSheetCloseContext = React.createContext<(() => void) | null>(null);

type BottomSheetProps = React.ComponentPropsWithoutRef<typeof RadixDialog.Root>;

const BottomSheet: React.FC<BottomSheetProps> = ({ onOpenChange, children, ...props }) => {
    const requestClose = React.useCallback(() => {
        onOpenChange?.(false);
    }, [onOpenChange]);

    return (
        <BottomSheetCloseContext.Provider value={requestClose}>
            <RadixDialog.Root onOpenChange={onOpenChange} {...props}>
                {children}
            </RadixDialog.Root>
        </BottomSheetCloseContext.Provider>
    );
};

const BottomSheetTrigger = RadixDialog.Trigger;
const BottomSheetClose = RadixDialog.Close;
const BottomSheetTitle = RadixDialog.Title;
const BottomSheetDescription = RadixDialog.Description;

const SWIPE_CLOSE_THRESHOLD = 56;

const BottomSheetContent = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Content>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Content> & {
        /** 是否绘制可下滑/点击收起的顶部把手条 */
        handle?: boolean;
    }
>(({ className, children, handle = true, style, ...props }, ref) => {
    const requestClose = React.useContext(BottomSheetCloseContext);
    const [dragY, setDragY] = React.useState(0);
    const [isDragging, setIsDragging] = React.useState(false);
    const dragRef = React.useRef<{ active: boolean; startY: number; dy: number }>({
        active: false,
        startY: 0,
        dy: 0,
    });

    const resetDrag = React.useCallback(() => {
        dragRef.current.active = false;
        dragRef.current.dy = 0;
        setIsDragging(false);
        setDragY(0);
    }, []);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        dragRef.current = { active: true, startY: e.clientY, dy: 0 };
        setIsDragging(true);
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
            /* 忽略不支持 pointer capture 的环境 */
        }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return;
        const dy = Math.max(0, e.clientY - dragRef.current.startY);
        dragRef.current.dy = dy;
        setDragY(dy);
    };

    const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return;
        const movedY = dragRef.current.dy;
        try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
            }
        } catch {
            /* 忽略 */
        }
        resetDrag();
        if (movedY >= SWIPE_CLOSE_THRESHOLD) {
            requestClose?.();
        }
    };

    const mergedStyle: React.CSSProperties = {
        ...style,
        ...(dragY > 0
            ? {
                  transform: `translateY(${dragY}px)`,
                  transition: isDragging ? 'none' : 'transform 220ms var(--ease-sheet)',
              }
            : {}),
    };

    return (
        <RadixDialog.Portal>
            <RadixDialog.Overlay
                className={cn(
                    'fixed inset-0 z-50 bg-slate-900/12 backdrop-blur-[2px]',
                    'data-[state=open]:animate-[fadeIn_var(--duration-base)_var(--ease-reveal)_forwards]',
                    'data-[state=closed]:animate-[fadeIn_var(--duration-fast)_var(--ease-reveal)_reverse_forwards]'
                )}
            />
            <RadixDialog.Content
                ref={ref}
                style={mergedStyle}
                className={cn(
                    'fixed inset-x-0 bottom-0 z-50 outline-none',
                    'data-[state=open]:animate-[sheetUp_var(--duration-sheet)_var(--ease-sheet)_forwards]',
                    'data-[state=closed]:animate-[sheetDown_var(--duration-sheet-out)_var(--ease-sheet)_forwards]',
                    className
                )}
                {...props}
            >
                {handle && (
                    <div
                        className="flex justify-center pt-2 pb-2.5 touch-none cursor-grab active:cursor-grabbing"
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerEnd}
                        onPointerCancel={handlePointerEnd}
                    >
                        <RadixDialog.Close
                            aria-label="Hide reading panel"
                            className="group px-6 py-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/70"
                        >
                            <span className="block h-1.5 w-11 rounded-full bg-slate-400/55 transition-colors group-hover:bg-indigo-400/80" />
                        </RadixDialog.Close>
                    </div>
                )}
                {children}
            </RadixDialog.Content>
        </RadixDialog.Portal>
    );
});
BottomSheetContent.displayName = 'BottomSheetContent';

export {
    BottomSheet,
    BottomSheetTrigger,
    BottomSheetContent,
    BottomSheetClose,
    BottomSheetTitle,
    BottomSheetDescription,
};
