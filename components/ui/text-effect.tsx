import * as React from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { computeRevealStagger, tokenizeForReveal } from '@/lib/text-tokenize';

/**
 * 文字动效
 * ------------------------------------------------------------
 *   TextReveal  —— 解读正文：按词/中文字短元进入视口后渐次滑入揭示
 *   TextShimmer —— 等待状态：方向性流光扫过，降低等待感知时长
 */

interface TextRevealProps {
    /** 逐词/逐字淡入的一段文本 */
    children: string;
    className?: string;
    /** 每个词/字之间的基准间隔（秒） */
    stagger?: number;
    /** 单个词/字滑入时长（秒） */
    duration?: number;
    /** 进入视口多少比例后触发 */
    amount?: number;
}

/**
 * 逐词/逐字揭示（支持中英文混排）
 *
 * 英文保持整词不断开，中文按字符附着标点切分，避免中文无空格时整段硬弹出。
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

    const tokens = React.useMemo(() => tokenizeForReveal(children), [children]);
    const animatedCount = React.useMemo(
        () => tokens.reduce((count, token) => count + (/^\s+$/.test(token) ? 0 : 1), 0),
        [tokens]
    );
    const effectiveStagger = computeRevealStagger(animatedCount, stagger);

    if (reduceMotion) {
        return <span className={className}>{children}</span>;
    }

    let animIndex = 0;

    return (
        <span ref={ref} className={cn('inline', className)}>
            {tokens.map((token, i) => {
                if (/^\s+$/.test(token)) return <span key={i}>{token}</span>;

                const delay = animIndex * effectiveStagger;
                animIndex += 1;

                return (
                    <span
                        key={i}
                        className="inline-block overflow-hidden align-bottom"
                        style={{ paddingBottom: '0.12em', marginBottom: '-0.12em' }}
                    >
                        <motion.span
                            className="inline-block"
                            initial={{ y: '0.9em', opacity: 0 }}
                            animate={inView ? { y: 0, opacity: 1 } : { y: '0.9em', opacity: 0 }}
                            transition={{
                                duration,
                                delay,
                                ease: [0.16, 1, 0.3, 1],
                            }}
                        >
                            {token}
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
                color: 'inherit',
                WebkitBackgroundClip: 'text',
            }}
        >
            {children}
        </span>
    );
};
