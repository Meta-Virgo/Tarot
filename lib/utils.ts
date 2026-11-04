import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * 合并 Tailwind 类名。
 *
 * clsx 负责条件拼接（假值自动丢掉），twMerge 负责去重同类工具类 ——
 * 后者是关键：没有它，调用方传进来的 `className="rounded-full"` 会和
 * 组件默认的 `rounded-[22px]` 同时留在 class 里，谁赢取决于 CSS 里的
 * 书写顺序而不是调用方意图，覆盖行为就不可预测了。
 *
 * 这是 shadcn / motion-primitives 等 copy-paste 组件的约定入口，
 * 放在 lib/utils.ts 是为了让后续 B、C 阶段直接落位，不用再挪。
 */
export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}
