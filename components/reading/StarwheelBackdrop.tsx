import React, { useId } from 'react';

const ROMANS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] as const;
const ZODIAC = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'] as const;

const CONSTELLATION_PTS: ReadonlyArray<readonly [number, number]> = [
    [-90, -75], [-45, -98], [12, -85], [64, -100], [108, -60],
    [124, 10], [96, 76], [42, 112], [-24, 104], [-82, 66],
    [-58, -12], [18, -26], [72, 22], [14, 54], [-14, 24],
];

const CONSTELLATION_EDGES: ReadonlyArray<readonly [number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0],
    [1, 10], [10, 11], [11, 3], [11, 12], [12, 6], [10, 14], [14, 13], [13, 7],
];

interface StarwheelBackdropProps {
    className?: string;
}

/**
 * 冷白 · 雾靛通透星轮背景（Starwheel Astrolabe）
 *
 * 1:1 复刻原版偏置构图（圆心 78.1%, 35.0%），使用原生 SVG <animateTransform>
 * 驱动 5 层独立差速旋转，避免 CSS transform-box/origin 兼容问题或误冻结：
 * Grid (-110s) / Calendar (+68s) / Compass (-44s) / Cover (-32s) / Star (+16s)
 */
export const StarwheelBackdrop: React.FC<StarwheelBackdropProps> = React.memo(({ className }) => {
    const uid = useId().replace(/:/g, '');
    const enamelId = `sw-enamel-${uid}`;
    const shadowId = `sw-shadow-${uid}`;
    const maskId = `sw-mask-${uid}`;

    return (
        <svg
            viewBox="0 0 960 540"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className={className ?? 'h-full w-full select-none pointer-events-none'}
            fill="none"
        >
            <defs>
                <radialGradient id={enamelId} cx="32%" cy="32%" r="74%">
                    <stop offset="0%" stopColor="#6b7ec2" />
                    <stop offset="100%" stopColor="#4b5d9e" />
                </radialGradient>
                <filter id={shadowId} x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="5" stdDeviation="8" floodColor="#374375" floodOpacity="0.18" />
                </filter>
                <mask id={maskId}>
                    <rect x="-300" y="-300" width="600" height="600" fill="white" />
                    <circle cx="38" cy="6" r="102" fill="black" />
                </mask>
            </defs>

            {/* 原版偏置圆心 (78.1%, 35.0%) */}
            <g transform="translate(750, 189)">
                {/* Layer 1: 大半径极坐标经纬星网 + 外轨游弋四芒星 */}
                <g className="sw-layer-grid">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="360 0 0"
                        to="0 0 0"
                        dur="120s"
                        repeatCount="indefinite"
                    />
                    <circle cx="0" cy="0" r="680" stroke="#8a92ad" strokeWidth="0.65" opacity="0.28" />
                    <circle cx="0" cy="0" r="560" stroke="#8a92ad" strokeWidth="0.7" opacity="0.32" />
                    <circle cx="0" cy="0" r="450" stroke="#8a92ad" strokeWidth="1.05" opacity="0.52" />
                    <circle cx="0" cy="0" r="440" stroke="#8a92ad" strokeWidth="0.5" opacity="0.35" />
                    <circle cx="0" cy="0" r="355" stroke="#8a92ad" strokeWidth="0.6" opacity="0.3" />
                    {Array.from({ length: 24 }).map((_, i) => (
                        <line
                            key={`m-${i}`}
                            x1="0"
                            y1="-680"
                            x2="0"
                            y2="-308"
                            stroke="#8a92ad"
                            strokeWidth={i % 3 === 0 ? '0.75' : '0.42'}
                            opacity={i % 3 === 0 ? '0.42' : '0.22'}
                            transform={`rotate(${i * 15})`}
                        />
                    ))}
                    <g transform="translate(-396, -204)">
                        <path
                            d="M0 -18 L3.8 -3.8 L18 0 L3.8 3.8 L0 18 L-3.8 3.8 L-18 0 L-3.8 -3.8 Z"
                            fill="#636ca8"
                            opacity="0.9"
                        />
                        <path
                            d="M0 -9.5 L2 -2 L9.5 0 L2 2 L0 9.5 L-2 2 L-9.5 0 L-2 -2 Z"
                            fill="#636ca8"
                            transform="rotate(45)"
                            opacity="0.48"
                        />
                    </g>
                </g>

                {/* Layer 2: 罗马数字历法刻度环 + 十二宫细字环 */}
                <g className="sw-layer-calendar">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="0 0 0"
                        to="360 0 0"
                        dur="72s"
                        repeatCount="indefinite"
                    />
                    <circle cx="0" cy="0" r="306" stroke="#8a92ad" strokeWidth="0.9" opacity="0.55" />
                    <circle cx="0" cy="0" r="276" stroke="#8a92ad" strokeWidth="0.8" opacity="0.5" />
                    <circle cx="0" cy="0" r="244" stroke="#8a92ad" strokeWidth="0.55" strokeDasharray="2.5 4" opacity="0.45" />
                    <circle cx="0" cy="0" r="218" stroke="#8a92ad" strokeWidth="0.75" opacity="0.5" />
                    <circle cx="0" cy="0" r="196" stroke="#8a92ad" strokeWidth="0.5" opacity="0.38" />
                    {Array.from({ length: 72 }).map((_, i) => {
                        const maj = i % 6 === 0;
                        return (
                            <line
                                key={`t-${i}`}
                                x1="0"
                                y1="-276"
                                x2="0"
                                y2={maj ? '-262' : '-268'}
                                stroke="#8a92ad"
                                strokeWidth={maj ? '1' : '0.48'}
                                opacity={maj ? '0.72' : '0.35'}
                                transform={`rotate(${i * 5})`}
                            />
                        );
                    })}
                    {ROMANS.map((r, i) => (
                        <g key={r}>
                            <text
                                x="0"
                                y="-286"
                                textAnchor="middle"
                                fill="#636ca8"
                                fontSize="13"
                                fontFamily="Georgia, 'Times New Roman', serif"
                                opacity="0.82"
                                transform={`rotate(${i * 30})`}
                            >
                                {r}
                            </text>
                            <text
                                x="0"
                                y="-226"
                                textAnchor="middle"
                                fill="#8a92ad"
                                fontSize="12"
                                opacity="0.52"
                                transform={`rotate(${i * 30 + 15})`}
                            >
                                {ZODIAC[i]}
                            </text>
                        </g>
                    ))}
                </g>

                {/* Layer 3: 偏心天窗内旋转的星座星图与闪烁微光星点 */}
                <g className="sw-layer-compass">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="360 0 0"
                        to="0 0 0"
                        dur="46s"
                        repeatCount="indefinite"
                    />
                    <circle cx="0" cy="0" r="172" fill="#f1f3fa" opacity="0.94" />
                    {CONSTELLATION_EDGES.map(([a, b], idx) => (
                        <line
                            key={`e-${idx}`}
                            x1={CONSTELLATION_PTS[a][0]}
                            y1={CONSTELLATION_PTS[a][1]}
                            x2={CONSTELLATION_PTS[b][0]}
                            y2={CONSTELLATION_PTS[b][1]}
                            stroke="#8a92ad"
                            strokeWidth="0.55"
                            opacity="0.38"
                        />
                    ))}
                    {CONSTELLATION_PTS.map(([x, y], i) => (
                        <circle
                            key={`p-${i}`}
                            cx={x}
                            cy={y}
                            r={i % 4 === 0 ? '2.4' : '1.4'}
                            fill="#636ca8"
                        >
                            <animate
                                attributeName="opacity"
                                values="0.22;0.94;0.22"
                                dur={`${2.6 + (i % 3) * 1.1}s`}
                                begin={`${(i % 4) * 0.45}s`}
                                repeatCount="indefinite"
                            />
                        </circle>
                    ))}
                </g>

                {/* Layer 4: 偏心雾靛珐琅新月遮罩 + 哥特镂空四方位耳饰 */}
                <g className="sw-layer-cover" filter={`url(#${shadowId})`}>
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="360 0 0"
                        to="0 0 0"
                        dur="34s"
                        repeatCount="indefinite"
                    />
                    <g mask={`url(#${maskId})`}>
                        <circle cx="0" cy="0" r="164" fill={`url(#${enamelId})`} stroke="#c3cef0" strokeWidth="1.4" />
                        <g opacity="0.28">
                            {Array.from({ length: 72 }).map((_, i) => (
                                <line
                                    key={`g-${i}`}
                                    x1="0"
                                    y1="-162"
                                    x2="0"
                                    y2="0"
                                    stroke="#c3cef0"
                                    strokeWidth={i % 6 === 0 ? '0.8' : '0.38'}
                                    transform={`rotate(${i * 5})`}
                                />
                            ))}
                        </g>
                        <circle
                            cx="0"
                            cy="0"
                            r="142"
                            stroke="#9cc0de"
                            strokeWidth="5.2"
                            strokeDasharray="255 38 200 38"
                            opacity="0.6"
                        />
                        <circle cx="0" cy="0" r="153" stroke="#c3cef0" strokeWidth="0.7" opacity="0.75" />
                    </g>

                    <circle cx="38" cy="6" r="102" stroke="#c3cef0" strokeWidth="1.4" opacity="0.9" />
                    <circle cx="38" cy="6" r="106" stroke="#374375" strokeWidth="4" opacity="0.16" />

                    {/* 4 枚对称哥特镂空罗盘耳饰 */}
                    <g transform="rotate(-18)">
                        <path
                            d="M0 -208 L15 -181 L7 -172 L18 -158 L0 -150 L-18 -158 L-7 -172 L-15 -181 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="1.15"
                        />
                        <path d="M0 -189 L5 -177 L0 -167 L-5 -177 Z" fill="#f1f3fa" />
                    </g>
                    <g transform="rotate(72)">
                        <path
                            d="M0 -198 L12 -175 L5 -168 L13 -157 L0 -151 L-13 -157 L-5 -168 L-12 -175 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="1.05"
                        />
                        <circle cx="0" cy="-175" r="3.5" fill="#f1f3fa" />
                    </g>
                    <g transform="rotate(162)">
                        <path
                            d="M0 -208 L15 -181 L7 -172 L18 -158 L0 -150 L-18 -158 L-7 -172 L-15 -181 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="1.15"
                        />
                        <path d="M0 -189 L5 -177 L0 -167 L-5 -177 Z" fill="#f1f3fa" />
                    </g>
                    <g transform="rotate(252)">
                        <path
                            d="M0 -198 L12 -175 L5 -168 L13 -157 L0 -151 L-13 -157 L-5 -168 L-12 -175 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="1.05"
                        />
                        <circle cx="0" cy="-175" r="3.5" fill="#f1f3fa" />
                    </g>

                    {/* Layer 5: 偏心天窗核心旋转星核 */}
                    <g transform="translate(38, 6)">
                        <g className="sw-layer-star">
                            <animateTransform
                                attributeName="transform"
                                type="rotate"
                                from="0 0 0"
                                to="360 0 0"
                                dur="18s"
                                repeatCount="indefinite"
                            />
                            <circle cx="0" cy="0" r="28" stroke="#636ca8" strokeWidth="0.65" strokeDasharray="2.5 4" opacity="0.5" />
                            <path
                                d="M0 -24 L4.2 -4.2 L24 0 L4.2 4.2 L0 24 L-4.2 4.2 L-24 0 L-4.2 -4.2 Z"
                                fill="#636ca8"
                                opacity="0.9"
                            />
                            <path
                                d="M0 -16 L2.6 -2.6 L16 0 L2.6 2.6 L0 16 L-2.6 2.6 L-16 0 L-2.6 -2.6 Z"
                                fill="#636ca8"
                                transform="rotate(45)"
                                opacity="0.58"
                            />
                            <circle cx="0" cy="0" r="4.2" fill="#f1f3fa" />
                        </g>
                    </g>
                </g>
            </g>
        </svg>
    );
});
StarwheelBackdrop.displayName = 'StarwheelBackdrop';
