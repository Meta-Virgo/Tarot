import React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

/**
 * 封印
 *
 * 为什么是"必须点"，不是"滚到底自动触发"
 * ------------------------------------
 * 滚动触发的全屏接管是惊吓，不是仪式。用户正在往下读，屏幕突然被抢走，
 * 第一反应是"我是不是点错了"，而不是"我要进入下一步"。
 *
 * 一枚需要主动按下的封印，既符合占卜的动作语义（启封、揭幕），
 * 也留了退路 —— 不想看整体的人可以就此打住，读完五段就走。
 *
 * 为什么做成这个形状
 * ----------------
 * 外圈是实线、内圈是虚线，两个圈反向旋转。这是塔罗牌背面与占星罗盘
 * 共有的语言，比一个普通按钮更贴题；但它仍然是一个 <button>，
 * 键盘可达、有 focus ring、有 aria-label。
 */

interface SealButtonProps {
    /** 封印上的文字标签 */
    label?: string;
    /** 标签下面的一行小字 */
    hint?: string;
    /** 点下去之后是否处于加载中（第二次请求期间） */
    loading?: boolean;
    onClick: () => void;
}

export const SealButton: React.FC<SealButtonProps> = ({
    label = 'Read the whole',
    hint,
    loading = false,
    onClick,
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-2.5 py-5"
        >
            <button
                type="button"
                onClick={onClick}
                disabled={loading}
                aria-label={label}
                className={cn(
                    'group relative flex h-14 w-14 items-center justify-center rounded-full',
                    'border border-accent/30 bg-white/60',
                    'transition-all duration-500 ease-[var(--ease-hover)]',
                    'hover:border-accent/60 hover:bg-white active:scale-95',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2',
                    loading && 'cursor-wait'
                )}
            >
                {/*
                 * 内圈虚线：单独一层，自己转。
                 *
                 * 用 CSS 动画而不是 motion —— 它是无限循环的装饰，
                 * 交给合成器跑比每帧回调 JS 便宜得多。
                 */}
                <span className="pointer-events-none absolute inset-[5px] rounded-full border border-dashed border-accent/25 animate-spin-ultra-slow" />

                {/* 中央的星芒。加载时换成一个转动的环。 */}
                {loading ? (
                    <motion.span
                        className="block h-4 w-4 rounded-full border border-accent/30 border-t-accent"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    />
                ) : (
                    <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.1"
                        className="text-accent transition-transform duration-700 ease-[var(--ease-hover)] group-hover:rotate-45"
                    >
                        <path d="M12 7l1.4 3.6L17 12l-3.6 1.4L12 17l-1.4-3.6L7 12l3.6-1.4z" />
                    </svg>
                )}
            </button>

            <span className="text-micro font-bold uppercase tracking-[0.26em] text-accent">
                {label}
            </span>
            {hint && (
                <span className="text-micro tracking-wide text-ink-faint">{hint}</span>
            )}
        </motion.div>
    );
};
