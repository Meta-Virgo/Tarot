import * as React from 'react';
import { cn } from '../../lib/utils';

/**
 * 自增高文本域
 * ------------------------------------------------------------
 * 逻辑和 App.tsx 原来那段 effect 完全一致，只是从 App 里搬到这里，
 * 让调用方只声明"我要一个会自己长高的框"。
 *
 * 为什么必须先归零再读 scrollHeight：
 *   textarea 的高度本身会影响 scrollHeight。不先置为 'auto'，
 *   它只会保留上一次撑开的高度，删字时不会缩回去。
 *
 * 为什么要有上限：
 *   提问框是贴在画面底部的一块"纸"，长到五行以上就会占掉半个屏幕，
 *   把牌墙挤没。超过上限就让它自己滚。
 */

interface AutoHeightTextareaProps
    extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
    /** 最大高度（px），超过则内部滚动 */
    maxHeight?: number;
}

export const AutoHeightTextarea = React.forwardRef<
    HTMLTextAreaElement,
    AutoHeightTextareaProps
>(({ className, maxHeight = 120, value, onChange, ...props }, ref) => {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);

    // 同时支持外部传 ref 和内部测量，不能只留一个
    const setRefs = React.useCallback(
        (node: HTMLTextAreaElement | null) => {
            innerRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
        },
        [ref]
    );

    const resize = React.useCallback(() => {
        const el = innerRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    }, [maxHeight]);

    /*
     * 依赖 value 而不是只在挂载时跑一次：受控组件的文字变化必须重新量。
     * 用 useLayoutEffect 是为了在浏览器绘制前就把高度定好 ——
     * 用 useEffect 的话会先画出旧高度、下一帧才跳成新高度，是一帧抖动。
     */
    React.useLayoutEffect(resize, [value, resize]);

    return (
        <textarea
            ref={setRefs}
            value={value}
            onChange={(e) => {
                onChange?.(e);
                // 立即量一次，输入过程中的每一帧都跟手，不必等 value 回流
                resize();
            }}
            className={cn(
                /*
                 * field-sizing: content 是原生方案，但截至现在 Safari 支持仍不完整，
                 * 所以这里保留 JS 测量、只把它当成渐进增强。
                 */
                '[field-sizing:content]',
                'custom-scrollbar block w-full resize-none overflow-y-auto border-none bg-transparent',
                'outline-none focus:outline-none focus:ring-0',
                className
            )}
            {...props}
        />
    );
});
AutoHeightTextarea.displayName = 'AutoHeightTextarea';
