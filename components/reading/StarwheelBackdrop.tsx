import React from 'react';
import gridUrl from '@/assets/starwheel/grid.webp';
import compassUrl from '@/assets/starwheel/compass.webp';
import calendarUrl from '@/assets/starwheel/calendar.webp';
import starchartRingsUrl from '@/assets/starwheel/starchart_rings.webp';
import chartNostarsUrl from '@/assets/starwheel/chart_nostars.webp';
import chartStars1Url from '@/assets/starwheel/chart_stars1.webp';
import chartStars2Url from '@/assets/starwheel/chart_stars2.webp';
import washerUrl from '@/assets/starwheel/washer.webp';
import topcoverUrl from '@/assets/starwheel/topcover.webp';
import starsUrl from '@/assets/starwheel/stars.webp';

interface StarwheelBackdropProps {
    className?: string;
}

/**
 * 1:1 复刻原壁纸 scene.json + spin.vert 参数的高精优化冷白·雾靛星轮：
 *
 * - 原画布 2560 × 1440，圆心 (2000, 940) [OpenGL (2000, 500)]
 * - 10 张经过冷白·雾靛调色与透明 WebP 深度压缩（12 MB → ~800 KB）的精细手绘层
 *   （原 topcover + shadow1 + shadow2 预合成为单层 topcover.webp，减少 2 个合成层与请求）
 * - 每层按 spin.vert 精确公式 T = 2π / |g_Speed| 独立差速旋转，经 Vite 内容哈希享受 1 年 immutable 缓存
 */
export const StarwheelBackdrop: React.FC<StarwheelBackdropProps> = React.memo(({ className }) => (
    <svg
        viewBox="0 0 2560 1440"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className={className ?? 'h-full w-full select-none pointer-events-none'}
    >
        <g transform="translate(2000, 940)">
            {/* 1. grid: 4000 × 1.26 = 5040, g_Speed = -0.005 rad/s → 1256.6s CW */}
            <g className="sw-layer-grid" opacity="0.72">
                <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 0 0"
                    to="360 0 0"
                    dur="1256.6s"
                    repeatCount="indefinite"
                />
                <image href={gridUrl} x="-2520" y="-2520" width="5040" height="5040" />
            </g>

            {/* 2. compass: 1602 × 1602, g_Speed = -0.02 rad/s → 314.2s CW */}
            <g className="sw-layer-compass" opacity="0.88">
                <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 0 0"
                    to="360 0 0"
                    dur="314.2s"
                    repeatCount="indefinite"
                />
                <image href={compassUrl} x="-801" y="-801" width="1602" height="1602" />
            </g>

            {/* 3. calendar: 1202 × 1202, g_Speed = +0.01 rad/s → 628.3s CCW */}
            <g className="sw-layer-calendar" opacity="0.9">
                <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="360 0 0"
                    to="0 0 0"
                    dur="628.3s"
                    repeatCount="indefinite"
                />
                <image href={calendarUrl} x="-601" y="-601" width="1202" height="1202" />
            </g>

            {/* 4. starchart_rings: 3628 × 3627, 静态外轨环 */}
            <image
                className="sw-layer-rings"
                href={starchartRingsUrl}
                x="-1814"
                y="-1813.5"
                width="3628"
                height="3627"
                opacity="0.85"
            />

            {/* 5. chart_nostars + chart_stars1/2: 800 × 800, 静态星图 + 6s 镜像错峰闪烁（2s 相位差） */}
            <image href={chartNostarsUrl} x="-400" y="-400" width="800" height="800" opacity="0.94" />
            <g>
                <animate attributeName="opacity" values="1;0.04;1" dur="6s" repeatCount="indefinite" />
                <image href={chartStars1Url} x="-400" y="-400" width="800" height="800" />
            </g>
            <g>
                <animate attributeName="opacity" values="1;0.04;1" dur="6s" begin="2s" repeatCount="indefinite" />
                <image href={chartStars2Url} x="-400" y="-400" width="800" height="800" />
            </g>

            {/* 6. washer: 921 × 921, 静态内圈垫环 */}
            <image href={washerUrl} x="-460.5" y="-460.5" width="921" height="921" opacity="0.92" />

            {/* 7. topcover (预合成双层阴影): 1300 × 1300, g_Speed = -0.03 rad/s → 209.4s CW */}
            <g className="sw-layer-cover">
                <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 0 0"
                    to="360 0 0"
                    dur="209.4s"
                    repeatCount="indefinite"
                />
                <image href={topcoverUrl} x="-650" y="-650" width="1300" height="1300" />
            </g>

            {/* 8. stars: 2378 × 2476, g_Speed = +0.05 rad/s → 125.7s CCW */}
            <g className="sw-layer-star" opacity="0.92">
                <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="360 0 0"
                    to="0 0 0"
                    dur="125.7s"
                    repeatCount="indefinite"
                />
                <image href={starsUrl} x="-1189" y="-1238" width="2378" height="2476" />
            </g>
        </g>
    </svg>
));
StarwheelBackdrop.displayName = 'StarwheelBackdrop';
