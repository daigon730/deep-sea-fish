import { Lesson, catchList, introSteps, fishCount, shrimpCount, baskets, basketIds, basketDisplayOrder, destination, shrimpExamples } from './lesson.js';
import { icon, paintIcons } from './icons.js';
import { drawSection } from './section.js';
import { createWorld } from './world.js';
import { createSoundscape } from './soundscape.js';
function el(id) {
    const node = document.getElementById(id);
    if (!node)
        throw new Error('Missing element ' + id);
    return node;
}
const viewer = el('viewer'), canvas = el('world'), diagram = el('diagram');
const cover = el('cover'), controls = el('controls'), feedback = el('feedback');
const sheet = el('sheet'), plate = el('plate'), homeView = el('home-view');
const btn = (id, label, glyph = 'arrow', style = 'primary') => '<button id="' + id + '" class="' + style + '">' + label + icon(glyph) + '</button>';
let lesson = new Lesson(), world;
const sound = createSoundscape();
function updateSoundVisibility() { sound.visible(lesson.stage !== 'done' && (world?.xr.active ? world.xr.visible : !document.hidden)); }
document.addEventListener('visibilitychange', updateSoundVisibility);
window.addEventListener('pagehide', () => sound.visible(false));
window.addEventListener('pageshow', updateSoundVisibility);
let real = true, close = false, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let vrReal = true, showShrimpSizes = false;
function usePhoto() { return world?.xr.active ? vrReal : real; }
let ready = false, loadFailed = false, loadVersion = 0, worldError = false, sectionTime = 0, age = 0;
let transfer;
let lastSorted;
function available() { return lesson.stage === 'sort' && ready && !transfer && lesson.removed.size < lesson.catch.length; }
function speciesOf(item) { return catchList.find(species => species.id === item.species); }
const vrButton = el('vr');
let vrAvailable = false;
let vrStarting = false, vrRetry = false;
function updateVRButton() {
    vrButton.hidden = canvas.hidden || !vrAvailable;
    vrButton.disabled = vrStarting;
    vrButton.textContent = vrStarting ? 'VRの開始を待っています…' : world?.xr.active ? 'VRを閉じる' : vrRetry ? 'VRを再試行' : 'VRで甲板に入る';
}
let focusTransition = false, resumeAfterDialog = false;
const labels = ['intro', 'haul', 'sort', 'done'];
const titles = ['漁の流れを知る', '網が上がる場面を見る', '甲板で選り分ける', '航海をふり返る'];
const stageIcons = ['compass', 'net', 'basket', 'log'];
function announce(text = '') { feedback.textContent = text; if (world?.xr.active)
    updatePanel(); }
function updatePanel() {
    if (!world || (!world.xr.active && !vrAvailable))
        return;
    const buttons = Array.from(controls.querySelectorAll('button:not(:disabled)')).map(b => ({ id: b.id, text: b.classList.contains('bin-choice') ? baskets[b.id].name + '　' + baskets[b.id].range : b.textContent ?? '' }));
    if (available() && lesson.selected !== null)
        buttons.push({ id: 'turn', text: '選んだ1匹を回す' });
    buttons.push({ id: 'sound-toggle', text: sound.muted ? '音を出す' : '消音する' }, { id: 'exit-vr', text: 'VRを閉じる' });
    const grabHelp = available() && lesson.selected === null ? '魚やエビを握り、かごに入れたい場所を指そう。かごの縁が金色に光ったら、握ったボタンを離します。エビの目盛りは1目盛り1 cm。5 cmごとに長い線が出ます。' : '';
    const note = feedback.textContent || grabHelp || controls.querySelector('.status-box p')?.textContent || controls.querySelector('p')?.textContent || '';
    world.xr.setPanel({ title: lesson.stage === 'sort' ? 'かごに仕分けた数　' + lesson.removed.size + ' / ' + lesson.catch.length : el('stage-title').textContent || '', note, buttons });
}
function initWorld() {
    if (world)
        return true;
    try {
        world = createWorld(canvas, { select: selectItem, deposit: (bin, dragged, key, target) => sortCatch('sorted', bin, dragged, key, target), action: act, canHandle: available, reducedMotion: () => reduced, xrChanged: render, audioVisibility: updateSoundVisibility });
        worldError = false;
        return true;
    }
    catch {
        worldError = true;
        return false;
    }
}
function displayPlate(english, title) {
    el('plate-label').textContent = english;
    el('plate-title').textContent = title;
}
function view() {
    const s = lesson.stage, intro = s === 'intro', drawing = intro && lesson.intro !== 0;
    cover.hidden = !(intro && !drawing || s === 'done' || worldError);
    diagram.hidden = !drawing;
    canvas.hidden = !(s === 'haul' || s === 'sort') || worldError;
    homeView.hidden = canvas.hidden || (s === 'sort' && (lesson.selected === null || !!transfer));
    updateVRButton();
    homeView.setAttribute('aria-label', s === 'sort' ? '選んだ生きものを台に戻す' : '視点を正面に戻す');
    homeView.title = homeView.getAttribute('aria-label') || '';
    canvas.setAttribute('aria-label', s === 'sort' ? '生きものを選んでかごへドラッグ。左右キーで個体を選び、1は深海魚、2は小エビ、3は中エビ、4は大エビ' : '甲板の立体表示。ドラッグまたは矢印キーで見回す');
    plate.hidden = !(intro || s === 'done');
    viewer.classList.toggle('depth-section', drawing);
    const part = introSteps[lesson.intro];
    if (intro)
        displayPlate(['NOMAIKE FISHING PORT', 'SETTING THE NET', 'BOTTOM TRAWLING'][lesson.intro], part.heading);
    if (s === 'done')
        displayPlate('NOMAIKE FISHING PORT', '野間池へ、おかえり。');
    el('view-tag').textContent = intro ? (drawing ? '海中の模式図' : '出港の風景') : s === 'done' ? '帰港の風景' : s === 'haul' ? '3D 甲板・船尾' : '3D 甲板・選別台';
    el('figure-note').textContent = intro ? part.caption : s === 'done' ? '漁船と野間池の海を描いたイメージ' : s === 'haul' ? 'ドラッグで見回す　／　教材用の模式船' : '魚は深海魚のかごへ　／　エビは大きさ別に';
    el('frame-count').textContent = intro ? String(lesson.intro + 1).padStart(2, '0') + ' / 03' : s === 'sort' ? '残り ' + (lesson.catch.length - lesson.removed.size) + ' 匹' : '';
    viewer.dataset.stage = s;
    if (world && !canvas.hidden)
        world.draw(s, lesson.haul, age, reduced);
    if (drawing)
        drawSection(diagram, lesson.intro === 2, reduced ? 1 : Math.min(1, sectionTime / 2));
}
const subAction = (id, label, pressed, glyph) => '<button class="mini" id="' + id + '" aria-pressed="' + pressed + '">' + icon(glyph) + label + '</button>';
function introControls() {
    const next = ['網を沈める様子を見る', '網を引く様子を見る', '甲板へ進む'][lesson.intro];
    return '<p>' + introSteps[lesson.intro].text + '</p><ol class="flow">' + introSteps.map((part, i) => {
        const state = i === lesson.intro ? 'active' : i < lesson.intro ? 'past' : '';
        return '<li class="' + state + '" ' + (state === 'active' ? 'aria-current="step"' : '') + '><i>' + (state === 'past' ? icon('check') : i + 1) + '</i>' + part.name + '<small>' + part.tag + '</small></li>';
    }).join('') + '</ol>' + btn('advance', next) + (lesson.intro ? '<button class="quiet" id="back">前の場面に戻る</button>' : '');
}
function haulText() {
    if (lesson.haul === 1)
        return ['網が甲板に届いた', '漁師さんは網の中身を取り出します。漁獲物を冷やし、次の網を引く間にも選別を進めます。'];
    if (lesson.haul >= .68)
        return ['網の袋が見えてきた', 'ふくらんだ網の下の方に、漁獲物が集まっています。'];
    if (lesson.haul >= .30)
        return ['網が海面に近づく', 'ロープが短くなり、海の底から網が近づいてきます。'];
    return ['ロープの先を見てみよう', '網を揚げると、海の下にあった袋が船尾に近づきます。'];
}
function haulControls() {
    const finished = lesson.haul === 1;
    return '<p>甲板からロープをたどって、海面から現れる網を観察しましょう。</p><div class="status-box"><strong id="haul-heading"></strong><p id="haul-caption"></p></div><div class="counter"><span>網の引き揚げ</span><span id="percent"></span></div><div class="progress" role="progressbar" aria-label="網の引き揚げ" aria-valuemin="0" aria-valuemax="100"><span></span></div>' +
        (finished ? btn('start-sort', '選別台へ進む') + btn('replay', 'もう一度見る', 'replay', 'mini') : btn('haul-play', lesson.playing ? '一時停止' : lesson.haul > 0 ? '引き揚げを続ける' : '網を揚げる', lesson.playing ? 'pause' : 'play') + '<button class="quiet" id="haul-step">ひとコマずつ見る</button>');
}
function updateHaul() {
    const [title, desc] = haulText();
    const percent = Math.round(lesson.haul * 100);
    el('haul-heading').textContent = title;
    el('haul-caption').textContent = desc;
    el('percent').textContent = percent + '%';
    const bar = controls.querySelector('.progress');
    bar?.setAttribute('aria-valuenow', String(percent));
    const fill = bar?.firstElementChild;
    if (fill)
        fill.style.width = percent + '%';
}
function sortControls() {
    const count = lesson.removed.size;
    const total = lesson.catch.length;
    const counter = '<div class="counter"><span>かごに仕分けた数</span><strong>' + count + ' / ' + total + ' 匹</strong></div><div class="progress" role="progressbar" aria-label="仕分けた数" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + count + '"><span style="width:' + count / total * 100 + '%"></span></div>';
    if (loadFailed)
        return counter + '<p>漁獲物を読み込めませんでした。初回は教材の保存に接続が必要です。接続を確認して読み直してください。</p>' + btn('retry', '読み直す', 'replay');
    if (!ready)
        return counter + '<p role="status">網に入った生きものを甲板に広げています…</p>';
    if (count === total)
        return counter + '<div class="status-box"><strong>4つのかごに仕分け終わりました。</strong><p>深海魚' + fishCount + '匹とタカエビ' + shrimpCount + '尾が入りました。</p></div>' + btn('finish', '航海の記録を見る');
    const current = lesson.selectedItem;
    let title = '網の中身を広げました', hint = '台の奥の見本と比べよう。タカエビは、ひげを除いた体長で分けます。';
    if (current) {
        title = current.bodyCm === null ? '選んだ1匹を観察しよう' : 'タカエビの体長　' + current.bodyCm + ' cm';
        hint = current.bodyCm === null ? speciesOf(current).hint : 'ひげを除くと ' + current.bodyCm + ' cm。かごに書かれた範囲と比べよう。';
    }
    else if (lastSorted) {
        title = speciesOf(lastSorted).name + 'を「' + baskets[destination(lastSorted)].name + '」へ';
        hint = lastSorted.bodyCm === null ? speciesOf(lastSorted).detail : 'このタカエビの体長は ' + lastSorted.bodyCm + ' cm です。';
    }
    const binButtons = basketDisplayOrder.map(id => {
        const bin = baskets[id], unit = id === 'fish' ? '匹' : '尾';
        return '<button id="' + id + '" class="bin-choice" style="--bin:' + bin.color + '"><span>' + bin.name + '<small>' + lesson.basketCount(id) + unit + '</small></span><span class="bin-range">' + bin.range + '<kbd>' + String(basketIds.indexOf(id) + 1) + '</kbd></span></button>';
    }).join('');
    return counter + '<p>真ん中から1匹選んで、左右のかごに分けよう。魚は左側の「深海魚」へ、エビは体長に合うかごへ。</p>' +
        '<div class="status-box"><strong>' + title + '</strong><p>' + hint + '</p></div>' +
        '<details id="shrimp-sizes"' + (showShrimpSizes ? ' open' : '') + '><summary>タカエビの大きさを見比べる</summary><div class="size-examples">' +
        shrimpExamples.map(({ bin, label, cm }) => '<figure><div><img src="./art/takaebi-example.png" alt="" style="width:' + cm / 15 * 100 + '%"></div><figcaption><b>' + label + '　' + cm + ' cm</b><small>' + baskets[bin].range + '</small></figcaption></figure>').join('') +
        '</div><small>ひげを除いた体長。下段は各かごの範囲です。</small></details>' +
        '<div class="bins" role="group" aria-label="仕分け先のかご">' + binButtons + '</div>' +
        '<div class="subactions">' + subAction('color', usePhoto() ? '輪郭で見る' : '実物色で見る', usePhoto(), 'eye') + subAction('scale', close ? '拡大を戻す' : '選んだ1匹を拡大', close, 'zoom') + '</div>' +
        '<div class="subactions">' + btn('next-item', '順に選ぶ', 'arrow', 'mini') + '<button class="quiet" id="watch">1匹の仕分けを見学</button></div>';
}
function doneControls() {
    const own = lesson.removed.size - lesson.watched.size;
    const records = basketIds.map(id => {
        const bin = baskets[id], unit = id === 'fish' ? '匹' : '尾';
        return '<li><strong>' + bin.name + '</strong><small>' + lesson.basketCount(id) + unit + 'を仕分けた</small></li>';
    });
    const fishRecords = catchList.filter(s => s.id !== 'takaebi').map(s => s.name + lesson.catch.filter(i => i.species === s.id).length + '匹');
    return '<p>自分で仕分けたのは' + own + '匹、見学したのは' + lesson.watched.size + '匹です。</p><ul class="record-list">' + records.join('') + '</ul><p>深海魚の内訳は' + fishRecords.join('、') + 'です。</p>' + btn('restart', 'もう一度、出港する', 'replay');
}
function render() {
    updateSoundVisibility();
    const s = lesson.stage, i = labels.indexOf(s);
    el('stage-total').hidden = s === 'done';
    el('stage-count').textContent = s === 'done' ? '航海完了' : ('STEP 0' + (i + 1));
    el('stage-title').textContent = titles[i];
    el('stage-icon').innerHTML = icon(stageIcons[i]);
    el('log-progress').textContent = i + ' / 3 工程';
    Array.from(el('route').children).forEach((item, n) => {
        item.className = n < i ? 'complete' : n === i ? 'active' : '';
        if (n === i)
            item.setAttribute('aria-current', 'step');
        else
            item.removeAttribute('aria-current');
    });
    controls.innerHTML = worldError && (s === 'haul' || s === 'sort') ? '<p>3D表示を開始できませんでした。ブラウザのグラフィック設定を確認して、再試行してください。</p>' + btn('world-retry', '3D表示を再試行', 'replay') :
        s === 'intro' ? introControls() : s === 'haul' ? haulControls() : s === 'sort' ? sortControls() : doneControls();
    const sizes = controls.querySelector('#shrimp-sizes');
    if (sizes)
        sizes.ontoggle = () => { if (sizes.isConnected)
            showShrimpSizes = sizes.open; };
    if (s === 'haul' && !worldError)
        updateHaul();
    if (s === 'sort' && ready && !worldError) {
        if (lesson.selected === null) {
            controls.querySelectorAll('.bin-choice,#scale').forEach(button => { button.disabled = true; });
        }
        if (transfer)
            controls.querySelectorAll('button').forEach(button => { button.disabled = true; });
        world?.specimens.sync(lesson.selected, lesson.removed, usePhoto(), close);
    }
    viewer.dataset.model = s === 'sort' ? (ready ? 'catch' : loadFailed ? 'error' : 'loading') : '';
    viewer.dataset.selected = lesson.selected === null ? '' : String(lesson.selected);
    view();
    updatePanel();
    if (focusTransition) {
        el('stage-title').focus({ preventScroll: true });
        focusTransition = false;
    }
}
async function loadCatch() {
    if (!world || lesson.stage !== 'sort')
        return;
    const version = ++loadVersion;
    ready = false;
    loadFailed = false;
    render();
    const ok = await world.specimens.load(lesson.catch, usePhoto());
    if (version !== loadVersion || lesson.stage !== 'sort')
        return;
    ready = ok;
    loadFailed = !ok;
    render();
}
function selectItem(key) {
    if (!available() || world?.specimens.busy(key) || !lesson.select(key))
        return false;
    close = false;
    announce('');
    render();
    return true;
}
function recordSort(item, bin, outcome) {
    if (lesson.separate(item.key, bin, outcome) !== 'sorted')
        return false;
    if (outcome === 'sorted')
        sound.sortingResult('correct');
    return true;
}
function commitTransfer() {
    if (!transfer)
        return;
    const { item, basket, outcome, target } = transfer;
    transfer = undefined;
    if (!recordSort(item, basket, outcome))
        return;
    world?.specimens.storeInBasket(item.key, target);
    lastSorted = item;
    close = false;
    announce(speciesOf(item).name + 'を「' + baskets[basket].name + '」に入れました。残り' + (lesson.catch.length - lesson.removed.size) + '匹。');
    render();
}
function sortCatch(outcome, requested, dragged = false, landedKey, target) {
    if (landedKey === undefined && !available())
        return;
    const item = landedKey !== undefined ? lesson.catch[landedKey] : lesson.selectedItem ?? (outcome === 'watched' ? lesson.catch.find(i => !lesson.removed.has(i.key) && !world?.specimens.busy(i.key)) : undefined);
    if (item && (lesson.removed.has(item.key) || world?.specimens.busy(item.key)))
        return;
    if (!item) {
        announce('まず、台の上の生きものを1匹選んでみよう。');
        return;
    }
    const correct = destination(item), bin = requested ?? correct;
    if (bin !== correct) {
        sound.sortingResult('incorrect');
        if (landedKey === undefined) {
            close = false;
            render();
            world?.specimens.restore();
        }
        const hint = item.bodyCm === null ? 'この生きものにはひれがあります。深海魚のかごを探そう。' :
            'このタカエビは ' + item.bodyCm + ' cm。体長に合うエビのかごを選び直そう。';
        announce(hint);
        return;
    }
    if (landedKey !== undefined) {
        if (recordSort(item, bin, outcome)) {
            lastSorted = item;
            announce(speciesOf(item).name + 'を「' + baskets[bin].name + '」に入れました。');
            render();
        }
        return;
    }
    lesson.select(item.key);
    close = false;
    transfer = { item, basket: bin, outcome, time: 0, target };
    render();
    if (reduced || dragged)
        commitTransfer();
}
function act(id) {
    if (id === 'sound-toggle') {
        sound.toggle();
        updatePanel();
        return;
    }
    if (id === 'advance' || id === 'start-sort' || id === 'restart')
        sound.start();
    if (transfer)
        return;
    const refocus = document.activeElement?.id === id;
    announce('');
    switch (id) {
        case 'advance':
            lesson.advanceIntro();
            sectionTime = 0;
            focusTransition = true;
            if (lesson.stage === 'haul')
                initWorld();
            break;
        case 'back':
            lesson.intro = Math.max(0, lesson.intro - 1);
            sectionTime = 0;
            focusTransition = true;
            break;
        case 'haul-play':
            lesson.toggleHaul();
            break;
        case 'haul-step':
            lesson.playing = false;
            lesson.advanceHaul(.25);
            break;
        case 'replay':
            lesson.replayHaul();
            break;
        case 'start-sort':
            lesson.startSort();
            close = false;
            focusTransition = true;
            void loadCatch();
            return;
        case 'world-retry':
            if (initWorld() && lesson.stage === 'sort') {
                void loadCatch();
                return;
            }
            break;
        case 'retry':
            prepareOffline();
            void loadCatch();
            return;
        case 'color':
            if (world?.xr.active)
                vrReal = !vrReal;
            else
                real = !real;
            break;
        case 'scale':
            if (lesson.selected !== null)
                close = !close;
            break;
        case 'previous-item':
        case 'next-item':
            if (available()) {
                lesson.cycle(id === 'next-item' ? 1 : -1);
                close = false;
            }
            break;
        case 'turn':
            if (available() && lesson.selected !== null)
                world?.specimens.rotate(.40);
            return;
        case 'fish':
        case 'small':
        case 'medium':
        case 'large':
            sortCatch('sorted', id);
            return;
        case 'watch':
            sortCatch('watched');
            return;
        case 'finish':
            lesson.finish();
            if (lesson.stage === 'done') {
                focusTransition = true;
                world?.specimens.hide();
                void world?.xr.end();
            }
            break;
        case 'restart':
            lesson = new Lesson();
            lastSorted = undefined;
            ready = false;
            loadFailed = false;
            worldError = false;
            real = true;
            close = false;
            sectionTime = 0;
            focusTransition = true;
            break;
    }
    render();
    if (refocus)
        document.getElementById(id)?.focus({ preventScroll: true });
}
controls.addEventListener('click', event => { const b = event.target.closest('button'); if (b && !b.disabled)
    act(b.id); });
function openSheet(kind) {
    el('sheet-title').textContent = kind === 'sources' ? '漁の資料と映像' : '体験設定';
    const body = el('sheet-body');
    if (kind === 'sources') {
        body.innerHTML = '<h3>野間池のタカエビ漁</h3><p>市の映像では、1分12秒ごろに舷側の網、1分18秒に甲板に揚がった網、1分24秒に手でタカエビを選り分ける様子が見られます。</p><p><a target="_blank" rel="noopener" href="https://www.unmaka373.com/#top-how">南さつま市の漁の映像を開く ↗</a>　<a target="_blank" rel="noopener" href="https://www.unmaka373.com/page-work.php">漁師の仕事と道具 ↗</a></p><h3>甲板と選別の再現範囲</h3><p>2024年8月20日の学校取材映像2本で、港に係留された船の後部甲板と左右の漁具を確認しました。ご本人の沖での操業映像との照合は未了です。台・かご・揚網機の位置と動きは教材用の仮配置です。</p><p>市の資料にはタカエビと深海魚の選別、タカエビの大きさ分けも登場します。この実習は、地域資料に掲載された4種を使い、深海魚を取り分け、タカエビを大きさ別に仕分けます。小8〜10 cm・中11〜13 cm・大14〜16 cm と4つのかごの配置は、観察用に決めた教材内の設定です。タカエビ' + shrimpCount + '尾と深海魚' + fishCount + '匹の内訳は教材用に設定しました。</p><p><a target="_blank" rel="noopener" href="https://note.com/humanproject/n/n65cd4c67adcb">鳳凰高校の野間池取材記録 ↗</a></p>';
    }
    else {
        body.innerHTML = '<label><input id="motion" type="checkbox">波や標本の動きを抑える</label><p>網の引き揚げは「ひとコマずつ見る」でも進められます。選別台では最初から魚とエビの実物色が見られます。「輪郭で見る」を選ぶと、形に集中できます。</p><h3>甲板での操作</h3><p>ドラッグ、または画面を選んで矢印キーを押すと、甲板を見回せます。選別台では生きものをかごへドラッグするか、選んでからかごまたは同じ名前のボタンを押します。「順に選ぶ」や左右の矢印キーで、重なった個体も1匹ずつ選べます。選んだ個体の外をドラッグするかRキーで回転し、1キーで深海魚、2・3・4キーでエビの小・中・大に仕分けます。Enterキーでも深海魚のかごを選べます。</p><p>選別の時間制限はありません。「1匹の仕分けを見学」で、選んだ生きものが入るかごを確かめられます。</p>';
        const box = el('motion');
        box.checked = reduced;
        body.insertAdjacentHTML('beforeend', '<p><a href="./audio/CREDITS.txt" target="_blank" rel="noopener">波音・海鳥・BGMのクレジット ↗</a></p>');
        body.insertAdjacentHTML('afterbegin', '<h3>船上の音量</h3><label>波と海鳥<input type="range" id="sea-volume" min="0" max="100"></label><label>BGM<input type="range" id="music-volume" min="0" max="100"></label><label>仕分けの効果音<input type="range" id="effects-volume" min="0" max="100"></label><label><input type="checkbox" id="audio-muted">すべての音を消す</label>');
        const mute = el('audio-muted');
        mute.checked = sound.muted;
        mute.onchange = () => { sound.toggle(); if (!sound.muted)
            sound.start(); updatePanel(); };
        for (const channel of ['sea', 'music', 'effects']) {
            const slider = el(channel + '-volume');
            slider.value = String(Math.round(sound.volume(channel) * 100));
            slider.oninput = () => { sound.volume(channel, Number(slider.value) / 100); sound.start(); };
        }
        box.onchange = () => { reduced = box.checked; if (reduced && transfer)
            commitTransfer(); };
    }
    resumeAfterDialog = lesson.playing;
    lesson.playing = false;
    sheet.showModal();
}
el('sources').onclick = () => openSheet('sources');
el('settings').onclick = () => openSheet('settings');
el('close-sheet').onclick = () => sheet.close();
sheet.addEventListener('click', e => { if (e.target === sheet) {
    const r = sheet.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        sheet.close();
} });
sheet.addEventListener('close', () => { if (resumeAfterDialog && lesson.stage === 'haul')
    lesson.playing = true; resumeAfterDialog = false; render(); });
homeView.onclick = () => { if (lesson.stage === 'sort') {
    if (transfer)
        return;
    lesson.selected = null;
    close = false;
    announce('');
    render();
}
else
    world?.reset(); };
let last = 0;
function tick(now) {
    const dt = last ? Math.min(.18, (now - last) / 1000) : 0;
    last = now;
    if (!sheet.open && (!document.hidden || world?.xr.active)) {
        age += dt;
        sectionTime += dt;
        if (lesson.stage === 'intro' && lesson.intro > 0 && !reduced && sectionTime < 2.25)
            drawSection(diagram, lesson.intro === 2, reduced ? 1 : Math.min(1, sectionTime / 2));
        if (lesson.stage === 'haul' && lesson.playing) {
            lesson.advanceHaul(dt / 7);
            if (lesson.haul === 1) {
                announce('網が甲板に届きました。');
                focusTransition = true;
                render();
            }
            else
                updateHaul();
        }
        if (transfer) {
            transfer.time += dt;
            const lead = transfer.outcome === 'watched' ? .65 : .08;
            const t = Math.max(0, Math.min(1, (transfer.time - lead) / .58));
            const smooth = t * t * (3 - 2 * t), item = transfer.item;
            const bin = transfer.target ?? baskets[transfer.basket];
            if (t > 0)
                world?.specimens.carry(item.x + (bin.x - item.x) * smooth, item.z + (bin.z - item.z) * smooth);
            if (t === 1)
                commitTransfer();
        }
        if (lesson.stage === 'haul' || lesson.stage === 'sort')
            world?.draw(lesson.stage, lesson.haul, age, reduced);
    }
}
function frame(now) { if (!world?.xr.active)
    tick(now); requestAnimationFrame(frame); }
new ResizeObserver(() => { if (lesson.stage === 'intro' && lesson.intro > 0)
    drawSection(diagram, lesson.intro === 2, reduced ? 1 : Math.min(1, sectionTime / 2)); }).observe(viewer);
async function checkVR() {
    try {
        vrAvailable = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr');
    }
    catch {
        vrAvailable = false;
    }
    updateVRButton();
}
vrButton.onclick = async () => {
    if (!world || vrStarting)
        return;
    if (world.xr.active) {
        await world.xr.end();
        return;
    }
    vrStarting = true;
    vrRetry = false;
    announce('');
    updateVRButton();
    try {
        vrReal = true;
        updatePanel();
        sound.start();
        await world.xr.enter(lesson.stage, tick);
    }
    catch (error) {
        vrRetry = true;
        console.warn('選別台のVR開始', error);
        announce(error instanceof Error ? error.message : 'VRの開始を再試行してください。');
    }
    finally {
        vrStarting = false;
        updateVRButton();
    }
};
navigator.xr?.addEventListener('devicechange', () => { void checkVR(); });
function prepareOffline() {
    if ('serviceWorker' in navigator)
        void navigator.serviceWorker.register('./offline.js', { updateViaCache: 'none' }).catch(() => { });
}
if ('serviceWorker' in navigator) {
    const updating = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (updating && lesson.stage === 'intro' && lesson.intro === 0) {
            location.reload();
            return;
        }
        if (loadFailed && lesson.stage === 'sort')
            void loadCatch();
    });
}
prepareOffline();
paintIcons();
render();
void checkVR();
requestAnimationFrame(frame);
