import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import { CardFront } from '../Card';
import { TextReveal, TextShimmer } from '@/components/ui/text-effect';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { spreadStats, statsLine } from '@/lib/spread-stats';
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
 * 宏大古典天文星盘大魔法阵（全屏背景）
 */
const GrandMagicCircle: React.FC = React.memo(() => (
    <div className="relative h-full w-full text-indigo-500">
        {/* 外环：60 刻度黄道环 + 12 宫径向星轨 */}
        <svg
            viewBox="0 0 600 600"
            className="absolute inset-0 h-full w-full animate-spin-ultra-slow"
            fill="none"
        >
            <circle cx="300" cy="300" r="292" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
            <circle cx="300" cy="300" r="282" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
            <circle cx="300" cy="300" r="244" stroke="currentColor" strokeWidth="0.75" opacity="0.6" />
            <circle cx="300" cy="300" r="236" stroke="currentColor" strokeWidth="0.45" strokeDasharray="3 5" opacity="0.55" />

            {Array.from({ length: 60 }).map((_, i) => (
                <line
                    key={`tick-${i}`}
                    x1="300"
                    y1="8"
                    x2="300"
                    y2={i % 5 === 0 ? '24' : '15'}
                    stroke="currentColor"
                    strokeWidth={i % 5 === 0 ? '1' : '0.5'}
                    opacity={i % 5 === 0 ? '0.75' : '0.35'}
                    transform={`rotate(${i * 6} 300 300)`}
                />
            ))}

            {Array.from({ length: 12 }).map((_, i) => (
                <g key={`house-${i}`} transform={`rotate(${i * 30} 300 300)`}>
                    <line x1="300" y1="56" x2="300" y2="112" stroke="currentColor" strokeWidth="0.55" opacity="0.45" />
                    <circle cx="300" cy="40" r={i % 3 === 0 ? '4.5' : '2.4'} stroke="currentColor" strokeWidth="0.75" opacity="0.7" />
                    {i % 3 === 0 && <circle cx="300" cy="40" r="1.4" fill="currentColor" opacity="0.7" />}
                </g>
            ))}
        </svg>

        {/* 中环：四方位月相 + 交错几何星阵（反向慢转） */}
        <svg
            viewBox="0 0 600 600"
            className="absolute inset-0 h-full w-full animate-spin-reverse-slower"
            fill="none"
        >
            <circle cx="300" cy="300" r="196" stroke="currentColor" strokeWidth="0.8" opacity="0.55" />
            <circle cx="300" cy="300" r="184" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 6" opacity="0.6" />
            <circle cx="300" cy="300" r="138" stroke="currentColor" strokeWidth="0.6" opacity="0.45" />

            <rect x="162" y="162" width="276" height="276" stroke="currentColor" strokeWidth="0.65" opacity="0.48" />
            <rect
                x="162"
                y="162"
                width="276"
                height="276"
                stroke="currentColor"
                strokeWidth="0.65"
                opacity="0.48"
                transform="rotate(45 300 300)"
            />

            <polygon points="300,104 470,398 130,398" stroke="currentColor" strokeWidth="0.55" opacity="0.35" />
            <polygon points="300,496 470,202 130,202" stroke="currentColor" strokeWidth="0.55" opacity="0.35" />

            {[0, 90, 180, 270].map((deg, idx) => (
                <g key={`moon-${deg}`} transform={`rotate(${deg} 300 300) translate(300, 104)`}>
                    <circle cx="0" cy="0" r="16" stroke="currentColor" strokeWidth="0.7" opacity="0.65" />
                    <circle cx="0" cy="0" r="11" stroke="currentColor" strokeWidth="0.45" strokeDasharray="2 2" opacity="0.5" />
                    {idx === 0 && <circle cx="0" cy="0" r="5" fill="currentColor" opacity="0.55" />}
                    {idx === 1 && <path d="M-2 -5 A5 5 0 1 0 -2 5 A3.5 3.5 0 1 1 -2 -5 Z" fill="currentColor" opacity="0.65" />}
                    {idx === 2 && <circle cx="0" cy="0" r="5" stroke="currentColor" strokeWidth="0.9" opacity="0.65" />}
                    {idx === 3 && <path d="M2 -5 A5 5 0 1 1 2 5 A3.5 3.5 0 1 0 2 -5 Z" fill="currentColor" opacity="0.65" />}
                </g>
            ))}
        </svg>

        {/* 内环：呼吸星印核心 */}
        <svg
            viewBox="0 0 600 600"
            className="absolute inset-0 h-full w-full animate-breathing"
            fill="none"
        >
            <circle cx="300" cy="300" r="88" stroke="currentColor" strokeWidth="0.7" opacity="0.55" />
            <path
                d="M300 212 L316 284 L388 300 L316 316 L300 388 L284 316 L212 300 L284 284 Z"
                stroke="currentColor"
                strokeWidth="0.85"
                opacity="0.65"
            />
            <path
                d="M300 236 L310 290 L364 300 L310 310 L300 364 L290 310 L236 300 L290 290 Z"
                stroke="currentColor"
                strokeWidth="0.65"
                transform="rotate(45 300 300)"
                opacity="0.45"
            />
            <circle cx="300" cy="300" r="5" fill="currentColor" opacity="0.55" />
        </svg>
    </div>
));
GrandMagicCircle.displayName = 'GrandMagicCircle';

/**
 * 全屏渐进式神谕剧场（支持 SSE 流式渐进解锁、终章失败独立重试与无障碍焦点管理）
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

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    ref={dialogRef}
                    tabIndex={-1}
                    className="fixed inset-0 z-[60] outline-none"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduceMotion ? 0.15 : 0.45, ease: [0.16, 1, 0.3, 1] }}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Full tarot prophecy"
                >
                    {/* 柔和雾感底幕 */}
                    <div className="absolute inset-0 bg-canvas/94 backdrop-blur-[16px]" />

                    {/* 宏大天文星盘大魔法阵 */}
                    <motion.div
                        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                        style={{
                            width: 'min(142vw, 142vh)',
                            height: 'min(142vw, 142vh)',
                        }}
                        initial={{ opacity: 0, scale: 0.72 }}
                        animate={{
                            opacity: loading || isWholeLoading ? 0.36 : isWholeStage ? 0.26 : 0.19,
                            scale: isWholeStage ? 1.04 : 1,
                        }}
                        exit={{ opacity: 0, scale: 0.72 }}
                        transition={{
                            duration: reduceMotion ? 0.15 : 1.0,
                            ease: [0.16, 1, 0.3, 1],
                        }}
                    >
                        <GrandMagicCircle />
                    </motion.div>

                    {/* 右上角关闭按钮 */}
                    <button
                        ref={closeBtnRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Close the prophecy"
                        className="absolute right-6 top-6 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/90 bg-white/85 text-slate-600 backdrop-blur-md shadow-xs transition-all duration-300 hover:bg-white hover:text-indigo-600 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70"
                    >
                        <X size={16} strokeWidth={1.7} />
                    </button>

                    {/* 主舞台 */}
                    <div className="relative z-10 h-full w-full overflow-y-auto custom-scrollbar">
                        <div className="min-h-full flex flex-col items-center justify-center px-5 py-14 md:px-10">
                            {loading ? (
                                /* ================= 首字等待态：仅在首段首 token 到达前显示 ================= */
                                <motion.div
                                    key="loading"
                                    initial={{ opacity: 0, y: 8 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -8 }}
                                    transition={{ duration: 0.5 }}
                                    className="text-center space-y-3"
                                >
                                    <TextShimmer className="font-serif text-base md:text-lg tracking-[0.22em] text-slate-600">
                                        {loadingLabel}
                                    </TextShimmer>
                                    {question?.trim() && (
                                        <p className="font-serif text-xs md:text-sm text-slate-500 italic max-w-md mx-auto">
                                            “{question.trim()}”
                                        </p>
                                    )}
                                </motion.div>
                            ) : (
                                /* ================= 渐进式演绎（逐张流式浮现 → 终章汇聚） ================= */
                                <div className="w-full max-w-[780px] flex flex-col items-center">
                                    {/* 顶部轻量眉标 */}
                                    <div className="text-center mb-6 md:mb-8">
                                        <div className="text-[11px] font-semibold uppercase tracking-[0.32em] text-indigo-600">
                                            {isWholeStage
                                                ? `${spread.name} · Synthesis`
                                                : `${spread.name} · ${step + 1} / ${cards.length}`}
                                        </div>
                                        {question?.trim() && (
                                            <p className="mt-1.5 font-serif text-sm md:text-base text-slate-600 italic max-w-lg mx-auto">
                                                “{question.trim()}”
                                            </p>
                                        )}
                                    </div>

                                    <AnimatePresence mode="wait">
                                        {!isWholeStage && activeCard ? (
                                            /* -------- 单张牌渐进浮现舞台 -------- */
                                            <motion.div
                                                key={`card-step-${activeCard.uuid}`}
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                exit={{ opacity: 0, y: -12 }}
                                                transition={{ duration: reduceMotion ? 0.15 : 0.45 }}
                                                className="w-full flex flex-col md:flex-row items-center justify-center gap-7 md:gap-11"
                                            >
                                                {/* 卡牌自雾中浮现 */}
                                                <motion.div
                                                    initial={{ opacity: 0, y: 26, scale: 0.88, rotate: -3 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                                                    transition={{
                                                        duration: reduceMotion ? 0.15 : 0.78,
                                                        ease: [0.16, 1, 0.3, 1],
                                                    }}
                                                    className="relative shrink-0"
                                                >
                                                    <div className="absolute -inset-4 rounded-3xl bg-indigo-200/35 blur-2xl pointer-events-none" />
                                                    <div className="relative w-[138px] h-[216px] md:w-[156px] md:h-[244px] rounded-[10px] shadow-[0_18px_46px_-18px_rgba(40,42,66,0.34)] ring-1 ring-white/90 overflow-hidden">
                                                        <CardFront card={activeCard} isReversed={activeCard.isReversed} />
                                                    </div>
                                                </motion.div>

                                                {/* 对应解读（流式实时输出 / 完成后逐词揭示） */}
                                                <motion.div
                                                    initial={{ opacity: 0, y: 14 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{
                                                        duration: reduceMotion ? 0.15 : 0.65,
                                                        delay: reduceMotion ? 0 : 0.22,
                                                        ease: [0.16, 1, 0.3, 1],
                                                    }}
                                                    className="flex-1 max-w-md text-center md:text-left"
                                                >
                                                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-3">
                                                        <Badge variant="outline" className="text-[10px] border-indigo-200/80 text-indigo-600 bg-white/85">
                                                            {spread.positions[step]?.name ?? `Card ${step + 1}`}
                                                        </Badge>
                                                        <Badge variant={activeCard.isReversed ? 'reversed' : 'upright'} className="text-[10px]">
                                                            {activeCard.isReversed ? 'Reversed' : 'Upright'}
                                                        </Badge>
                                                    </div>

                                                    <h2 className="font-serif text-2xl md:text-3xl text-slate-900 font-normal tracking-wide mb-4">
                                                        {activeCard.name}
                                                    </h2>

                                                    <div className="font-serif text-[16px] md:text-[17.5px] leading-[1.95] text-slate-700 font-light min-h-[4.5rem]">
                                                        {isPerCardStreaming ? (
                                                            rawActiveSegment ? (
                                                                <p>
                                                                    {rawActiveSegment}
                                                                    {isCurrentSegmentStreaming && (
                                                                        <span
                                                                            aria-hidden="true"
                                                                            className="inline-block w-1.5 h-4 ml-1 align-middle rounded-full bg-indigo-400/80 animate-pulse"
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
                                                                <TextReveal stagger={0.018}>{activeSegment}</TextReveal>
                                                            </p>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            </motion.div>
                                        ) : (
                                            /* -------- 终章：众牌汇聚成星弧，凝聚成最终文章 -------- */
                                            <motion.div
                                                key="whole-synthesis"
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                exit={{ opacity: 0 }}
                                                transition={{ duration: reduceMotion ? 0.15 : 0.5 }}
                                                className="w-full flex flex-col items-center"
                                            >
                                                {/* 众牌汇聚星弧：可点击任意一张回看单牌 */}
                                                <div className="flex items-end justify-center mb-7 md:mb-9 pt-2">
                                                    {cards.map((card, i) => {
                                                        const mid = (cards.length - 1) / 2;
                                                        const norm = mid === 0 ? 0 : (i - mid) / mid;
                                                        const rot = norm * (cards.length > 5 ? 10 : 8);
                                                        const arcY = norm * norm * (cards.length > 5 ? 12 : 10);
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
                                                                    y: -26,
                                                                    x: -norm * 40,
                                                                    scale: 0.72,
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
                                                                    stiffness: 240,
                                                                    damping: 26,
                                                                    delay: reduceMotion ? 0 : i * 0.055,
                                                                }}
                                                                className={`relative rounded-[6px] overflow-hidden shadow-[0_10px_24px_-12px_rgba(40,42,66,0.34)] ring-1 ring-white transition-transform duration-300 hover:-translate-y-2 hover:z-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                                                                    compact
                                                                        ? 'w-[46px] h-[72px] md:w-[56px] md:h-[88px] -ml-2.5 first:ml-0'
                                                                        : 'w-[62px] h-[97px] md:w-[74px] md:h-[116px] -ml-2 first:ml-0'
                                                                }`}
                                                            >
                                                                <CardFront card={card} isReversed={card.isReversed} />
                                                            </motion.button>
                                                        );
                                                    })}
                                                </div>

                                                {/* 汇聚而成的最终总结文章 */}
                                                <motion.div
                                                    initial={{ opacity: 0, y: 18 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{
                                                        duration: reduceMotion ? 0.15 : 0.75,
                                                        delay: reduceMotion ? 0 : 0.28,
                                                        ease: [0.16, 1, 0.3, 1],
                                                    }}
                                                    className="w-full max-w-[680px] rounded-3xl border border-white/90 bg-white/82 backdrop-blur-xl px-7 py-8 md:px-11 md:py-10 shadow-[0_24px_70px_-34px_rgba(30,41,59,0.22)]"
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
                                                            <div className="space-y-5">
                                                                <div className="font-serif text-[16.5px] md:text-[18px] leading-[2.05] text-slate-700 space-y-5">
                                                                    {paragraphs.map((paragraph, i) => (
                                                                        <p key={i}>
                                                                            {paragraph}
                                                                            {i === paragraphs.length - 1 && (
                                                                                <span
                                                                                    aria-hidden="true"
                                                                                    className="inline-block w-1.5 h-4 ml-1 align-middle rounded-full bg-indigo-400/80 animate-pulse"
                                                                                />
                                                                            )}
                                                                        </p>
                                                                    ))}
                                                                </div>
                                                                <div className="text-center pt-1">
                                                                    <TextShimmer className="text-xs tracking-[0.22em] text-slate-500 uppercase">
                                                                        Weaving synthesis…
                                                                    </TextShimmer>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="py-8 text-center space-y-2">
                                                                <TextShimmer className="font-serif text-base tracking-[0.2em] text-slate-600">
                                                                    {isPerCardStreaming
                                                                        ? 'Finishing card notes before weaving…'
                                                                        : 'Weaving the spread together…'}
                                                                </TextShimmer>
                                                            </div>
                                                        )
                                                    ) : paragraphs.length > 0 ? (
                                                        <div className="font-serif text-[16.5px] md:text-[18px] leading-[2.05] text-slate-700 space-y-5">
                                                            {paragraphs.map((paragraph, i) => (
                                                                <p key={i}>
                                                                    <TextReveal stagger={0.015}>{paragraph}</TextReveal>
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
                                                        <div className="mt-7 pt-5 border-t border-slate-200/60 flex flex-wrap items-center justify-center gap-2">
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

                                    {/* 底部递进控制栏 */}
                                    <div className="mt-9 md:mt-11 flex flex-wrap items-center justify-center gap-3">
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
                                                        className="text-slate-600 hover:text-indigo-600"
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
                                </div>
                            )}
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
