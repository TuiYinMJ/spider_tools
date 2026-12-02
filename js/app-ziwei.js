/* ============================================================
   紫微斗数 UI 控制器（引擎见 js/ziwei.js）
   天地人三盘切换 · 4×4标准方盘 · 三方四正/暗合高亮 · 四化飞星追踪 · 运限推演
   ============================================================ */
(function () {
'use strict';

var Z = window.ZiweiApp;
var B = window.BaziApp;

function $(id) { return document.getElementById(id); }
function esc(s) { return window.AppShared ? window.AppShared.esc(s) : String(s == null ? '' : s); }

var zwState = {
    chart: null,
    plate: 'tian',      // 'tian' | 'di' | 'ren'
    subTab: 'chart',    // 'chart' | 'patterns' | 'flying' | 'dynamic'
    mobileLayout: 'compact', // 'compact' (4x4方盘) | 'cards' (顺序宫卡)
    selectedIdx: null,
    siHuaSchool: 'mainstream',
    leapRule: 'mid',
    yearBoundary: 'lunar',
    dynYear: new Date(Date.now() + 8 * 3600000).getUTCFullYear(),
    dynMonth: new Date(Date.now() + 8 * 3600000).getUTCMonth() + 1,
    dynDay: new Date(Date.now() + 8 * 3600000).getUTCDate(),
    dynHourIdx: 6
};

var GRID_ORDER = [5, 6, 7, 8, 4, 'CENTER', 9, 3, 10, 2, 1, 0, 11];
var GOOD_MINORS = { 左辅: 1, 右弼: 1, 文昌: 1, 文曲: 1, 天魁: 1, 天钺: 1, 禄存: 1, 天马: 1 };

function buildZiweiFromForm() {
    var f = window.AppShared ? window.AppShared.readForm() : null;
    if (!f || !f.date) {
        zwState.chart = null;
        renderZiwei();
        return;
    }
    try {
        var dt = f.date + (f.hourUnknown ? '' : ' ' + f.time);
        var birth = B.parseBirthInput(dt, f.shichen, {
            calendar: f.calendar, leap: f.leap, tz: f.tz, longitude: f.lon,
            trueSolar: f.trueSolar, ziSchool: f.ziSchool, hourUnknown: f.hourUnknown, dst: f.dst
        });
        birth.gender = f.gender;
        birth.name = f.name;
        zwState.chart = Z.buildChart(birth, {
            gender: f.gender,
            name: f.name,
            ziSchool: f.ziSchool,
            leapRule: zwState.leapRule,
            yearBoundary: zwState.yearBoundary,
            siHuaSchool: zwState.siHuaSchool
        });
        if (zwState.selectedIdx == null) zwState.selectedIdx = zwState.chart.mingIdx;
    } catch (err) {
        zwState.chart = null;
    }
    renderZiwei();
}

function starHtml(st) {
    var cls = st.category === 'borrowed' ? 'zw-borrowed' : 'zw-major';
    var hua = st.birthHua ? '<span class="zw-hua zw-hua-' + esc(st.birthHua) + '">' + esc(st.birthHua) + '</span>' : '';
    var selfH = st.selfHua ? '<span class="zw-self-hua" style="color:var(--cinnabar)" title="本宫天干自化' + esc(st.selfHua) + '">自' + esc(st.selfHua) + '</span>' : '';
    var br = st.brightness ? '<span class="zw-bright">' + esc(st.brightness) + '</span>' : '';
    return '<span class="' + cls + '">' + (st.category === 'borrowed' ? '借' : '') + esc(st.name) + br + hua + selfH + '</span>';
}

function minorHtml(st) {
    var isGood = !!GOOD_MINORS[st.name];
    var hua = st.birthHua ? '<span class="zw-hua zw-hua-' + esc(st.birthHua) + '">' + esc(st.birthHua) + '</span>' : '';
    var selfH = st.selfHua ? '<span class="zw-self-hua" style="color:var(--cinnabar)">自' + esc(st.selfHua) + '</span>' : '';
    return '<span class="' + (isGood ? '' : 'zw-sha') + '">' + esc(st.name) + (st.brightness ? '(' + esc(st.brightness) + ')' : '') + hua + selfH + '</span>';
}

function renderPalaceCell(chart, p, dyn) {
    var selP = chart.palaces[zwState.selectedIdx != null ? zwState.selectedIdx : chart.mingIdx];
    var isSel = p.index === selP.index;
    var isDui = p.index === selP.duiGongIdx;
    var isSf = !isSel && !isDui && selP.sanFang.indexOf(p.index) !== -1;
    var isAnHe = !isSel && p.index === selP.anHeIdx;

    var cls = 'zw-cell'
        + (isSel ? ' is-selected' : '')
        + (isDui ? ' is-duigong' : '')
        + (isSf ? ' is-sanfang' : '')
        + (isAnHe ? ' is-anhe' : '');

    var majors = (p.majorStars.length ? p.majorStars : p.borrowedMajor).map(starHtml).join(' ');
    var minors = p.minorStars.map(minorHtml).join(' ');
    var miscs = p.miscStars.slice(0, 6).map(function (s) { return esc(s.name); }).join(' · ');

    var diMap = chart.threePlates.di.map[p.index];
    var primaryName = zwState.plate === 'di' ? diMap.diName : p.name;
    var subName = zwState.plate === 'di' ? ('天·' + p.name) : '';

    var dynTags = '';
    if (zwState.plate === 'ren' || dyn) {
        if (dyn.daXian.palaceIdx === p.index) dynTags += '<span class="zw-badge zw-badge-dyn">大限</span> ';
        if (dyn.xiaoXian.palaceIdx === p.index) dynTags += '<span class="zw-badge">小限</span> ';
        if (dyn.liuNian.palaceIdx === p.index) dynTags += '<span class="zw-badge zw-badge-ming">' + dyn.year + '岁</span> ';
        if (dyn.liuYue.palaceIdx === p.index) dynTags += '<span class="zw-badge">流月</span> ';
    }

    var badges = '';
    if (p.isMing) badges += '<span class="zw-badge zw-badge-ming">命</span>';
    if (p.isShen) badges += '<span class="zw-badge zw-badge-shen">身</span>';
    if (p.isLaiYin) badges += '<span class="zw-badge" style="border-color:var(--cinnabar);color:var(--cinnabar)">来因</span>';

    return '<div class="' + cls + '" data-zw-idx="' + p.index + '">' +
        '<div>' +
            '<div class="zw-stars-top">' + (majors || '<span class="zw-borrowed">空宫</span>') + '</div>' +
            (minors ? '<div class="zw-minors">' + minors + '</div>' : '') +
            (miscs ? '<div class="zw-misc">' + miscs + '</div>' : '') +
        '</div>' +
        '<div>' +
            (dynTags ? '<div style="margin-bottom:4px">' + dynTags + '</div>' : '') +
            '<div style="font-size:11px;color:var(--ink-faint);display:flex;justify-content:space-between">' +
                '<span>' + esc(p.changSheng) + ' · ' + esc(p.boShi) + '</span>' +
                '<span>大限 ' + esc(p.daXian ? p.daXian.label : '') + '</span>' +
            '</div>' +
            '<div class="zw-cell-foot">' +
                '<span class="zw-gz">' + esc(p.ganzhi) + '</span>' +
                '<span class="zw-pname">' + esc(primaryName) + (subName ? '<small style="color:var(--ink-faint);font-weight:400">(' + esc(subName) + ')</small>' : '') + '</span>' +
                '<span>' + badges + '</span>' +
            '</div>' +
        '</div>' +
    '</div>';
}

function renderCenterBox(chart, dyn) {
    var m = chart.meta;
    var tp = chart.threePlates;
    var activePlate = tp[zwState.plate];
    return '<div class="zw-center">' +
        '<div>' +
            '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px">' +
                '<b style="font-size:17px;letter-spacing:2px;color:var(--cinnabar)">' + esc(m.name) + ' · ' + esc(m.genderText) + '</b>' +
                '<span class="tag">' + esc(m.juName) + ' · ' + (m.clockwise ? '阳顺阴逆顺行' : '逆行') + '</span>' +
            '</div>' +
            '<div style="font-size:12.5px;color:var(--ink-soft);margin-top:6px">' +
                '<div>' + esc(m.lunarText) + ' · ' + esc(m.hourZhi) + '时（' + esc(m.siHuaSchoolLabel) + '）</div>' +
                '<div>命主 <b>' + esc(m.mingZhu) + '</b> ｜ 身主 <b>' + esc(m.shenZhu) + '</b> ｜ 来因 <b>' + esc(m.laiYinName) + '</b></div>' +
                '<div>生年四化：<b>' + esc(m.birthSiHua.join(' · ')) + '</b></div>' +
            '</div>' +
        '</div>' +
        '<div style="background:var(--paper-deep);padding:8px 10px;border-radius:6px;margin:8px 0">' +
            '<div style="font-weight:700;color:var(--cinnabar)">' + esc(activePlate.title) + ' — ' + esc(activePlate.anchor) + '</div>' +
            '<div style="font-size:12px;color:var(--ink-soft);margin-top:2px">' + esc(activePlate.desc) + '</div>' +
            (zwState.plate === 'di' ? '<div style="font-size:12px;margin-top:4px">' + esc(tp.di.meaning) + '</div>' : '') +
            (zwState.plate === 'ren' ? '<div style="font-size:12px;margin-top:4px">' + esc(tp.ren.laiYinRole) + '</div>' : '') +
        '</div>' +
        '<div style="font-size:12px;color:var(--ink-soft);display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px">' +
            '<span>' + dyn.year + '年（' + dyn.nominalAge + '岁）· 限【' + esc(dyn.daXian.palaceName) + '】· 太岁【' + esc(dyn.liuNian.palaceName) + '】</span>' +
            '<span>动态评：<b style="color:var(--cinnabar)">' + dyn.score + '分（' + esc(dyn.level) + '）</b></span>' +
        '</div>' +
    '</div>';
}

function renderSelectedInspector(chart) {
    var idx = zwState.selectedIdx != null ? zwState.selectedIdx : chart.mingIdx;
    var p = chart.palaces[idx];
    var reading = chart.palaceReadings.filter(function (x) { return x.index === idx; })[0];
    var sfNames = p.sanFang.map(function (i) { return chart.palaces[i].name + '(' + chart.palaces[i].zhi + ')'; }).join(' · ');
    var ahP = chart.palaces[p.anHeIdx];

    var html = '<div class="card" id="zwInspector"><h2>宫位飞星与星情透视 · ' + esc(p.name) + '（' + esc(p.ganzhi) + '）</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">宫职：' + esc(p.domain) + ' ｜ 三方四正：' + esc(sfNames) + ' ｜ 暗合宫：' + esc(ahP.name + '(' + ahP.zhi + ')') + '</p>' +
        (reading ? '<p style="margin-top:8px;font-size:14.5px">' + esc(reading.reading) + '</p>' : '') +
        '<div class="dyn-compare-grid" style="margin-top:12px">' +
        '<div><h3>本宫天干（' + esc(p.gan) + '）飞出四化</h3><div class="rel-list">' +
        p.flyOut.map(function (f) {
            return '<div class="rel-item"><span class="zw-hua zw-hua-' + esc(f.type) + '">化' + esc(f.type) + '</span>' +
                '<span class="rel-pair">' + esc(f.star) + '</span>' +
                '<span class="rel-note">飞入 <b>' + esc(f.toName) + '</b>' +
                (f.isSelf ? '（离心自化）' : (f.isOpposite ? '（向心照本）' : '')) +
                (f.type === '忌' && !f.isSelf ? ' · 冲【' + esc(f.chongName) + '】' : '') + '</span></div>';
        }).join('') + '</div></div>' +
        '<div><h3>外宫飞入本宫四化</h3><div class="rel-list">' +
        (p.flyIn.length ? p.flyIn.map(function (f) {
            return '<div class="rel-item"><span class="zw-hua zw-hua-' + esc(f.type) + '">化' + esc(f.type) + '</span>' +
                '<span class="rel-pair">' + esc(f.star) + '</span>' +
                '<span class="rel-note">由 <b>' + esc(f.fromName) + '</b> 飞入本宫' + (f.isSelf ? '（自化）' : '') + '</span></div>';
        }).join('') : '<p style="font-size:13px;color:var(--ink-faint)">暂无外宫四化直入本宫。</p>') +
        '</div></div></div></div>';
    return html;
}

function renderPatternsAndReadings(chart) {
    var html = '<div class="card"><h2>经典格局自动判定</h2><div class="rel-list">' +
        chart.patterns.map(function (pat) {
            var lv = pat.nature === '吉' ? 'lv-good' : (pat.nature === '防' ? 'lv-bad' : 'lv-mid');
            return '<div class="rel-item"><span class="lv-tag ' + lv + '">' + esc(pat.nature) + '</span>' +
                '<span class="rel-pair">' + esc(pat.name) + '</span><span class="rel-note">' + esc(pat.desc) + '</span></div>';
        }).join('') + '</div></div>';

    html += '<div class="card"><h2>天地人三盘同参</h2>' +
        '<div class="advice-card"><div class="advice-kicker">天盘 · 先天宿命底盘</div><div class="advice-title">' + esc(chart.threePlates.tian.anchor) + '</div><div class="advice-body">' + esc(chart.summary) + '</div></div>' +
        '<div class="advice-card"><div class="advice-kicker">地盘 · 身宫后天行动力</div><div class="advice-title">身居' + esc(chart.threePlates.di.shenPalaceName) + '</div><div class="advice-body">' + esc(chart.threePlates.di.meaning) + '</div></div>' +
        '<div class="advice-card"><div class="advice-kicker">人盘 · 钦天来因因果</div><div class="advice-title">' + esc(chart.threePlates.ren.anchor) + '</div><div class="advice-body">' + esc(chart.threePlates.ren.laiYinRole) + '</div></div>' +
        '</div>';

    html += '<div class="card"><h2>十二人事宫全览</h2><div class="tbl-wrap"><table><thead><tr><th>宫位</th><th>干支</th><th>主星与庙旺</th><th>生年四化</th><th>评分</th><th>星情评析</th></tr></thead><tbody>' +
        chart.palaceReadings.map(function (pr) {
            return '<tr><td><b>' + esc(pr.name) + '</b></td><td class="gz-cell">' + esc(pr.ganzhi) + '</td>' +
                '<td>' + esc(pr.starsText) + '</td><td>' + esc(pr.huasText) + '</td>' +
                '<td><span class="lv-tag ' + (pr.score >= 75 ? 'lv-good' : pr.score >= 60 ? 'lv-mid' : 'lv-bad') + '">' + pr.score + ' · ' + esc(pr.grade) + '</span></td>' +
                '<td class="note-cell">' + esc(pr.reading) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    return html;
}

function renderFlyingMatrix(chart) {
    var fly = chart.flyingAnalysis;
    var html = '<div class="card"><h2>生年四化与来因核心</h2>' +
        '<p style="font-size:13.5px;color:var(--ink-soft)">' + esc(chart.threePlates.ren.laiYinRole) + '</p>' +
        '<div class="rel-list" style="margin-top:10px">' +
        fly.birthHuaLocations.map(function (x) {
            return '<div class="rel-item"><span class="zw-hua zw-hua-' + esc(x.type) + '">生年化' + esc(x.type) + '</span>' +
                '<span class="rel-pair">' + esc(x.star) + '</span><span class="rel-note">' + esc(x.text) + '</span></div>';
        }).join('') + '</div>' +
        (fly.highlights.length ? '<h3>核心飞星吉凶引动</h3><div class="rel-list">' + fly.highlights.map(function (h) {
            return '<div class="rel-item"><span class="rel-type">' + esc(h.tag) + '</span><span class="rel-note">' + esc(h.text) + '</span></div>';
        }).join('') + '</div>' : '') + '</div>';

    html += '<div class="card"><h2>十二宫飞星四化总表</h2><div class="tbl-wrap"><table><thead><tr><th>发射宫</th><th>天干</th><th>化禄 ↗</th><th>化权 ↗</th><th>化科 ↗</th><th>化忌 ↗（冲宫）</th></tr></thead><tbody>' +
        chart.palaces.slice().sort(function (a, b) { return a.order - b.order; }).map(function (p) {
            return '<tr><td><b>' + esc(p.name) + '</b>(' + esc(p.zhi) + ')</td><td>' + esc(p.gan) + '</td>' +
                p.flyOut.map(function (f) {
                    var note = f.star + ' → ' + f.toName + (f.isSelf ? '(自化)' : '') + (f.type === '忌' && !f.isSelf ? '(冲' + f.chongName + ')' : '');
                    return '<td class="note-cell">' + esc(note) + '</td>';
                }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';
    return html;
}

function renderDynamicTab(chart, dyn) {
    var html = '<div class="card"><h2>大限 × 小限 × 流年 × 斗君流月 × 流日流时</h2>' +
        '<div class="dyn-controls">' +
        '<label class="field"><span class="field-label">流年公历年</span><input type="number" id="zwDynYear" min="1900" max="2100" value="' + zwState.dynYear + '"></label>' +
        '<label class="field"><span class="field-label">流月（正月=1..腊月=12）</span><input type="number" id="zwDynMonth" min="1" max="12" value="' + zwState.dynMonth + '"></label>' +
        '<label class="field"><span class="field-label">流日（1..30）</span><input type="number" id="zwDynDay" min="1" max="30" value="' + zwState.dynDay + '"></label>' +
        '<label class="field"><span class="field-label">流时</span><select id="zwDynHour">' +
        Z.ZHI.map(function (z, i) { return '<option value="' + i + '"' + (zwState.dynHourIdx === i ? ' selected' : '') + '>' + z + '时</option>'; }).join('') +
        '</select></label></div>' +
        '<div class="info-grid">' +
        '<div><span class="ik">虚岁</span><b>' + dyn.nominalAge + '岁</b></div>' +
        '<div><span class="ik">大限命宫</span><b>' + esc(dyn.daXian.palaceName + '（' + dyn.daXian.ganzhi + '，' + dyn.daXian.range + '）') + '</b></div>' +
        '<div><span class="ik">小限宫</span><b>' + esc(dyn.xiaoXian.palaceName + '（' + dyn.xiaoXian.zhi + '）') + '</b></div>' +
        '<div><span class="ik">流年太岁</span><b>' + esc(dyn.liuNianGanZhi + ' · ' + dyn.liuNian.palaceName) + '</b></div>' +
        '<div><span class="ik">流年斗君</span><b>' + esc(dyn.douJun.palaceName + '（' + dyn.douJun.zhi + '）') + '</b></div>' +
        '<div><span class="ik">流月宫</span><b>' + esc(dyn.liuYueGanZhi + ' · ' + dyn.liuYue.palaceName) + '</b></div>' +
        '<div><span class="ik">流日宫</span><b>' + esc(dyn.liuRi.palaceName + '（' + dyn.liuRi.zhi + '）') + '</b></div>' +
        '<div><span class="ik">流时宫</span><b>' + esc(dyn.liuShi.palaceName + '（' + dyn.liuShi.zhi + '）') + '</b></div>' +
        '</div>' +
        '<p style="margin-top:12px;font-size:15px">运限叠宫综合评价：<b style="color:var(--cinnabar);font-size:20px">' + dyn.score + '分</b> <span class="lv-tag ' + (dyn.score >= 70 ? 'lv-good' : dyn.score >= 50 ? 'lv-mid' : 'lv-bad') + '">' + esc(dyn.level) + '</span></p>' +
        '<h3>大限 · 流年 · 流月四化叠飞</h3>' +
        '<div class="tag-row">' +
        dyn.dxHua.concat(dyn.lnHua, dyn.lyHua).map(function (h) {
            return '<span class="tag"><span class="zw-hua zw-hua-' + esc(h.type) + '">' + esc(h.label) + '</span> ' + esc(h.star) + ' → ' + esc(h.palaceName) + '</span>';
        }).join('') + '</div>' +
        '<h3>流年流曜（禄羊陀马鸾喜）</h3>' +
        '<div class="tag-row">' + dyn.liuYao.map(function (y) {
            return '<span class="tag">' + esc(y.name) + '在' + esc(y.palaceName) + '(' + esc(y.zhi) + ')</span>';
        }).join('') + '</div>' +
        '<h3>三代叠加提示</h3>' +
        (dyn.alerts.length ? '<ul style="font-size:13.5px;color:var(--ink-soft);margin-left:18px">' + dyn.alerts.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '<p style="font-size:13px;color:var(--ink-faint)">当前运限四化平和过渡，可参照各宫星情循序推进。</p>') +
        '</div>';
    return html;
}

function renderZiwei() {
    var mount = $('ziweiMount');
    if (!mount) return;
    if (!zwState.chart) {
        mount.innerHTML = '<div class="empty-state"><div class="empty-seal" aria-hidden="true">紫微</div>' +
            '<p>请先在上方录入生辰并点击「全盘推演」（或点击「此刻 / 示例生辰」）。</p>' +
            '<p class="empty-sub">天盘命宫 · 地盘身宫 · 人盘来因与运限叠宫 · 十二宫飞星四化</p></div>';
        return;
    }

    var chart = zwState.chart;
    var dyn = Z.computeDynamicPeriod(chart, {
        year: zwState.dynYear, month: zwState.dynMonth, day: zwState.dynDay, hourZhiIdx: zwState.dynHourIdx
    });

    var toolbar = '<div class="card" style="padding:16px 20px"><div class="zw-toolbar">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<span class="field-label">三盘视角</span>' +
            '<div class="seg" id="zwPlateSeg">' +
                '<button type="button" class="seg-btn' + (zwState.plate === 'tian' ? ' active' : '') + '" data-zp="tian">天盘(命宫)</button>' +
                '<button type="button" class="seg-btn' + (zwState.plate === 'di' ? ' active' : '') + '" data-zp="di">地盘(身宫)</button>' +
                '<button type="button" class="seg-btn' + (zwState.plate === 'ren' ? ' active' : '') + '" data-zp="ren">人盘(运限叠宫)</button>' +
            '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<span class="field-label">盘面视图</span>' +
            '<div class="seg" id="zwLayoutSeg">' +
                '<button type="button" class="seg-btn' + (zwState.mobileLayout === 'compact' ? ' active' : '') + '" data-zm="compact">四方标准盘</button>' +
                '<button type="button" class="seg-btn' + (zwState.mobileLayout === 'cards' ? ' active' : '') + '" data-zm="cards">顺序列卡</button>' +
            '</div>' +
        '</div>' +
        '<div class="zw-selects" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<select id="zwSiHuaSchool" title="四化流派">' +
                '<option value="mainstream"' + (zwState.siHuaSchool === 'mainstream' ? ' selected' : '') + '>全书主流四化</option>' +
                '<option value="zhongzhou"' + (zwState.siHuaSchool === 'zhongzhou' ? ' selected' : '') + '>中州派(庚天府科)</option>' +
                '<option value="qintian"' + (zwState.siHuaSchool === 'qintian' ? ' selected' : '') + '>钦天飞星(庚相壬府)</option>' +
            '</select>' +
            '<select id="zwLeapRule" title="闰月流派">' +
                '<option value="mid"' + (zwState.leapRule === 'mid' ? ' selected' : '') + '>闰月15日前归上月</option>' +
                '<option value="prev"' + (zwState.leapRule === 'prev' ? ' selected' : '') + '>闰月全归上月</option>' +
                '<option value="next"' + (zwState.leapRule === 'next' ? ' selected' : '') + '>闰月全归下月</option>' +
            '</select>' +
            '<select id="zwYearBound" title="换年分界">' +
                '<option value="lunar"' + (zwState.yearBoundary === 'lunar' ? ' selected' : '') + '>农历正月初一换年</option>' +
                '<option value="lichun"' + (zwState.yearBoundary === 'lichun' ? ' selected' : '') + '>立春换年(子平合参)</option>' +
            '</select>' +
        '</div>' +
    '</div>' +
    '<div class="tabs" id="zwSubTabs" style="position:static;margin-top:8px">' +
        '<button type="button" class="tab' + (zwState.subTab === 'chart' ? ' active' : '') + '" data-zt="chart">标准方盘与飞星</button>' +
        '<button type="button" class="tab' + (zwState.subTab === 'patterns' ? ' active' : '') + '" data-zt="patterns">格局天地人星情</button>' +
        '<button type="button" class="tab' + (zwState.subTab === 'flying' ? ' active' : '') + '" data-zt="flying">四化飞星总表</button>' +
        '<button type="button" class="tab' + (zwState.subTab === 'dynamic' ? ' active' : '') + '" data-zt="dynamic">大限流年斗君推演</button>' +
    '</div></div>';

    var body = '';
    if (zwState.subTab === 'chart') {
        var gridCls = 'zw-grid ' + (zwState.mobileLayout === 'cards' ? 'zw-mode-cards' : 'zw-mode-compact');
        var listItems = zwState.mobileLayout === 'cards'
            ? ['CENTER'].concat(chart.palaces.slice().sort(function (a, b) { return a.order - b.order; }).map(function (p) { return p.index; }))
            : GRID_ORDER;
        var gridHtml = '<div class="' + gridCls + '">' + listItems.map(function (item) {
            if (item === 'CENTER') return renderCenterBox(chart, dyn);
            return renderPalaceCell(chart, chart.palaces[item], dyn);
        }).join('') + '</div>';
        body = '<div class="card" style="padding:12px">' + gridHtml +
            '<p style="font-size:12px;color:var(--ink-faint);margin-top:8px">点击任意宫位高亮【三方四正（绿）】【对宫（蓝虚）】【暗合宫（黄）】并追踪该宫飞星四化去向（下方看详情）。</p></div>' +
            renderSelectedInspector(chart);
    } else if (zwState.subTab === 'patterns') {
        body = renderPatternsAndReadings(chart);
    } else if (zwState.subTab === 'flying') {
        body = renderFlyingMatrix(chart);
    } else {
        body = renderDynamicTab(chart, dyn);
    }

    mount.innerHTML = toolbar + body;

    /* 绑定事件 */
    document.querySelectorAll('#zwPlateSeg .seg-btn').forEach(function (b) {
        b.addEventListener('click', function () { zwState.plate = b.dataset.zp; renderZiwei(); });
    });
    document.querySelectorAll('#zwLayoutSeg .seg-btn').forEach(function (b) {
        b.addEventListener('click', function () { zwState.mobileLayout = b.dataset.zm; renderZiwei(); });
    });
    document.querySelectorAll('#zwSubTabs .tab').forEach(function (t) {
        t.addEventListener('click', function () { zwState.subTab = t.dataset.zt; renderZiwei(); });
    });
    ['zwSiHuaSchool', 'zwLeapRule', 'zwYearBound'].forEach(function (id) {
        $(id).addEventListener('change', function () {
            zwState.siHuaSchool = $('zwSiHuaSchool').value;
            zwState.leapRule = $('zwLeapRule').value;
            zwState.yearBoundary = $('zwYearBound').value;
            buildZiweiFromForm();
        });
    });
    document.querySelectorAll('[data-zw-idx]').forEach(function (cell) {
        cell.addEventListener('click', function () {
            zwState.selectedIdx = Number(cell.dataset.zwIdx);
            renderZiwei();
        });
    });
    if (zwState.subTab === 'dynamic') {
        ['zwDynYear', 'zwDynMonth', 'zwDynDay', 'zwDynHour'].forEach(function (id) {
            $(id).addEventListener('change', function () {
                zwState.dynYear = parseInt($('zwDynYear').value, 10) || zwState.dynYear;
                zwState.dynMonth = Math.min(12, Math.max(1, parseInt($('zwDynMonth').value, 10) || 1));
                zwState.dynDay = Math.min(30, Math.max(1, parseInt($('zwDynDay').value, 10) || 1));
                zwState.dynHourIdx = parseInt($('zwDynHour').value, 10) || 0;
                renderZiwei();
            });
        });
    }
}

window.addEventListener('app:computed', function () { buildZiweiFromForm(); });
window.addEventListener('app:domain', function (e) {
    if (e.detail && e.detail.domain === 'ziwei') {
        if (!zwState.chart) buildZiweiFromForm();
        else renderZiwei();
    }
});
document.addEventListener('DOMContentLoaded', function () { renderZiwei(); });
window.ZiweiUI = {
    getChart: function () { return zwState.chart; },
    rebuild: buildZiweiFromForm
};
})();
