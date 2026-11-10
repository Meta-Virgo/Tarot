import { CardInstance, Spread } from "../types";

/**
 * DeepSeek 解读服务
 * ------------------------------------------------------------
 * 模型：deepseek-flash（DeepSeek-V4.1-Flash）
 * 接口：OpenAI 兼容格式，POST https://api.deepseek.com/chat/completions
 * 说明：关闭思考模式，塔罗解读属于创意写作，不需要推理链，响应更快更省。
 */

const ENDPOINT = "https://api.deepseek.com/chat/completions";
const MODEL = "deepseek-flash";
const TIMEOUT_MS = 45_000;

/** 清理用户可能误加的引号与空白 */
const normalizeKey = (raw: string): string => raw.replace(/['"]/g, "").trim();

/** 本地缓存键名 */
const STORAGE_KEY = "tarot.deepseek.apiKey";

/** 读取用户在本机缓存的 Key（浏览器 localStorage） */
export const getStoredApiKey = (): string => {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return raw ? normalizeKey(raw) : "";
    } catch {
        return "";
    }
};

/** 缓存 Key 到本机，传空字符串表示清除 */
export const saveApiKey = (key: string): void => {
    try {
        const clean = normalizeKey(key);
        if (clean) {
            window.localStorage.setItem(STORAGE_KEY, clean);
        } else {
            window.localStorage.removeItem(STORAGE_KEY);
        }
    } catch {
        /* localStorage 不可用（隐私模式等）时静默失败 */
    }
};

/** 清除本机缓存的 Key */
export const clearApiKey = (): void => {
    try {
        window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        /* 忽略 */
    }
};

/** 生成用于展示的掩码，如 sk-abc••••1f2g */
export const maskApiKey = (key: string): string => {
    const clean = normalizeKey(key);
    if (!clean) return "";
    if (clean.length <= 12) return "••••••••";
    return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
};

/** 从构建环境变量读取 Key（开发者自用，优先级低于用户输入） */
const readEnvKey = (): string => {
    try {
        // @ts-ignore
        const env = import.meta?.env;
        if (env) {
            const key = env.VITE_DEEPSEEK_API_KEY;
            if (key && String(key).trim()) return String(key);
        }
    } catch {
        /* 忽略：非 Vite 环境 */
    }
    return "";
};

/** 最终使用的 Key：用户本地缓存优先，其次环境变量 */
const readApiKey = (): string => getStoredApiKey() || normalizeKey(readEnvKey());

/** 判断当前是否已有可用的 Key */
export const hasApiKey = (): boolean => Boolean(readApiKey());

/**
 * 解读失败的类型
 *
 * 原来这些分支都 return 成一句友好字符串，调用方拿到的和一次正常解读
 * **类型上完全一样** —— 分不清"这是牌说的话"还是报错，也没法针对
 * 401（去换 Key）和 402（去充值）给不同动作。
 *
 * 现在改成抛这个错误：UI 能按 code 分流，正文只放真正的解读。
 */
export type ReadingErrorCode =
    | "API_KEY_MISSING"
    | "API_KEY_INVALID"
    | "INSUFFICIENT_BALANCE"
    | "RATE_LIMIT"
    | "BAD_REQUEST"
    | "TIMEOUT"
    | "NETWORK"
    | "SERVER_ERROR"
    | "EMPTY_RESPONSE"
    | "HTTP_ERROR"
    | "UNKNOWN";

export class ReadingError extends Error {
    constructor(
        public code: ReadingErrorCode,
        /** 服务端返回的原始详情，用于控制台排查，不直接给用户看 */
        public detail?: string
    ) {
        super(detail || code);
        this.name = "ReadingError";
    }
}

/**
 * 单次请求：带超时与错误归类。
 *
 * 重试逻辑在外面（见 chatCompletion），这里只负责"打一次并如实报告结果"——
 * 这样重试判断不必和超时定时器、响应解析纠缠在一起。
 */
const chatCompletionOnce = async (
    systemPrompt: string,
    userPrompt: string
): Promise<string> => {
    const apiKey = normalizeKey(readApiKey());
    if (!apiKey) throw new ReadingError("API_KEY_MISSING");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response: Response;
    try {
        response = await fetch(ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: MODEL,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt },
                ],
                stream: false,
                thinking: { type: "disabled" },
            }),
            signal: controller.signal,
        });
    } catch (error: any) {
        clearTimeout(timer);
        if (error?.name === "AbortError") throw new ReadingError("TIMEOUT");
        throw new ReadingError("NETWORK", error?.message);
    }
    clearTimeout(timer);

    if (!response.ok) {
        // 尽量读取服务端返回的错误详情，便于定位
        let detail = "";
        try {
            const body = await response.json();
            detail = body?.error?.message || "";
        } catch {
            /* 响应体非 JSON */
        }

        switch (response.status) {
            case 401:
                throw new ReadingError("API_KEY_INVALID", detail);
            case 402:
                throw new ReadingError("INSUFFICIENT_BALANCE", detail);
            case 429:
                throw new ReadingError("RATE_LIMIT", detail);
            case 400:
                throw new ReadingError("BAD_REQUEST", detail);
            default:
                /*
                 * 5xx 归到可重试的一类。
                 *
                 * 服务端偶发故障、网关重启都属于这一档，也正是重试能救回来的场景；
                 * 原来它们和"请求本身有问题"共用一个 HTTP_ERROR，重试判断没法区分。
                 */
                if (response.status >= 500) {
                    throw new ReadingError("SERVER_ERROR", `HTTP ${response.status} ${detail}`);
                }
                throw new ReadingError("HTTP_ERROR", `HTTP ${response.status} ${detail}`);
        }
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content || !String(content).trim()) {
        throw new ReadingError("EMPTY_RESPONSE");
    }
    return String(content).trim();
};

/**
 * 这次失败值不值得自动重试。
 *
 * 只认"再试一次可能就好了"的那几类：
 *   NETWORK / TIMEOUT —— 网络抖动、握手慢，重试最该起作用
 *   RATE_LIMIT        —— 明确的"过一会儿再来"
 *   SERVER_ERROR      —— 5xx，服务端偶发
 *
 * 明确不重试的：
 *   401 / 402 —— Key 无效、余额不足。重试一百次结果一样，只是浪费用户时间，
 *                而且这类需要用户自己做点什么（换 Key / 充值），
 *                界面上给的是对应的动作按钮而不是重试
 *   400       —— 请求本身有问题，重试不会变好
 *   EMPTY_RESPONSE —— 模型返回空，再试有微小概率成功，但更可能是提示词问题
 */
const isRetryable = (code: ReadingErrorCode): boolean =>
    code === "NETWORK" ||
    code === "TIMEOUT" ||
    code === "RATE_LIMIT" ||
    code === "SERVER_ERROR";

/** 重试次数与退避：等 600ms、再等 1400ms，总时长仍在用户可接受的等待内 */
const RETRY_DELAYS_MS = [600, 1400];

/**
 * 调用对话接口，瞬时故障自动重试。
 *
 * 为什么值得加：错误 toast 上的 "Try again" 原来只重发一次请求 ——
 * 网络一抖，用户点两次都失败，而这类故障恰恰是重试最该救回来的。
 * 自动重试把"点两次都不行"变成"等一下就好了"，同时保留手动重试作为兜底。
 *
 * 退避是必需的而不是礼貌：429 意味着"你太快了"，
 * 立刻重发只会再吃一个 429。
 */
const chatCompletion = async (
    systemPrompt: string,
    userPrompt: string
): Promise<string> => {
    for (let attempt = 0; ; attempt++) {
        try {
            return await chatCompletionOnce(systemPrompt, userPrompt);
        } catch (error) {
            const err = toReadingError(error);
            const delay = RETRY_DELAYS_MS[attempt];

            if (delay === undefined || !isRetryable(err.code)) throw err;

            await new Promise((resolve) => setTimeout(resolve, delay));
        }
    }
};

/*
 * ============================================================
 * 两次请求，而不是一次
 * ============================================================
 *
 * 原来是一次请求返回一整段 180 词的解读，界面上按句切开逐词浮现。
 * 现在「逐张」和「整体」是两屏，于是拆成两次：
 *
 *   逐张  —— 按位置分段，每段讲这一张牌在那个位置上说什么
 *   整体  —— 五段读完、用户按下封印才请求，并且把五段一起喂回去
 *
 * 为什么值得多花一次往返：
 *
 * 1. 钱是按用户实际要的东西花的。只读逐张就走的人，不必为整体付费。
 * 2. 整体解读的质量更高。模型先写完五段、再把五段当作已发生的事实
 *    读一遍来总结，比"一边组织每张牌一边想着怎么收尾"要好 ——
 *    后者常常为了照顾结构而让每段都变得没有个性。
 * 3. 分段这件事不再需要模型去"记得分段"。逐张请求只要它按位置各写一段，
 *    比让它在一整段流畅的散文里保持分界要可靠得多。
 *
 * 分隔符用一行三个井号，而不是 JSON：
 * JSON 一旦被截断或模型多写了一个逗号，整段就废了；分隔符最坏情况只是
 * 少切出一段，前面已经写好的部分仍然能读。流式渲染也更容易接。
 */

const SEGMENT_RULE = `Separate each position's paragraph with a line containing exactly three hash marks (###) and nothing else. This separator is a machine delimiter, not Markdown — never put it at the start of a paragraph as a heading.`;

const PER_CARD_PROMPT = `You are a tarot reader: warm, unhurried, quietly perceptive — someone speaking by candlelight, not performing on a stage.
Follow these rules exactly:
1. Plain text only. Never use Markdown: no **bold**, no *italics*, no # headings, no bullet lists.
2. Never put orientation in brackets. When you name a card, write it as "upright The Fool" or "reversed The Moon".
3. Never emit shorthand such as (6R).
4. Write one paragraph per position, in the order given. Each paragraph does two things: name what the card is saying, then say what that means *in that position*. Two to three sentences. Do not summarise the whole spread here — that comes later.
5. ${SEGMENT_RULE}
6. Write in English. Total under 190 words.`;

const WHOLE_PROMPT = `You are a tarot reader: warm, unhurried, quietly perceptive — someone speaking by candlelight, not performing on a stage.
The querent has already read your notes on each card, one by one. Now they want the whole.
Follow these rules exactly:
1. Plain text only. Never use Markdown: no **bold**, no *italics*, no # headings, no bullet lists.
2. Never put orientation in brackets. Write "upright The Fool" or "reversed The Moon".
3. Never emit shorthand such as (6R).
4. Do not repeat the per-card notes back. The querent has just read them. Say what only becomes visible when the five are held together: which cards echo each other, which contradict, where the spread turns, what the shape of it is.
5. Two paragraphs at most. Under 120 words. No greeting, no sign-off.
6. Write in English.`;

/**
 * 把逐张的返回值切成段落。
 *
 * 分隔符不要求独占一行。
 *
 * 一开始写的是 /^\s*#{3}\s*$/m —— 严格的"### 单独成行"。实测模型并不遵守：
 * 它会把 "###" 写在一段末尾的同一行，或者前后带空格地接在句号后面。
 * 严格版于是切不开，五个 ### 全部原样留在正文里，整段挤进第一个位置，
 * 后面四个位置显示"待解读"。
 *
 * 放宽成"任意位置出现三个井号"就稳了。代价是正文里若有牌名恰好含 ###
 * 会被误切 —— 但牌名里不会有井号，这个代价是零。
 */
export const splitSegments = (text: string): string[] =>
    text
        .split(/#{3,}/)
        .map((segment) => segment.replace(/\s+/g, " ").trim())
        .filter(Boolean);

/** 把牌与位置编成提示里的一段清单，两个请求共用 */
const describeCards = (
    spread: Spread,
    cards: CardInstance[]
): string =>
    cards
        .map((card, index) => {
            const direction = card.isReversed ? "reversed" : "upright";
            const meaning = card.isReversed ? card.reversed : card.upright;
            const positionName = spread.positions[index]?.name ?? `card ${index + 1}`;
            return `${index + 1}. [${positionName}] - ${direction} ${card.name}: ${meaning}`;
        })
        .join("\n");

/**
 * 第一次请求：逐张
 *
 * 返回整段原文，由调用方用 splitSegments 切开。
 * 这里不返回数组，是因为段数不一定等于牌数 —— 模型偶尔会多写一段或少写一段，
 * 把它切坏不如原样交给上层，由上层按位置兜底对齐。
 */
export const getPerCardReading = async (
    question: string,
    spread: Spread,
    cards: CardInstance[]
): Promise<string> => {
    const userPrompt = `The querent asks: "${question || "a reading for right now"}"
Spread: ${spread.name} (${spread.description})
Cards drawn:
${describeCards(spread, cards)}

Write one paragraph for each of the ${cards.length} positions, in order, separated by ###.
Begin.`;

    return await chatCompletion(PER_CARD_PROMPT, userPrompt);
};

/**
 * 第二次请求：整体
 *
 * 关键是把上一次的逐张解读原样喂回去。
 *
 * 不这么做的话，模型会拿同样的牌再独立写一遍，写出来的"整体"和用户
 * 刚读过的五段是两套说辞 —— 用户会觉得它在自相矛盾。喂回去之后，
 * 它是在总结自己刚说过的话，连贯性有保证，也不必重复遣词。
 */
export const getWholeReading = async (
    question: string,
    spread: Spread,
    cards: CardInstance[],
    perCardText: string
): Promise<string> => {
    const userPrompt = `The querent asks: "${question || "a reading for right now"}"
Spread: ${spread.name} (${spread.description})
Cards drawn:
${describeCards(spread, cards)}

You have already written this, card by card:

${perCardText}

Now write the whole.`;

    return await chatCompletion(WHOLE_PROMPT, userPrompt);
};

/**
 * 面向用户的错误文案与可选动作
 *
 * 文案保持原来的语气（原来它们是当正文显示的），但归属变了：
 * 现在进 toast，正文位置留给真正的解读。
 *
 * action 只在"用户能立刻做点什么"时给：换 Key / 重试。
 * 充值那种要跳走的事不给按钮 —— 点一下没反应比不给更糟。
 */
export const READING_ERROR_HINT: Record<
    ReadingErrorCode,
    { message: string; action?: { label: string; kind: "key" | "retry" } }
> = {
    API_KEY_MISSING: {
        message: "No DeepSeek API key yet. Add one to let the cards speak.",
        action: { label: "Add key", kind: "key" },
    },
    API_KEY_INVALID: {
        message: "That DeepSeek key is invalid or expired.",
        action: { label: "Enter a new key", kind: "key" },
    },
    INSUFFICIENT_BALANCE: {
        message: "The cards have gone quiet — your DeepSeek balance is used up.",
    },
    RATE_LIMIT: {
        message: "Too many people asking at once. Give it a moment.",
        action: { label: "Try again", kind: "retry" },
    },
    BAD_REQUEST: {
        message: "The reading could not be composed this time.",
        action: { label: "Try again", kind: "retry" },
    },
    TIMEOUT: {
        message: "The connection to the other side took too long.",
        action: { label: "Try again", kind: "retry" },
    },
    NETWORK: {
        message: "Could not reach the DeepSeek service. Check your network or proxy.",
        action: { label: "Try again", kind: "retry" },
    },
    SERVER_ERROR: {
        // 自动重试已经试过两次，走到这里说明服务端确实不稳
        message: "The other side is unsteady right now. Give it a moment.",
        action: { label: "Try again", kind: "retry" },
    },
    EMPTY_RESPONSE: {
        message: "Silence this time — nothing clear came back.",
        action: { label: "Try again", kind: "retry" },
    },
    HTTP_ERROR: {
        message: "Something interfered with the reading.",
        action: { label: "Try again", kind: "retry" },
    },
    UNKNOWN: {
        message: "Something interfered with the reading.",
        action: { label: "Try again", kind: "retry" },
    },
};

/** 把任意异常收敛成 ReadingError，UI 只需要处理这一种 */
export const toReadingError = (error: unknown): ReadingError => {
    if (error instanceof ReadingError) return error;
    console.error("DeepSeek API Error (unclassified):", error);
    return new ReadingError("UNKNOWN");
};

/**
 * 整理服务端返回的 error.message，供 toast 的第二行显示。
 *
 * DeepSeek 401 的原文形如：
 *   "Authentication Fails, Your api key: ****1234 is invalid (request_id: 07c247c5-…)"
 *
 * 这一整行直接塞给用户是错的：request_id 是给支持团队排查用的，
 * 对用户没有任何意义，只会让 toast 变成一段看不懂的技术文本。
 * 这里剥掉请求 ID，并压缩成一句短语。
 *
 * 注意只剥我们认得的部分：认不出来就原样返回，不做猜测式改写 ——
 * 与其把信息改错，不如让它稍微啰嗦一点。
 */
export const humanizeErrorDetail = (detail?: string): string | undefined => {
    if (!detail) return undefined;

    // 去掉 "(request_id: xxx)" 这类括号尾巴
    const withoutRequestId = detail.replace(/\s*\(request_id:[^)]*\)/i, "").trim();

    // "Authentication Fails, Your api key: ****1234 is invalid" -> "api key ****1234 is invalid"
    const keyMatch = withoutRequestId.match(/api key[:\s]+(\*+\d+)\s+is invalid/i);
    if (keyMatch) return `api key ${keyMatch[1]} is invalid`;

    return withoutRequestId || undefined;
};
