import React, { useEffect, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { TextReveal } from '@/components/ui/text-effect';
import { spreadStats, statsLine } from '@/lib/spread-stats';
import { CardInstance } from '../../types';

/**
 * 整体解读 · 全屏层
 *
 * 它在整个流程里的位置
 * ------------------
 * 用户读完逐张五段 → 按下封印 → 这一层铺满屏幕。
 * 之前是"面板里换一块内容"，现在是一次转场：仪式感来自
 * "读完了个别，现在看全体"这个动作本身，而不是来自特效。
 *
 * 为什么用 createPortal 之外的 fixed 层就够
 * --------------------------------------
 * 它必须是 fixed 而不是 absolute —— 牌阵还能滚、面板还能滚，
 * 只有挂到视口上才真的"盖住一切"。z-index 取 60，高于面板（30）
 * 和抽屉（50），低于 toast（sonner 默认在顶层，保持在它下面即可）。
 */

interface WholeReadingProps {
    open: boolean;
    onClose: () => void;
    /** AI 给的叙事层文本；为空表示还在等 */
    text: string;
    /** 五张牌，用来算结构摘要 */
    cards: CardInstance[];
    loading: boolean;
}

/**
 * 叙事文本分段
 *
 * 模型返回的是纯文本（prompt 明确禁止 Markdown），段与段之间是空行。
 * 按空行切即可；单段太长时再按句号补一刀，避免一整段挤成一块。
 * 这里不复用 App 的 splitReading —— 那个是逐句切给逐词动效用的，
 * 颗粒度不同：这里是"段落"，那里是"句子"。
 */
const toParagraphs = (text: string): string[] =>
    text
        .split(/\n{2,}/)
        .map((p) => p.replace(/\n/g, ' ').trim())
        .filter(Boolean);

export const WholeReading: React.FC<WholeReadingProps> = ({
    open,
    onClose,
    text,
    cards,
    loading,
}) => {
    const reduceMotion = useReducedMotion();
    const paragraphs = useMemo(() => toParagraphs(text), [text]);
    const stats = useMemo(() => spreadStats(cards), [cards]);
    const line = useMemo(() => statsLine(stats), [stats]);

    /*
     * ESC 关闭。
     *
     * 三条退出路径（×、ESC、点空白）都要有：全屏层如果没有键盘出口，
     * 对只用键盘的人是死路；不是所有人都想得到去点那个 ×。
     */
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    /*
     * 打开时锁滚动。
     *
     * 底层还有两个可滚区域（牌阵页与面板），不锁的话滚轮会穿透，
     * 用户以为在滚整体解读，其实滚的是后面的东西。
     */
    useEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, [open]);

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-[60]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0.15 : 0.45, ease: [0.16, 1, 0.3, 1] }}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Overall reading"
                >
                    {/*
                     * 覆盖层负责铺满，魔法阵只负责在层里长大并变淡。
                     *
                     * 分开的理由是几何上的：屏幕是 16:9，对角线约为短边的 1.8 倍，
                     * 圆形要盖住四个角得放大到 4 倍，那会变成一道巨大的圆环 ——
                     * 所以"铺满"这件事必须由一层白纱来做，魔法阵只当背景纹理。
                     */}
                    <div className="absolute inset-0 bg-canvas/94 backdrop-blur-[14px]" />

                    {/* 背景魔法阵：尺寸按短边取，竖屏也不会横向溢出 */}
                    <motion.div
                        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                        style={{
                            width: 'min(150vw, 150vh)',
                            height: 'min(150vw, 150vh)',
                        }}
                        initial={{ opacity: 0, scale: 0.55 }}
                        animate={{ opacity: 0.16, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.55 }}
                        transition={{
                            duration: reduceMotion ? 0.15 : 1.1,
                            ease: [0.16, 1, 0.3, 1],
                        }}
                    >
                        <svg viewBox="0 0 400 400" className="h-full w-full text-accent">
                            <circle cx="200" cy="200" r="195" fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.5" />
                            <circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.7" />
                            <circle cx="200" cy="200" r="96" fill="none" stroke="currentColor" strokeWidth="0.4" strokeDasharray="2 4" opacity="0.6" />
                            <polygon
                                points="200,60 235,150 330,150 253,205 282,300 200,243 118,300 147,205 70,150 165,150"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="0.6"
                                opacity="0.5"
                            />
                        </svg>
                    </motion.div>

                    {/* × ：第一条退出路径 */}
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close the overall reading"
                        className="absolute right-7 top-7 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-hairline/90 bg-white/70 text-ink-soft transition-colors transition-transform duration-300 hover:text-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                        <X size={15} strokeWidth={1.6} />
                    </button>

                    {/* 第三条退出路径：点空白处 */}
                    <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

                    {/*
                     * 正文。
                     *
                     * max-w-[660px] 是排版上的选择而非网格：一行超过约 75 个字符，
                     * 眼睛回行时就要重新找起点。180 词放在 1280px 里会散成一片，
                     * 收在 660px 反而显得笃定。
                     */}
                    <div className="pointer-events-none relative z-10 flex h-full flex-col items-center justify-center px-6">
                        <motion.div
                            className="pointer-events-auto flex w-full max-w-[660px] flex-col items-center text-center"
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                                duration: reduceMotion ? 0.15 : 0.7,
                                delay: reduceMotion ? 0 : 0.25,
                                ease: [0.16, 1, 0.3, 1],
                            }}
                        >
                            <div className="mb-5 text-micro font-bold uppercase tracking-[0.34em] text-accent">
                                The Reading · Together
                            </div>

                            {loading ? (
                                <div className="flex flex-col items-center gap-4 py-10">
                                    <motion.span
                                        className="block h-7 w-7 rounded-full border border-accent/30 border-t-accent"
                                        animate={{ rotate: 360 }}
                                        transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
                                    />
                                    <span className="text-tiny tracking-[0.14em] text-ink-faint">
                                        Reading the five together…
                                    </span>
                                </div>
                            ) : (
                                <div className="font-serif text-[15.5px] font-light leading-[2.15] text-ink-soft">
                                    {paragraphs.map((paragraph, i) => (
                                        <p key={i} className="mb-4 last:mb-0">
                                            <TextReveal stagger={0.02}>{paragraph}</TextReveal>
                                        </p>
                                    ))}
                                </div>
                            )}

                            {/* 结构摘要：本地算的锚 */}
                            {!loading && line.length > 0 && (
                                <motion.div
                                    className="flex flex-col items-center"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={{ duration: 0.6, delay: reduceMotion ? 0 : 0.9 }}
                                >
                                    <div className="mt-7 mb-4 h-px w-11 bg-hairline" />
                                    {/*
                                     * 摘要的对比度是调过两轮的，不是随手给的。
                                     *
                                     * 第一轮用 text-ink-faint（#cbd5e1）—— 在本就
                                     * 接近白底的全屏层上几乎看不见，截图里只剩一道虚影。
                                     * 第二轮提到 ink-soft/70，可读但仍偏淡：它是这一屏
                                     * 唯一的"锚"，偏淡就等于没放，所以再加到实色。
                                     */}
                                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-micro font-semibold uppercase tracking-[0.22em] text-ink-soft">
                                        {line.map((part, i) => (
                                            <React.Fragment key={part}>
                                                {i > 0 && <span className="text-hairline">·</span>}
                                                <span>{part}</span>
                                            </React.Fragment>
                                        ))}
                                    </div>
                                </motion.div>
                            )}
                        </motion.div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
