/* ============================================================
   罗盘堪舆与地理优化 UI 控制器（引擎见 js/luopan.js）
   4大经典制式矢量罗盘（入门基本盘 / 三合盘 / 三元盘 / 综合盘）
   倾角补偿自动电子罗盘 · 天心十道转盘 · GPS / 太阳测影 / 两点测向 / 户型叠盘
   ============================================================ */
(function () {
'use strict';

var L = window.LuopanApp;

function $(id) { return document.getElementById(id); }
function esc(s) { return window.AppShared ? window.AppShared.esc(s) : String(s == null ? '' : s); }

var lpState = {
    facingDeg: 180.0,         // 向首度数（真北 0° 顺时针）
    dialMode: 'basic',        // 'basic' | 'sanhe' | 'sanyuan' | 'comprehensive'
    topDir: 'north',          // 'north' (北上九宫) | 'south' (南上古九宫)
    subTab: 'xuankong',       // 'xuankong' | 'sanhe' | 'locate' | 'floorplan' | 'geoopt'
    zoom: 1,                  // 1 | 1.4 | 1.8
    locked: false,            // 锁定向首
    period: 9,
    tiGua: 'auto',            // 'auto' | 'on' | 'off'
    xkYear: new Date(Date.now() + 8 * 3600000).getUTCFullYear(),
    xkMonth: new Date(Date.now() + 8 * 3600000).getUTCMonth() + 1,
    lat: 39.90,
    lon: 116.40,
    declination: null,
    waterInDeg: 135,
    waterOutDeg: 225,
    sandDeg: 0,
    ptA: { lat: 39.9042, lon: 116.4074 },
    ptB: { lat: 39.9150, lon: 116.4074 },
    sunRelAngle: 0,
    // 传感器状态
    sensorActive: false,
    sensorSource: '',
    sensorStatus: 'idle',     // 'idle' | 'starting' | 'live' | 'no-data' | 'insecure' | 'denied'
    rawMagDeg: null,
    tiltRoll: 0,
    tiltPitch: 0,
    // 户型叠盘
    fpImgUrl: '',
    fpNorthDeg: 0,
    fpCx: 50,
    fpCy: 50,
    fpScale: 38,
    fpTargetDeg: null,
    fpTargetLabel: ''
};

var LUOSHU_3X3 = [4, 9, 2, 3, 5, 7, 8, 1, 6];
var LUOSHU_NORTH_UP = [6, 1, 8, 7, 5, 3, 2, 9, 4];

var DIAL_MODES = [
    { key: 'basic', name: '入门基本盘', desc: '6层精简清晰：后天八卦 · 24山正针 · 八宅游年吉凶 · 十二生肖' },
    { key: 'sanhe', name: '三合盘', desc: '7层杨公三合：地盘正针 · 人盘中针 · 天盘缝针 · 穿山72龙 · 120分金 · 黄泉八煞' },
    { key: 'sanyuan', name: '三元盘', desc: '7层沈氏玄空：三元龙阴阳 · 当运九宫飞星实时上盘 · 先天64卦运 · 三煞太岁' },
    { key: 'comprehensive', name: '综合盘', desc: '9层全备大盘：28宿星度 · 先天64卦 · 120分金 · 72穿山龙 · 地人天三盘全集' }
];

var GUA8_META = [
    { gua: '坎', sym: '☵', dir: '北', deg: 0, luoshu: 1, xian: '坤' },
    { gua: '艮', sym: '☶', dir: '东北', deg: 45, luoshu: 8, xian: '震' },
    { gua: '震', sym: '☳', dir: '东', deg: 90, luoshu: 3, xian: '离' },
    { gua: '巽', sym: '☴', dir: '东南', deg: 135, luoshu: 4, xian: '兑' },
    { gua: '离', sym: '☲', dir: '南', deg: 180, luoshu: 9, xian: '乾' },
    { gua: '坤', sym: '☷', dir: '西南', deg: 225, luoshu: 2, xian: '巽' },
    { gua: '兑', sym: '☱', dir: '西', deg: 270, luoshu: 7, xian: '坎' },
    { gua: '乾', sym: '☰', dir: '西北', deg: 315, luoshu: 6, xian: '艮' }
];

var ZODIAC_12 = [
    ['子', '鼠'], ['丑', '牛'], ['寅', '虎'], ['卯', '兔'], ['辰', '龙'], ['巳', '蛇'],
    ['午', '马'], ['未', '羊'], ['申', '猴'], ['酉', '鸡'], ['戌', '狗'], ['亥', '猪']
];

function norm360(d) { return ((Number(d) % 360) + 360) % 360; }
function round1(n) { return Math.round(n * 10) / 10; }
function degToRad(d) { return (d - 90) * Math.PI / 180; }
function polarPt(cx, cy, r, deg) {
    var a = degToRad(deg);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

function currentDeclination() {
    if (lpState.declination != null && !isNaN(lpState.declination)) return Number(lpState.declination);
    return L.estimateDeclination(lpState.lat, lpState.lon);
}

function getLinkedInfo() {
    var bazi = window.AppShared ? window.AppShared.getState().report : null;
    var ziwei = window.ZiweiUI ? window.ZiweiUI.getChart() : null;
    var f = window.AppShared ? window.AppShared.readForm() : null;
    var birthYear = bazi ? bazi.chart.birth.year : (f && f.date ? parseInt(f.date.slice(0, 4), 10) : null);
    var gender = bazi ? bazi.chart.gender : (f ? f.gender : 'male');
    return { bazi: bazi, ziwei: ziwei, form: f, birthYear: birthYear, gender: gender };
}

function computeBundle() {
    var linked = getLinkedInfo();
    var az = L.inspectAzimuth(lpState.facingDeg);
    var sitAz = L.inspectAzimuth(az.oppositeDegree);
    var xk = L.computeXuanKong(lpState.period, lpState.facingDeg, {
        tiGua: lpState.tiGua, year: lpState.xkYear, month: lpState.xkMonth
    });
    var bz = L.computeBaZhai(sitAz.diPan.bazi, linked.birthYear, linked.gender);
    var sh = L.computeSanHe(sitAz.diPan.center, lpState.facingDeg, lpState.waterInDeg, lpState.waterOutDeg, lpState.sandDeg);
    var opt = L.optimizeGeography({
        bazi: linked.bazi, ziwei: linked.ziwei,
        facingDeg: lpState.facingDeg, period: lpState.period, tiGua: lpState.tiGua,
        year: lpState.xkYear, month: lpState.xkMonth,
        originLat: lpState.lat, originLon: lpState.lon,
        waterInDeg: lpState.waterInDeg, waterOutDeg: lpState.waterOutDeg, sandDeg: lpState.sandDeg,
        birthYear: linked.birthYear, gender: linked.gender
    });
    return { linked: linked, az: az, sitAz: sitAz, xk: xk, bz: bz, sh: sh, opt: opt };
}

/* ---------------- 共享 SVG 圆环精工绘制原语 ---------------- */
function sectorPath(cx, cy, rIn, rOut, aStart, aEnd) {
    var p1 = polarPt(cx, cy, rOut, aStart);
    var p2 = polarPt(cx, cy, rOut, aEnd);
    var p3 = polarPt(cx, cy, rIn, aEnd);
    var p4 = polarPt(cx, cy, rIn, aStart);
    var large = (norm360(aEnd - aStart) > 180) ? 1 : 0;
    return 'M' + p1.x.toFixed(2) + ' ' + p1.y.toFixed(2) +
        ' A' + rOut + ' ' + rOut + ' 0 ' + large + ' 1 ' + p2.x.toFixed(2) + ' ' + p2.y.toFixed(2) +
        ' L' + p3.x.toFixed(2) + ' ' + p3.y.toFixed(2) +
        ' A' + rIn + ' ' + rIn + ' 0 ' + large + ' 0 ' + p4.x.toFixed(2) + ' ' + p4.y.toFixed(2) + ' Z';
}

function drawRingBand(rIn, rOut, fill, stroke, strokeW) {
    var rMid = (rIn + rOut) / 2;
    return '<circle cx="250" cy="250" r="' + rMid.toFixed(2) + '" fill="none" stroke="' + fill + '" stroke-width="' + (rOut - rIn).toFixed(2) + '"/>' +
        '<circle cx="250" cy="250" r="' + rOut + '" fill="none" stroke="' + (stroke || '#9c7432') + '" stroke-width="' + (strokeW || 0.8) + '"/>';
}

function drawCircularRing(rIn, rOut, items, opts) {
    var s = drawRingBand(rIn, rOut, opts.bg, opts.border || '#a47d3b', opts.borderW || 0.9);
    var rMid = (rIn + rOut) / 2;
    items.forEach(function (it) {
        if (it.fill) {
            s += '<path d="' + sectorPath(250, 250, rIn + 0.4, rOut - 0.4, it.start, it.end) + '" fill="' + it.fill + '"/>';
        }
        var b1 = polarPt(250, 250, rIn, it.start), b2 = polarPt(250, 250, rOut, it.start);
        s += '<line x1="' + b1.x.toFixed(1) + '" y1="' + b1.y.toFixed(1) + '" x2="' + b2.x.toFixed(1) + '" y2="' + b2.y.toFixed(1) + '" stroke="' + (opts.div || 'rgba(196,154,69,0.45)') + '" stroke-width="' + (opts.divW || 0.6) + '"/>';
        var span = norm360(it.end - it.start);
        var centerDeg = it.center != null ? it.center : norm360(it.start + span / 2);
        var radialRot = opts.upright === false ? 0 : centerDeg;
        if (it.sub) {
            var pTop = polarPt(250, 250, rMid + (rOut - rIn) * 0.21, centerDeg);
            var pBot = polarPt(250, 250, rMid - (rOut - rIn) * 0.24, centerDeg);
            s += '<text x="' + pTop.x.toFixed(1) + '" y="' + pTop.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (opts.fontSize || 10) + '" font-weight="' + (opts.weight || 700) + '" fill="' + (it.color || opts.fg) + '" transform="rotate(' + radialRot.toFixed(1) + ' ' + pTop.x.toFixed(1) + ' ' + pTop.y.toFixed(1) + ')">' + esc(it.text) + '</text>';
            s += '<text x="' + pBot.x.toFixed(1) + '" y="' + pBot.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (opts.subSize || 7.2) + '" fill="' + (it.subColor || opts.subFg || it.color || opts.fg) + '" transform="rotate(' + radialRot.toFixed(1) + ' ' + pBot.x.toFixed(1) + ' ' + pBot.y.toFixed(1) + ')">' + esc(it.sub) + '</text>';
        } else {
            var pt = polarPt(250, 250, rMid, centerDeg);
            s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (opts.fontSize || 10) + '" font-weight="' + (opts.weight || 700) + '" fill="' + (it.color || opts.fg) + '" transform="rotate(' + radialRot.toFixed(1) + ' ' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')">' + esc(it.text) + '</text>';
        }
    });
    return s;
}

function drawDegreeRing(rIn, rOut, stepDeg) {
    var s = drawRingBand(rIn, rOut, '#1a1410', '#d4af37', 1.2);
    for (var d = 0; d < 360; d += (stepDeg || 1)) {
        var isMajor = d % 15 === 0, isMid = d % 5 === 0;
        var len = isMajor ? (rOut - rIn) * 0.56 : (isMid ? (rOut - rIn) * 0.36 : (rOut - rIn) * 0.22);
        var p1 = polarPt(250, 250, rOut - len, d), p2 = polarPt(250, 250, rOut, d);
        s += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '" stroke="' + (isMajor ? '#e76850' : (isMid ? '#e9c774' : 'rgba(233,199,116,0.45)')) + '" stroke-width="' + (isMajor ? 1.1 : (isMid ? 0.8 : 0.45)) + '"/>';
        if (d % 30 === 0) {
            var pt = polarPt(250, 250, rIn + 6.5, d);
            s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="6.8" font-weight="700" fill="#f2d68a" transform="rotate(' + d + ' ' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')">' + d + '°</text>';
        }
    }
    return s;
}

function build24Items(offset, mapper) {
    return L.MOUNTAINS_24.map(function (m) {
        var c = norm360(m.center + (offset || 0));
        var it = { start: norm360(c - 7.5), end: norm360(c + 7.5), center: c, text: m.name };
        return mapper ? Object.assign(it, mapper(m, c)) : it;
    });
}

function build120FenJinItems(highlightGood) {
    var items = [];
    L.MOUNTAINS_24.forEach(function (m) {
        var stems = L.PAIR_FENJIN_STEMS[m.shPair] || [];
        for (var k = 0; k < 5; k++) {
            var sDeg = norm360(m.center - 7.5 + k * 3);
            var gz = stems[k] || '—';
            var good = ['丙', '丁', '庚', '辛'].indexOf(gz.charAt(0)) !== -1;
            items.push({
                start: sDeg,
                end: norm360(sDeg + 3),
                center: norm360(sDeg + 1.5),
                text: gz,
                color: highlightGood ? (good ? '#ffe494' : 'rgba(247,228,180,0.45)') : undefined,
                fill: good && highlightGood ? 'rgba(212,175,55,0.16)' : null
            });
        }
    });
    return items;
}

function buildChuanShan72Items() {
    var items = [];
    var pairKeys = ['壬子', '癸丑', '艮寅', '甲卯', '乙辰', '巽巳', '丙午', '丁未', '坤申', '庚酉', '辛戌', '乾亥'];
    for (var i = 0; i < 72; i++) {
        var sDeg = norm360(337.5 + i * 5);
        var slot = i % 6;
        var gz = slot === 0 ? '空' : ((L.PAIR_FENJIN_STEMS[pairKeys[Math.floor(i / 6)]] || [])[slot - 1] || '');
        items.push({
            start: sDeg,
            end: norm360(sDeg + 5),
            center: norm360(sDeg + 2.5),
            text: gz,
            color: slot === 0 ? '#d8614c' : '#1c1814',
            fill: slot === 0 ? 'rgba(181,64,42,0.14)' : null
        });
    }
    return items;
}

/* ---------------- 4 大经典制式盘面渲染 ---------------- */
function renderDialRingsByMode(az, sitAz, xk, bz) {
    var mode = lpState.dialMode;
    var s = '';
    var faceName = az.diPan.name;
    var sitName = sitAz.diPan.name;

    function highlight24Fill(m) {
        if (m.name === faceName) return 'rgba(195,55,38,0.45)';
        if (m.name === sitName) return 'rgba(43,95,138,0.42)';
        return null;
    }

    if (mode === 'basic') {
        /* 1. 入门基本盘：6层清晰明朗（360° -> 12生肖 -> 24山正针 -> 八宅游年吉凶 -> 后天八卦 -> 先天八卦符号） */
        s += drawDegreeRing(216, 234, 2);
        s += drawCircularRing(186, 216, ZODIAC_12.map(function (z, i) {
            return { start: norm360(i * 30 - 15), end: norm360(i * 30 + 15), center: i * 30, text: z[0] + z[1] };
        }), { bg: '#f4ead5', fg: '#2b231b', border: '#9c7432', div: '#c2aa7c', fontSize: 10.5 });

        s += drawCircularRing(146, 186, build24Items(0, function (m) {
            return {
                sub: m.wx + (m.xkYang ? '+' : '-'),
                color: m.name === faceName ? '#ffebaa' : (m.xkYang ? '#f2d58b' : '#b8d7e6'),
                subColor: 'rgba(247,230,185,0.72)',
                fill: highlight24Fill(m)
            };
        }), { bg: '#1a1512', fg: '#f2d58b', border: '#d4af37', div: 'rgba(212,175,55,0.35)', fontSize: 13.5, subSize: 7.2 });

        var bzMap = {};
        bz.sectors.forEach(function (sec) { bzMap[sec.gua] = sec; });
        s += drawCircularRing(110, 146, GUA8_META.map(function (g) {
            var sec = bzMap[g.gua];
            var good = sec && sec.houseNature.indexOf('吉') !== -1;
            return {
                start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg,
                text: sec ? sec.houseStar : '', sub: sec ? sec.houseNature : '',
                color: '#fff', subColor: '#f7e9c7',
                fill: good ? 'rgba(42,107,74,0.88)' : 'rgba(138,34,26,0.88)'
            };
        }), { bg: '#2c1e16', fg: '#fff', border: '#d4af37', div: 'rgba(247,228,180,0.5)', fontSize: 10.5, subSize: 7.5 });

        s += drawCircularRing(76, 110, GUA8_META.map(function (g) {
            return { start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg, text: g.gua + '·' + g.dir };
        }), { bg: '#892217', fg: '#fbe7b8', border: '#d4af37', div: 'rgba(247,228,180,0.45)', fontSize: 10 });

        s += drawCircularRing(38, 76, GUA8_META.map(function (g) {
            return { start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg, text: g.sym + ' ' + g.gua };
        }), { bg: '#f4ead5', fg: '#1c1814', border: '#b88635', div: '#b89b6a', fontSize: 11.5 });
    } else if (mode === 'sanhe') {
        /* 2. 三合盘：7层（360° -> 天盘缝针含黄泉 -> 120分金 -> 人盘中针 -> 穿山72龙 -> 地盘正针 -> 八卦与龙上八煞） */
        s += drawDegreeRing(220, 234, 2);
        var hqList = L.HUANG_QUAN[faceName] || [];
        s += drawCircularRing(195, 220, build24Items(7.5, function (m) {
            var hitHq = hqList.indexOf(m.name) !== -1;
            return {
                sub: hitHq ? '黄泉' : (m.shGroup + '局'),
                color: hitHq ? '#b5281c' : '#1c1814',
                subColor: hitHq ? '#b5281c' : '#6c5a3e',
                fill: hitHq ? 'rgba(181,64,42,0.16)' : null
            };
        }), { bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: '#bda477', fontSize: 9.8, subSize: 5.8 });

        s += drawCircularRing(171, 195, build120FenJinItems(true), {
            bg: '#892217', fg: '#ffe6a3', border: '#d4af37', div: 'rgba(247,228,180,0.28)', fontSize: 5.1
        });

        s += drawCircularRing(146, 171, build24Items(-7.5, function (m) {
            return { sub: L.ZHONGZHEN_WX[m.name] || '', color: '#f3d584', subColor: '#b9c9d8' };
        }), { bg: '#1a1512', fg: '#f3d584', border: '#d4af37', div: 'rgba(212,175,55,0.35)', fontSize: 9.8, subSize: 6.0 });

        s += drawCircularRing(120, 146, buildChuanShan72Items(), {
            bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: 'rgba(120,96,60,0.35)', fontSize: 5.8
        });

        s += drawCircularRing(86, 120, build24Items(0, function (m) {
            return { color: m.name === faceName ? '#ffebaa' : '#f2d58b', fill: highlight24Fill(m) };
        }), { bg: '#1a1512', fg: '#f2d58b', border: '#d4af37', div: 'rgba(212,175,55,0.45)', fontSize: 11.5 });

        s += drawCircularRing(38, 86, GUA8_META.map(function (g) {
            var bsha = (L.BA_SHA_DRAGON[g.gua] || []).join('');
            return { start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg, text: g.sym + g.gua, sub: '煞' + bsha };
        }), { bg: '#892217', fg: '#fbe7b8', subFg: '#ffd1a3', border: '#d4af37', div: 'rgba(247,228,180,0.45)', fontSize: 10.5, subSize: 7 });
    } else if (mode === 'sanyuan') {
        /* 3. 三元盘：7层（360° -> 先天64卦与卦运 -> 三元龙阴阳 -> 地盘正针24山 -> 实时玄空山向飞星 -> 洛书八卦与三煞太岁） */
        s += drawDegreeRing(220, 234, 2);
        s += drawCircularRing(190, 220, L.GUA_64_ORDER.map(function (g, i) {
            var yunCol = g[3] <= 3 ? '#225943' : (g[3] <= 6 ? '#7b4e16' : '#a1251b');
            return { start: i * 5.625, end: (i + 1) * 5.625, center: i * 5.625 + 2.8125, text: g[0], sub: String(g[3]), color: '#1c1814', subColor: yunCol };
        }), { bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: 'rgba(130,104,64,0.35)', fontSize: 6.2, subSize: 5.5 });

        s += drawCircularRing(162, 190, build24Items(0, function (m) {
            return {
                text: m.yuan.charAt(0) + (m.xkYang ? '阳' : '阴'),
                color: m.xkYang ? '#ffde8a' : '#bfe2ff',
                fill: m.xkYang ? 'rgba(180,50,35,0.22)' : 'rgba(25,75,115,0.25)'
            };
        }), { bg: '#892217', fg: '#fbe7b8', border: '#d4af37', div: 'rgba(247,228,180,0.38)', fontSize: 8.5 });

        s += drawCircularRing(130, 162, build24Items(0, function (m) {
            return { color: m.name === faceName ? '#ffebaa' : (m.xkYang ? '#f2d58b' : '#b4d6e8'), fill: highlight24Fill(m) };
        }), { bg: '#1a1512', fg: '#f2d58b', border: '#d4af37', div: 'rgba(212,175,55,0.42)', fontSize: 11.2 });

        s += drawCircularRing(86, 130, GUA8_META.map(function (g) {
            var p = xk.palaces[g.luoshu];
            return {
                start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg,
                text: '山' + p.shanStar + ' 向' + p.xiangStar,
                sub: '运' + p.yunStar + ' 年' + p.yearStar + ' 月' + p.monthStar,
                color: p.isWang ? '#1d5e3d' : (p.hasDanger ? '#9e2116' : '#1c1814'),
                subColor: '#5c4b32',
                fill: p.isWang ? 'rgba(58,125,92,0.16)' : (p.hasDanger ? 'rgba(181,64,42,0.14)' : null)
            };
        }), { bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: '#b89b6a', fontSize: 9.8, subSize: 6.5 });

        s += drawCircularRing(38, 86, GUA8_META.map(function (g) {
            var tag = xk.sanShaDir.indexOf(g.dir) !== -1 ? '·三煞' : '';
            return { start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg, text: g.sym + ' ' + g.luoshu + g.gua, sub: g.dir + tag };
        }), { bg: '#1a1512', fg: '#f2d58b', subFg: '#eb8f7c', border: '#d4af37', div: 'rgba(212,175,55,0.45)', fontSize: 9.8, subSize: 6.8 });
    } else {
        /* 4. 综合盘：9层宝盘（360° -> 28宿星度 -> 64卦 -> 120分金 -> 天盘 -> 人盘 -> 72穿山龙 -> 地盘正针 -> 八卦洛书） */
        s += drawDegreeRing(222, 234, 2);
        s += drawCircularRing(202, 222, L.XIU_28.map(function (x) {
            var mid = x.end > x.start ? (x.start + x.end) / 2 : norm360(x.start + x.span / 2);
            return { start: x.start, end: x.end, center: mid, text: x.name + x.nature, color: x.nature === '吉' ? '#ffe9aa' : '#f29e8d' };
        }), { bg: '#892217', fg: '#fbe7b8', border: '#d4af37', div: 'rgba(247,228,180,0.4)', fontSize: 6.5 });

        s += drawCircularRing(182, 202, L.GUA_64_ORDER.map(function (g, i) {
            return { start: i * 5.625, end: (i + 1) * 5.625, center: i * 5.625 + 2.8125, text: g[0] + g[3] };
        }), { bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: 'rgba(130,104,64,0.35)', fontSize: 5.5 });

        s += drawCircularRing(162, 182, build120FenJinItems(true), {
            bg: '#1a1512', fg: '#f2d58b', border: '#d4af37', div: 'rgba(212,175,55,0.28)', fontSize: 4.8
        });

        s += drawCircularRing(142, 162, build24Items(7.5), {
            bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: '#bda477', fontSize: 8.4
        });

        s += drawCircularRing(122, 142, build24Items(-7.5), {
            bg: '#892217', fg: '#fbe7b8', border: '#d4af37', div: 'rgba(247,228,180,0.38)', fontSize: 8.4
        });

        s += drawCircularRing(100, 122, buildChuanShan72Items(), {
            bg: '#f4ead5', fg: '#1c1814', border: '#9c7432', div: 'rgba(120,96,60,0.35)', fontSize: 5.3
        });

        s += drawCircularRing(70, 100, build24Items(0, function (m) {
            return { color: m.name === faceName ? '#ffebaa' : '#f2d58b', fill: highlight24Fill(m) };
        }), { bg: '#1a1512', fg: '#f2d58b', border: '#d4af37', div: 'rgba(212,175,55,0.45)', fontSize: 10.5 });

        s += drawCircularRing(38, 70, GUA8_META.map(function (g) {
            return { start: norm360(g.deg - 22.5), end: norm360(g.deg + 22.5), center: g.deg, text: g.sym + g.gua + g.luoshu };
        }), { bg: '#f4ead5', fg: '#1c1814', border: '#b88635', div: '#b89b6a', fontSize: 8.6 });
    }
    return s;
}

function renderLuopanSvg(az, sitAz, xk, bz, isSmooth) {
    var dec = currentDeclination();
    var discRot = -lpState.facingDeg;
    var needleRot = -norm360(lpState.facingDeg - dec);

    var s = '<svg class="lp-svg" id="lpSvgDial" viewBox="0 0 500 500" xmlns="http://www.w3.org/2000/svg" style="transform:scale(' + lpState.zoom + ')">';
    s += '<defs>' +
        '<radialGradient id="lpPoolGlass" cx="42%" cy="38%" r="60%"><stop offset="0%" stop-color="#ffffff"/><stop offset="65%" stop-color="#f2ead6"/><stop offset="100%" stop-color="#c9b489"/></radialGradient>' +
        '<linearGradient id="lpBrassRim" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#e8ca74"/><stop offset="45%" stop-color="#b5832b"/><stop offset="100%" stop-color="#694613"/></linearGradient>' +
        '</defs>';

    /* 1. 固定方盘与黄铜内托圈（方盘四向基准） */
    s += '<rect x="4" y="4" width="492" height="492" rx="14" fill="#1e120a" stroke="#b88835" stroke-width="2"/>';
    s += '<rect x="11" y="11" width="478" height="478" rx="10" fill="none" stroke="rgba(232,202,116,0.35)" stroke-width="0.9"/>';
    // 四角铜钉装饰
    [[22, 22], [478, 22], [22, 478], [478, 478]].forEach(function (pt) {
        s += '<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="4.5" fill="url(#lpBrassRim)" stroke="#3d240b" stroke-width="0.8"/>';
    });
    // 凹槽铜托环
    s += '<circle cx="250" cy="250" r="239" fill="url(#lpBrassRim)"/>';
    s += '<circle cx="250" cy="250" r="235" fill="#18120e"/>';

    /* 2. 可转动圆盘内层 (#lpRotDisc)：向首始终旋转至正上方天心十道 */
    s += '<g id="lpRotDisc" class="lp-rot-disc' + (isSmooth ? ' lp-smooth' : '') + '" style="transform:rotate(' + discRot.toFixed(2) + 'deg)">';
    s += renderDialRingsByMode(az, sitAz, xk, bz);
    // 天池海底子午线与双红点 (0°子山方向标记)
    s += '<circle cx="250" cy="250" r="37.5" fill="url(#lpBrassRim)"/>';
    s += '<circle cx="250" cy="250" r="34" fill="url(#lpPoolGlass)" stroke="#6e4b19" stroke-width="1"/>';
    s += '<line x1="250" y1="217" x2="250" y2="283" stroke="#b52d20" stroke-width="1.2"/>';
    s += '<circle cx="247" cy="224" r="1.7" fill="#b52d20"/><circle cx="253" cy="224" r="1.7" fill="#b52d20"/>';
    s += '</g>';

    /* 3. 天池磁针 (#lpMagNeedle)：恒指地磁南北 */
    s += '<g id="lpMagNeedle" class="lp-mag-needle" style="transform:rotate(' + needleRot.toFixed(2) + 'deg)">';
    s += '<polygon points="250,220 245.5,250 254.5,250" fill="#c72c1e" stroke="#69120a" stroke-width="0.5"/>';
    s += '<polygon points="250,280 245.5,250 254.5,250" fill="#5e6977" stroke="#2f3640" stroke-width="0.5"/>';
    s += '<circle cx="250" cy="250" r="3.4" fill="url(#lpBrassRim)" stroke="#3b240c" stroke-width="0.7"/>';
    s += '</g>';

    /* 4. 固定天心十道红十字准线（上向首 · 下坐山） */
    s += '<line x1="250" y1="6" x2="250" y2="494" stroke="#e23d2d" stroke-width="1.7" opacity="0.92"/>';
    s += '<line x1="6" y1="250" x2="494" y2="250" stroke="#e23d2d" stroke-width="1.2" opacity="0.65"/>';
    s += '<polygon points="250,23 244,10 256,10" fill="#e23d2d" stroke="#fff2c9" stroke-width="0.8"/>';
    s += '<rect x="228" y="2" width="44" height="14" rx="4" fill="#b5281c" stroke="#f5d98c" stroke-width="0.8"/>';
    s += '<text x="250" y="9.5" text-anchor="middle" dominant-baseline="central" font-size="8.5" font-weight="700" fill="#fff7dd">向 ' + esc(az.diPan.name) + '</text>';
    s += '<rect x="228" y="484" width="44" height="14" rx="4" fill="#1e3c5a" stroke="#a6cae8" stroke-width="0.8"/>';
    s += '<text x="250" y="491" text-anchor="middle" dominant-baseline="central" font-size="8.5" font-weight="700" fill="#eef6ff">坐 ' + esc(sitAz.diPan.name) + '</text>';
    s += '</svg>';
    return s;
}

/* ---------------- 右栏 5 个专业堪舆子面板 ---------------- */
function renderXuanKongTab(az, sitAz, xk) {
    var order = lpState.topDir === 'south' ? LUOSHU_3X3 : LUOSHU_NORTH_UP;
    var html = '<div class="card"><h2>三元玄空飞星 · ' + esc(xk.title) + '</h2>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' +
            '<label style="font-size:13px">元运：<select id="lpPeriod">' +
                [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (p) { return '<option value="' + p + '"' + (lpState.period === p ? ' selected' : '') + '>' + p + '运' + (p === 9 ? '（2024–2043当运）' : p === 8 ? '（2004–2023）' : '') + '</option>'; }).join('') +
            '</select></label>' +
            '<label style="font-size:13px">排盘法：<select id="lpTiGua">' +
                '<option value="auto"' + (lpState.tiGua === 'auto' ? ' selected' : '') + '>自动（±3°下卦 / 兼向替卦）</option>' +
                '<option value="off"' + (lpState.tiGua === 'off' ? ' selected' : '') + '>强制下卦正盘</option>' +
                '<option value="on"' + (lpState.tiGua === 'on' ? ' selected' : '') + '>强制替卦兼向</option>' +
            '</select></label>' +
            '<label style="font-size:13px">流年：<input type="number" id="lpXkYear" min="1900" max="2100" value="' + lpState.xkYear + '" style="width:78px"></label>' +
            '<label style="font-size:13px">流月：<input type="number" id="lpXkMonth" min="1" max="12" value="' + lpState.xkMonth + '" style="width:58px"></label>' +
        '</div>' +
        '<div class="advice-card" style="margin-bottom:12px"><div class="advice-kicker">' + esc(xk.periodName + ' · ' + xk.patternQuality) + '</div>' +
        '<div class="advice-title">' + esc(xk.patternName) + '</div><div class="advice-body">' + esc(xk.patternNote) + '</div></div>' +
        '<div class="tag-row">' +
            '<span class="tag">太岁支：' + esc(xk.taiSuiBranch) + '</span>' +
            '<span class="tag">岁破方：' + esc(xk.suiPoBranch) + '</span>' +
            '<span class="tag" style="color:var(--bad)">流年三煞：' + esc(xk.sanShaDir) + '（忌动土）</span>' +
            (xk.chengMen || []).map(function (cm) { return '<span class="tag">' + esc(cm.note) + '</span>'; }).join('') +
            (xk.specialTags || []).map(function (st) { return '<span class="tag" style="border-color:var(--cinnabar);color:var(--cinnabar)">' + esc(st) + '</span>'; }).join('') +
        '</div>' +
        '<h3>九宫飞星排盘（' + (lpState.topDir === 'south' ? '传统南上北下式' : '现代北上南下式') + ' · 左山 / 中运 / 右向）</h3>' +
        '<div class="xk-grid">' + order.map(function (pNum) {
            var p = xk.palaces[pNum];
            var cls = 'xk-cell' + (p.isWang ? ' is-wang' : '') + (p.hasDanger ? ' is-danger' : '');
            return '<div class="' + cls + '">' +
                '<div style="display:flex;justify-content:space-between;font-weight:700">' +
                    '<span>' + esc(p.name) + '</span>' +
                    '<span>' + (p.isSit ? '<span class="zw-badge zw-badge-dyn">坐</span>' : '') + (p.isFace ? '<span class="zw-badge zw-badge-ming">向</span>' : '') + '</span>' +
                '</div>' +
                '<div class="xk-stars">' +
                    '<span title="山星（主丁/健康/人缘）" style="color:var(--wood)">山 ' + p.shanStar + '</span>' +
                    '<span class="xk-yun" title="元运星">运' + p.yunStar + '</span>' +
                    '<span title="向星（主财/事业/外局）" style="color:var(--cinnabar)">向 ' + p.xiangStar + '</span>' +
                '</div>' +
                '<div style="font-size:11.5px;color:var(--water)">流年 <b>' + p.yearStar + '</b> · 流月 <b>' + p.monthStar + '</b></div>' +
                '<div style="font-size:11px;color:var(--ink-soft)">' + esc(p.pairNote) + '</div>' +
                (p.cure ? '<div style="font-size:11px;color:var(--cinnabar);margin-top:3px">' + esc(p.cure) + '</div>' : '') +
            '</div>';
        }).join('') + '</div></div>';
    return html;
}

function renderSanHeAndBaZhaiTab(az, sitAz, bz, sh) {
    var html = '<div class="card"><h2>二十四山线度与分金神煞（向 ' + esc(az.diPan.name) + ' ' + az.degree + '° / 坐 ' + esc(sitAz.diPan.name) + '）</h2>' +
        '<div class="advice-card"><div class="advice-kicker">立向线度精密诊断</div>' +
        '<div class="advice-title">' + esc(az.lineQuality) + '</div><div class="advice-body">' + esc(az.lineNote) + '</div></div>' +
        '<div class="info-grid">' +
        '<div><span class="ik">地盘正针(立向)</span><b>' + esc(az.diPan.name) + '山</b>（' + esc(az.diPan.gua) + '宫·' + esc(az.diPan.yuan) + '·偏 ' + (az.diPan.delta >= 0 ? '+' : '') + az.diPan.delta + '°）</div>' +
        '<div><span class="ik">人盘中针(消砂)</span><b>' + esc(az.renPan.name) + '山</b>（拨砂五行：' + esc(az.renPan.wx) + '）</div>' +
        '<div><span class="ik">天盘缝针(纳水)</span><b>' + esc(az.tianPan.name) + '山</b>（三合' + esc(az.tianPan.shGroup) + '局）</div>' +
        '<div><span class="ik">一百二十分金</span><b>' + esc(az.fenJin.label) + '</b> · ' + esc(az.fenJin.nayin) + '</div>' +
        '<div><span class="ik">穿山七十二龙</span><b>' + esc(az.chuanShan72.ganzhi) + '</b>（' + esc(az.chuanShan72.nayin) + '）</div>' +
        '<div><span class="ik">透地六十龙</span><b>' + esc(az.touDi60.ganzhi) + '</b>（' + esc(az.touDi60.nayin) + '）</div>' +
        '<div><span class="ik">先天六十四卦</span><b>' + esc(az.gua64.label) + '</b></div>' +
        '<div><span class="ik">二十八宿度</span><b>' + esc(az.xiu28.fullName) + '</b>（' + esc(az.xiu28.nature) + ' · ' + az.xiu28.start + '°–' + az.xiu28.end + '°）</div>' +
        '</div></div>';

    html += '<div class="card"><h2>三合水法 · 黄泉八煞 · 赖公拨砂</h2>' +
        '<div class="dyn-controls">' +
            '<label class="field"><span class="field-label">来水方位角 °</span><input type="number" id="lpWaterIn" min="0" max="359" value="' + lpState.waterInDeg + '"></label>' +
            '<label class="field"><span class="field-label">去水（水口）角 °</span><input type="number" id="lpWaterOut" min="0" max="359" value="' + lpState.waterOutDeg + '"></label>' +
            '<label class="field"><span class="field-label">主峰 / 秀砂方位角 °</span><input type="number" id="lpSandDeg" min="0" max="359" value="' + lpState.sandDeg + '"></label>' +
        '</div>' +
        '<p><b>三大水法局：</b>' + esc(sh.juName) + '</p>' +
        '<p style="color:var(--bad)"><b>龙上八煞：</b>' + esc(sh.shaNote) + '</p>' +
        '<p style="color:var(--cinnabar)"><b>黄泉水煞：</b>' + esc(sh.hqNote) + '</p>' +
        (sh.waterIn ? '<p><b>来水（缝针' + esc(sh.waterIn.mountain) + '）：</b>十二长生居【' + esc(sh.waterIn.stage) + '】 — ' + esc(sh.waterIn.inVerdict) + (sh.waterIn.huangQuanHit ? ' <b style="color:var(--bad)">⚠ 触犯黄泉大煞！</b>' : '') + '</p>' : '') +
        (sh.waterOut ? '<p><b>去水（缝针' + esc(sh.waterOut.mountain) + '）：</b>十二长生居【' + esc(sh.waterOut.stage) + '】 — ' + esc(sh.waterOut.outVerdict) + (sh.waterOut.huangQuanHit ? ' <b style="color:var(--bad)">⚠ 触犯黄泉大煞！</b>' : '') + '</p>' : '') +
        (sh.sandCheck ? '<p><b>赖公拨砂（中针' + esc(sh.sandCheck.renMountain) + '·' + esc(sh.sandCheck.sandWx) + '）：</b>对坐山(' + esc(sh.sandCheck.sitSandWx) + ')属 <b>' + esc(sh.sandCheck.rel) + '</b> — ' + esc(sh.sandCheck.desc) + '</p>' : '') +
        '</div>';

    html += '<div class="card"><h2>八宅游年与命宅合参</h2>' +
        '<p>宅卦：<b>' + esc(bz.sitGua + '宅（' + bz.zhaiGroup + '）</b>') + (bz.mingGua ? ' ｜ 命主命卦：<b>' + esc(bz.mingGua.label) + '</b>' : '') + '</p>' +
        '<p style="font-size:13.5px;color:var(--ink-soft)">' + esc(bz.matchNote) + '</p>' +
        '<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>方位</th><th>宅卦游年</th><th>命卦游年</th><th>适用功能建议</th></tr></thead><tbody>' +
        bz.sectors.map(function (s) {
            var hGood = s.houseNature.indexOf('吉') !== -1;
            var pGood = s.personNature && s.personNature.indexOf('吉') !== -1;
            return '<tr><td><b>' + esc(s.dir + '（' + s.gua + '）') + '</b></td>' +
                '<td><span class="lv-tag ' + (hGood ? 'lv-good' : 'lv-bad') + '">' + esc(s.houseStar + '·' + s.houseNature) + '</span></td>' +
                '<td>' + (s.personStar ? '<span class="lv-tag ' + (pGood ? 'lv-good' : 'lv-bad') + '">' + esc(s.personStar + '·' + s.personNature) + '</span>' : '—') + '</td>' +
                '<td class="note-cell">' + esc(s.houseUse) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    return html;
}

function renderLocateTab() {
    var dec = currentDeclination();
    var sun = L.sunPosition(Date.now(), lpState.lat, lpState.lon);
    var bd = L.bearingAndDistance(lpState.ptA.lat, lpState.ptA.lon, lpState.ptB.lat, lpState.ptB.lon);
    var sunCalcFacing = norm360(sun.azimuth + lpState.sunRelAngle);

    var html = '<div class="card"><h2>方式一：倾角补偿自动电子罗盘 + 地磁偏角</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">支持手机 `AbsoluteOrientationSensor`（三维四元数倾角补偿）、Android `deviceorientationabsolute` 与 iOS `webkitCompassHeading`。当地磁偏角模型估值为 <b>' + (dec >= 0 ? '东偏 +' : '西偏 ') + dec + '°</b>。</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0;align-items:center">' +
            '<button type="button" class="btn primary" style="padding:8px 20px;font-size:14px;letter-spacing:2px" id="btnToggleSensor">' + (lpState.sensorActive ? '暂停自动罗盘' : '开启自动罗盘') + '</button>' +
            '<button type="button" class="btn ghost" id="btnGetGps">GPS 获取经纬度</button>' +
            '<label style="font-size:13px">磁偏角手动微调°：<input type="number" step="0.1" id="lpDecInput" value="' + dec + '" style="width:76px"></label>' +
        '</div>' +
        '<div class="info-grid">' +
            '<div><span class="ik">当前纬度</span><b>' + lpState.lat + '°N</b></div>' +
            '<div><span class="ik">当前经度</span><b>' + lpState.lon + '°E</b></div>' +
            '<div><span class="ik">原始磁北角</span><b>' + (lpState.rawMagDeg != null ? lpState.rawMagDeg + '°' : '待开启传感器') + '</b></div>' +
            '<div><span class="ik">传感器源</span><b>' + esc(lpState.sensorSource || '尚未触发') + '</b></div>' +
        '</div></div>';

    html += '<div class="card"><h2>方式二：太阳实时方位角与立竿测影校准（零磁场干扰！）</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">钢筋混凝土、电梯、配电箱会严重干扰手机磁力计，用此时此刻太阳方位或竖杆日影方向即可定出毫厘不差的真北。</p>' +
        '<div class="info-grid" style="margin-top:8px">' +
            '<div><span class="ik">此刻太阳方位</span><b>' + esc(sun.directionText) + '</b></div>' +
            '<div><span class="ik">日影指向</span><b>' + esc(sun.shadowDirectionText) + '</b></div>' +
            '<div><span class="ik">太阳高度角</span><b>' + sun.altitude + '°</b>' + (sun.isDaylight ? '（日间可见）' : '（夜间在地平线下）') + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;align-items:center">' +
            '<label style="font-size:13px">建筑向首相对太阳顺时针偏角°：<input type="number" id="lpSunRel" value="' + lpState.sunRelAngle + '" style="width:82px"></label>' +
            '<span>推算真北向首：<b>' + round1(sunCalcFacing) + '°（' + esc(L.inspectAzimuth(sunCalcFacing).diPan.name) + '山）</b></span>' +
            '<button type="button" class="btn small" id="btnApplySun">应用此真北度数</button>' +
        '</div></div>';

    html += '<div class="card"><h2>方式三：GPS / 卫星地图两点坐标精密测向</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">在地图拾取【A 立极点（屋心）】与【B 参照点（大门朝向/外局水口）】经纬度，大地球面反算真实方位角。</p>' +
        '<div class="dyn-controls" style="margin-top:8px">' +
            '<label class="field"><span class="field-label">A 立极点纬度</span><input type="number" step="0.0001" id="lpPtALat" value="' + lpState.ptA.lat + '"></label>' +
            '<label class="field"><span class="field-label">A 立极点经度</span><input type="number" step="0.0001" id="lpPtALon" value="' + lpState.ptA.lon + '"></label>' +
            '<label class="field"><span class="field-label">B 参照点纬度</span><input type="number" step="0.0001" id="lpPtBLat" value="' + lpState.ptB.lat + '"></label>' +
            '<label class="field"><span class="field-label">B 参照点经度</span><input type="number" step="0.0001" id="lpPtBLon" value="' + lpState.ptB.lon + '"></label>' +
        '</div>' +
        '<p style="font-size:14px">真北方位角：<b>' + bd.bearing + '°（' + esc(bd.directionText) + '）</b> ｜ 直线距离：<b>' + (bd.distanceKm < 2 ? bd.distanceMeters + ' 米' : bd.distanceKm + ' 公里') + '</b>' +
        ' <button type="button" class="btn small" id="btnApplyPts" style="margin-left:8px">设为罗盘向首</button></p></div>';
    return html;
}

function renderFloorplanTab() {
    var html = '<div class="card"><h2>方式四：户型图 / 平面图叠盘测向器</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">上传户型图或卫星截图（纯本地渲染不出本机），点击任意门窗/床位/灶位可立即测出对应山向、飞星与八宅吉凶。</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0;align-items:center">' +
            '<button type="button" class="btn small" id="btnUploadFp">上传户型/地图底图</button>' +
            '<input type="file" id="lpFpFile" accept="image/*" hidden>' +
            '<label style="font-size:12.5px">图纸正北偏转°：<input type="number" id="lpFpNorth" value="' + lpState.fpNorthDeg + '" style="width:68px"></label>' +
            '<label style="font-size:12.5px">屋心 X%：<input type="number" id="lpFpCx" min="10" max="90" value="' + lpState.fpCx + '" style="width:58px"></label>' +
            '<label style="font-size:12.5px">屋心 Y%：<input type="number" id="lpFpCy" min="10" max="90" value="' + lpState.fpCy + '" style="width:58px"></label>' +
            '<label style="font-size:12.5px">叠盘半径%：<input type="range" id="lpFpScale" min="18" max="48" value="' + lpState.fpScale + '" style="width:90px"></label>' +
        '</div>' +
        '<div class="floorplan-stage" id="lpFpStage">' +
            (lpState.fpImgUrl ? '<img src="' + lpState.fpImgUrl + '" alt="户型底图">' : '') +
            '<svg class="floorplan-overlay" id="lpFpSvg" viewBox="0 0 100 100" preserveAspectRatio="none">' +
                '<defs><pattern id="fpGrid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0 L0 0 0 10" fill="none" stroke="rgba(28,26,23,0.08)" stroke-width="0.2"/></pattern></defs>' +
                (!lpState.fpImgUrl ? '<rect width="100" height="100" fill="url(#fpGrid)"/>' : '') +
                (function () {
                    var cx = lpState.fpCx, cy = lpState.fpCy, r = lpState.fpScale;
                    var out = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="rgba(247,242,231,0.22)" stroke="#b5402a" stroke-width="0.6"/>' +
                        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.55).toFixed(1) + '" fill="none" stroke="#8f6224" stroke-width="0.4" stroke-dasharray="1.2 1"/>';
                    GUA8_META.forEach(function (g) {
                        var rad = (g.deg + lpState.fpNorthDeg - 90) * Math.PI / 180;
                        var radLine = (g.deg - 22.5 + lpState.fpNorthDeg - 90) * Math.PI / 180;
                        var x2 = cx + r * Math.cos(radLine), y2 = cy + r * Math.sin(radLine);
                        out += '<line x1="' + cx + '" y1="' + cy + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="rgba(181,64,42,0.45)" stroke-width="0.35"/>';
                        var tx = cx + (r * 0.78) * Math.cos(rad), ty = cy + (r * 0.78) * Math.sin(rad);
                        out += '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="3.2" fill="#1c1a17" font-weight="700">' + g.dir + '·' + g.gua + '</text>';
                    });
                    if (lpState.fpTargetDeg != null) {
                        var tRad = (lpState.fpTargetDeg + lpState.fpNorthDeg - 90) * Math.PI / 180;
                        out += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + r * 1.1 * Math.cos(tRad)).toFixed(1) + '" y2="' + (cy + r * 1.1 * Math.sin(tRad)).toFixed(1) + '" stroke="#2b5f8a" stroke-width="0.9"/>';
                    }
                    out += '<circle cx="' + cx + '" cy="' + cy + '" r="1.4" fill="#b5402a"/>';
                    return out;
                })() +
            '</svg>' +
        '</div>' +
        '<p style="margin-top:8px;font-size:13.5px">' + (lpState.fpTargetLabel ? '<b>量测结果：</b>' + esc(lpState.fpTargetLabel) : '点击画布中任意功能区位置，即可测出该位置相对于屋心的二十四山方位、玄空飞星与八宅吉凶。') + '</p>' +
    '</div>';
    return html;
}

function renderGeoOptTab(opt, linked) {
    var html = '<div class="card"><h2>人宅合一 · 命理与堪舆地理联合优化</h2>' +
        '<p style="font-size:15px">当前综合宅运与命宅评分：<b style="font-size:24px;color:var(--cinnabar)">' + opt.houseScore + '</b> / 100 ｜ 最优喜用方位：<b style="color:var(--good)">' + esc(opt.bestDir.dir + '（' + opt.bestDir.gua + ' · ' + opt.bestDir.wx + '）') + '</b> ｜ 避忌方位：<b>' + esc(opt.avoidDir.dir) + '</b></p>';
    if (!linked.bazi) {
        html += '<p style="font-size:13px;color:var(--cinnabar)">提示：尚未排定八字命盘，当前仅以玄空、八宅与地理坐标计算；先在「子平八字」排盘后，将自动叠加个人喜用神、调候气候与紫微田宅宫联合优化！</p>';
    }
    if (opt.personalTips.length) {
        html += '<h3>命主专属堪舆校准提示</h3><ul style="font-size:13.5px;margin-left:18px;color:var(--ink-soft)">' +
            opt.personalTips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
    }
    html += '<h3>八方居住 / 工位 / 布局优选排行</h3><div class="tbl-wrap"><table><thead><tr><th>方位</th><th>八卦五行</th><th>契合分</th><th>命理与堪舆依据</th></tr></thead><tbody>' +
        opt.sectorScores.map(function (s) {
            return '<tr><td><b>' + esc(s.dir) + '</b></td><td>' + esc(s.gua + ' · ' + s.wx) + '</td>' +
                '<td><span class="lv-tag ' + (s.score >= 70 ? 'lv-good' : s.score >= 50 ? 'lv-mid' : 'lv-bad') + '">' + s.score + '</span></td>' +
                '<td class="note-cell">' + esc(s.reasons.join('；') || '平和过渡') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';

    html += '<div class="card"><h2>全国及全球发展城市方位优化（以 ' + lpState.lat + '°N, ' + lpState.lon + '°E 为原点）</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">结合原点至目标城市的大地球面真实方位角、八字喜用神五行与《穷通宝鉴》寒暖燥湿调候气候智能推荐。</p>' +
        '<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>城市</th><th>地区</th><th>方位与真北角</th><th>直线距离</th><th>契合度</th><th>推荐理由</th></tr></thead><tbody>' +
        opt.bestCities.map(function (c) {
            return '<tr class="row-good"><td><b>' + esc(c.name) + '</b></td><td>' + esc(c.region) + '</td>' +
                '<td>' + esc(c.dir + '（' + c.bearing + '°）') + '</td><td>' + Math.round(c.distanceKm) + ' km</td>' +
                '<td><b style="color:var(--good)">' + c.score + '</b></td><td class="note-cell">' + esc(c.reasons.join('、')) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    return html;
}

function renderRightHtml(bundle) {
    var rightTabs = '<div class="card" style="margin-top:0;padding:10px 14px"><div class="tabs" id="lpSubTabs" style="position:static;margin-top:0">' +
        '<button type="button" class="tab' + (lpState.subTab === 'xuankong' ? ' active' : '') + '" data-lt="xuankong">玄空飞星</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'sanhe' ? ' active' : '') + '" data-lt="sanhe">线度·八宅·三合水法</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'locate' ? ' active' : '') + '" data-lt="locate">罗盘校准与定位</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'floorplan' ? ' active' : '') + '" data-lt="floorplan">户型叠盘测向</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'geoopt' ? ' active' : '') + '" data-lt="geoopt">人宅与地理优化</button>' +
    '</div></div>';

    var rightBody = '';
    if (lpState.subTab === 'xuankong') rightBody = renderXuanKongTab(bundle.az, bundle.sitAz, bundle.xk);
    else if (lpState.subTab === 'sanhe') rightBody = renderSanHeAndBaZhaiTab(bundle.az, bundle.sitAz, bundle.bz, bundle.sh);
    else if (lpState.subTab === 'locate') rightBody = renderLocateTab();
    else if (lpState.subTab === 'floorplan') rightBody = renderFloorplanTab();
    else rightBody = renderGeoOptTab(bundle.opt, bundle.linked);

    return rightTabs + rightBody;
}

function renderBubbleHtml() {
    var r = Math.round(lpState.tiltRoll), p = Math.round(lpState.tiltPitch);
    var levelOk = Math.abs(r) <= 12 && Math.abs(p) <= 12;
    var offsetX = Math.max(-24, Math.min(24, r * 0.6));
    var statusLabel = lpState.sensorStatus === 'live'
        ? (levelOk ? '✓ 手机已端平（测向精度高）' : '请放平手机减少磁偏')
        : (lpState.sensorStatus === 'starting' ? '正在唤醒磁力计…请轻摇手机画8字校准' : '可用下方手动微调或点「开启自动罗盘」');
    return '<span><b>水平仪</b> 滚转 ' + r + '° / 俯仰 ' + p + '° · ' + esc(statusLabel) + '</span>' +
        '<div class="lp-level-track"><div class="lp-level-mid"></div><div class="lp-level-dot" id="lpLevelDot" style="transform:translateX(' + offsetX.toFixed(1) + 'px);background:' + (levelOk ? '#3a7d5c' : '#b5402a') + '"></div></div>';
}

function renderSecureWarnHtml() {
    var insecure = typeof window !== 'undefined' && window.isSecureContext === false;
    if (insecure || lpState.sensorStatus === 'insecure') {
        return '<div class="lp-secure-warn"><b>传感器提示：</b>当前网址处于非 HTTPS 环境，手机浏览器会屏蔽自动罗盘与 GPS；若用手机实测，请改用 HTTPS 或 localhost，或点右侧「太阳测影」「户型叠盘」。</div>';
    }
    if (lpState.sensorStatus === 'no-data') {
        return '<div class="lp-secure-warn"><b>未检测到磁力计数据：</b>当前设备（如台式机/部分桌面浏览器）可能无磁力计硬件；您仍可直接在罗盘上滑动、输入度数，或使用「太阳测影」「GPS两点测向」。</div>';
    }
    return '';
}

/* ---------------- 主渲染 ---------------- */
function renderLuopan() {
    var mount = $('luopanMount');
    if (!mount) return;
    var bundle = computeBundle();
    var activeModeObj = DIAL_MODES.filter(function (m) { return m.key === lpState.dialMode; })[0] || DIAL_MODES[0];

    var leftHtml = '<div class="card lp-dial-card">' +
        '<div class="lp-mode-bar" id="lpModeBar">' +
            DIAL_MODES.map(function (m) {
                return '<button type="button" class="lp-mode-btn' + (lpState.dialMode === m.key ? ' active' : '') + '" data-lpmode="' + m.key + '">' + esc(m.name) + '</button>';
            }).join('') +
        '</div>' +
        '<div class="lp-mode-meta">' + esc(activeModeObj.desc) + '</div>' +
        '<div class="lp-frame">' +
            '<div class="lp-svg-viewport" id="lpSvgBox">' +
                renderLuopanSvg(bundle.az, bundle.sitAz, bundle.xk, bundle.bz, true) +
                '<div class="lp-zoom-pills" id="lpZoomPills">' +
                    [1, 1.4, 1.8].map(function (z) {
                        return '<button type="button" class="lp-zoom-btn' + (lpState.zoom === z ? ' active' : '') + '" data-lpzoom="' + z + '">' + z + '×</button>';
                    }).join('') +
                '</div>' +
            '</div>' +
        '</div>' +
        '<div class="lp-readout" id="lpReadout">' +
            '<div><span>向首方位</span><b>' + esc(bundle.az.diPan.name) + '山 ' + round1(bundle.az.degree) + '°</b></div>' +
            '<div><span>坐山山向</span><b>' + esc(bundle.sitAz.diPan.name) + '山 ' + round1(bundle.sitAz.degree) + '°</b></div>' +
            '<div><span>分金线度</span><b>' + esc(bundle.az.fenJin.ganzhi) + '</b></div>' +
        '</div>' +
        '<div class="lp-quickbar">' +
            '<button type="button" class="lp-quick-btn' + (lpState.sensorActive ? ' is-live' : '') + '" id="btnQuickCompass">' + (lpState.sensorActive ? '🧭 停止定向' : '🧭 自动罗盘') + '</button>' +
            '<button type="button" class="lp-quick-btn' + (lpState.locked ? ' is-locked' : '') + '" id="btnQuickLock">' + (lpState.locked ? '🔓 已锁定' : '🔒 锁定向首') + '</button>' +
            '<button type="button" class="lp-quick-btn" id="btnQuickGps">📍 GPS校偏</button>' +
            '<button type="button" class="lp-quick-btn" id="btnQuickSun">☀️ 太阳定北</button>' +
        '</div>' +
        '<div class="lp-bubble-bar" id="lpBubbleBar">' + renderBubbleHtml() + '</div>' +
        '<div id="lpSecureWarnBox">' + renderSecureWarnHtml() + '</div>' +
        '<input type="range" id="lpSlider" min="0" max="359.5" step="0.5" value="' + lpState.facingDeg + '" style="margin-top:10px">' +
        '<div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px;align-items:center">' +
            '<button type="button" class="btn btn-xs ghost" data-step="-5">-5°</button>' +
            '<button type="button" class="btn btn-xs ghost" data-step="-1">-1°</button>' +
            '<button type="button" class="btn btn-xs ghost" data-step="1">+1°</button>' +
            '<button type="button" class="btn btn-xs ghost" data-step="5">+5°</button>' +
            '<button type="button" class="btn btn-xs ghost" id="btnLpSnap">归正山</button>' +
            '<button type="button" class="btn btn-xs ghost" id="btnLpFlip">坐向互换</button>' +
            '<input type="number" id="lpDegInput" min="0" max="359.9" step="0.1" value="' + round1(lpState.facingDeg) + '" style="width:74px;min-height:34px;padding:4px 6px;border:1px solid var(--line);border-radius:6px">' +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;font-size:12px">' +
            '<span class="field-label">九宫朝向</span>' +
            '<div class="seg" id="lpTopDirSeg" style="flex:1">' +
                '<button type="button" class="seg-btn' + (lpState.topDir === 'north' ? ' active' : '') + '" data-td="north">北上地图式</button>' +
                '<button type="button" class="seg-btn' + (lpState.topDir === 'south' ? ' active' : '') + '" data-td="south">南上古罗盘</button>' +
            '</div>' +
        '</div>' +
    '</div>';

    mount.innerHTML = '<div class="lp-workspace">' + leftHtml + '<div id="lpRightMount">' + renderRightHtml(bundle) + '</div></div>';
    bindDialEvents();
    bindRightEvents();
}

function updateRightMountOnly() {
    var rm = $('lpRightMount');
    if (!rm) { renderLuopan(); return; }
    var bundle = computeBundle();
    rm.innerHTML = renderRightHtml(bundle);
    bindRightEvents();
}

/* ---------------- 零重绘 60fps 旋转引擎 ---------------- */
var lastRightMountain = null;
var lastUiTextTs = 0;
var lastRightSyncTs = 0;

function applyRotationInstant(isSmooth) {
    var disc = $('lpRotDisc');
    var needle = $('lpMagNeedle');
    var dec = currentDeclination();
    if (disc) {
        if (disc.classList && disc.classList.toggle) disc.classList.toggle('lp-smooth', !!isSmooth);
        disc.style.transform = 'rotate(' + (-lpState.facingDeg).toFixed(2) + 'deg)';
    }
    if (needle) {
        needle.style.transform = 'rotate(' + (-norm360(lpState.facingDeg - dec)).toFixed(2) + 'deg)';
    }

    var now = Date.now();
    if (now - lastUiTextTs >= 80 || isSmooth) {
        lastUiTextTs = now;
        var az = L.inspectAzimuth(lpState.facingDeg);
        var sitAz = L.inspectAzimuth(az.oppositeDegree);
        if ($('lpDegInput')) $('lpDegInput').value = round1(lpState.facingDeg);
        if ($('lpSlider')) $('lpSlider').value = lpState.facingDeg;
        if ($('lpReadout')) {
            $('lpReadout').innerHTML =
                '<div><span>向首方位</span><b>' + esc(az.diPan.name) + '山 ' + round1(az.degree) + '°</b></div>' +
                '<div><span>坐山山向</span><b>' + esc(sitAz.diPan.name) + '山 ' + round1(sitAz.degree) + '°</b></div>' +
                '<div><span>分金线度</span><b>' + esc(az.fenJin.ganzhi) + '</b></div>';
        }
        if ($('lpBubbleBar')) $('lpBubbleBar').innerHTML = renderBubbleHtml();
        var mKey = az.diPan.name + '-' + lpState.dialMode;
        if (lastRightMountain !== mKey && now - lastRightSyncTs >= 360) {
            lastRightMountain = mKey;
            lastRightSyncTs = now;
            updateRightMountOnly();
        }
    }
}

/* ---------------- 指针转盘手势（顺应手指转动方向） ---------------- */
var dragState = null;

function pointerAngle(ev, box) {
    var rect = box.getBoundingClientRect();
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var clientX = (ev.touches && ev.touches[0]) ? ev.touches[0].clientX : ev.clientX;
    var clientY = (ev.touches && ev.touches[0]) ? ev.touches[0].clientY : ev.clientY;
    return Math.atan2(clientY - cy, clientX - cx) * 180 / Math.PI;
}

function handleDragMove(ev) {
    if (!dragState) return;
    var box = $('lpSvgBox');
    if (!box) { dragState = null; return; }
    var a = pointerAngle(ev, box);
    var delta = a - dragState.prevAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    dragState.prevAngle = a;
    // 转盘跟手转动 +delta 度 => 向首度数反向变化 -delta 度（正针逆转迎红线）
    lpState.facingDeg = round1(norm360(lpState.facingDeg - delta));
    applyRotationInstant(false);
}

function handleDragEnd() {
    if (!dragState) return;
    dragState = null;
    renderLuopan();
}

window.addEventListener('mousemove', handleDragMove);
window.addEventListener('mouseup', handleDragEnd);
window.addEventListener('touchmove', function (e) {
    if (dragState) {
        if (e.cancelable) e.preventDefault();
        handleDragMove(e);
    }
}, { passive: false });
window.addEventListener('touchend', handleDragEnd);

/* ---------------- 事件绑定 ---------------- */
function bindDialEvents() {
    document.querySelectorAll('#lpModeBar .lp-mode-btn').forEach(function (b) {
        b.addEventListener('click', function () {
            lpState.dialMode = b.dataset.lpmode;
            renderLuopan();
        });
    });
    document.querySelectorAll('#lpZoomPills .lp-zoom-btn').forEach(function (b) {
        b.addEventListener('click', function (e) {
            if (e && e.stopPropagation) e.stopPropagation();
            lpState.zoom = Number(b.dataset.lpzoom) || 1;
            var svg = $('lpSvgDial');
            if (svg) svg.style.transform = 'scale(' + lpState.zoom + ')';
            document.querySelectorAll('#lpZoomPills .lp-zoom-btn').forEach(function (x) {
                x.classList.toggle('active', Number(x.dataset.lpzoom) === lpState.zoom);
            });
        });
    });
    document.querySelectorAll('#lpTopDirSeg .seg-btn').forEach(function (b) {
        b.addEventListener('click', function () {
            lpState.topDir = b.dataset.td;
            renderLuopan();
        });
    });
    $('btnQuickCompass').addEventListener('click', toggleCompassSensor);
    $('btnQuickLock').addEventListener('click', function () {
        lpState.locked = !lpState.locked;
        $('btnQuickLock').classList.toggle('is-locked', lpState.locked);
        $('btnQuickLock').textContent = lpState.locked ? '🔓 已锁定' : '🔒 锁定向首';
        if (window.AppShared) window.AppShared.toast(lpState.locked ? '已锁定当前向首度数' : '已解除锁定，可继续转盘或自动定向');
    });
    $('btnQuickGps').addEventListener('click', requestGps);
    $('btnQuickSun').addEventListener('click', function () {
        var sun = L.sunPosition(Date.now(), lpState.lat, lpState.lon);
        lpState.subTab = 'locate';
        if (!lpState.locked) lpState.facingDeg = round1(norm360(sun.azimuth + lpState.sunRelAngle));
        renderLuopan();
        if (window.AppShared) window.AppShared.toast('已切换太阳测影定位，当前太阳方位 ' + sun.azimuth + '°');
    });
    $('lpSlider').addEventListener('input', function () {
        if (lpState.locked) return;
        lpState.facingDeg = norm360($('lpSlider').value);
        applyRotationInstant(false);
    });
    $('lpSlider').addEventListener('change', function () {
        if (lpState.locked) return;
        lpState.facingDeg = norm360($('lpSlider').value);
        renderLuopan();
    });
    $('lpDegInput').addEventListener('change', function () {
        lpState.locked = false;
        lpState.facingDeg = norm360($('lpDegInput').value);
        renderLuopan();
    });
    document.querySelectorAll('[data-step]').forEach(function (b) {
        b.addEventListener('click', function () {
            lpState.locked = false;
            lpState.facingDeg = norm360(lpState.facingDeg + Number(b.dataset.step));
            renderLuopan();
        });
    });
    $('btnLpSnap').addEventListener('click', function () {
        lpState.locked = false;
        lpState.facingDeg = L.inspectAzimuth(lpState.facingDeg).diPan.center;
        renderLuopan();
    });
    $('btnLpFlip').addEventListener('click', function () {
        lpState.locked = false;
        lpState.facingDeg = norm360(lpState.facingDeg + 180);
        renderLuopan();
    });
    var svgBox = $('lpSvgBox');
    if (svgBox) {
        svgBox.addEventListener('mousedown', function (e) {
            if (lpState.locked || (e.target && e.target.closest && e.target.closest('.lp-zoom-pills'))) return;
            dragState = { prevAngle: pointerAngle(e, svgBox) };
        });
        svgBox.addEventListener('touchstart', function (e) {
            if (lpState.locked || (e.target && e.target.closest && e.target.closest('.lp-zoom-pills'))) return;
            dragState = { prevAngle: pointerAngle(e, svgBox) };
        }, { passive: true });
    }
}

function bindRightEvents() {
    document.querySelectorAll('#lpSubTabs .tab').forEach(function (t) {
        t.addEventListener('click', function () {
            lpState.subTab = t.dataset.lt;
            updateRightMountOnly();
        });
    });
    if (lpState.subTab === 'xuankong') {
        $('lpPeriod').addEventListener('change', function () { lpState.period = Number($('lpPeriod').value); renderLuopan(); });
        $('lpTiGua').addEventListener('change', function () { lpState.tiGua = $('lpTiGua').value; renderLuopan(); });
        $('lpXkYear').addEventListener('change', function () { lpState.xkYear = Number($('lpXkYear').value) || lpState.xkYear; renderLuopan(); });
        $('lpXkMonth').addEventListener('change', function () { lpState.xkMonth = Number($('lpXkMonth').value) || lpState.xkMonth; renderLuopan(); });
    } else if (lpState.subTab === 'sanhe') {
        ['lpWaterIn', 'lpWaterOut', 'lpSandDeg'].forEach(function (id) {
            $(id).addEventListener('change', function () {
                lpState.waterInDeg = norm360($('lpWaterIn').value);
                lpState.waterOutDeg = norm360($('lpWaterOut').value);
                lpState.sandDeg = norm360($('lpSandDeg').value);
                updateRightMountOnly();
            });
        });
    } else if (lpState.subTab === 'locate') {
        $('btnToggleSensor').addEventListener('click', toggleCompassSensor);
        $('btnGetGps').addEventListener('click', requestGps);
        $('lpDecInput').addEventListener('change', function () { lpState.declination = Number($('lpDecInput').value); renderLuopan(); });
        $('lpSunRel').addEventListener('change', function () { lpState.sunRelAngle = Number($('lpSunRel').value) || 0; updateRightMountOnly(); });
        $('btnApplySun').addEventListener('click', function () {
            lpState.locked = false;
            var sun = L.sunPosition(Date.now(), lpState.lat, lpState.lon);
            lpState.facingDeg = round1(norm360(sun.azimuth + lpState.sunRelAngle));
            renderLuopan();
            if (window.AppShared) window.AppShared.toast('已按太阳真北校准设置向首 ' + lpState.facingDeg + '°');
        });
        ['lpPtALat', 'lpPtALon', 'lpPtBLat', 'lpPtBLon'].forEach(function (id) {
            $(id).addEventListener('change', function () {
                lpState.ptA.lat = Number($('lpPtALat').value);
                lpState.ptA.lon = Number($('lpPtALon').value);
                lpState.ptB.lat = Number($('lpPtBLat').value);
                lpState.ptB.lon = Number($('lpPtBLon').value);
                updateRightMountOnly();
            });
        });
        $('btnApplyPts').addEventListener('click', function () {
            lpState.locked = false;
            var bd = L.bearingAndDistance(lpState.ptA.lat, lpState.ptA.lon, lpState.ptB.lat, lpState.ptB.lon);
            lpState.facingDeg = round1(bd.bearing);
            renderLuopan();
            if (window.AppShared) window.AppShared.toast('已设置两点测向角 ' + lpState.facingDeg + '°');
        });
    } else if (lpState.subTab === 'floorplan') {
        $('btnUploadFp').addEventListener('click', function () { $('lpFpFile').click(); });
        $('lpFpFile').addEventListener('change', function () {
            var file = $('lpFpFile').files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () { lpState.fpImgUrl = reader.result; updateRightMountOnly(); };
            reader.readAsDataURL(file);
        });
        $('lpFpNorth').addEventListener('change', function () { lpState.fpNorthDeg = Number($('lpFpNorth').value) || 0; updateRightMountOnly(); });
        $('lpFpCx').addEventListener('change', function () { lpState.fpCx = Number($('lpFpCx').value) || 50; updateRightMountOnly(); });
        $('lpFpCy').addEventListener('change', function () { lpState.fpCy = Number($('lpFpCy').value) || 50; updateRightMountOnly(); });
        $('lpFpScale').addEventListener('input', function () { lpState.fpScale = Number($('lpFpScale').value) || 38; updateRightMountOnly(); });
        $('lpFpSvg').addEventListener('click', function (e) {
            var rect = $('lpFpSvg').getBoundingClientRect();
            var px = (e.clientX - rect.left) / rect.width * 100;
            var py = (e.clientY - rect.top) / rect.height * 100;
            var deg = Math.atan2(py - lpState.fpCy, px - lpState.fpCx) * 180 / Math.PI + 90 - lpState.fpNorthDeg;
            var trueDeg = round1(norm360(deg));
            var info = L.inspectAzimuth(trueDeg);
            lpState.fpTargetDeg = trueDeg;
            lpState.fpTargetLabel = info.diPan.gua + '宫 · ' + info.diPan.name + '山 (' + trueDeg + '°) · 飞星[' +
                L.computeXuanKong(lpState.period, lpState.facingDeg).palaces[info.diPan.luoshu].pairNote + ']';
            updateRightMountOnly();
        });
    }
}

/* ---------------- 传感器引擎（倾角补偿 + 循环平滑 + 安全检测） ---------------- */
var sensorObj = null;
var sensorWatchTimer = null;
var smoothX = 1, smoothY = 0, smoothInit = false;

function getScreenAngle() {
    if (typeof window === 'undefined') return 0;
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
        return window.screen.orientation.angle;
    }
    return typeof window.orientation === 'number' ? window.orientation : 0;
}

function pushSmoothedHeading(rawDeg, sourceLabel, rollDeg, pitchDeg) {
    if (!lpState.sensorActive) return;
    if (rollDeg != null && isFinite(rollDeg)) lpState.tiltRoll = rollDeg;
    if (pitchDeg != null && isFinite(pitchDeg)) lpState.tiltPitch = pitchDeg;
    if (rawDeg == null || !isFinite(rawDeg)) return;

    lpState.sensorStatus = 'live';
    lpState.sensorSource = sourceLabel || lpState.sensorSource;
    clearTimeout(sensorWatchTimer);

    var adjusted = norm360(rawDeg + getScreenAngle());
    var rad = adjusted * Math.PI / 180;
    if (!smoothInit) {
        smoothX = Math.cos(rad);
        smoothY = Math.sin(rad);
        smoothInit = true;
    } else {
        smoothX = smoothX * 0.72 + Math.cos(rad) * 0.28;
        smoothY = smoothY * 0.72 + Math.sin(rad) * 0.28;
    }
    var smoothed = round1(norm360(Math.atan2(smoothY, smoothX) * 180 / Math.PI));
    lpState.rawMagDeg = smoothed;
    if (!lpState.locked) {
        lpState.facingDeg = round1(norm360(smoothed + currentDeclination()));
        applyRotationInstant(false);
    } else if ($('lpBubbleBar')) {
        $('lpBubbleBar').innerHTML = renderBubbleHtml();
    }
}

function compassHeadingFromEuler(alpha, beta, gamma) {
    var rad = Math.PI / 180;
    var a = alpha * rad, b = beta * rad, g = gamma * rad;
    var cA = Math.cos(a), sA = Math.sin(a);
    var cB = Math.cos(b), sB = Math.sin(b);
    var cG = Math.cos(g), sG = Math.sin(g);
    if (Math.abs(cB) >= 0.35) {
        // 平持手机时以机身顶部 (+Y_dev) 投影于地平东/北分量，免受翻滚角扰动
        var eY = -sA * cB;
        var nY = cA * cB;
        return norm360(Math.atan2(eY, nY) * 180 / Math.PI);
    }
    // 直立举起手机时切换后置镜头法线 (-Z_dev)
    var eZ = -cA * sG - sA * sB * cG;
    var nZ = -sA * sG + cA * sB * cG;
    return norm360(Math.atan2(eZ, nZ) * 180 / Math.PI);
}

function handleDeviceOrientation(e) {
    if (!lpState.sensorActive) return;
    var roll = typeof e.gamma === 'number' ? e.gamma : 0;
    var pitch = typeof e.beta === 'number' ? e.beta : 0;
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) {
        pushSmoothedHeading(e.webkitCompassHeading, 'iOS 磁罗盘（已倾角补偿）', roll, pitch);
    } else if (typeof e.alpha === 'number' && !isNaN(e.alpha)) {
        var heading = compassHeadingFromEuler(e.alpha, pitch, roll);
        pushSmoothedHeading(heading, e.absolute ? '绝对方向角（倾角补偿）' : '设备方向角（倾角补偿）', roll, pitch);
    }
}

function stopCompassSensor(silent) {
    lpState.sensorActive = false;
    lpState.sensorStatus = 'idle';
    clearTimeout(sensorWatchTimer);
    if (sensorObj) {
        try { sensorObj.stop(); } catch (err) {}
        sensorObj = null;
    }
    if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('deviceorientationabsolute', handleDeviceOrientation);
        window.removeEventListener('deviceorientation', handleDeviceOrientation);
    }
    if (!silent) renderLuopan();
}

function toggleCompassSensor() {
    if (lpState.sensorActive) {
        stopCompassSensor(false);
        return;
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
        lpState.sensorStatus = 'insecure';
        renderLuopan();
        if (window.AppShared) window.AppShared.toast('当前非 HTTPS 网址，手机浏览器会禁止磁力计；请使用 HTTPS 或下方太阳测影');
        return;
    }

    function beginListen() {
        smoothInit = false;
        lpState.sensorActive = true;
        lpState.sensorStatus = 'starting';

        var startedAbs = false;
        if (typeof window.AbsoluteOrientationSensor === 'function') {
            try {
                sensorObj = new window.AbsoluteOrientationSensor({ frequency: 30, referenceFrame: 'device' });
                sensorObj.addEventListener('reading', function () {
                    var q = sensorObj && sensorObj.quaternion;
                    if (!q || q.length < 4) return;
                    var qx = q[0], qy = q[1], qz = q[2], qw = q[3];
                    // W3C 四元数旋转矩阵（设备坐标 -> ENU 地理东/北/天）
                    var r01 = 2 * (qx * qy - qw * qz), r11 = 1 - 2 * (qx * qx + qz * qz), r21 = 2 * (qy * qz + qw * qx);
                    var r02 = 2 * (qx * qz + qw * qy), r12 = 2 * (qy * qz - qw * qx), r20 = 2 * (qx * qz - qw * qy);
                    var roll = Math.asin(Math.max(-1, Math.min(1, -r20))) * 180 / Math.PI;
                    var pitch = Math.asin(Math.max(-1, Math.min(1, r21))) * 180 / Math.PI;
                    var heading = Math.abs(r21) < 0.72
                        ? norm360(Math.atan2(r01, r11) * 180 / Math.PI)
                        : norm360(Math.atan2(-r02, -r12) * 180 / Math.PI);
                    pushSmoothedHeading(heading, 'W3C 四元数绝对罗盘', roll, pitch);
                });
                sensorObj.addEventListener('error', function () {
                    if (sensorObj) { try { sensorObj.stop(); } catch (e) {} sensorObj = null; }
                });
                sensorObj.start();
                startedAbs = true;
            } catch (e) { sensorObj = null; }
        }
        window.addEventListener('deviceorientationabsolute', handleDeviceOrientation);
        window.addEventListener('deviceorientation', handleDeviceOrientation);

        clearTimeout(sensorWatchTimer);
        sensorWatchTimer = setTimeout(function () {
            if (lpState.sensorActive && lpState.sensorStatus === 'starting') {
                lpState.sensorStatus = 'no-data';
                if ($('lpSecureWarnBox')) $('lpSecureWarnBox').innerHTML = renderSecureWarnHtml();
                if ($('lpBubbleBar')) $('lpBubbleBar').innerHTML = renderBubbleHtml();
            }
        }, 1600);

        renderLuopan();
        if (window.AppShared) window.AppShared.toast(startedAbs ? '已启动高精度倾角补偿自动罗盘' : '已启动自动罗盘监听，请将手机尽量放平');
    }

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(function (res) {
            if (res === 'granted') beginListen();
            else {
                lpState.sensorStatus = 'denied';
                if (window.AppShared) window.AppShared.toast('未获得方向传感器权限，请在系统设置中允许访问动作与方向');
            }
        }).catch(function () {
            lpState.sensorStatus = 'denied';
            if (window.AppShared) window.AppShared.toast('传感器授权请求失败');
        });
    } else {
        beginListen();
    }
}

function requestGps() {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
        lpState.sensorStatus = 'insecure';
        renderLuopan();
        if (window.AppShared) window.AppShared.toast('非 HTTPS 环境无法获取 GPS 定位');
        return;
    }
    if (!navigator.geolocation) {
        if (window.AppShared) window.AppShared.toast('浏览器不支持 GPS 地理定位');
        return;
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
        lpState.lat = round1(pos.coords.latitude * 100) / 100;
        lpState.lon = round1(pos.coords.longitude * 100) / 100;
        lpState.ptA.lat = pos.coords.latitude;
        lpState.ptA.lon = pos.coords.longitude;
        renderLuopan();
        if (window.AppShared) window.AppShared.toast('GPS 定位成功：' + lpState.lat + '°N, ' + lpState.lon + '°E（地磁偏角 ' + currentDeclination() + '°）');
    }, function (err) {
        if (window.AppShared) window.AppShared.toast('定位失败：' + err.message);
    }, { enableHighAccuracy: true, timeout: 8000 });
}

window.addEventListener('app:computed', function (e) {
    if (e.detail && e.detail.form) {
        if (e.detail.form.lat != null && !isNaN(e.detail.form.lat)) lpState.lat = e.detail.form.lat;
        if (e.detail.form.lon != null && !isNaN(e.detail.form.lon)) lpState.lon = e.detail.form.lon;
    }
    renderLuopan();
});
window.addEventListener('app:domain', function (e) {
    if (e.detail && e.detail.domain === 'luopan') renderLuopan();
});
document.addEventListener('DOMContentLoaded', function () { renderLuopan(); });

window.LuopanUI = {
    getState: function () { return lpState; },
    render: renderLuopan
};
})();
