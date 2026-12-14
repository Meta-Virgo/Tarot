import * as React from 'react';
import { Toaster as SonnerToaster, toast as sonnerToast } from 'sonner';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 通知
 * ------------------------------------------------------------
 * 为什么值得引入一个库，而不是自己 setState 加一行文字：
 *
 * 现在 deepseekService 把所有失败都 return 成一句友好字符串
 * （见 services/deepseekService.ts 的 catch 分支）。调用方拿到的
 * 和一次正常解读**类型上完全一样**，于是：
 *   - 分不清"这是牌说的话"还是"这是报错"
 *   - 没法针对 401 / 402 / 429 给不同动作（去换 Key / 去充值 / 稍等重试）
 *   - 解读正文被错误文案占住，还得手动清空才能重来
 *
 * toast 把错误从正文里剥离出来，正文只放牌的解读。
 *
 * ── 关于 sonner 2.x 的定制方式（踩过的坑，写下来） ──
 *
 * sonner 1.x 有 `<Toaster>{(t) => ...}</Toaster>` 这个 children 渲染器，
 * 2.x **删掉了**（ToasterProps 里没有 children），ToastT 也没有 data 字段。
 * 所以"往 toast 里塞自定义数据、再用渲染器读出来"这条路不存在了。
 *
 * 2.x 真正可用的逃生舱是 toast.custom(jsx)：Sonner 只负责排队、堆叠、
 * 计时与滑动消失，卡片本身完全由我们画。这顺带绕开了另一个坑 ——
 * Sonner 会注入自带的 dist/styles.css，官方文档说用 Tailwind 类覆盖它
 * 内置样式必须加 !important；走 custom 就完全不碰它那套样式。
 */

type ToastKind = 'error' | 'info' | 'success';

/** 左侧那道细色线：错误用玫红，其余用靛蓝 */
const ACCENT: Record<ToastKind, string> = {
    error: 'bg-rose-400',
    info: 'bg-accent',
    success: 'bg-emerald-400',
};

interface NotifyOptions {
    description?: string;
    action?: { label: string; onClick: () => void };
    /** 传同一个 id 可以原地更新一条，而不是再弹一条 */
    id?: string | number;
}

interface ToastCardProps {
    kind: ToastKind;
    message: string;
    description?: string;
    action?: { label: string; onClick: () => void };
    /** 由 toast.custom 注入，用于关闭自身 */
    id: string | number;
}

const ToastCard: React.FC<ToastCardProps> = ({
    kind,
    message,
    description,
    action,
    id,
}) => (
    <div
        className={cn(
            'relative pointer-events-auto w-[330px] max-w-[calc(100vw-2rem)] overflow-hidden',
            'rounded-2xl border border-white bg-panel/95 backdrop-blur-xl',
            'pl-5 pr-3 py-3.5 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.45)]'
        )}
    >
        <span className={cn('absolute left-0 top-0 bottom-0 w-[3px]', ACCENT[kind])} />

        <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
                <p className="text-sm-plus leading-relaxed text-ink">{message}</p>
                {description && (
                    <p className="mt-1 text-tiny leading-relaxed text-ink-soft">
                        {description}
                    </p>
                )}
                {action && (
                    <button
                        onClick={() => {
                            action.onClick();
                            sonnerToast.dismiss(id);
                        }}
                        className={cn(
                            'mt-2 text-tiny font-bold tracking-[0.18em] uppercase',
                            'text-accent transition-colors hover:text-ink',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 rounded'
                        )}
                    >
                        {action.label}
                    </button>
                )}
            </div>

            <button
                onClick={() => sonnerToast.dismiss(id)}
                aria-label="Dismiss"
                className={cn(
                    'shrink-0 w-5 h-5 flex items-center justify-center rounded-full',
                    'text-ink-faint transition-colors hover:text-ink hover:bg-canvas',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'
                )}
            >
                <X size={11} />
            </button>
        </div>
    </div>
);

/**
 * 把那张卡片挂上 Sonner 的队列。
 *
 * 每次调用都注册一个新的渲染函数，把本次的 kind / 文案 / 动作闭包进去 ——
 * 因为 2.x 没法从 ToastT 上读回自定义数据，只能由调用方自己带着走。
 */
const show = (kind: ToastKind, message: string, opts?: NotifyOptions) =>
    sonnerToast.custom(
        (id: string | number) => (
            <ToastCard
                id={id}
                kind={kind}
                message={message}
                description={opts?.description}
                action={opts?.action}
            />
        ),
        { id: opts?.id }
    );

/**
 * 挂在 App 根部一次即可。
 *
 * offset 必须让开顶栏：顶栏是 fixed 的，toast 如果贴 top:16 会被压在它下面，
 * 而且因为卡片高度超过剩余可视区，会被视口上边缘裁掉大半 —— 实测只看得见
 * 底部那行动作按钮，主体在屏幕外。顶栏约 76px 高，这里让到 88px。
 *
 * mobileOffset 同理让开顶部，底部也留出安全区，避免压在手机端的抽屉上。
 *
 * 这里不传 toastOptions.unstyled / className 之类：卡片已经由 custom 完全接管，
 * 再叠加内置样式类只会互相打架。
 */
export const Toaster = () => (
    <SonnerToaster
        position="top-center"
        offset={{ top: 88, bottom: 16, left: 16, right: 16 }}
        mobileOffset={{ top: 84, bottom: 16, left: 16, right: 16 }}
        gap={10}
        duration={5200}
        swipeDirections={['top', 'right', 'left']}
    />
);

/**
 * 只暴露我们真正用的三种。
 *
 * 直接给外部用 sonner 的 toast() 的话，调用方得记住 custom 的签名和
 * 卡片 props 结构，写错不报错、只是悄悄不显示。包一层把结构藏起来。
 */
export const notify = {
    error: (message: string, opts?: NotifyOptions) => show('error', message, opts),
    info: (message: string, opts?: NotifyOptions) => show('info', message, opts),
    success: (message: string, opts?: NotifyOptions) => show('success', message, opts),
    dismiss: sonnerToast.dismiss,
    /** 需要 promise / loading 等原语时用 */
    raw: sonnerToast,
};
