import React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

interface SealButtonProps {
    /** 封印下方主标签 */
    label?: string;
    /** 封印下方副提示 */
    hint?: string;
    /** 是否处于生成加载中 */
    loading?: boolean;
    /** 紧凑模式（用于右侧面板底部） */
    compact?: boolean;
    onClick: () => void;
}

/**
 * 精致三层星盘小魔法阵封印
 *
 * 外环 24 刻度星盘（顺转）+ 中环双虚线交错菱形（逆转）+ 核心八芒星印与冷靛微光。
 */
export const SealButton: React.FC<SealButtonProps> = ({
    label = 'Reveal Prophecy',
    hint,
    loading = false,
    compact = false,
    onClick,
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={cn('flex flex-col items-center', compact ? 'gap-2 py-2' : 'gap-2.5 py-4')}
        >
            <button
                type="button"
                onClick={onClick}
                disabled={loading}
                aria-label={label}
                className={cn(
                    'group relative flex items-center justify-center rounded-full',
                    compact ? 'h-[68px] w-[68px]' : 'h-[78px] w-[78px]',
                    'bg-white/80 backdrop-blur-md border border-indigo-200/70',
                    'shadow-[0_10px_28px_-12px_rgba(99,102,241,0.38)]',
                    'transition-all duration-500 ease-[var(--ease-hover)]',
                    'hover:border-indigo-400/80 hover:bg-white hover:shadow-[0_12px_34px_-10px_rgba(99,102,241,0.55)] hover:scale-[1.04] active:scale-95',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 focus-visible:ring-offset-2',
                    loading && 'cursor-wait'
                )}
            >
                {/* 外层 24 刻度星盘 + 四方位星点（顺时针慢转） */}
                <svg
                    viewBox="0 0 100 100"
                    className={cn(
                        'pointer-events-none absolute inset-[2px] h-[calc(100%-4px)] w-[calc(100%-4px)] text-indigo-400/70',
                        loading ? 'animate-spin-slow' : 'animate-spin-ultra-slow'
                    )}
                >
                    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="0.7" opacity="0.65" />
                    {Array.from({ length: 24 }).map((_, i) => (
                        <line
                            key={i}
                            x1="50"
                            y1="4"
                            x2="50"
                            y2={i % 6 === 0 ? '10' : '7.5'}
                            stroke="currentColor"
                            strokeWidth={i % 6 === 0 ? '1.1' : '0.6'}
                            opacity={i % 6 === 0 ? '0.9' : '0.45'}
                            transform={`rotate(${i * 15} 50 50)`}
                        />
                    ))}
                    {[0, 90, 180, 270].map((deg) => (
                        <circle
                            key={deg}
                            cx="50"
                            cy="12.5"
                            r="1.4"
                            fill="currentColor"
                            opacity="0.85"
                            transform={`rotate(${deg} 50 50)`}
                        />
                    ))}
                </svg>

                {/* 中层双虚线轨道与交错菱形（逆时针慢转） */}
                <svg
                    viewBox="0 0 100 100"
                    className="pointer-events-none absolute inset-[9px] h-[calc(100%-18px)] w-[calc(100%-18px)] text-indigo-500/55 animate-spin-reverse-slower"
                >
                    <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2.5 3.5" />
                    <polygon
                        points="50,12 88,50 50,88 12,50"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.7"
                        opacity="0.6"
                    />
                    <polygon
                        points="50,12 88,50 50,88 12,50"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="0.6"
                        opacity="0.45"
                        transform="rotate(45 50 50)"
                    />
                </svg>

                {/* 核心八芒星印 / 加载态旋转光环 */}
                {loading ? (
                    <motion.span
                        className="relative z-10 block h-5 w-5 rounded-full border-[1.5px] border-indigo-200 border-t-indigo-600"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 0.95, repeat: Infinity, ease: 'linear' }}
                    />
                ) : (
                    <svg
                        viewBox="0 0 40 40"
                        className="relative z-10 h-7 w-7 text-indigo-600 transition-transform duration-700 ease-[var(--ease-hover)] group-hover:rotate-45"
                        fill="none"
                    >
                        <path
                            d="M20 5 L22.6 17.4 L35 20 L22.6 22.6 L20 35 L17.4 22.6 L5 20 L17.4 17.4 Z"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            fill="currentColor"
                            fillOpacity="0.08"
                        />
                        <path
                            d="M20 11 L21.6 18.4 L29 20 L21.6 21.6 L20 29 L18.4 21.6 L11 20 L18.4 18.4 Z"
                            stroke="currentColor"
                            strokeWidth="0.9"
                            transform="rotate(45 20 20)"
                            opacity="0.7"
                        />
                        <circle cx="20" cy="20" r="2" fill="currentColor" />
                    </svg>
                )}
            </button>

            <div className="text-center space-y-0.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.24em] text-indigo-600">
                    {label}
                </div>
                {hint && (
                    <div className="text-[11px] tracking-wide text-slate-400 font-light">
                        {hint}
                    </div>
                )}
            </div>
        </motion.div>
    );
};
