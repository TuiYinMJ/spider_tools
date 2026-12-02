/* ============================================================
   罗盘堪舆与地理优化 UI 控制器（引擎见 js/luopan.js）
   多制式矢量罗盘 · 磁力计/GPS/两点测向/太阳测影/户型叠盘 · 玄空/八宅/三合/人宅地理优化
   ============================================================ */
(function () {
'use strict';

var L = window.LuopanApp;

function $(id) { return document.getElementById(id); }
function esc(s) { return window.AppShared ? window.AppShared.esc(s) : String(s == null ? '' : s); }

var lpState = {
    facingDeg: 180.0,       // 向首度数（真北 0° 顺时针）
    dialMode: 'all',        // 'all' | 'sanhe' | 'xuankong' | 'bazhai' | 'yijing'
    topDir: 'north',        // 'north' (北上南下) | 'south' (南上北下古式)
    subTab: 'xuankong',     // 'xuankong' | 'sanhe' | 'locate' | 'floorplan' | 'geoopt'
    period: 9,
    tiGua: 'auto',          // 'auto' | 'on' | 'off'
    xkYear: new Date(Date.now() + 8 * 3600000).getUTCFullYear(),
    xkMonth: new Date(Date.now() + 8 * 3600000).getUTCMonth() + 1,
    lat: 39.90,
    lon: 116.40,
    declination: null,
    waterInDeg: 135,
    waterOutDeg: 225,
    sandDeg: 0,
    // 两点测向
    ptA: { lat: 39.9042, lon: 116.4074 },
    ptB: { lat: 39.9150, lon: 116.4074 },
    // 太阳测影校准
    sunRelAngle: 0,
    // 电子罗盘监听
    sensorActive: false,
    rawMagDeg: null,
    // 户型叠盘
    fpImgUrl: '',
    fpNorthDeg: 0,
    fpCx: 50,               // %
    fpCy: 50,               // %
    fpScale: 38,            // % radius
    fpTargetDeg: null,
    fpTargetLabel: ''
};

var LUOSHU_3X3 = [4, 9, 2, 3, 5, 7, 8, 1, 6]; // 标准方位（北下南上? 若现代北上南下则 [4,9,2] 在上为东南/南/西南，即传统南上北下！清晰标出方位名）
var LUOSHU_NORTH_UP = [6, 1, 8, 7, 5, 3, 2, 9, 4]; // 北上南下九宫（左上乾西北、上中坎正北、右上艮东北…）

function norm360(d) { return ((Number(d) % 360) + 360) % 360; }
function round1(n) { return Math.round(n * 10) / 10; }

function currentDeclination() {
    if (lpState.declination != null && !isNaN(lpState.declination)) return Number(lpState.declination);
    return L.estimateDeclination(lpState.lat, lpState.lon);
}

function getLinkedReports() {
    var bazi = window.AppShared ? window.AppShared.getState().report : null;
    var ziwei = window.ZiweiUI ? window.ZiweiUI.getChart() : null;
    var f = window.AppShared ? window.AppShared.readForm() : null;
    return { bazi: bazi, ziwei: ziwei, form: f };
}

/* ---------------- 高精度 SVG 多环矢量罗盘 ---------------- */
function renderLuopanSvg(az, bz) {
    var cx = 250, cy = 250;
    // 若 north-up，0°在正上方 (-90° SVG)；若 south-up（古式），180°在正上方 (即旋转 +180°)
    var baseRot = lpState.topDir === 'south' ? 180 : 0;
    // 转盘旋转使向首对准顶部基准红线 OR 指针旋转？
    // 真实罗盘体验：指针/准线随 facingDeg 指向对应方位，同时保留清晰方位标！
    // 让底盘固定（北上或南上），外圈红色瞄准准星指向 facingDeg（向首）+ 虚线指向 sitDeg（坐山）最直观准确！
    function svgAngle(deg) { return (deg + baseRot - 90) * Math.PI / 180; }
    function polar(r, deg) {
        var a = svgAngle(deg);
        return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    }

    var s = '<svg class="lp-svg" id="lpSvgDial" viewBox="0 0 500 500" xmlns="http://www.w3.org/2000/svg">';
    s += '<defs><radialGradient id="lpWood" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fbf6ea"/><stop offset="70%" stop-color="#efe3c8"/><stop offset="100%" stop-color="#d8c39b"/></radialGradient></defs>';
    // 底盘外圈
    s += '<circle cx="250" cy="250" r="244" fill="#2c2119" stroke="#8f6224" stroke-width="2"/>';
    s += '<circle cx="250" cy="250" r="236" fill="url(#lpWood)" stroke="#6c5234" stroke-width="1.5"/>';

    // 360° 刻度圈 (r=218..236)
    for (var d = 0; d < 360; d += 1) {
        var isMajor = d % 15 === 0, isMid = d % 5 === 0;
        if (!isMajor && !isMid && d % 2 !== 0) continue;
        var r1 = isMajor ? 216 : (isMid ? 224 : 229);
        var p1 = polar(r1, d), p2 = polar(236, d);
        s += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '" stroke="' + (isMajor ? '#b5402a' : '#6c5234') + '" stroke-width="' + (isMajor ? 1.4 : 0.7) + '"/>';
        if (d % 30 === 0) {
            var pt = polar(206, d);
            s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="9.5" fill="#4a463f" font-weight="700">' + d + '°</text>';
        }
    }

    // 圈层 1（r=156..196）：地盘正针 24 山
    s += '<circle cx="250" cy="250" r="196" fill="none" stroke="#8f6224" stroke-width="1"/>';
    s += '<circle cx="250" cy="250" r="156" fill="none" stroke="#8f6224" stroke-width="1"/>';
    L.MOUNTAINS_24.forEach(function (m) {
        var b1 = m.center - 7.5;
        var p1 = polar(156, b1), p2 = polar(196, b1);
        s += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '" stroke="#c2b08f" stroke-width="0.8"/>';
        var isFace = m.name === az.diPan.name;
        var isSit = norm360(m.center + 180) === norm360(az.diPan.center) || m.name === L.inspectAzimuth(az.oppositeDegree).diPan.name;
        var pt = polar(176, m.center);
        var col = isFace ? '#b5402a' : (isSit ? '#2b5f8a' : (m.xkYang ? '#1c1a17' : '#6b5f52'));
        s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (isFace || isSit ? 14 : 12) + '" font-weight="700" fill="' + col + '">' + m.name + '</text>';
    });

    // 圈层 2（r=116..156）：依盘式变化（三合中/缝针、玄空、易盘64卦、八宅）
    s += '<circle cx="250" cy="250" r="116" fill="none" stroke="#8f6224" stroke-width="1"/>';
    if (lpState.dialMode === 'yijing') {
        L.GUA_64_ORDER.forEach(function (g, i) {
            var deg = i * 5.625 + 2.8125;
            var pt = polar(136, deg);
            var rot = deg + baseRot;
            s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="7.5" fill="#4a463f" transform="rotate(' + rot.toFixed(1) + ' ' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')">' + g[0] + g[3] + '</text>';
        });
    } else if (lpState.dialMode === 'bazhai') {
        var bzMap = {};
        bz.sectors.forEach(function (sec) { bzMap[sec.gua] = sec; });
        var guaAng = [['坎', 0], ['艮', 45], ['震', 90], ['巽', 135], ['离', 180], ['坤', 225], ['兑', 270], ['乾', 315]];
        guaAng.forEach(function (ga) {
            var sec = bzMap[ga[0]];
            var bLine = polar(116, ga[1] - 22.5), bOut = polar(156, ga[1] - 22.5);
            s += '<line x1="' + bLine.x.toFixed(1) + '" y1="' + bLine.y.toFixed(1) + '" x2="' + bOut.x.toFixed(1) + '" y2="' + bOut.y.toFixed(1) + '" stroke="#9e8761" stroke-width="1"/>';
            var pt = polar(136, ga[1]);
            var good = sec && sec.houseNature.indexOf('吉') !== -1;
            s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="' + (good ? '#3a7d5c' : '#b5402a') + '">' + (sec ? sec.houseStar : '') + '</text>';
        });
    } else {
        // 综合 / 三合 / 玄空：展示缝针/中针或24山三元龙
        L.MOUNTAINS_24.forEach(function (m) {
            var deg = lpState.dialMode === 'sanhe' ? norm360(m.center + 7.5) : m.center;
            var pt = polar(136, deg);
            var txt = lpState.dialMode === 'xuankong' ? (m.yuan.charAt(0) + (m.xkYang ? '+' : '-')) : m.name;
            s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="9.5" fill="' + (m.xkYang ? '#b5402a' : '#2b5f8a') + '">' + txt + '</text>';
        });
    }

    // 圈层 3（r=72..116）：先天/后天八卦 + 八方标注
    s += '<circle cx="250" cy="250" r="72" fill="#fbf8f1" stroke="#b5402a" stroke-width="1.2"/>';
    var gua8 = [['坎·北', 0], ['艮·东北', 45], ['震·东', 90], ['巽·东南', 135], ['离·南', 180], ['坤·西南', 225], ['兑·西', 270], ['乾·西北', 315]];
    gua8.forEach(function (g) {
        var b1 = polar(72, g[1] - 22.5), b2 = polar(116, g[1] - 22.5);
        s += '<line x1="' + b1.x.toFixed(1) + '" y1="' + b1.y.toFixed(1) + '" x2="' + b2.x.toFixed(1) + '" y2="' + b2.y.toFixed(1) + '" stroke="#b99c6b" stroke-width="1"/>';
        var pt = polar(94, g[1]);
        s += '<text x="' + pt.x.toFixed(1) + '" y="' + pt.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="700" fill="#1c1a17">' + g[0] + '</text>';
    });

    // 天池与十字准线（红色=向首，蓝色虚线=坐山）
    var pFace = polar(238, lpState.facingDeg);
    var pSit = polar(238, norm360(lpState.facingDeg + 180));
    var pPerp1 = polar(72, norm360(lpState.facingDeg + 90));
    var pPerp2 = polar(72, norm360(lpState.facingDeg - 90));
    s += '<line x1="' + pPerp1.x.toFixed(1) + '" y1="' + pPerp1.y.toFixed(1) + '" x2="' + pPerp2.x.toFixed(1) + '" y2="' + pPerp2.y.toFixed(1) + '" stroke="rgba(181,64,42,0.35)" stroke-width="1"/>';
    s += '<line x1="250" y1="250" x2="' + pSit.x.toFixed(1) + '" y2="' + pSit.y.toFixed(1) + '" stroke="#2b5f8a" stroke-width="2" stroke-dasharray="5 4"/>';
    s += '<line x1="250" y1="250" x2="' + pFace.x.toFixed(1) + '" y2="' + pFace.y.toFixed(1) + '" stroke="#b5402a" stroke-width="2.6"/>';
    s += '<circle cx="' + pFace.x.toFixed(1) + '" cy="' + pFace.y.toFixed(1) + '" r="6" fill="#b5402a" stroke="#fff" stroke-width="1.5"/>';
    s += '<circle cx="250" cy="250" r="24" fill="#fff" stroke="#b5402a" stroke-width="1.5"/>';
    s += '<text x="250" y="246" text-anchor="middle" font-size="11" font-weight="700" fill="#b5402a">向 ' + esc(az.diPan.name) + '</text>';
    s += '<text x="250" y="261" text-anchor="middle" font-size="10" fill="#2b5f8a">坐 ' + esc(L.inspectAzimuth(az.oppositeDegree).diPan.name) + '</text>';
    s += '</svg>';
    return s;
}

/* ---------------- 各个右栏/下栏堪舆子页面 ---------------- */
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
            '<label style="font-size:13px">流年：<input type="number" id="lpXkYear" min="1900" max="2100" value="' + lpState.xkYear + '" style="width:76px"></label>' +
            '<label style="font-size:13px">流月：<input type="number" id="lpXkMonth" min="1" max="12" value="' + lpState.xkMonth + '" style="width:54px"></label>' +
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
        '<h3>九宫飞星排盘（' + (lpState.topDir === 'south' ? '传统南上北下式' : '现代北上南下式') + ' · 左上山星 / 右上向星 / 下中运星 · 流年/流月）</h3>' +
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

    var html = '<div class="card"><h2>方式一：手机实时电子罗盘 + 地磁偏角补偿</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">浏览器调用设备磁力计（支持 Android / iOS）。当地推算磁偏角为 <b>' + (dec >= 0 ? '东偏 +' : '西偏 ') + dec + '°</b>（可在下方手动微调）。</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0;align-items:center">' +
            '<button type="button" class="btn primary" style="padding:8px 20px;font-size:14px;letter-spacing:2px" id="btnToggleSensor">' + (lpState.sensorActive ? '暂停实时罗盘' : '开启实时电子罗盘') + '</button>' +
            '<button type="button" class="btn ghost" id="btnGetGps">获取当前 GPS 经纬度</button>' +
            '<label style="font-size:13px">磁偏角手动校准°：<input type="number" step="0.1" id="lpDecInput" value="' + dec + '" style="width:76px"></label>' +
        '</div>' +
        '<div class="info-grid">' +
            '<div><span class="ik">当前纬度</span><b>' + lpState.lat + '°N</b></div>' +
            '<div><span class="ik">当前经度</span><b>' + lpState.lon + '°E</b></div>' +
            '<div><span class="ik">原始磁北读数</span><b>' + (lpState.rawMagDeg != null ? lpState.rawMagDeg + '°' : '待开启传感器') + '</b></div>' +
            '<div><span class="ik">校准后真北角</span><b>' + (lpState.rawMagDeg != null ? round1(norm360(lpState.rawMagDeg + dec)) + '°' : '—') + '</b></div>' +
        '</div></div>';

    html += '<div class="card"><h2>方式二：太阳实时方位角与立竿测影校准（零磁场干扰！）</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">建筑钢筋水泥与电器会干扰手机磁力计，用此时此刻太阳照射方向或竖杆影向即可定出毫厘不差的真北。</p>' +
        '<div class="info-grid" style="margin-top:8px">' +
            '<div><span class="ik">此刻太阳方位</span><b>' + esc(sun.directionText) + '</b></div>' +
            '<div><span class="ik">日影指向</span><b>' + esc(sun.shadowDirectionText) + '</b></div>' +
            '<div><span class="ik">太阳高度角</span><b>' + sun.altitude + '°</b>' + (sun.isDaylight ? '（日间可见）' : '（夜间在地平线下）') + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;align-items:center">' +
            '<label style="font-size:13px">建筑向首相对于太阳偏角（顺时针°）：<input type="number" id="lpSunRel" value="' + lpState.sunRelAngle + '" style="width:82px"></label>' +
            '<span>推算真北向首：<b>' + round1(sunCalcFacing) + '°（' + esc(L.inspectAzimuth(sunCalcFacing).diPan.name) + '山）</b></span>' +
            '<button type="button" class="btn small" id="btnApplySun">应用此真北度数</button>' +
        '</div></div>';

    html += '<div class="card"><h2>方式三：GPS / 卫星地图两点坐标精密测向</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">在任意地图拾取【A 立极点（屋心）】与【B 参照点（大门向首/水口/案山）】经纬度，大地球面反算精确真北方位角与直线距离。</p>' +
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

function renderFloorplanTab(xk, bz) {
    var html = '<div class="card"><h2>方式四：户型图 / 平面图叠盘测向器</h2>' +
        '<p style="font-size:13px;color:var(--ink-faint)">上传户型图或卫星截图（不出本机），点击画布可设定或拉线测量任意门窗/床/灶/工位的精确方位与飞星吉凶。</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0;align-items:center">' +
            '<button type="button" class="btn small" id="btnUploadFp">上传户型/地图底图</button>' +
            '<input type="file" id="lpFpFile" accept="image/*" hidden>' +
            '<label style="font-size:12.5px">图纸正北偏转°：<input type="number" id="lpFpNorth" value="' + lpState.fpNorthDeg + '" style="width:68px"></label>' +
            '<label style="font-size:12.5px">屋心 X%：<input type="number" id="lpFpCx" min="10" max="90" value="' + lpState.fpCx + '" style="width:58px"></label>' +
            '<label style="font-size:12.5px">屋心 Y%：<input type="number" id="lpFpCy" min="10" max="90" value="' + lpState.fpCy + '" style="width:58px"></label>' +
            '<label style="font-size:12.5px">罗盘缩放%：<input type="range" id="lpFpScale" min="18" max="48" value="' + lpState.fpScale + '" style="width:90px"></label>' +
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
                    var dirs = [['北·坎', 0], ['东北·艮', 45], ['东·震', 90], ['东南·巽', 135], ['南·离', 180], ['西南·坤', 225], ['西·兑', 270], ['西北·乾', 315]];
                    dirs.forEach(function (d) {
                        var rad = (d[1] + lpState.fpNorthDeg - 90) * Math.PI / 180;
                        var radLine = (d[1] - 22.5 + lpState.fpNorthDeg - 90) * Math.PI / 180;
                        var x2 = cx + r * Math.cos(radLine), y2 = cy + r * Math.sin(radLine);
                        out += '<line x1="' + cx + '" y1="' + cy + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="rgba(181,64,42,0.45)" stroke-width="0.35"/>';
                        var tx = cx + (r * 0.78) * Math.cos(rad), ty = cy + (r * 0.78) * Math.sin(rad);
                        out += '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="3.2" fill="#1c1a17" font-weight="700">' + d[0] + '</text>';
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

function renderGeoOptTab(opt) {
    var html = '<div class="card"><h2>人宅合一 · 命理与堪舆地理联合优化</h2>' +
        '<p style="font-size:15px">当前综合宅运与命宅评分：<b style="font-size:24px;color:var(--cinnabar)">' + opt.houseScore + '</b> / 100 ｜ 最优喜用方位：<b style="color:var(--good)">' + esc(opt.bestDir.dir + '（' + opt.bestDir.gua + ' · ' + opt.bestDir.wx + '）') + '</b> ｜ 避忌方位：<b>' + esc(opt.avoidDir.dir) + '</b></p>';
    if (!getLinkedReports().bazi) {
        html += '<p style="font-size:13px;color:var(--cinnabar)">提示：尚未排定八字命盘，当前仅以玄空、八宅与地理坐标计算；先在「子平八字」排盘后，将自动叠加个人喜用神、调候气候、文昌财库与紫微田宅宫联合优化！</p>';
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

/* ---------------- 主渲染 ---------------- */
function renderLuopan() {
    var mount = $('luopanMount');
    if (!mount) return;
    var linked = getLinkedReports();
    var birthYear = linked.bazi ? linked.bazi.chart.birth.year : (linked.form && linked.form.date ? parseInt(linked.form.date.slice(0, 4), 10) : null);
    var gender = linked.bazi ? linked.bazi.chart.gender : (linked.form ? linked.form.gender : 'male');

    var az = L.inspectAzimuth(lpState.facingDeg);
    var sitAz = L.inspectAzimuth(az.oppositeDegree);
    var xk = L.computeXuanKong(lpState.period, lpState.facingDeg, { tiGua: lpState.tiGua, year: lpState.xkYear, month: lpState.xkMonth });
    var bz = L.computeBaZhai(sitAz.diPan.bazi, birthYear, gender);
    var sh = L.computeSanHe(sitAz.diPan.center, lpState.facingDeg, lpState.waterInDeg, lpState.waterOutDeg, lpState.sandDeg);
    var opt = L.optimizeGeography({
        bazi: linked.bazi, ziwei: linked.ziwei,
        facingDeg: lpState.facingDeg, period: lpState.period, tiGua: lpState.tiGua,
        year: lpState.xkYear, month: lpState.xkMonth,
        originLat: lpState.lat, originLon: lpState.lon,
        waterInDeg: lpState.waterInDeg, waterOutDeg: lpState.waterOutDeg, sandDeg: lpState.sandDeg,
        birthYear: birthYear, gender: gender
    });

    var leftHtml = '<div class="card lp-dial-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
            '<select id="lpDialMode">' +
                '<option value="all"' + (lpState.dialMode === 'all' ? ' selected' : '') + '>综合全盘</option>' +
                '<option value="sanhe"' + (lpState.dialMode === 'sanhe' ? ' selected' : '') + '>三合杨公盘(缝针)</option>' +
                '<option value="xuankong"' + (lpState.dialMode === 'xuankong' ? ' selected' : '') + '>三元玄空盘(阴阳龙)</option>' +
                '<option value="bazhai"' + (lpState.dialMode === 'bazhai' ? ' selected' : '') + '>八宅游年盘</option>' +
                '<option value="yijing"' + (lpState.dialMode === 'yijing' ? ' selected' : '') + '>易盘先天64卦</option>' +
            '</select>' +
            '<div class="seg" id="lpTopDirSeg">' +
                '<button type="button" class="seg-btn' + (lpState.topDir === 'north' ? ' active' : '') + '" data-td="north">北上地图式</button>' +
                '<button type="button" class="seg-btn' + (lpState.topDir === 'south' ? ' active' : '') + '" data-td="south">南上古罗盘</button>' +
            '</div>' +
        '</div>' +
        '<div class="lp-svg-box" id="lpSvgBox">' + renderLuopanSvg(az, bz) + '</div>' +
        '<input type="range" id="lpSlider" min="0" max="359.5" step="0.5" value="' + lpState.facingDeg + '" style="margin-top:8px">' +
        '<div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px">' +
            '<button type="button" class="btn small ghost" data-step="-5">-5°</button>' +
            '<button type="button" class="btn small ghost" data-step="-1">-1°</button>' +
            '<button type="button" class="btn small ghost" data-step="1">+1°</button>' +
            '<button type="button" class="btn small ghost" data-step="5">+5°</button>' +
            '<button type="button" class="btn small ghost" id="btnLpSnap">归正山</button>' +
            '<button type="button" class="btn small ghost" id="btnLpFlip">坐向互换</button>' +
            '<input type="number" id="lpDegInput" min="0" max="359.9" step="0.1" value="' + round1(lpState.facingDeg) + '" style="width:72px;padding:3px 6px;border:1px solid var(--line);border-radius:6px">' +
        '</div>' +
        '<div class="lp-readout" id="lpReadout">' +
            '<div><span>向首方位</span><b>' + esc(az.diPan.name) + '山 ' + round1(az.degree) + '°</b></div>' +
            '<div><span>坐山山向</span><b>' + esc(sitAz.diPan.name) + '山 ' + round1(sitAz.degree) + '°</b></div>' +
            '<div><span>分金线度</span><b>' + esc(az.fenJin.ganzhi) + '</b></div>' +
        '</div>' +
    '</div>';

    var rightTabs = '<div class="card" style="margin-top:0;padding:12px 16px"><div class="tabs" id="lpSubTabs" style="position:static;margin-top:0">' +
        '<button type="button" class="tab' + (lpState.subTab === 'xuankong' ? ' active' : '') + '" data-lt="xuankong">玄空飞星</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'sanhe' ? ' active' : '') + '" data-lt="sanhe">线度·八宅·三合水法</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'locate' ? ' active' : '') + '" data-lt="locate">罗盘校准与定位</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'floorplan' ? ' active' : '') + '" data-lt="floorplan">户型叠盘测向</button>' +
        '<button type="button" class="tab' + (lpState.subTab === 'geoopt' ? ' active' : '') + '" data-lt="geoopt">人宅与地理优化</button>' +
    '</div></div>';

    var rightBody = '';
    if (lpState.subTab === 'xuankong') rightBody = renderXuanKongTab(az, sitAz, xk);
    else if (lpState.subTab === 'sanhe') rightBody = renderSanHeAndBaZhaiTab(az, sitAz, bz, sh);
    else if (lpState.subTab === 'locate') rightBody = renderLocateTab();
    else if (lpState.subTab === 'floorplan') rightBody = renderFloorplanTab(xk, bz);
    else rightBody = renderGeoOptTab(opt);

    mount.innerHTML = '<div class="lp-workspace">' + leftHtml + '<div>' + rightTabs + rightBody + '</div></div>';
    bindLuopanEvents();
}

var draggingDial = false;

function updateDialPreviewOnly() {
    var linked = getLinkedReports();
    var birthYear = linked.bazi ? linked.bazi.chart.birth.year : (linked.form && linked.form.date ? parseInt(linked.form.date.slice(0, 4), 10) : null);
    var gender = linked.bazi ? linked.bazi.chart.gender : (linked.form ? linked.form.gender : 'male');
    var az = L.inspectAzimuth(lpState.facingDeg);
    var sitAz = L.inspectAzimuth(az.oppositeDegree);
    var bz = L.computeBaZhai(sitAz.diPan.bazi, birthYear, gender);
    if ($('lpSvgBox')) $('lpSvgBox').innerHTML = renderLuopanSvg(az, bz);
    if ($('lpDegInput')) $('lpDegInput').value = round1(lpState.facingDeg);
    if ($('lpSlider')) $('lpSlider').value = lpState.facingDeg;
    if ($('lpReadout')) {
        $('lpReadout').innerHTML =
            '<div><span>向首方位</span><b>' + esc(az.diPan.name) + '山 ' + round1(az.degree) + '°</b></div>' +
            '<div><span>坐山山向</span><b>' + esc(sitAz.diPan.name) + '山 ' + round1(sitAz.degree) + '°</b></div>' +
            '<div><span>分金线度</span><b>' + esc(az.fenJin.ganzhi) + '</b></div>';
    }
}

function setAngleFromPointer(ev) {
    var box = $('lpSvgBox');
    if (!box) return;
    var rect = box.getBoundingClientRect();
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
    var clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
    var angle = Math.atan2(clientY - cy, clientX - cx) * 180 / Math.PI + 90;
    if (lpState.topDir === 'south') angle -= 180;
    lpState.facingDeg = round1(norm360(angle));
    updateDialPreviewOnly();
}

window.addEventListener('mousemove', function (e) { if (draggingDial) setAngleFromPointer(e); });
window.addEventListener('mouseup', function () {
    if (draggingDial) {
        draggingDial = false;
        renderLuopan();
    }
});
window.addEventListener('touchmove', function (e) { if (draggingDial) { e.preventDefault(); setAngleFromPointer(e); } }, { passive: false });
window.addEventListener('touchend', function () {
    if (draggingDial) {
        draggingDial = false;
        renderLuopan();
    }
});

function bindLuopanEvents() {
    $('lpDialMode').addEventListener('change', function () { lpState.dialMode = $('lpDialMode').value; renderLuopan(); });
    document.querySelectorAll('#lpTopDirSeg .seg-btn').forEach(function (b) {
        b.addEventListener('click', function () { lpState.topDir = b.dataset.td; renderLuopan(); });
    });
    document.querySelectorAll('#lpSubTabs .tab').forEach(function (t) {
        t.addEventListener('click', function () { lpState.subTab = t.dataset.lt; renderLuopan(); });
    });
    $('lpSlider').addEventListener('input', function () {
        lpState.facingDeg = norm360($('lpSlider').value);
        updateDialPreviewOnly();
    });
    $('lpSlider').addEventListener('change', function () {
        lpState.facingDeg = norm360($('lpSlider').value);
        renderLuopan();
    });
    $('lpDegInput').addEventListener('change', function () {
        lpState.facingDeg = norm360($('lpDegInput').value);
        renderLuopan();
    });
    document.querySelectorAll('[data-step]').forEach(function (b) {
        b.addEventListener('click', function () {
            lpState.facingDeg = norm360(lpState.facingDeg + Number(b.dataset.step));
            renderLuopan();
        });
    });
    $('btnLpSnap').addEventListener('click', function () {
        lpState.facingDeg = L.inspectAzimuth(lpState.facingDeg).diPan.center;
        renderLuopan();
    });
    $('btnLpFlip').addEventListener('click', function () {
        lpState.facingDeg = norm360(lpState.facingDeg + 180);
        renderLuopan();
    });

    $('lpSvgBox').addEventListener('mousedown', function (e) { draggingDial = true; setAngleFromPointer(e); });
    $('lpSvgBox').addEventListener('touchstart', function (e) { draggingDial = true; setAngleFromPointer(e); }, { passive: true });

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
                renderLuopan();
            });
        });
    } else if (lpState.subTab === 'locate') {
        $('btnToggleSensor').addEventListener('click', toggleCompassSensor);
        $('btnGetGps').addEventListener('click', requestGps);
        $('lpDecInput').addEventListener('change', function () { lpState.declination = Number($('lpDecInput').value); renderLuopan(); });
        $('lpSunRel').addEventListener('change', function () { lpState.sunRelAngle = Number($('lpSunRel').value) || 0; renderLuopan(); });
        $('btnApplySun').addEventListener('click', function () {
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
                renderLuopan();
            });
        });
        $('btnApplyPts').addEventListener('click', function () {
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
            reader.onload = function () { lpState.fpImgUrl = reader.result; renderLuopan(); };
            reader.readAsDataURL(file);
        });
        $('lpFpNorth').addEventListener('change', function () { lpState.fpNorthDeg = Number($('lpFpNorth').value) || 0; renderLuopan(); });
        $('lpFpCx').addEventListener('change', function () { lpState.fpCx = Number($('lpFpCx').value) || 50; renderLuopan(); });
        $('lpFpCy').addEventListener('change', function () { lpState.fpCy = Number($('lpFpCy').value) || 50; renderLuopan(); });
        $('lpFpScale').addEventListener('input', function () { lpState.fpScale = Number($('lpFpScale').value) || 38; renderLuopan(); });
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
            renderLuopan();
        });
    }
}

function handleDeviceOrientation(e) {
    if (!lpState.sensorActive) return;
    var heading = null;
    if (typeof e.webkitCompassHeading === 'number') heading = e.webkitCompassHeading;
    else if (e.alpha != null) heading = norm360(360 - e.alpha);
    if (heading != null) {
        lpState.rawMagDeg = round1(heading);
        lpState.facingDeg = round1(norm360(heading + currentDeclination()));
        renderLuopan();
    }
}

function toggleCompassSensor() {
    if (lpState.sensorActive) {
        lpState.sensorActive = false;
        window.removeEventListener('deviceorientationabsolute', handleDeviceOrientation);
        window.removeEventListener('deviceorientation', handleDeviceOrientation);
        renderLuopan();
        return;
    }
    function start() {
        lpState.sensorActive = true;
        window.addEventListener('deviceorientationabsolute', handleDeviceOrientation);
        window.addEventListener('deviceorientation', handleDeviceOrientation);
        renderLuopan();
        if (window.AppShared) window.AppShared.toast('已启动电子罗盘监听（桌面端无磁力计时请使用太阳校准或地图测向）');
    }
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(function (res) {
            if (res === 'granted') start();
            else if (window.AppShared) window.AppShared.toast('未获得传感器权限');
        }).catch(function () { if (window.AppShared) window.AppShared.toast('传感器请求失败'); });
    } else start();
}

function requestGps() {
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
        if (window.AppShared) window.AppShared.toast('已定位：' + lpState.lat + '°N, ' + lpState.lon + '°E');
    }, function (err) {
        if (window.AppShared) window.AppShared.toast('定位失败：' + err.message);
    }, { enableHighAccuracy: true, timeout: 6000 });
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
})();
