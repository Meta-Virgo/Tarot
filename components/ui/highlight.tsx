import * as React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/**
 * 滑动高亮
 * ------------------------------------------------------------
 * 一个高亮块在条目之间滑过去，而不是"旧项灭、新项亮"。
 *
 * ── 为什么自己实现，而不是装 Animate UI ──
 *
 * 这本来是 C 阶段打算从 Animate UI 取的组件（它的 Highlight 描述正是
 * "a background that glides between items on click, on hover or with a
 * controlled value"）。对照之后没有引入那个依赖，原因是：
 *
 *   1. 它是 shadcn 风格的源码分发，要求项目里有 shadcn 的配套
 *      （class-variance-authority、components.json 那套）。而我在
 *      C 阶段实测过 shadcn init：它会把 --font-serif 换成 Geist、
 *      用 @apply bg-background 覆盖 --color-canvas。为了一个滑动高亮
 *      去承担那套代价不划算。
 *   2. **这个能力 motion 14 已经有了，而 motion 已经在仓库里。**
 *      共享布局动画就是 layoutId：带同一个 layoutId 的元素出现时，
 *      会自动从旧位置滑过去（Motion 文档的 shared layout animation）。
 *      Animate UI 的 Highlight 本质也是这么做的，只是包装成组件。
 *
 * 所以这里是"实现了同一个能力"，不是"找了个替代品糊过去"。
 *
 * ── 用法约束 ──
 *
 * 高亮块是绝对定位的，所以父容器必须 relative，且子项应当等高
 * （不等高时高亮块会跟着变形，看着像在抖）。
 */

interface HighlightProps {
    /** 当前选中的项，null 表示不显示高亮 */
    activeIndex: number | null;
    /** 当前悬停的项（优先于选中项显示） */
    hoverIndex?: number | null;
    /** 高亮块样式；父容器需要 relative */
    className?: string;
    /** 同时只能有一组高亮用同一个 id（layoutId 是全局标识） */
    groupId: string;
}

/**
 * 把高亮块挂到第 index 个子元素上。
 *
 * inset-y-0 让它撑满父容器高度：父容器是 flex 行，子项高度一致，
 * 这样高亮块不用自己去量子项高度，也就不会因为子项高度微差而抖。
 */
export const Highlight: React.FC<HighlightProps> = ({
    activeIndex,
    hoverIndex = null,
    className,
    groupId,
}) => {
    const reduceMotion = useReducedMotion();
    const index = hoverIndex !== null ? hoverIndex : activeIndex;

    if (index === null) return null;

    return (
        <LayoutGroup id={groupId}>
            <motion.div
                aria-hidden="true"
                /*
                 * layoutId 是这套动画的全部机制：高亮块带着同一个 id
                 * 出现在新的 left 位置，Motion 就把它从旧位置补间过去。
                 * 不需要手写任何 x/width 的计算。
                 */
                layoutId={`${groupId}-highlight`}
                className={cn('absolute inset-y-0 rounded-full pointer-events-none', className)}
                style={{ left: `var(--hl-left-${index})`, width: `var(--hl-width-${index})` }}
                /*
                 * 关掉动效的人：直接落位，不滑。用 duration:0 而不是不渲染 ——
                 * 高亮本身是状态指示（"选中了哪一项"），不能一起消失。
                 */
                transition={
                    reduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32, mass: 0.7 }
                }
            />
        </LayoutGroup>
    );
};

/**
 * 一次性算出每个子项的左偏移与宽度，写成 CSS 变量交给 Highlight。
 *
 * ── 为什么不能用 useLayoutEffect 一次性量 ──
 *
 * 这是实测踩出来的：`useLayoutEffect(..., [count])` 在子项的 ref 挂上**之前**
 * 就执行了（count 是常量 3，之后再也不会重跑），于是它量到的是一组空元素，
 * 高亮块宽度算成 0 —— 而且因为没有依赖变化，它永远不会自我修正。
 * 页面看起来就是"高亮块不见了"，没有任何报错。
 *
 * 正确做法是 callback ref：每个子项挂载时拿到自己的 DOM 节点再记录位置。
 * 依赖是 `nodes.length`，所以条目增减、以及 flex-wrap 换行导致的宽度变化
 * 都能重新量（换行时宽度会变，长度不变，靠 ResizeObserver 兜住）。
 *
 * 返回值必须显式标注成 React.CSSProperties：自定义属性（-- 开头）不是
 * CSSProperties 的合法键，不标注的话 React 会当成未知属性忽略。
 */
export const useHighlightSlots = (count: number): {
    /** 记录第 i 个条目的节点 */
    setNode: (i: number) => (el: HTMLElement | null) => void;
    /** 挂到父容器上的 style（提供 --hl-left-N / --hl-width-N） */
    style: React.CSSProperties;
} => {
    const nodes = React.useRef<(HTMLElement | null)[]>([]);
    const [slots, setSlots] = React.useState<{ left: string; width: string }[]>([]);

    /**
     * setNode 必须保持引用稳定。
     *
     * 如果每次渲染都返回一个新函数，React 会在每次提交时先以 null 调用旧函数、
     * 再以元素调用新函数 —— 那会把 nodes 数组清空再重建，测量时机全乱。
     * useMemo 按 count 缓存住这一组回调。
     */
    const setters = React.useMemo(
        () =>
            Array.from({ length: count }, (_, i) => (el: HTMLElement | null) => {
                nodes.current[i] = el;
                if (el && nodes.current.filter(Boolean).length === count) {
                    // 全部到齐后再量一次，拿到完整的一组位置
                    setSlots([]);
                }
            }),
        [count]
    );

    /*
     * 父容器尺寸变化时重量：flex-wrap 换行会改变每个条目的宽度，
     * 但数量不变，只靠 callback ref 察觉不到。
     */
    React.useEffect(() => {
        const parent = nodes.current[0]?.parentElement;
        if (!parent || typeof ResizeObserver === 'undefined') return;

        const ro = new ResizeObserver(() => setSlots([]));
        ro.observe(parent);
        return () => ro.disconnect();
    }, [count]);

    /*
     * 真正的位置计算放在渲染期之后的 layout effect 里跑，
     * 每次都重算（依赖 slots 的长度变化触发），保证读到的是最新布局。
     */
    React.useLayoutEffect(() => {
        const parent = nodes.current[0]?.parentElement;
        if (!parent) return;
        const parentRect = parent.getBoundingClientRect();
        if (parentRect.width === 0) return;

        const next = Array.from({ length: count }, (_, i) => {
            const el = nodes.current[i];
            if (!el) return { left: '0px', width: '0px' };
            const r = el.getBoundingClientRect();
            return { left: `${r.left - parentRect.left}px`, width: `${r.width}px` };
        });

        setSlots((prev) => {
            // 值没变就不再 setState，避免 ResizeObserver 和渲染互相触发成死循环
            const same =
                prev.length === next.length &&
                prev.every((p, i) => p.left === next[i].left && p.width === next[i].width);
            return same ? prev : next;
        });
    });

    const style = React.useMemo(() => {
        const out: Record<string, string> = {};
        slots.forEach((slot, i) => {
            out[`--hl-left-${i}`] = slot.left;
            out[`--hl-width-${i}`] = slot.width;
        });
        return out as React.CSSProperties;
    }, [slots]);

    return { setNode: (i: number) => setters[i], style };
};
