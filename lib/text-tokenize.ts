/**
 * 文本揭示分词工具（中英文混排友好）
 * ------------------------------------------------------------
 * 原来的 `children.split(/(\s+)/)` 在遇到中文段落（无空格）时，
 * 会把整段几十上百字当成单个 token 一次性硬弹出。
 *
 * 这里按以下规则切分，同时严格保证 `tokenizeForReveal(text).join('') === text`：
 *   - 空白段原样保留（不参与动画）
 *   - 英文/拉丁词与数字保持完整单词，不从词中断开
 *   - 中日韩（CJK）字符逐字切分，并将前引号/前括号附着到后一个字、
 *     将中文标点与后引号/后括号附着到前一个字，避免孤立标点换行
 */

const TOKEN_PATTERN =
    /(\s+|[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]|[「『《〈（【〔“‘]|[，。！？；：、」』》〉）】〕”’…—]+|[^\s\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF「『《〈（【〔“‘，。！？；：、」』》〉）】〕”’…—]+)/g;

const OPENING_CJK_PUNCT = /^[「『《〈（【〔“‘]$/;
const CLOSING_CJK_PUNCT = /^[，。！？；：、」』》〉）】〕”’…—]+$/;
const WHITESPACE_ONLY = /^\s+$/;

export function tokenizeForReveal(text: string): string[] {
    if (!text) return [];

    const raw = text.match(TOKEN_PATTERN);
    if (!raw) return [text];

    const tokens: string[] = [];
    let pendingPrefix = '';

    for (const part of raw) {
        if (OPENING_CJK_PUNCT.test(part)) {
            pendingPrefix += part;
            continue;
        }

        if (WHITESPACE_ONLY.test(part)) {
            if (pendingPrefix) {
                tokens.push(pendingPrefix);
                pendingPrefix = '';
            }
            tokens.push(part);
            continue;
        }

        if (CLOSING_CJK_PUNCT.test(part)) {
            if (pendingPrefix) {
                tokens.push(pendingPrefix + part);
                pendingPrefix = '';
            } else if (tokens.length > 0 && !WHITESPACE_ONLY.test(tokens[tokens.length - 1])) {
                tokens[tokens.length - 1] += part;
            } else {
                tokens.push(part);
            }
            continue;
        }

        tokens.push(pendingPrefix + part);
        pendingPrefix = '';
    }

    if (pendingPrefix) {
        tokens.push(pendingPrefix);
    }

    return tokens;
}

/**
 * 计算有效逐词延迟，避免长中文段落总揭示时间拖沓。
 */
export function computeRevealStagger(
    animatedCount: number,
    baseStagger: number,
    maxTotalDelay = 1.15
): number {
    if (animatedCount <= 1) return baseStagger;
    return Math.min(baseStagger, maxTotalDelay / (animatedCount - 1));
}
