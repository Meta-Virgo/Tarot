import * as React from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

/**
 * 文字动效
 * ------------------------------------------------------------
 * B2 只取了两项，这是其一（另一项是阶段间的 View Transitions）。
 *
 * 为什么不把 Motion Primitives 的十个文字组件都搬过来：
 * 这套界面的设计立场写在 layouts.ts 里 —— "变量攥得越死，画面越安静"，
 * 高级感来自控制，不是来自效果数量。文字动效只在"用户正在读的文本"
 * 上才有意义，所以这里只实现两个真正对症的：
 *
 *   TextReveal  —— 解读正文。原来是一句一个 animationDelay: i * 0.12s，
 *                  快慢和阅读节奏无关，文字多的时候最后一句要等好几秒。
 *                  改成按行进入视口触发，滚到哪读到哪。
 *   TextShimmer —— "正在等待"的地方。原来只有 animate-pulse，
 *                  shimmer 让等待的感知时长更短（进度感）。
 */

interface TextRevealProps {
    /** 按行给：每个元素是行内会逐词淡入的一段 */
    children: string;
    className?: string;
    /** 每个词之间的间隔（秒） */
    stagger?: number;
    /** 单词时长（秒） */
    duration?: number;
    /** 进入视口多少比例后触发 */
    amount?: number;
}

/**
 * 逐词揭示
 *
 * 不用 opacity 从 0 开始 —— 那样会有一段"文字不存在"的时间，
 * 屏幕阅读器和 Ctrl+F 都会受影响。这里用"遮罩 + 位移"：
 * 文字始终在 DOM 里、可被读到，只是被裁切框挡在下方，然后滑上来。
 */
export const TextReveal: React.FC<TextRevealProps> = ({
    children,
    className,
    stagger = 0.045,
    duration = 0.5,
    amount = 0.3,
}) => {
    const ref = React.useRef<HTMLSpanElement>(null);
    const inView = useInView(ref, { once: true, amount });
    const reduceMotion = useReducedMotion();

    // 按空白切词并保留空格，否则中文/英文混排时词会粘在一起
    const words = React.useMemo(() => children.split(/(\s+)/), [children]);

    // 关闭动效的人：直接给出完整文字
    if (reduceMotion) {
        return <span className={className}>{children}</span>;
    }

    return (
        <span ref={ref} className={cn('inline', className)}>
            {words.map((word, i) => {
                // 纯空白直接放行，不参与动画也不占动画序号
                if (/^\s+$/.test(word)) return <span key={i}>{word}</span>;

                return (
                    <span
                        key={i}
                        /*
                         * 外层裁切、内层位移。
                         *
                         * 裁切框必须 inline-block + overflow-hidden，
                         * 但行高会被裁掉下沿（字母 g、y 的尾巴）——
                         * 所以给它一点点垂直 padding 再把 overflow 藏起来。
                         */
                        className="inline-block overflow-hidden align-bottom"
                        style={{ paddingBottom: '0.12em', marginBottom: '-0.12em' }}
                    >
                        <motion.span
                            className="inline-block"
                            initial={{ y: '0.9em', opacity: 0 }}
                            animate={inView ? { y: 0, opacity: 1 } : { y: '0.9em', opacity: 0 }}
                            transition={{
                                duration,
                                delay: i * stagger,
                                ease: [0.16, 1, 0.3, 1], // --ease-reveal
                            }}
                        >
                            {word}
                        </motion.span>
                    </span>
                );
            })}
        </span>
    );
};

interface TextShimmerProps {
    children: string;
    className?: string;
    /** 扫过一遍的时长（秒） */
    duration?: number;
}

/**
 * 流光文字
 *
 * 用 background-clip: text 把一道渐变裁进字形里，再让渐变横向扫过。
 * 关键点：底色的透明度不能是 0，否则字会在最暗的那一段"消失"，
 * 扫过之后又浮出来 —— 看起来像闪烁而不是流光。
 *
 * 关闭动效时退化成静态文字（渐变停在中点），不保留任何动画。
 */
export const TextShimmer: React.FC<TextShimmerProps> = ({
    children,
    className,
    duration = 2.4,
}) => {
    const reduceMotion = useReducedMotion();

    return (
        <span
            className={cn(
                /*
                 * text-shimmer 这个类名是给 CSS 用的钩子：index.css 里那条
                 * prefers-reduced-motion 规则按 [class*='text-shimmer'] 匹配，
                 * 把扫动换成静态渐变（见组件内的 reduceMotion 分支）。
                 * 名字别改，改了 reduced-motion 就静默失效。
                 */
                'text-shimmer inline-block bg-clip-text text-transparent',
                className
            )}
            style={{
                backgroundImage:
                    'linear-gradient(90deg, currentColor 0%, currentColor 38%, rgba(255,255,255,0.95) 50%, currentColor 62%, currentColor 100%)',
                backgroundSize: '220% 100%',
                backgroundRepeat: 'no-repeat',
                ...(reduceMotion
                    ? { backgroundPosition: '50% 0' }
                    : { animation: `textShimmer ${duration}s linear infinite` }),
                // currentColor 在 text-transparent 下取不到颜色，所以显式给回一个
                color: 'inherit',
                WebkitBackgroundClip: 'text',
            }}
        >
            {children}
        </span>
    );
};
