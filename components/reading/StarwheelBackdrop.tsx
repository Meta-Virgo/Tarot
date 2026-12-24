import React, { useId } from 'react';

const ROMANS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] as const;
const ZODIAC = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'] as const;

/* 星座星点分成两组，严格对应原壁纸 chart_stars1 与 chart_stars2（镜像 6s 闪烁，相差 2s 相位） */
const CHART_PTS: ReadonlyArray<readonly [number, number, 1 | 2]> = [
    [-210, -175, 1], [-105, -230, 2], [28, -198, 1], [150, -235, 2], [252, -140, 1],
    [290, 24, 2], [224, 178, 1], [98, 262, 2], [-56, 244, 1], [-192, 155, 2],
    [-136, -28, 1], [42, -62, 2], [168, 52, 1], [32, 126, 2], [-34, 56, 1],
    [-268, 42, 2], [218, -42, 1], [-82, -112, 2],
];

const CHART_EDGES: ReadonlyArray<readonly [number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0],
    [1, 10], [10, 11], [11, 3], [11, 12], [12, 6], [10, 14], [14, 13], [13, 7],
    [15, 9], [15, 10], [4, 16], [16, 12], [17, 1], [17, 10],
];

interface StarwheelBackdropProps {
    className?: string;
}

/**
 * 1:1 严格遵循 Wallpaper Engine 原壁纸 scene.json 与 spin.vert 参数的冷白·雾靛通透星轮：
 *
 * - 原画布：2560 × 1440
 * - 原圆心：origin = (2000, 500) [OpenGL Y-up] → SVG Y-down = (2000, 940) [78.125%, 65.278%]
 * - 原图层半径（size / 2）与精确旋转周期（T = 2π / |g_Speed|）：
 *   1. grid            r = 2520 (4000 × 1.26)  g_Speed = -0.005 rad/s → 1256.6s (CW)
 *   2. compass         r =  801 (1602)         g_Speed = -0.02  rad/s →  314.2s (CW)
 *   3. calendar        r =  601 (1202)         g_Speed = +0.01  rad/s →  628.3s (CCW)
 *   4. starchart_rings r = 1814 (3628)         静态外轨环
 *   5. chart + stars1/2 r = 400 (800)          静态星座底图 + 6s 镜像闪烁（stars2 延迟 2s）
 *   6. washer          r =  460.5 (921)        静态金属内环
 *   7. topcover        r =  650 (1300)         g_Speed = -0.03  rad/s →  209.4s (CW)
 *   8. stars           r ≈ 1213 (2378 × 2476)  g_Speed = +0.05  rad/s →  125.7s (CCW)
 */
export const StarwheelBackdrop: React.FC<StarwheelBackdropProps> = React.memo(({ className }) => {
    const uid = useId().replace(/:/g, '');
    const enamelId = `sw-enamel-${uid}`;
    const outerShadowId = `sw-outer-sh-${uid}`;
    const maskId = `sw-mask-${uid}`;

    return (
        <svg
            viewBox="0 0 2560 1440"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className={className ?? 'h-full w-full select-none pointer-events-none'}
            fill="none"
        >
            <defs>
                {/* 冷白 · 雾靛通透珐琅渐变 */}
                <radialGradient id={enamelId} cx="32%" cy="32%" r="74%">
                    <stop offset="0%" stopColor="#6b7ec2" />
                    <stop offset="100%" stopColor="#4b5d9e" />
                </radialGradient>
                {/* 原壁纸 topcover_shadow2 外投影 */}
                <filter id={outerShadowId} x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="14" stdDeviation="20" floodColor="#374375" floodOpacity="0.18" />
                </filter>
                {/* 偏心新月镂空窗（对应原壁纸 topcover size=1300, r=650，内窗偏右形成厚重弯月） */}
                <mask id={maskId}>
                    <rect x="-800" y="-800" width="1600" height="1600" fill="white" />
                    <circle cx="112" cy="14" r="306" fill="black" />
                </mask>
            </defs>

            {/* 严格还原原壁纸共享圆心 (2000, 940) [OpenGL (2000, 500) in 2560×1440] */}
            <g transform="translate(2000, 940)">
                {/* 1. grid: size=4000×1.26 (r=2520), g_Speed=-0.005 rad/s → 1256.6s CW */}
                <g className="sw-layer-grid">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="0 0 0"
                        to="360 0 0"
                        dur="1256.6s"
                        repeatCount="indefinite"
                    />
                    {[2480, 2120, 1780, 1460, 1140, 860].map((r) => (
                        <circle key={`gr-${r}`} cx="0" cy="0" r={r} stroke="#8a92ad" strokeWidth="1.4" opacity="0.24" />
                    ))}
                    {Array.from({ length: 24 }).map((_, i) => (
                        <line
                            key={`gm-${i}`}
                            x1="0"
                            y1="-2520"
                            x2="0"
                            y2="-580"
                            stroke="#8a92ad"
                            strokeWidth={i % 3 === 0 ? '1.6' : '1'}
                            opacity={i % 3 === 0 ? '0.36' : '0.18'}
                            transform={`rotate(${i * 15})`}
                        />
                    ))}
                </g>

                {/* 2. compass: size=1602 (r=801), g_Speed=-0.02 rad/s → 314.2s CW */}
                <g className="sw-layer-compass">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="0 0 0"
                        to="360 0 0"
                        dur="314.2s"
                        repeatCount="indefinite"
                    />
                    <circle cx="0" cy="0" r="801" stroke="#8a92ad" strokeWidth="2.2" opacity="0.52" />
                    <circle cx="0" cy="0" r="784" stroke="#8a92ad" strokeWidth="1.2" opacity="0.34" />
                    <circle cx="0" cy="0" r="728" stroke="#8a92ad" strokeWidth="1.8" opacity="0.46" />
                    <circle cx="0" cy="0" r="690" stroke="#8a92ad" strokeWidth="1.2" strokeDasharray="6 10" opacity="0.38" />
                    {Array.from({ length: 72 }).map((_, i) => {
                        const maj = i % 6 === 0;
                        return (
                            <line
                                key={`ct-${i}`}
                                x1="0"
                                y1="-784"
                                x2="0"
                                y2={maj ? '-748' : '-764'}
                                stroke="#8a92ad"
                                strokeWidth={maj ? '2.2' : '1.1'}
                                opacity={maj ? '0.68' : '0.32'}
                                transform={`rotate(${i * 5})`}
                            />
                        );
                    })}
                    {ROMANS.map((r, i) => (
                        <text
                            key={`cr-${r}`}
                            x="0"
                            y="-752"
                            textAnchor="middle"
                            fill="#636ca8"
                            fontSize="30"
                            fontFamily="Georgia, 'Times New Roman', serif"
                            opacity="0.78"
                            transform={`rotate(${i * 30 + 15})`}
                        >
                            {r}
                        </text>
                    ))}
                </g>

                {/* 3. calendar: size=1202 (r=601), g_Speed=+0.01 rad/s → 628.3s CCW */}
                <g className="sw-layer-calendar">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="360 0 0"
                        to="0 0 0"
                        dur="628.3s"
                        repeatCount="indefinite"
                    />
                    <circle cx="0" cy="0" r="601" stroke="#8a92ad" strokeWidth="2" opacity="0.54" />
                    <circle cx="0" cy="0" r="548" stroke="#8a92ad" strokeWidth="1.4" strokeDasharray="5 9" opacity="0.42" />
                    <circle cx="0" cy="0" r="516" stroke="#8a92ad" strokeWidth="1.6" opacity="0.46" />
                    {Array.from({ length: 48 }).map((_, i) => (
                        <line
                            key={`cal-${i}`}
                            x1="0"
                            y1="-601"
                            x2="0"
                            y2={i % 4 === 0 ? '-566' : '-582'}
                            stroke="#8a92ad"
                            strokeWidth={i % 4 === 0 ? '2' : '1'}
                            opacity={i % 4 === 0 ? '0.62' : '0.3'}
                            transform={`rotate(${i * 7.5})`}
                        />
                    ))}
                    {ZODIAC.map((z, i) => (
                        <text
                            key={`cz-${i}`}
                            x="0"
                            y="-560"
                            textAnchor="middle"
                            fill="#636ca8"
                            fontSize="28"
                            opacity="0.56"
                            transform={`rotate(${i * 30})`}
                        >
                            {z}
                        </text>
                    ))}
                </g>

                {/* 4. starchart_rings: size=3628 (r=1814), 静态大半径双星轨 */}
                <g className="sw-layer-rings">
                    <circle cx="0" cy="0" r="1814" stroke="#8a92ad" strokeWidth="2.2" opacity="0.42" />
                    <circle cx="0" cy="0" r="1794" stroke="#8a92ad" strokeWidth="1.1" opacity="0.28" />
                    <circle cx="0" cy="0" r="1213" stroke="#8a92ad" strokeWidth="2.4" opacity="0.52" />
                    <circle cx="0" cy="0" r="1192" stroke="#8a92ad" strokeWidth="1.2" opacity="0.34" />
                    <circle cx="0" cy="0" r="980" stroke="#8a92ad" strokeWidth="1.4" opacity="0.3" />
                </g>

                {/* 5. chart_nostars + chart_stars1 + chart_stars2: size=800 (r=400), 静态星图 + 6s 镜像错峰闪烁 */}
                <g className="sw-layer-chart">
                    <circle cx="0" cy="0" r="400" fill="#f1f3fa" opacity="0.95" />
                    {CHART_EDGES.map(([a, b], idx) => (
                        <line
                            key={`ce-${idx}`}
                            x1={CHART_PTS[a][0]}
                            y1={CHART_PTS[a][1]}
                            x2={CHART_PTS[b][0]}
                            y2={CHART_PTS[b][1]}
                            stroke="#8a92ad"
                            strokeWidth="1.3"
                            opacity="0.36"
                        />
                    ))}
                    {/* chart_stars1: fps=30 length=90 mirror → 6s cycle */}
                    <g>
                        <animate attributeName="opacity" values="1;0.08;1" dur="6s" repeatCount="indefinite" />
                        {CHART_PTS.filter((p) => p[2] === 1).map(([x, y], i) => (
                            <circle key={`s1-${i}`} cx={x} cy={y} r={i % 3 === 0 ? '5.2' : '3.2'} fill="#636ca8" />
                        ))}
                    </g>
                    {/* chart_stars2: 延迟 2000ms (2s) 错峰镜像闪烁 */}
                    <g>
                        <animate attributeName="opacity" values="1;0.08;1" dur="6s" begin="2s" repeatCount="indefinite" />
                        {CHART_PTS.filter((p) => p[2] === 2).map(([x, y], i) => (
                            <circle key={`s2-${i}`} cx={x} cy={y} r={i % 3 === 0 ? '4.8' : '3'} fill="#636ca8" />
                        ))}
                    </g>
                </g>

                {/* 6. washer: size=921 (r=460.5), 静态垫圈环 */}
                <g className="sw-layer-washer">
                    <circle cx="0" cy="0" r="460.5" stroke="#8a92ad" strokeWidth="2.2" opacity="0.45" />
                    <circle cx="0" cy="0" r="422" stroke="#8a92ad" strokeWidth="1.2" opacity="0.35" />
                </g>

                {/* 7. topcover + shadow1 + shadow2: size=1300 (r=650 含耳饰), g_Speed=-0.03 rad/s → 209.4s CW */}
                <g className="sw-layer-cover" filter={`url(#${outerShadowId})`}>
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="0 0 0"
                        to="360 0 0"
                        dur="209.4s"
                        repeatCount="indefinite"
                    />
                    {/* 珐琅偏心新月主盘（盘体 r=490，加上哥特耳饰总半径精确到 650） */}
                    <g mask={`url(#${maskId})`}>
                        <circle cx="0" cy="0" r="490" fill={`url(#${enamelId})`} stroke="#c3cef0" strokeWidth="3.5" />
                        <g opacity="0.28">
                            {Array.from({ length: 72 }).map((_, i) => (
                                <line
                                    key={`eg-${i}`}
                                    x1="0"
                                    y1="-486"
                                    x2="0"
                                    y2="0"
                                    stroke="#c3cef0"
                                    strokeWidth={i % 6 === 0 ? '2' : '1'}
                                    transform={`rotate(${i * 5})`}
                                />
                            ))}
                        </g>
                        {/* 内嵌青银凹槽圆弧 */}
                        <circle
                            cx="0"
                            cy="0"
                            r="426"
                            stroke="#9cc0de"
                            strokeWidth="15"
                            strokeDasharray="760 112 610 112"
                            opacity="0.58"
                        />
                        <circle cx="0" cy="0" r="458" stroke="#c3cef0" strokeWidth="1.8" opacity="0.76" />
                    </g>

                    {/* topcover_shadow1 偏心窗内缘投影与银边 */}
                    <circle cx="112" cy="14" r="306" stroke="#c3cef0" strokeWidth="3.8" opacity="0.92" />
                    <circle cx="112" cy="14" r="316" stroke="#374375" strokeWidth="12" opacity="0.16" />

                    {/* 4 枚对称哥特镂空罗盘耳饰（外尖至 r=650，完美还原 size=1300） */}
                    <g transform="rotate(-18)">
                        <path
                            d="M0 -648 L44 -554 L20 -524 L52 -476 L0 -450 L-52 -476 L-20 -524 L-44 -554 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="3.2"
                        />
                        <path d="M0 -582 L15 -542 L0 -506 L-15 -542 Z" fill="#f1f3fa" />
                    </g>
                    <g transform="rotate(72)">
                        <path
                            d="M0 -612 L34 -534 L15 -508 L38 -470 L0 -450 L-38 -470 L-15 -508 L-34 -534 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="2.8"
                        />
                        <circle cx="0" cy="-532" r="11" fill="#f1f3fa" />
                    </g>
                    <g transform="rotate(162)">
                        <path
                            d="M0 -648 L44 -554 L20 -524 L52 -476 L0 -450 L-52 -476 L-20 -524 L-44 -554 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="3.2"
                        />
                        <path d="M0 -582 L15 -542 L0 -506 L-15 -542 Z" fill="#f1f3fa" />
                    </g>
                    <g transform="rotate(252)">
                        <path
                            d="M0 -612 L34 -534 L15 -508 L38 -470 L0 -450 L-38 -470 L-15 -508 L-34 -534 Z"
                            fill={`url(#${enamelId})`}
                            stroke="#c3cef0"
                            strokeWidth="2.8"
                        />
                        <circle cx="0" cy="-532" r="11" fill="#f1f3fa" />
                    </g>

                    {/* 偏心天窗中心八芒星印 */}
                    <g transform="translate(112, 14)">
                        <circle cx="0" cy="0" r="68" stroke="#636ca8" strokeWidth="1.6" strokeDasharray="6 10" opacity="0.45" />
                        <path
                            d="M0 -56 L10 -10 L56 0 L10 10 L0 56 L-10 10 L-56 0 L-10 -10 Z"
                            fill="#636ca8"
                            opacity="0.88"
                        />
                        <path
                            d="M0 -38 L6.5 -6.5 L38 0 L6.5 6.5 L0 38 L-6.5 6.5 L-38 0 L-6.5 -6.5 Z"
                            fill="#636ca8"
                            transform="rotate(45)"
                            opacity="0.52"
                        />
                        <circle cx="0" cy="0" r="10" fill="#f1f3fa" />
                    </g>
                </g>

                {/* 8. stars: size=2378×2476 (轨道 r≈1203), g_Speed=+0.05 rad/s → 125.7s CCW */}
                <g className="sw-layer-star">
                    <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from="360 0 0"
                        to="0 0 0"
                        dur="125.7s"
                        repeatCount="indefinite"
                    />
                    {/* 轨道上几颗经典的四芒导星，沿 r=1203 星轨从容游弋 */}
                    <g transform="translate(-1042, -601)">
                        <path
                            d="M0 -56 L11 -11 L56 0 L11 11 L0 56 L-11 11 L-56 0 L-11 -11 Z"
                            fill="#636ca8"
                            opacity="0.92"
                        />
                        <path
                            d="M0 -30 L6 -6 L30 0 L6 6 L0 30 L-6 6 L-30 0 L-6 -6 Z"
                            fill="#636ca8"
                            transform="rotate(45)"
                            opacity="0.45"
                        />
                    </g>
                    <g transform="translate(851, -851)">
                        <path
                            d="M0 -34 L7 -7 L34 0 L7 7 L0 34 L-7 7 L-34 0 L-7 -7 Z"
                            fill="#636ca8"
                            opacity="0.72"
                        />
                    </g>
                    <g transform="translate(-410, 1131)">
                        <path
                            d="M0 -28 L6 -6 L28 0 L6 6 L0 28 L-6 6 L-28 0 L-6 -6 Z"
                            fill="#636ca8"
                            opacity="0.65"
                        />
                    </g>
                </g>
            </g>
        </svg>
    );
});
StarwheelBackdrop.displayName = 'StarwheelBackdrop';
