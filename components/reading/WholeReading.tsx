import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import { CardFront } from '../Card';
import { StarwheelBackdrop } from './StarwheelBackdrop';
import { TextReveal, TextShimmer } from '@/components/ui/text-effect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { spreadStats, statsLine } from '@/lib/spread-stats';
import { EASE_REVEAL } from '@/lib/motion';
import { READING_ERROR_HINT, type ReadingErrorCode } from '../../services/deepseekService';
import type { CardInstance, Spread } from '../../types';

interface WholeReadingProps {
    open: boolean;
    onClose: () => void;
    /** 整体叙事文本（支持流式渐进更新） */
    wholeText: string;
    /** 逐张解读分段文本（与 cards 一一对应，支持流式渐进更新） */
    perCardSegments: string[];
    /** 当前牌阵 */
    spread: Spread;
    /** 抽中的牌 */
    cards: CardInstance[];
    /** 用户提问 */
    question?: string;
    /** 仅在首段内容尚未返回时为 true（不再阻塞两段全流程） */
    loading: boolean;
    /** 生成阶段提示文案 */
    loadingLabel?: string;
    /** 第 1 阶段逐张解读是否正在流式传输 */
    isPerCardStreaming?: boolean;
    /** 第 2 阶段整体总结是否正在后台流式生成 */
    isWholeLoading?: boolean;
    /** 第 2 阶段整体总结失败错误码（失败时保留逐张解读并允许重试终章） */
    wholeError?: ReadingErrorCode | null;
    /** 单独重试第 2 阶段整体总结 */
    onRetryWhole?: () => void;
}

const toParagraphs = (text: string): string[] =>
    text
        .split(/\n{2,}/)
        .map((p) => p.replace(/\n/g, ' ').trim())
        .filter(Boolean);

const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 全屏渐进式神谕剧场（三段式固定视口结构：顶栏 + 独立滚动中心舞台 + 底部常驻操作栏）
 * 确保任意文本长度下底部按钮永不被裁剪，视觉与雾靛星轮体系完全一致。
 */
export const WholeReading: React.FC<WholeReadingProps> = ({
    open,
    onClose,
    wholeText,
    perCardSegments,
    spread,
    cards,
    question,
    loading,
    loadingLabel = 'Reading each card…',
    isPerCardStreaming = false,
    isWholeLoading = false,
    wholeError = null,
    onRetryWhole,
}) => {
    const reduceMotion = useReducedMotion();
    const [step, setStep] = useState(0);
    const wasOpenRef = useRef(false);
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const scrollAreaRef = useRef<HTMLDivElement | null>(null);
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);
    const previouslyFocusedRef = useRef<HTMLElement | null>(null);

    const paragraphs = useMemo(() => toParagraphs(wholeText), [wholeText]);
    const stats = useMemo(() => spreadStats(cards), [cards]);
    const line = useMemo(() => statsLine(stats), [stats]);

    const isWholeStage = step >= cards.length;
    const activeCard = !isWholeStage ? cards[step] : null;
    const rawActiveSegment = !isWholeStage ? perCardSegments[step] ?? '' : '';
    const activeSegment = !isWholeStage
        ? rawActiveSegment ||
          (!isPerCardStreaming && activeCard
              ? activeCard.isReversed
                  ? activeCard.reversed
                  : activeCard.upright
              : '')
        : '';
    const isCurrentSegmentStreaming =
        isPerCardStreaming &&
        !isWholeStage &&
        Boolean(rawActiveSegment) &&
        !(perCardSegments[step + 1] ?? '').trim();

    // 切步时平滑回到滚动区顶部
    useEffect(() => {
        if (!open) return;
        scrollAreaRef.current?.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    }, [step, open, reduceMotion]);

    // 仅在弹窗从关到开时复位到第 1 张牌，并管理焦点进入/归还
    useEffect(() => {
        if (open && !wasOpenRef.current) {
            previouslyFocusedRef.current =
                document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setStep(0);
            const frame = window.requestAnimationFrame(() => {
                closeBtnRef.current?.focus();
            });
            wasOpenRef.current = true;
            return () => window.cancelAnimationFrame(frame);
        }

        if (!open && wasOpenRef.current) {
            wasOpenRef.current = false;
            previouslyFocusedRef.current?.focus();
            previouslyFocusedRef.current = null;
        }
    }, [open]);

    // 键盘支持：Esc 关闭、Tab 焦点陷阱、左右方向键切换逐张与终章
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }

            if (e.key === 'Tab' && dialogRef.current) {
                const focusables = Array.from(
                    dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
                ).filter((el) => el.offsetParent !== null);

                if (focusables.length === 0) {
                    e.preventDefault();
                    return;
                }
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                const current = document.activeElement;

                if (e.shiftKey) {
                    if (current === first || !dialogRef.current.contains(current)) {
                        e.preventDefault();
                        last.focus();
                    }
                } else if (current === last || !dialogRef.current.contains(current)) {
                    e.preventDefault();
                    first.focus();
                }
                return;
            }

            if (loading) return;
            if (e.key === 'ArrowRight') {
                setStep((s) => Math.min(cards.length, s + 1));
            } else if (e.key === 'ArrowLeft') {
                setStep((s) => Math.max(0, s - 1));
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, loading, cards.length, onClose]);

    useEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, [open]);

    const wholeErrorHint = wholeError ? READING_ERROR_HINT[wholeError] : null;
    const totalSteps = cards.length + 1;

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    ref={dialogRef}
                    tabIndex={-1}
                    className="fixed inset-0 z-[60] flex flex-col overflow-hidden outline-none"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0.15 : 0.42, ease: EASE_REVEAL }}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Full tarot prophecy"
                >
                    {/* 柔和雾靛纸感底幕 */}
                    <div
                        className="absolute inset-0 backdrop-blur-[16px]"
                        style={{
                            background:
                                'radial-gradient(circle at 78% 65%, rgba(245,246,251,0.95) 0%, rgba(236,239,248,0.96) 58%, rgba(227,232,244,0.97) 100%)',
                        }}
                    />

                    {/* 冷白 · 雾靛星轮背景（严格锁定原壁纸 78.1%, 65.3% 坐标） */}
                    <motion.div
                        className="pointer-events-none absolute inset-0 overflow-hidden"
                        initial={{ opacity: 0 }}
                        animate={{
                            opacity: loading || isWholeLoading ? 0.56 : isWholeStage ? 0.38 : 0.32,
                        }}
                        exit={{ opacity: 0 }}
                        transition={{
                            duration: reduceMotion ? 0.15 : 0.85,
                            ease: EASE_REVEAL,
                        }}
                    >
                        <StarwheelBackdrop />
                    </motion.div>

                    {/* 中心羽化纸幕：保障正文清晰可读 */}
                    <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                'radial-gradient(ellipse 70% 74% at 50% 48%, rgba(245,246,251,0.82) 0%, rgba(245,246,251,0.44) 56%, rgba(245,246,251,0) 100%)',
                        }}
                    />

                    {/* ================= 顶部固定栏：眉标 + 进度点 + 关闭 ================= */}
                    <header className="relative z-20 shrink-0 px-4 md:px-8 pt-4 pb-3 border-b border-[#d5dced]/55 bg-[#f3f4f8]/62 backdrop-blur-md">
                        <div className="max-w-[920px] mx-auto grid grid-cols-[44px_1fr_44px] items-center gap-3">
                            <div />

                            <div className="text-center min-w-0">
                                <div className="text-[10.5px] font-semibold uppercase tracking-[0.3em] text-[#4b5d9e] truncate">
                                    {loading
                                        ? `${spread.name} · Divining`
                                        : isWholeStage
                                          ? `${spread.name} · Synthesis`
                                          : `${spread.name} · Card ${step + 1} of ${cards.length}`}
                                </div>
                                {question?.trim() && (
                                    <p className="mt-1 font-serif text-xs md:text-sm text-slate-600 italic truncate">
                                        “{question.trim()}”
                                    </p>
                                )}

                                {/* 可点击进度点（每张牌 + 终章汇聚） */}
                                {!loading && totalSteps > 1 && (
                                    <div className="mt-2.5 flex items-center justify-center gap-1.5" role="tablist" aria-label="Prophecy steps">
                                        {Array.from({ length: totalSteps }).map((_, idx) => {
                                            const active = step === idx;
                                            const isSyn = idx === cards.length;
                                            return (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    role="tab"
                                                    aria-selected={active}
                                                    aria-label={
                                                        isSyn
                                                            ? 'Final synthesis'
                                                            : `Card ${idx + 1}: ${cards[idx]?.name ?? ''}`
                                                    }
                                                    onClick={() => setStep(idx)}
                                                    className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b7ec2]/60 ${
                                                        active
                                                            ? 'w-7 bg-[#4b5d9e]'
                                                            : isSyn
                                                              ? 'w-3 bg-[#9eabcf]/80 hover:bg-[#6b7ec2]'
                                                              : 'w-2 bg-[#c3cef0] hover:bg-[#8fa0d4]'
                                                    }`}
                                                />
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end">
                                <button
                                    ref={closeBtnRef}
                                    type="button"
                                    onClick={onClose}
                                    aria-label="Close the prophecy"
                                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d5dced] bg-[#fdfcff]/88 text-slate-600 backdrop-blur-md shadow-xs transition-all duration-300 hover:bg-white hover:border-[#8fa0d4] hover:text-[#4b5d9e] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b7ec2]/60"
                                >
                                    <X size={16} strokeWidth={1.7} />
                                </button>
                            </div>
                        </div>
                    </header>

                    {/* ================= 中部独立滚动舞台 ================= */}
                    <div
                        ref={scrollAreaRef}
                        className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar"
                    >
                        <div className="min-h-full flex flex-col items-center justify-center px-4 py-6 md:px-10 md:py-8">
                            {loading ? (
                                /* 首字等待态 */
                                <motion.div
                                    key="loading"
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.45, ease: EASE_REVEAL }}
                                    className="rounded-3xl border border-[#d5dced]/90 bg-[#fdfcff]/82 backdrop-blur-xl px-8 py-9 text-center space-y-3 shadow-[0_24px_64px_-32px_rgba(55,67,117,0.22)] max-w-md"
                                >
                                    <div className="mx-auto h-2 w-2 rounded-full bg-[#4b5d9e] animate-pulse" />
                                    <TextShimmer className="font-serif text-base md:text-lg tracking-[0.22em] text-[#3d4e8a]">
                                        {loadingLabel}
                                    </TextShimmer>
                                    {question?.trim() && (
                                        <p className="font-serif text-xs md:text-sm text-slate-500 italic">
                                            “{question.trim()}”
                                        </p>
                                    )}
                                </motion.div>
                            ) : (
                                <div className="w-full max-w-[820px] flex flex-col items-center">
                                    <AnimatePresence mode="wait">
                                        {!isWholeStage && activeCard ? (
                                            /* -------- 单张牌剧场卡片 -------- */
                                            <motion.div
                                                key={`card-step-${activeCard.uuid}`}
                                                initial={{ opacity: 0, y: 12 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: -12 }}
                                                transition={{ duration: reduceMotion ? 0.15 : 0.38, ease: EASE_REVEAL }}
                                                className="w-full rounded-3xl border border-[#d5dced]/90 bg-[#fdfcff]/84 backdrop-blur-xl px-6 py-7 md:px-10 md:py-9 shadow-[0_24px_68px_-32px_rgba(55,67,117,0.24)] flex flex-col md:flex-row items-center md:items-start gap-7 md:gap-10"
                                            >
                                                {/* 卡牌本体（按 120×188 基准画布等比缩放，保证边框与文字比例完全一致） */}
                                                <motion.div
                                                    initial={{ opacity: 0, y: 20, scale: 0.9, rotate: -2.5 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                                                    transition={{
                                                        duration: reduceMotion ? 0.15 : 0.65,
                                                        ease: EASE_REVEAL,
                                                    }}
                                                    className="relative shrink-0"
                                                >
                                                    <div className="absolute -inset-4 rounded-3xl bg-[#b9c6e8]/35 blur-2xl pointer-events-none" />
                                                    <div
                                                        className="relative [--cs:1.12] md:[--cs:1.32] rounded-[10px] shadow-[0_18px_44px_-18px_rgba(40,42,66,0.34)] ring-1 ring-white/95 overflow-hidden"
                                                        style={{
                                                            width: 'calc(120px * var(--cs))',
                                                            height: 'calc(188px * var(--cs))',
                                                        }}
                                                    >
                                                        <div
                                                            className="origin-top-left"
                                                            style={{
                                                                width: 120,
                                                                height: 188,
                                                                transform: 'scale(var(--cs))',
                                                            }}
                                                        >
                                                            <CardFront card={activeCard} isReversed={activeCard.isReversed} />
                                                        </div>
                                                    </div>
                                                </motion.div>

                                                {/* 对应解读正文 */}
                                                <motion.div
                                                    initial={{ opacity: 0, y: 10 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{
                                                        duration: reduceMotion ? 0.15 : 0.5,
                                                        delay: reduceMotion ? 0 : 0.14,
                                                        ease: EASE_REVEAL,
                                                    }}
                                                    className="flex-1 min-w-0 text-center md:text-left"
                                                >
                                                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-3">
                                                        <Badge variant="outline" className="text-[10px]">
                                                            {spread.positions[step]?.name ?? `Card ${step + 1}`}
                                                        </Badge>
                                                        <Badge variant={activeCard.isReversed ? 'reversed' : 'upright'} className="text-[10px]">
                                                            {activeCard.isReversed ? 'Reversed' : 'Upright'}
                                                        </Badge>
                                                        <Badge variant="secondary" className="text-[10px]">
                                                            {activeCard.element}
                                                        </Badge>
                                                    </div>

                                                    <h2 className="font-serif text-2xl md:text-[28px] text-slate-900 font-normal tracking-wide mb-3.5">
                                                        {activeCard.name}
                                                    </h2>

                                                    <div className="font-serif text-[15.5px] md:text-[17px] leading-[1.92] text-slate-700 font-light min-h-[4.5rem]">
                                                        {isPerCardStreaming ? (
                                                            rawActiveSegment ? (
                                                                <p>
                                                                    {rawActiveSegment}
                                                                    {isCurrentSegmentStreaming && (
                                                                        <span
                                                                            aria-hidden="true"
                                                                            className="inline-block w-1.5 h-4 ml-1 align-middle rounded-full bg-[#4b5d9e]/80 animate-pulse"
                                                                        />
                                                                    )}
                                                                </p>
                                                            ) : (
                                                                <TextShimmer className="text-sm tracking-[0.2em] text-slate-500">
                                                                    Reading this card…
                                                                </TextShimmer>
                                                            )
                                                        ) : (
                                                            <p>
                                                                <TextReveal stagger={0.015}>{activeSegment}</TextReveal>
                                                            </p>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            </motion.div>
                                        ) : (
                                            /* -------- 终章：众牌汇聚星弧 + 最终总结 -------- */
                                            <motion.div
                                                key="whole-synthesis"
                                                initial={{ opacity: 0, y: 10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: -10 }}
                                                transition={{ duration: reduceMotion ? 0.15 : 0.42, ease: EASE_REVEAL }}
                                                className="w-full flex flex-col items-center"
                                            >
                                                {/* 众牌汇聚星弧：点击任意牌快速回看 */}
                                                <div className="flex items-end justify-center mb-6 pt-1">
                                                    {cards.map((card, i) => {
                                                        const mid = (cards.length - 1) / 2;
                                                        const norm = mid === 0 ? 0 : (i - mid) / mid;
                                                        const rot = norm * (cards.length > 5 ? 9 : 7.5);
                                                        const arcY = norm * norm * (cards.length > 5 ? 11 : 9);
                                                        const compact = cards.length > 5;
                                                        return (
                                                            <motion.button
                                                                key={card.uuid}
                                                                type="button"
                                                                onClick={() => setStep(i)}
                                                                aria-label={`Review ${spread.positions[i]?.name ?? `Card ${i + 1}`}: ${card.name}`}
                                                                title={`${spread.positions[i]?.name}: ${card.name}`}
                                                                initial={{
                                                                    opacity: 0,
                                                                    y: -22,
                                                                    x: -norm * 36,
                                                                    scale: 0.76,
                                                                }}
                                                                animate={{
                                                                    opacity: 1,
                                                                    y: arcY,
                                                                    x: 0,
                                                                    rotate: rot,
                                                                    scale: 1,
                                                                }}
                                                                transition={{
                                                                    type: 'spring',
                                                                    stiffness: 250,
                                                                    damping: 26,
                                                                    delay: reduceMotion ? 0 : i * 0.05,
                                                                }}
                                                                className={`relative shrink-0 rounded-[6px] overflow-hidden shadow-[0_10px_24px_-12px_rgba(40,42,66,0.34)] ring-1 ring-white transition-transform duration-300 hover:-translate-y-2.5 hover:z-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b7ec2] ${
                                                                    compact
                                                                        ? '[--cs:0.38] md:[--cs:0.52] -ml-2.5 md:-ml-2 first:ml-0'
                                                                        : '[--cs:0.50] md:[--cs:0.64] -ml-2 first:ml-0'
                                                                }`}
                                                                style={{
                                                                    width: 'calc(120px * var(--cs))',
                                                                    height: 'calc(188px * var(--cs))',
                                                                }}
                                                            >
                                                                <div
                                                                    className="origin-top-left pointer-events-none"
                                                                    style={{
                                                                        width: 120,
                                                                        height: 188,
                                                                        transform: 'scale(var(--cs))',
                                                                    }}
                                                                >
                                                                    <CardFront card={card} isReversed={card.isReversed} />
                                                                </div>
                                                            </motion.button>
                                                        );
                                                    })}
                                                </div>

                                                {/* 最终叙事卡片 */}
                                                <motion.div
                                                    initial={{ opacity: 0, y: 14 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{
                                                        duration: reduceMotion ? 0.15 : 0.62,
                                                        delay: reduceMotion ? 0 : 0.2,
                                                        ease: EASE_REVEAL,
                                                    }}
                                                    className="w-full max-w-[720px] rounded-3xl border border-[#d5dced]/90 bg-[#fdfcff]/86 backdrop-blur-xl px-6 py-7 md:px-10 md:py-9 shadow-[0_24px_68px_-32px_rgba(55,67,117,0.22)]"
                                                >
                                                    {wholeError ? (
                                                        <div className="flex flex-col items-center text-center py-4 space-y-4">
                                                            <p className="font-serif text-base text-slate-700 leading-relaxed max-w-md">
                                                                {wholeErrorHint?.message ?? 'The final synthesis could not be completed this time.'}
                                                            </p>
                                                            <p className="text-xs text-slate-500">
                                                                Your card-by-card readings are preserved — tap any card above to revisit, or retry the synthesis.
                                                            </p>
                                                            {onRetryWhole && (
                                                                <Button
                                                                    size="default"
                                                                    onClick={onRetryWhole}
                                                                    className="px-6 tracking-[0.18em] uppercase"
                                                                >
                                                                    <RefreshCw size={13} />
                                                                    <span>Retry Synthesis</span>
                                                                </Button>
                                                            )}
                                                        </div>
                                                    ) : isWholeLoading || isPerCardStreaming ? (
                                                        paragraphs.length > 0 ? (
                                                            <div className="space-y-4">
                                                                <div className="font-serif text-[16px] md:text-[17.5px] leading-[2] text-slate-700 space-y-4">
                                                                    {paragraphs.map((paragraph, i) => (
                                                                        <p key={i}>
                                                                            {paragraph}
                                                                            {i === paragraphs.length - 1 && (
                                                                                <span
                                                                                    aria-hidden="true"
                                                                                    className="inline-block w-1.5 h-4 ml-1 align-middle rounded-full bg-[#4b5d9e]/80 animate-pulse"
                                                                                />
                                                                            )}
                                                                        </p>
                                                                    ))}
                                                                </div>
                                                                <div className="text-center pt-1">
                                                                    <TextShimmer className="text-xs tracking-[0.22em] text-[#556199] uppercase">
                                                                        Weaving synthesis…
                                                                    </TextShimmer>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="py-8 text-center space-y-2">
                                                                <TextShimmer className="font-serif text-base tracking-[0.2em] text-[#4b5d9e]">
                                                                    {isPerCardStreaming
                                                                        ? 'Finishing card notes before weaving…'
                                                                        : 'Weaving the spread together…'}
                                                                </TextShimmer>
                                                            </div>
                                                        )
                                                    ) : paragraphs.length > 0 ? (
                                                        <div className="font-serif text-[16px] md:text-[17.5px] leading-[2] text-slate-700 space-y-4">
                                                            {paragraphs.map((paragraph, i) => (
                                                                <p key={i}>
                                                                    <TextReveal stagger={0.013}>{paragraph}</TextReveal>
                                                                </p>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <div className="flex flex-col items-center text-center py-6 space-y-3">
                                                            <p className="text-sm text-slate-600">
                                                                The final synthesis has not been woven yet.
                                                            </p>
                                                            {onRetryWhole && (
                                                                <Button
                                                                    size="sm"
                                                                    onClick={onRetryWhole}
                                                                    className="px-5 tracking-[0.16em] uppercase"
                                                                >
                                                                    <Sparkles size={13} />
                                                                    <span>Weave Synthesis</span>
                                                                </Button>
                                                            )}
                                                        </div>
                                                    )}

                                                    {line.length > 0 && (
                                                        <div className="mt-6 pt-5 border-t border-[#e1e6f3] flex flex-wrap items-center justify-center gap-2">
                                                            {line.map((part) => (
                                                                <Badge
                                                                    key={part}
                                                                    variant="secondary"
                                                                    className="text-[10.5px] px-3 py-1 font-medium"
                                                                >
                                                                    {part}
                                                                </Badge>
                                                            ))}
                                                        </div>
                                                    )}
                                                </motion.div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ================= 底部固定操作栏（任意长文绝不裁剪） ================= */}
                    {!loading && (
                        <footer className="relative z-20 shrink-0 border-t border-[#d5dced]/65 bg-[#f3f4f8]/78 backdrop-blur-md px-4 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
                            <div className="max-w-[820px] mx-auto flex flex-wrap items-center justify-center gap-2.5 md:gap-3">
                                {!isWholeStage ? (
                                    <>
                                        {step > 0 && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setStep((s) => Math.max(0, s - 1))}
                                                className="px-4"
                                            >
                                                <ArrowLeft size={13} />
                                                <span>Previous</span>
                                            </Button>
                                        )}

                                        <Button
                                            size="default"
                                            onClick={() => setStep((s) => s + 1)}
                                            className="px-7 tracking-[0.2em] uppercase"
                                        >
                                            {step < cards.length - 1 ? (
                                                <>
                                                    <span>Next Card</span>
                                                    <ArrowRight size={13} />
                                                </>
                                            ) : (
                                                <>
                                                    <Sparkles size={13} />
                                                    <span>Converge the Spread</span>
                                                </>
                                            )}
                                        </Button>

                                        {step < cards.length - 1 && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setStep(cards.length)}
                                                className="text-slate-600 hover:text-[#4b5d9e]"
                                            >
                                                Skip to Summary
                                            </Button>
                                        )}
                                    </>
                                ) : (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setStep(0)}
                                        className="px-5"
                                    >
                                        <RotateCcw size={12} />
                                        <span>Replay Card by Card</span>
                                    </Button>
                                )}
                            </div>
                        </footer>
                    )}
                </motion.div>
            )}
        </AnimatePresence>
    );
};
