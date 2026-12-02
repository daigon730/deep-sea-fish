export const sortingTable = { width: 5.06, depth: 2.60, trayWidth: 2.60, trayDepth: 2.24, trayZ: .10, basketDrop: .24 };
const sideX = sortingTable.trayWidth / 2 + .62;
const frontZ = sortingTable.trayZ + .54, backZ = sortingTable.trayZ - .54;
export const baskets = {
    fish: { name: '深海魚', range: '魚3種', x: -sideX, z: frontZ, color: '#245e61' },
    small: { name: 'エビ・小', range: '8〜10 cm', x: -sideX, z: backZ, color: '#335f83' },
    medium: { name: 'エビ・中', range: '11〜13 cm', x: sideX, z: backZ, color: '#895c27' },
    large: { name: 'エビ・大', range: '14〜16 cm', x: sideX, z: frontZ, color: '#914b3f' }
};
export const basketIds = Object.keys(baskets);
// The top rails run around the opening. Both the mesh and input use their outer edges.
export const basketRim = {
    halfX: .546, halfZ: .431, thickness: .052, baseY: 1.015 - sortingTable.basketDrop,
    height: (.226 + .046 / 2) * 1.18,
};
export function basketAt({ x, z }) {
    const id = basketIds.find(id => Math.abs(x - baskets[id].x) <= basketRim.halfX + 1e-7 &&
        Math.abs(z - baskets[id].z) <= basketRim.halfZ + 1e-7);
    if (id)
        return { id, x, z };
}
// Read the deck map from the far edge to the learner, left to right.
export const basketDisplayOrder = [...basketIds].sort((a, b) => baskets[a].z - baskets[b].z || baskets[a].x - baskets[b].x);
export const catchList = [
    { id: 'takaebi', name: 'タカエビ', hint: '体より長く伸びるひげと、おなかの節を探そう。', detail: 'タカエビの標準和名はヒゲナガエビ。長いひげと、節に分かれた体が目印です。' },
    { id: 'akakasago', name: 'アカカサゴ', hint: '背中に、とがったひれが並んでいるよ。', detail: 'アカカサゴの背中には、とがったひれの棘が並んでいます。横から見ると形がよく分かります。' },
    { id: 'kihoubou', name: 'キホウボウ', hint: '頭の横に広がるひれと、その近くの細いひれすじを見てみよう。', detail: 'キホウボウの胸びれの近くには、脚のように離れたひれすじがあります。エビの脚と見比べてみましょう。' },
    { id: 'sumikuiuo', name: 'スミクイウオ', hint: '頭の大きな口と、背中や尾のひれに注目しよう。', detail: 'スミクイウオは銀色の体と大きな口をもつ魚です。野間池のタカエビ漁でも一緒に揚がります。' }
];
export const introSteps = [
    { name: '漁場へ向かう', tag: '出港', heading: '野間池から、海へ。', caption: '野間池の沖をゆく漁船のイメージ', text: '鹿児島県南さつま市の野間池は、タカエビ漁の港です。船は夜のうちに港を出て、日の出に合わせて沖の漁場へ向かいます。' },
    { name: '網を沈める', tag: '投網', heading: '網は、海の底へ。', caption: '海底へ網を下ろす様子の模式図', text: '漁場に着くと、網を海に入れます。タカエビがすむのは、光が届きにくい深い海の底です。' },
    { name: '海底に沿って引く', tag: '曳網', heading: '船の動きで、網を引く。', caption: '船が網を引く様子の模式図', text: '船が進むと、ロープの先の網が海底近くを進みます。袋のような網には、タカエビといっしょに深海魚も入ります。' }
];
export const shrimpExamples = [
    { bin: 'small', label: '小', cm: 9 }, { bin: 'medium', label: '中', cm: 12 }, { bin: 'large', label: '大', cm: 15 },
];
export const shrimpDisplayLength = (cm) => cm * .036;
export const shrimpCount = 60;
const fishPerSpecies = [['akakasago', 15], ['kihoubou', 10], ['sumikuiuo', 15]];
export const fishCount = fishPerSpecies.reduce((total, [, count]) => total + count, 0);
export function destination(item) {
    if (item.bodyCm === null)
        return 'fish';
    if (item.bodyCm < 11)
        return 'small';
    return item.bodyCm < 14 ? 'medium' : 'large';
}
export function makeCatch(random = Math.random) {
    const species = [
        ...Array(shrimpCount).fill('takaebi'),
        ...fishPerSpecies.flatMap(([id, count]) => Array(count).fill(id))
    ];
    for (let i = species.length - 1; i > 0; i--) {
        const other = Math.floor(random() * (i + 1));
        const value = species[i];
        species[i] = species[other];
        species[other] = value;
    }
    const items = [];
    const rotation = random() * Math.PI * 2;
    let fishIndex = 0, shrimpIndex = 0;
    for (const [key, id] of species.entries()) {
        // Sample a loose oval mound. Reserve space between bodies while allowing
        // tails, fins and long antennae to overlap in different directions.
        let x = 0, z = 0, bestGap = -1;
        for (let attempt = 0; attempt < 64; attempt++) {
            const direction = id === 'takaebi' ? random() * Math.PI * 2 : rotation + (fishIndex % 4 + random()) * Math.PI / 2;
            const radius = Math.pow(random(), .62);
            const cx = .89 * radius * Math.cos(direction), cz = sortingTable.trayZ + .71 * radius * Math.sin(direction);
            let gap = Infinity;
            for (const item of items)
                gap = Math.min(gap, (cx - item.x) ** 2 + (cz - item.z) ** 2);
            if (gap > bestGap) {
                x = cx;
                z = cz;
                bestGap = gap;
            }
            if (bestGap >= .122 ** 2)
                break;
        }
        if (id !== 'takaebi')
            fishIndex++;
        // Each size occurs twenty times. The same body measurement drives both
        // the 3D scale and the teaching grade, including when the view is enlarged.
        const bodyCm = id === 'takaebi' ? 8 + 3 * (shrimpIndex++ % 3) + Math.floor(random() * 3) : null;
        const length = bodyCm === null ? .36 + random() * .08 : shrimpDisplayLength(bodyCm);
        items.push({ key, species: id, x, z, angle: random() * Math.PI * 2, length, bodyCm });
    }
    return items;
}
export class Lesson {
    stage = 'intro';
    intro = 0;
    haul = 0;
    playing = false;
    catch;
    removed = new Set();
    watched = new Set();
    selectionOrder;
    lastSeparated = null;
    selected = null;
    constructor(random = Math.random) {
        this.catch = makeCatch(random);
        this.selectionOrder = [...this.catch].sort((a, b) => a.z - b.z || a.x - b.x).map(item => item.key);
    }
    get selectedItem() { return this.selected === null ? undefined : this.catch[this.selected]; }
    select(key) {
        if (this.stage !== 'sort' || !this.catch[key] || this.removed.has(key))
            return false;
        this.selected = key;
        return true;
    }
    cycle(direction) {
        if (this.stage !== 'sort')
            return;
        const order = this.selectionOrder;
        const anchor = this.selected ?? this.lastSeparated;
        let index = anchor === null ? (direction > 0 ? -1 : 0) : order.indexOf(anchor);
        for (let step = 0; step < order.length; step++) {
            index = (index + direction + order.length) % order.length;
            if (this.select(order[index]))
                return;
        }
    }
    nextItem() { return this.catch.find(item => !this.removed.has(item.key)); }
    basketCount(basket) {
        let count = 0;
        for (const key of this.removed)
            if (destination(this.catch[key]) === basket)
                count++;
        return count;
    }
    separate(key, basket, outcome) {
        if (this.stage !== 'sort' || !this.catch[key] || this.removed.has(key))
            return 'unavailable';
        if (destination(this.catch[key]) !== basket)
            return 'wrong';
        this.removed.add(key);
        this.lastSeparated = key;
        if (outcome === 'watched')
            this.watched.add(key);
        if (this.selected === key)
            this.selected = null;
        return 'sorted';
    }
    finish() {
        if (this.stage === 'sort' && this.removed.size === this.catch.length)
            this.stage = 'done';
    }
    advanceIntro() {
        if (this.stage !== 'intro')
            return;
        if (this.intro < introSteps.length - 1)
            this.intro++;
        else
            this.stage = 'haul';
    }
    toggleHaul() {
        if (this.stage !== 'haul' || this.haul >= 1)
            return;
        this.playing = !this.playing;
    }
    advanceHaul(amount) {
        if (this.stage !== 'haul' || !Number.isFinite(amount) || amount < 0)
            return;
        this.haul = Math.min(1, this.haul + amount);
        if (this.haul === 1)
            this.playing = false;
    }
    replayHaul() {
        if (this.stage !== 'haul')
            return;
        this.haul = 0;
        this.playing = false;
    }
    startSort() {
        if (this.stage === 'haul' && this.haul === 1)
            this.stage = 'sort';
    }
}
