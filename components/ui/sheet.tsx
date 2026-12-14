import * as React from 'react';
import { Dialog as RadixDialog } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Sheet = RadixDialog.Root;
const SheetTrigger = RadixDialog.Trigger;
const SheetClose = RadixDialog.Close;

const SheetOverlay = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Overlay>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Overlay>
>(({ className, ...props }, ref) => (
    <RadixDialog.Overlay
        ref={ref}
        className={cn(
            'fixed inset-0 z-50 bg-slate-900/12 backdrop-blur-[4px]',
            'data-[state=open]:animate-[fadeIn_var(--duration-base)_var(--ease-reveal)_forwards]',
            'data-[state=closed]:animate-[fadeIn_var(--duration-fast)_var(--ease-reveal)_reverse_forwards]',
            className
        )}
        {...props}
    />
));
SheetOverlay.displayName = 'SheetOverlay';

const SheetContent = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Content>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Content>
>(({ className, children, ...props }, ref) => (
    <RadixDialog.Portal>
        <SheetOverlay />
        <RadixDialog.Content
            ref={ref}
            className={cn(
                'fixed inset-y-3 right-3 z-50 w-[calc(100%-1.5rem)] max-w-sm rounded-3xl border border-white/95',
                'bg-white/92 backdrop-blur-2xl shadow-[0_24px_70px_-30px_rgba(15,23,42,0.28)] outline-none flex flex-col overflow-hidden',
                'data-[state=open]:animate-[fadeIn_var(--duration-base)_var(--ease-sheet)_forwards]',
                className
            )}
            {...props}
        >
            {children}
            <RadixDialog.Close
                aria-label="Close"
                className={cn(
                    'absolute right-4 top-4 h-8 w-8 flex items-center justify-center rounded-full',
                    'text-slate-400 transition-colors hover:text-indigo-600 hover:bg-indigo-50/60',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60'
                )}
            >
                <X size={15} />
            </RadixDialog.Close>
        </RadixDialog.Content>
    </RadixDialog.Portal>
));
SheetContent.displayName = 'SheetContent';

const SheetHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
    <div className={cn('px-6 pt-5 pb-4 border-b border-slate-100/80 pr-14', className)} {...props} />
);

const SheetTitle = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Title>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Title>
>(({ className, ...props }, ref) => (
    <RadixDialog.Title
        ref={ref}
        className={cn('font-serif text-base text-slate-800 tracking-[0.22em] font-light', className)}
        {...props}
    />
));
SheetTitle.displayName = 'SheetTitle';

const SheetDescription = React.forwardRef<
    React.ComponentRef<typeof RadixDialog.Description>,
    React.ComponentPropsWithoutRef<typeof RadixDialog.Description>
>(({ className, ...props }, ref) => (
    <RadixDialog.Description
        ref={ref}
        className={cn('text-mini text-slate-400 mt-1 font-light', className)}
        {...props}
    />
));
SheetDescription.displayName = 'SheetDescription';

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetDescription };
