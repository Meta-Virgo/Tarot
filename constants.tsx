import { 
    Sparkles, Moon, Sun, Star, Heart, Skull, 
    Scale, Sword, Crown, Zap, Anchor, 
    Ghost, Eye, Cloud, RefreshCw, 
    Circle, Layout, Grid,
    Wand2, Coins, Globe
} from 'lucide-react';
import { CardDefinition, Spread } from './types';

/**
 * 牌面文字全部英文。
 *
 * 这一版把界面语言整体换成英文，牌名不再写成"愚者 (The Fool)"这种
 * 中文加括号的形式 —— 括号里的英文本来就是它，主次要倒过来了。
 * 牌义也一并换成英文短语：它们是印在牌上的话，不是给开发者看的中文注释。
 */
const MAJORS: CardDefinition[] = [
    { id: 0, name: "The Fool", icon: Ghost, element: "Air", upright: "New beginnings, adventure, innocence, freedom", reversed: "Recklessness, overreach, immaturity" },
    { id: 1, name: "The Magician", icon: Sparkles, element: "Air", upright: "Will, skill, focus, manifestation", reversed: "Manipulation, scattered power, untapped talent" },
    { id: 2, name: "The High Priestess", icon: Moon, element: "Water", upright: "Intuition, the unconscious, mystery, inner voice", reversed: "Ignored instinct, secrets, confusion" },
    { id: 3, name: "The Empress", icon: Heart, element: "Earth", upright: "Abundance, nurture, creation, the body", reversed: "Creative block, over-giving, neglect" },
    { id: 4, name: "The Emperor", icon: Crown, element: "Fire", upright: "Authority, structure, boundaries, protection", reversed: "Rigidity, control, stubbornness" },
    { id: 5, name: "The Hierophant", icon: Anchor, element: "Earth", upright: "Tradition, teaching, belief, belonging", reversed: "Dogma, rebellion, empty ritual" },
    { id: 6, name: "The Lovers", icon: Heart, element: "Air", upright: "Love, union, alignment, a real choice", reversed: "Disharmony, split values, avoidance" },
    { id: 7, name: "The Chariot", icon: Sword, element: "Water", upright: "Willpower, momentum, victory, direction", reversed: "Drift, force, loss of control" },
    { id: 8, name: "Strength", icon: Zap, element: "Fire", upright: "Courage, patience, gentle power, compassion", reversed: "Self-doubt, burnout, raw impulse" },
    { id: 9, name: "The Hermit", icon: Eye, element: "Earth", upright: "Solitude, reflection, searching, guidance", reversed: "Isolation, withdrawal, refusing to look" },
    { id: 10, name: "Wheel of Fortune", icon: RefreshCw, element: "Fire", upright: "Cycles, turning points, fate, movement", reversed: "Resistance, bad timing, repeating loops" },
    { id: 11, name: "Justice", icon: Scale, element: "Air", upright: "Fairness, truth, cause and effect, accountability", reversed: "Imbalance, bias, avoiding the truth" },
    { id: 12, name: "The Hanged Man", icon: Anchor, element: "Water", upright: "Surrender, pause, a new angle, sacrifice", reversed: "Stagnation, delay, needless waiting" },
    { id: 13, name: "Death", icon: Skull, element: "Water", upright: "Endings, transformation, clearing, rebirth", reversed: "Refusing an ending, holding on, limbo" },
    { id: 14, name: "Temperance", icon: Cloud, element: "Fire", upright: "Balance, moderation, patience, blending", reversed: "Excess, impatience, extremes" },
    { id: 15, name: "The Devil", icon: Ghost, element: "Earth", upright: "Attachment, appetite, powerlessness, shadow", reversed: "Breaking free, reclaiming power, clarity" },
    { id: 16, name: "The Tower", icon: Zap, element: "Fire", upright: "Upheaval, revelation, collapse, awakening", reversed: "Averted crisis, fear of change, a slow crack" },
    { id: 17, name: "The Star", icon: Star, element: "Air", upright: "Hope, healing, inspiration, calm", reversed: "Discouragement, lost faith, dimmed light" },
    { id: 18, name: "The Moon", icon: Moon, element: "Water", upright: "Illusion, fear, dreams, the unclear", reversed: "Fears surfacing, fog lifting, truth emerging" },
    { id: 19, name: "The Sun", icon: Sun, element: "Fire", upright: "Joy, success, vitality, clarity", reversed: "A passing cloud, low energy, delay" },
    { id: 20, name: "Judgement", icon: Scale, element: "Fire", upright: "Reckoning, awakening, forgiveness, a call", reversed: "Self-doubt, ignoring the call, regret" },
    { id: 21, name: "The World", icon: Globe, element: "Earth", upright: "Completion, wholeness, arrival, travel", reversed: "Unfinished, no closure, almost there" },
];

/**
 * 小阿卡纳的牌义是模板生成的 —— 五十六张牌不该有五十句手写的话。
 * 每个花色给一个"领域"，点数只决定它是开局、过程还是人物。
 */
const SUIT_THEME: Record<string, string> = {
    Wands: "will and action",
    Cups: "feeling and intuition",
    Swords: "thought and truth",
    Pentacles: "matter and craft",
};

export const generateDeck = (): { majors: CardDefinition[], full: CardDefinition[] } => {
    const suits = [
        { name: "Wands", element: "Fire", icon: Wand2 },
        { name: "Cups", element: "Water", icon: Heart },
        { name: "Swords", element: "Air", icon: Sword },
        { name: "Pentacles", element: "Earth", icon: Coins }
    ];
    const ranks = ["Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Page", "Knight", "Queen", "King"];

    let minors: CardDefinition[] = [];
    let idCounter = 22;

    suits.forEach(suit => {
        const theme = SUIT_THEME[suit.name] ?? "everyday life";

        ranks.forEach(rank => {
            const isCourt = ["Page", "Knight", "Queen", "King"].includes(rank);

            let upright = `${theme}, moving with you`;
            let reversed = `${theme}, held back or overdone`;

            if (rank === "Ace") upright = `A new beginning in ${theme}`;
            if (isCourt) upright = `A person or manner belonging to ${theme}`;

            minors.push({
                id: idCounter++,
                name: `${rank} of ${suit.name}`,
                icon: suit.icon,
                element: suit.element,
                type: 'Minor',
                suit: suit.name,
                rank: rank,
                upright,
                reversed
            });
        });
    });

    return { majors: MAJORS, full: [...MAJORS, ...minors] };
};

export const SPREADS: Spread[] = [
    { 
        id: 'single', 
        name: 'Daily Guidance', 
        enName: 'Daily', 
        icon: Circle, 
        description: 'One card for the theme of today.', 
        cardCount: 1, 
        positions: [{ id: 0, name: "Guidance", desc: "The core energy right now" }], 
        layout: 'single' 
    },
    { 
        id: 'triangle', 
        name: 'The Triangle', 
        enName: 'Triangle', 
        icon: Layout, 
        description: 'The flow of past, present and future.', 
        cardCount: 3, 
        positions: [
            { id: 0, name: "Past", desc: "Roots and experience" }, 
            { id: 1, name: "Present", desc: "Where things stand" }, 
            { id: 2, name: "Future", desc: "Trend and outcome" }
        ], 
        layout: 'row' 
    },
    { 
        id: 'diamond', 
        name: 'The Diamond', 
        enName: 'Diamond', 
        icon: Grid, 
        description: 'A full reading of the situation.', 
        cardCount: 5, 
        positions: [
            { id: 0, name: "Situation", desc: "What is true now" }, 
            { id: 1, name: "Obstacle", desc: "What stands in the way" }, 
            { id: 2, name: "Advice", desc: "What to do with it" }, 
            { id: 3, name: "Foundation", desc: "What lies underneath" }, 
            { id: 4, name: "Outcome", desc: "Where this leads" }
        ], 
        layout: 'diamond' 
    }
];

export const DECKS = generateDeck();
