import * as React from 'react';
import { Tabs as RadixTabs } from 'radix-ui';
import { cn } from '@/lib/utils';

const Tabs = RadixTabs.Root;

const TabsList = React.forwardRef<
    React.ComponentRef<typeof RadixTabs.List>,
    React.ComponentPropsWithoutRef<typeof RadixTabs.List>
>(({ className, ...props }, ref) => (
    <RadixTabs.List
        ref={ref}
        className={cn(
            'inline-flex items-center justify-center rounded-full bg-canvas/85 p-1 text-slate-400 border border-slate-200/50',
            className
        )}
        {...props}
    />
));
TabsList.displayName = 'TabsList';

const TabsTrigger = React.forwardRef<
    React.ComponentRef<typeof RadixTabs.Trigger>,
    React.ComponentPropsWithoutRef<typeof RadixTabs.Trigger>
>(({ className, ...props }, ref) => (
    <RadixTabs.Trigger
        ref={ref}
        className={cn(
            'inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-full px-3.5 py-1.5',
            'text-tiny font-medium tracking-[0.2em] uppercase transition-all duration-300',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60',
            'disabled:pointer-events-none disabled:opacity-50',
            'hover:text-slate-600 data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-[0_6px_18px_-8px_rgba(99,102,241,0.42)]',
            className
        )}
        {...props}
    />
));
TabsTrigger.displayName = 'TabsTrigger';

const TabsContent = React.forwardRef<
    React.ComponentRef<typeof RadixTabs.Content>,
    React.ComponentPropsWithoutRef<typeof RadixTabs.Content>
>(({ className, ...props }, ref) => (
    <RadixTabs.Content
        ref={ref}
        className={cn('focus-visible:outline-none', className)}
        {...props}
    />
));
TabsContent.displayName = 'TabsContent';

export { Tabs, TabsList, TabsTrigger, TabsContent };
