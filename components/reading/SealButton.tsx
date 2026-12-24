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
 * 瑞士极简星轨印章（方案 C）
 *
 * 使用原生 SVG <animateTransform> 驱动三层黄金分割断弧轨道差速旋转，
 * 配色统一收束为星轮同源雾靛墨蓝 (#4b5d9e)。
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
                    'bg-[#fdfcff]/90 backdrop-blur-md border border-[#c3cef0]/90',
                    'shadow-[0_10px_28px_-12px_rgba(75,93,158,0.34)]',
                    'transition-all duration-500 ease-[var(--ease-hover)]',
                    'hover:border-[#6b7ec2] hover:bg-white hover:shadow-[0_12px_34px_-10px_rgba(75,93,158,0.48)] hover:scale-[1.04] active:scale-95',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b7ec2]/50 focus-visible:ring-offset-2',
                    loading && 'cursor-wait'
                )}
            >
                <svg
                    viewBox="0 0 240 240"
                    className="pointer-events-none absolute inset-[3px] h-[calc(100%-6px)] w-[calc(100%-6px)] text-[#4b5d9e]"
                    fill="none"
                >
                    {/* 外层断弧轨道 + 双星体（顺时针旋转） */}
                    <g className="sw-seal-outer">
                        <animateTransform
                            attributeName="transform"
                            type="rotate"
                            from="0 120 120"
                            to="360 120 120"
                            dur={loading ? '10s' : '36s'}
                            repeatCount="indefinite"
                        />
                        <circle
                            cx="120"
                            cy="120"
                            r="108"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeDasharray="145 28 62 28 110 28"
                            strokeLinecap="round"
                            opacity="0.78"
                        />
                        <circle cx="120" cy="120" r="96" stroke="currentColor" strokeWidth="1.2" opacity="0.28" />
                        <circle cx="120" cy="12" r="5.5" fill="currentColor" />
                        <circle cx="228" cy="120" r="3.6" fill="currentColor" opacity="0.55" />
                    </g>

                    {/* 中层断弧轨道 + 虚线细轨（逆时针旋转） */}
                    <g className="sw-seal-mid">
                        <animateTransform
                            attributeName="transform"
                            type="rotate"
                            from="360 120 120"
                            to="0 120 120"
                            dur={loading ? '7s' : '24s'}
                            repeatCount="indefinite"
                        />
                        <circle
                            cx="120"
                            cy="120"
                            r="76"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeDasharray="95 24 44 24 125 24"
                            strokeLinecap="round"
                            opacity="0.68"
                        />
                        <circle
                            cx="120"
                            cy="120"
                            r="62"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeDasharray="2 7"
                            opacity="0.48"
                        />
                        <circle cx="54.2" cy="158" r="4.8" stroke="currentColor" strokeWidth="2" fill="#fdfcff" />
                        <circle cx="185.8" cy="82" r="3.8" fill="currentColor" opacity="0.82" />
                    </g>

                    {/* 内层细断弧与星点 */}
                    <g className="sw-seal-inner">
                        <animateTransform
                            attributeName="transform"
                            type="rotate"
                            from="0 120 120"
                            to="360 120 120"
                            dur={loading ? '5s' : '15s'}
                            repeatCount="indefinite"
                        />
                        <circle
                            cx="120"
                            cy="120"
                            r="42"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeDasharray="62 18 32 18"
                            strokeLinecap="round"
                            opacity="0.62"
                        />
                        <circle cx="120" cy="78" r="3.8" fill="currentColor" opacity="0.9" />
                    </g>

                    {/* 四方位瑞士细准星 */}
                    <g opacity="0.45" stroke="currentColor" strokeWidth="1.6">
                        <line x1="120" y1="26" x2="120" y2="48" />
                        <line x1="120" y1="192" x2="120" y2="214" />
                        <line x1="26" y1="120" x2="48" y2="120" />
                        <line x1="192" y1="120" x2="214" y2="120" />
                    </g>
                </svg>

                {/* 中央镂空四芒针芯 / 加载态旋转光环 */}
                {loading ? (
                    <motion.span
                        className="relative z-10 block h-4 w-4 rounded-full border-[1.5px] border-[#c3cef0] border-t-[#4b5d9e]"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 0.95, repeat: Infinity, ease: 'linear' }}
                    />
                ) : (
                    <svg
                        viewBox="0 0 40 40"
                        className="relative z-10 h-6 w-6 text-[#4b5d9e] transition-transform duration-700 ease-[var(--ease-hover)] group-hover:rotate-45"
                        fill="none"
                    >
                        <path
                            d="M20 5 L22.8 17.2 L35 20 L22.8 22.8 L20 35 L17.2 22.8 L5 20 L17.2 17.2 Z"
                            stroke="currentColor"
                            strokeWidth="1.35"
                            fill="#fdfcff"
                        />
                        <circle cx="20" cy="20" r="2.2" fill="currentColor" />
                    </svg>
                )}
            </button>

            <div className="text-center space-y-0.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.24em] text-[#4b5d9e]">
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
