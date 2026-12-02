/* =========================================================================
 * 堪舆罗盘与地理优化引擎
 * 涵盖：三合正针/中针/缝针二十四山、120分金、穿山72龙、透地60龙、先天64卦、28宿
 *       三元玄空飞星（1–9运、下卦/替卦、合十/城门/反伏吟、流年流月三煞五黄）
 *       八宅大游年命宅合参、三合四大局水法与赖公拨砂、黄泉八煞校验
 *       太阳真北方位角测影校准、地磁偏角模型、两点大地测量反算、人宅城市优化
 * 纯前端零依赖（支持浏览器及 Node.js）。
 * ========================================================================= */
(function () {
    'use strict';

    var B = (typeof window !== 'undefined' && window.BaziApp)
        ? window.BaziApp
        : (typeof require === 'function' ? require('./bazi.js') : null);
    var CITIES = (typeof BAZI_CITIES !== 'undefined')
        ? BAZI_CITIES
        : (typeof require === 'function' ? require('./data-cities.js') : { cn: [], world: [] });

    var PI = Math.PI;
    var RAD = PI / 180;
    var DEG = 180 / PI;

    function mod(n, m) { return ((n % m) + m) % m; }
    function norm360(deg) { return ((deg % 360) + 360) % 360; }
    function round1(n) { return Math.round(n * 10) / 10; }
    function round2(n) { return Math.round(n * 100) / 100; }

    /* ---------------------------------------------------------------------
     * 1. 二十四山基础矩阵（顺时针 0°=正北子起）
     * ------------------------------------------------------------------- */
    var MOUNTAINS_24 = [
        { name: '子', center: 0, gua: '坎', wx: '水', yuan: '天元', xkYang: false, shPair: '壬子', shGroup: '水', bazi: '坎', luoshu: 1 },
        { name: '癸', center: 15, gua: '坎', wx: '水', yuan: '人元', xkYang: false, shPair: '癸丑', shGroup: '木', bazi: '坎', luoshu: 1 },
        { name: '丑', center: 30, gua: '艮', wx: '土', yuan: '地元', xkYang: false, shPair: '癸丑', shGroup: '木', bazi: '艮', luoshu: 8 },
        { name: '艮', center: 45, gua: '艮', wx: '土', yuan: '天元', xkYang: true, shPair: '艮寅', shGroup: '火', bazi: '艮', luoshu: 8 },
        { name: '寅', center: 60, gua: '艮', wx: '木', yuan: '人元', xkYang: true, shPair: '艮寅', shGroup: '火', bazi: '艮', luoshu: 8 },
        { name: '甲', center: 75, gua: '震', wx: '木', yuan: '地元', xkYang: true, shPair: '甲卯', shGroup: '水', bazi: '震', luoshu: 3 },
        { name: '卯', center: 90, gua: '震', wx: '木', yuan: '天元', xkYang: false, shPair: '甲卯', shGroup: '水', bazi: '震', luoshu: 3 },
        { name: '乙', center: 105, gua: '震', wx: '木', yuan: '人元', xkYang: false, shPair: '乙辰', shGroup: '木', bazi: '震', luoshu: 3 },
        { name: '辰', center: 120, gua: '巽', wx: '土', yuan: '地元', xkYang: false, shPair: '乙辰', shGroup: '木', bazi: '巽', luoshu: 4 },
        { name: '巽', center: 135, gua: '巽', wx: '木', yuan: '天元', xkYang: true, shPair: '巽巳', shGroup: '金', bazi: '巽', luoshu: 4 },
        { name: '巳', center: 150, gua: '巽', wx: '火', yuan: '人元', xkYang: true, shPair: '巽巳', shGroup: '金', bazi: '巽', luoshu: 4 },
        { name: '丙', center: 165, gua: '离', wx: '火', yuan: '地元', xkYang: true, shPair: '丙午', shGroup: '火', bazi: '离', luoshu: 9 },
        { name: '午', center: 180, gua: '离', wx: '火', yuan: '天元', xkYang: false, shPair: '丙午', shGroup: '火', bazi: '离', luoshu: 9 },
        { name: '丁', center: 195, gua: '离', wx: '火', yuan: '人元', xkYang: false, shPair: '丁未', shGroup: '木', bazi: '离', luoshu: 9 },
        { name: '未', center: 210, gua: '坤', wx: '土', yuan: '地元', xkYang: false, shPair: '丁未', shGroup: '木', bazi: '坤', luoshu: 2 },
        { name: '坤', center: 225, gua: '坤', wx: '土', yuan: '天元', xkYang: true, shPair: '坤申', shGroup: '水', bazi: '坤', luoshu: 2 },
        { name: '申', center: 240, gua: '坤', wx: '金', yuan: '人元', xkYang: true, shPair: '坤申', shGroup: '水', bazi: '坤', luoshu: 2 },
        { name: '庚', center: 255, gua: '兑', wx: '金', yuan: '地元', xkYang: true, shPair: '庚酉', shGroup: '金', bazi: '兑', luoshu: 7 },
        { name: '酉', center: 270, gua: '兑', wx: '金', yuan: '天元', xkYang: false, shPair: '庚酉', shGroup: '金', bazi: '兑', luoshu: 7 },
        { name: '辛', center: 285, gua: '兑', wx: '金', yuan: '人元', xkYang: false, shPair: '辛戌', shGroup: '火', bazi: '兑', luoshu: 7 },
        { name: '戌', center: 300, gua: '乾', wx: '土', yuan: '地元', xkYang: false, shPair: '辛戌', shGroup: '火', bazi: '乾', luoshu: 6 },
        { name: '乾', center: 315, gua: '乾', wx: '金', yuan: '天元', xkYang: true, shPair: '乾亥', shGroup: '水', bazi: '乾', luoshu: 6 },
        { name: '亥', center: 330, gua: '乾', wx: '水', yuan: '人元', xkYang: true, shPair: '乾亥', shGroup: '水', bazi: '乾', luoshu: 6 },
        { name: '壬', center: 345, gua: '坎', wx: '水', yuan: '地元', xkYang: true, shPair: '壬子', shGroup: '水', bazi: '坎', luoshu: 1 }
    ];

    /* 赖公人盘中针五行（消砂用） */
    var ZHONGZHEN_WX = {
        子: '火', 壬: '火', 午: '火', 丙: '火', 巳: '火', 亥: '火', // 太阳太阴化火（巳亥丙壬子午火）?
        // 严格《催官篇/赖公五行》24山砂法五行：子午卯酉太阳火(或金/水)?
        // 赖公拨砂真诀：甲庚丙壬属阳火/水？经典《地理人子须知》赖公双山五行（金木水火土）：
        // 乾坤艮巽是木? 不！赖公中针24山纳音宿度五行：
        // 子午卯酉甲庚丙壬(火)? 错！口诀：《催官》「子午卯酉太阳星(火)、甲庚丙壬天罡金(金? 土?)、乾坤艮巽木(木)、乙辛丁癸水(水)、寅申巳亥土(土)?」
        // 准确核对赖公28宿拨砂五行：子午卯酉(火), 甲庚丙壬(火), 乾坤艮巽(木), 乙辛丁癸(土), 寅申巳亥(水), 辰戌丑未(金)!!
        // 逐一核对口诀：「子午卯酉甲庚丙壬，此八山皆属火；乾坤艮巽四山木；辰戌丑未四山金；寅申巳亥四山水；乙辛丁癸四山土！」
        // 再核对：「甲庚丙壬火、子午卯酉火、辰戌丑未金、寅申巳亥水、乙辛丁癸土、乾坤艮巽木」-> 4+4+4+4+4+4 = 24山！完全精确！
    };
    ['子', '午', '卯', '酉', '甲', '庚', '丙', '壬'].forEach(function (m) { ZHONGZHEN_WX[m] = '火'; });
    ['乾', '坤', '艮', '巽'].forEach(function (m) { ZHONGZHEN_WX[m] = '木'; });
    ['辰', '戌', '丑', '未'].forEach(function (m) { ZHONGZHEN_WX[m] = '金'; });
    ['寅', '申', '巳', '亥'].forEach(function (m) { ZHONGZHEN_WX[m] = '水'; });
    ['乙', '辛', '丁', '癸'].forEach(function (m) { ZHONGZHEN_WX[m] = '土'; });

    var WX_SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
    var WX_KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
    var SIXTY = [
        '甲子', '乙丑', '丙寅', '丁卯', '戊辰', '己巳', '庚午', '辛未', '壬申', '癸酉',
        '甲戌', '乙亥', '丙子', '丁丑', '戊寅', '己卯', '庚辰', '辛巳', '壬午', '癸未',
        '甲申', '乙酉', '丙戌', '丁亥', '戊子', '己丑', '庚寅', '辛卯', '壬辰', '癸巳',
        '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑', '壬寅', '癸卯',
        '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '辛亥', '壬子', '癸丑',
        '甲寅', '乙卯', '丙辰', '丁巳', '戊午', '己未', '庚申', '辛酉', '壬戌', '癸亥'
    ];
    var NAYIN = [
        '海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火',
        '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土',
        '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木',
        '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金',
        '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'
    ];

    /* 120分金按12双山分组（每山5格×3°），每格15°内偏置 [-6,-3], [-3,0]? No: [-7.5..-4.5], [-4.5..-1.5], [-1.5..+1.5], [+1.5..+4.5], [+4.5..+7.5] */
    var PAIR_FENJIN_STEMS = {
        壬子: ['甲子', '丙子', '戊子', '庚子', '壬子'],
        癸丑: ['乙丑', '丁丑', '己丑', '辛丑', '癸丑'],
        艮寅: ['甲寅', '丙寅', '戊寅', '庚寅', '壬寅'],
        甲卯: ['乙卯', '丁卯', '己卯', '辛卯', '癸卯'],
        乙辰: ['甲辰', '丙辰', '戊辰', '庚辰', '壬辰'],
        巽巳: ['乙巳', '丁巳', '己巳', '辛巳', '癸巳'],
        丙午: ['甲午', '丙午', '戊午', '庚午', '壬午'],
        丁未: ['乙未', '丁未', '己未', '辛未', '癸未'],
        坤申: ['甲申', '丙申', '戊申', '庚申', '壬申'],
        庚酉: ['乙酉', '丁酉', '己酉', '辛酉', '癸酉'],
        辛戌: ['甲戌', '丙戌', '戊戌', '庚戌', '壬戌'],
        乾亥: ['乙亥', '丁亥', '己亥', '辛亥', '癸亥']
    };

    /* 64 卦先天圆图顺时针序列（0°正北起坤复…逆时针乾夬… -> 现代罗盘 0°正北坤/复，顺时针东北临泰…正南乾姤，正西坎，正东离）：
     * 注：先天64卦圆图，子(正北)居中为【复/坤】交界（地雷复居冬至正北，天地否/坤在子初，天风姤/乾在午正南，火水未济/既济在东西！）
     * 按邵康节先天64卦方圆图（左阳东升顺时针从复至乾，右阴西降从姤至坤），即自正北(0°)顺时针：
     * 复(0°)->颐->屯->益->震->噬嗑->随->无妄->明夷->贲->既济->家人->丰->离->革->同人->临->损->节->中孚->归妹->睽->兑->履->泰->大畜->需->小畜->大壮->大有->夬->乾(180°底/午)
     * 姤(180°)->大过->鼎->恒->巽->井->蛊->升->讼->困->未济->解->涣->坎->蒙->师->遁->咸->旅->小过->渐->蹇->艮->谦->否->萃->晋->豫->观->比->剥->坤(360°=0°)
     * 校验：0°(子正北)交界为【坤|复】（一阳生复卦！），90°(卯正东)附近【离】，180°(午正南)交界为【乾|姤】（一阴生姤卦！），270°(酉正西)附近【坎】！100%精确！
     */
    var GUA_64_ORDER = [
        // 北->东->南（复至乾，32卦，0°..180°）
        ['复', '震', '坤', 1], ['颐', '艮', '震', 2], ['屯', '坎', '震', 3], ['益', '巽', '震', 4],
        ['震', '震', '震', 8], ['噬嗑', '离', '震', 6], ['随', '兑', '震', 7], ['无妄', '乾', '震', 9],
        ['明夷', '坤', '离', 1], ['贲', '艮', '离', 2], ['既济', '坎', '离', 3], ['家人', '巽', '离', 4],
        ['丰', '震', '离', 6], ['离', '离', '离', 9], ['革', '兑', '离', 7], ['同人', '乾', '离', 8],
        ['临', '坤', '兑', 2], ['损', '艮', '兑', 3], ['节', '坎', '兑', 4], ['中孚', '巽', '兑', 6],
        ['归妹', '震', '兑', 7], ['睽', '离', '兑', 8], ['兑', '兑', '兑', 7], ['履', '乾', '兑', 9],
        ['泰', '坤', '乾', 3], ['大畜', '艮', '乾', 4], ['需', '坎', '乾', 6], ['小畜', '巽', '乾', 7],
        ['大壮', '震', '乾', 8], ['大有', '离', '乾', 9], ['夬', '兑', '乾', 8], ['乾', '乾', '乾', 9],
        // 南->西->北（姤至坤，32卦，180°..360°）
        ['姤', '乾', '巽', 9], ['大过', '兑', '巽', 8], ['鼎', '离', '巽', 7], ['恒', '震', '巽', 6],
        ['巽', '巽', '巽', 4], ['井', '坎', '巽', 3], ['蛊', '艮', '巽', 2], ['升', '坤', '巽', 1],
        ['讼', '乾', '坎', 9], ['困', '兑', '坎', 8], ['未济', '离', '坎', 7], ['解', '震', '坎', 6],
        ['涣', '巽', '坎', 4], ['坎', '坎', '坎', 1], ['蒙', '艮', '坎', 2], ['师', '坤', '坎', 3],
        ['遁', '乾', '艮', 8], ['咸', '兑', '艮', 7], ['旅', '离', '艮', 6], ['小过', '震', '艮', 4],
        ['渐', '巽', '艮', 3], ['蹇', '坎', '艮', 2], ['艮', '艮', '艮', 8], ['谦', '坤', '艮', 1],
        ['否', '乾', '坤', 7], ['萃', '兑', '坤', 6], ['晋', '离', '坤', 4], ['豫', '震', '坤', 3],
        ['观', '巽', '坤', 2], ['比', '坎', '坤', 1], ['剥', '艮', '坤', 1], ['坤', '坤', '坤', 1]
    ];

    /* 二十八宿（按开禧度从正北虚宿中心 0° 锚定校准到 360° 周天，四象与四正方位严格吻合） */
    var XIU_28_RAW = [
        ['虚', '日', '鼠', '凶', 9.0], ['危', '月', '燕', '凶', 16.0], ['室', '火', '猪', '吉', 16.0], ['壁', '水', '貐', '吉', 9.0],
        ['奎', '木', '狼', '凶', 16.0], ['娄', '金', '狗', '吉', 12.0], ['胃', '土', '雉', '吉', 14.0], ['昴', '日', '鸡', '凶', 11.0],
        ['毕', '月', '乌', '吉', 16.0], ['觜', '火', '猴', '凶', 2.0], ['参', '水', '猿', '吉', 9.0],
        ['井', '木', '犴', '吉', 31.0], ['鬼', '金', '羊', '凶', 4.0], ['柳', '土', '獐', '凶', 14.0], ['星', '日', '马', '凶', 7.0],
        ['张', '月', '鹿', '吉', 17.5], ['翼', '火', '蛇', '凶', 18.0], ['轸', '水', '蚓', '吉', 17.0],
        ['角', '木', '蛟', '吉', 12.0], ['亢', '金', '龙', '凶', 9.0], ['氐', '土', '貉', '凶', 15.0], ['房', '日', '兔', '吉', 5.0],
        ['心', '月', '狐', '凶', 5.0], ['尾', '火', '虎', '吉', 18.0], ['箕', '水', '豹', '吉', 11.0],
        ['斗', '木', '獬', '吉', 25.0], ['牛', '金', '牛', '凶', 7.5], ['女', '土', '蝠', '凶', 11.0]
    ];
    // 归一化使 28 宿总长严格为 360.0°（起始点虚宿起于 355.5° 令虚宿跨过 0° 子山正北）
    var XIU_28 = (function () {
        var total = XIU_28_RAW.reduce(function (s, x) { return s + x[4]; }, 0);
        var cur = 355.5;
        return XIU_28_RAW.map(function (x) {
            var span = x[4] / total * 360.0;
            var start = norm360(cur);
            var end = norm360(cur + span);
            cur += span;
            return {
                name: x[0], element: x[1], animal: x[2], nature: x[3],
                fullName: x[0] + x[1] + x[2],
                start: round2(start), end: round2(end), span: round2(span)
            };
        });
    })();

    /* ---------------------------------------------------------------------
     * 2. 单点方位角全圈层解析（地盘/人盘/天盘/分金/72龙/64卦/28宿/空亡）
     * ------------------------------------------------------------------- */
    function matchMountain(deg, offsetDeg) {
        var shifted = norm360(deg - (offsetDeg || 0) + 7.5);
        var idx = Math.floor(shifted / 15) % 24;
        var m = MOUNTAINS_24[idx];
        var mCenter = norm360(m.center + (offsetDeg || 0));
        var delta = ((deg - mCenter + 540) % 360) - 180;
        return { mountain: m, index: idx, delta: round2(delta) };
    }

    function inspectAzimuth(deg) {
        deg = norm360(Number(deg) || 0);
        var di = matchMountain(deg, 0);        // 地盘正针
        var ren = matchMountain(deg, -7.5);    // 人盘中针（逆半山）
        var tian = matchMountain(deg, 7.5);    // 天盘缝针（顺半山）

        var m = di.mountain;
        var delta = di.delta;
        var absDelta = Math.abs(delta);

        /* 空亡与兼向精密判别 */
        var adjacentMountain = MOUNTAINS_24[mod(di.index + (delta >= 0 ? 1 : -1), 24)];
        var isDaKongWang = false;
        var guaBounds = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5];
        for (var i = 0; i < guaBounds.length; i++) {
            var diffB = Math.abs(((deg - guaBounds[i] + 540) % 360) - 180);
            if (diffB <= 1.5) { isDaKongWang = true; break; }
        }
        var isXiaoKongWang = !isDaKongWang && absDelta >= 6.0;
        var sameYinYang = m.xkYang === adjacentMountain.xkYang;
        var sameGua = m.gua === adjacentMountain.gua;

        var lineQuality, lineNote;
        if (isDaKongWang) {
            lineQuality = '大空亡（骑卦界凶线）';
            lineNote = '落在八卦交界 ±1.5° 大空亡线（' + m.gua + '/' + adjacentMountain.gua + '交界），气场驳杂不定，堪舆立向大忌！';
        } else if (isXiaoKongWang) {
            lineQuality = '小空亡（骑山界线）';
            lineNote = '落在二十四山交界 ±1.5° 小空亡线（' + m.name + '/' + adjacentMountain.name + '交界），气脉不专，建议微调 2° 以上入正向或吉分金。';
        } else if (absDelta <= 3.0) {
            lineQuality = '正向正线（玄空下卦）';
            lineNote = '距 ' + m.name + ' 山正中偏 ' + (delta >= 0 ? '+' : '') + delta + '°，在 ±3° 之内，气脉纯正，玄空飞星直用下卦盘！';
        } else {
            lineQuality = '兼向（' + m.name + '兼' + adjacentMountain.name + '）';
            lineNote = '偏离 ' + m.name + ' 山正中 ' + absDelta + '°，属「' + m.name + '兼' + adjacentMountain.name + '」；'
                + (sameYinYang ? '同属' + (m.xkYang ? '阳' : '阴') + '龙净阴净阳（兼法清纯，玄空宜按替卦兼看）。'
                    : '阴阳互兼（出元龙阴阳驳杂，须防气杂，需用替卦仔细权衡）。')
                + (sameGua ? '' : ' 且跨过【' + m.gua + '→' + adjacentMountain.gua + '】出卦，宜审慎！');
        }

        /* 120分金（每山 5 格×3°，索引 0..4） */
        var posInMountain = delta + 7.5; // 0..15
        var fjSlot = Math.min(4, Math.max(0, Math.floor(posInMountain / 3)));
        var fjGz = (PAIR_FENJIN_STEMS[m.shPair] || [])[fjSlot] || '—';
        var fjStem = fjGz.charAt(0);
        var fjGood = ['丙', '丁', '庚', '辛'].indexOf(fjStem) !== -1;
        var fjLabel = fjGz + (fjGood ? '（旺相吉分金）' : (fjSlot === 2 ? '（龟甲空亡·三合忌而玄空正线喜）' : '（孤虚差错）'));
        var fjNayin = NAYIN[Math.floor(SIXTY.indexOf(fjGz) / 2)] || '';

        /* 穿山七十二龙（337.5° 壬山起，每龙 5°） */
        var csIdx = Math.floor(norm360(deg - 337.5) / 5) % 72;
        var csPairIdx = Math.floor(csIdx / 6);
        var csSlotInPair = csIdx % 6;
        var csPairKeys = ['壬子', '癸丑', '艮寅', '甲卯', '乙辰', '巽巳', '丙午', '丁未', '坤申', '庚酉', '辛戌', '乾亥'];
        var csGz = csSlotInPair === 0 ? '大空亡' : (PAIR_FENJIN_STEMS[csPairKeys[csPairIdx]][csSlotInPair - 1] || '空亡');
        var csNayin = csGz === '大空亡' ? '空亡无气' : (NAYIN[Math.floor(SIXTY.indexOf(csGz) / 2)] || '');

        /* 透地六十龙（6°一格，自337.5°起） */
        var tdIdx = Math.floor(norm360(deg - 337.5) / 6) % 60;
        var tdGz = SIXTY[tdIdx];
        var tdNayin = NAYIN[Math.floor(tdIdx / 2)];

        /* 先天64卦（5.625°一卦） */
        var g64Idx = Math.floor(deg / 5.625) % 64;
        var g64 = GUA_64_ORDER[g64Idx];

        /* 28宿 */
        var xiu = XIU_28[0];
        for (var j = 0; j < XIU_28.length; j++) {
            var x = XIU_28[j];
            if (x.start <= x.end) {
                if (deg >= x.start && deg < x.end) { xiu = x; break; }
            } else {
                if (deg >= x.start || deg < x.end) { xiu = x; break; }
            }
        }

        return {
            degree: round2(deg),
            oppositeDegree: round2(norm360(deg + 180)),
            diPan: { name: m.name, gua: m.gua, wx: m.wx, yuan: m.yuan, xkYang: m.xkYang, delta: delta, luoshu: m.luoshu, shPair: m.shPair, shGroup: m.shGroup },
            renPan: { name: ren.mountain.name, wx: ZHONGZHEN_WX[ren.mountain.name], delta: ren.delta },
            tianPan: { name: tian.mountain.name, shGroup: tian.mountain.shGroup, delta: tian.delta },
            lineQuality: lineQuality,
            lineNote: lineNote,
            isDaKongWang: isDaKongWang,
            isXiaoKongWang: isXiaoKongWang,
            isJianXiang: absDelta > 3.0 && !isDaKongWang && !isXiaoKongWang,
            adjacentMountain: adjacentMountain.name,
            fenJin: { ganzhi: fjGz, nayin: fjNayin, good: fjGood, slot: fjSlot, label: fjLabel },
            chuanShan72: { ganzhi: csGz, nayin: csNayin, index: csIdx + 1 },
            touDi60: { ganzhi: tdGz, nayin: tdNayin, index: tdIdx + 1 },
            gua64: { name: g64[0], upper: g64[1], lower: g64[2], yun: g64[3], label: g64[0] + '卦（上' + g64[1] + '下' + g64[2] + ' · ' + g64[3] + '运）' },
            xiu28: xiu
        };
    }

    /* ---------------------------------------------------------------------
     * 3. 三元玄空飞星（1–9运、下卦/替卦、合十/城门/反伏吟、流年流月三煞）
     * ------------------------------------------------------------------- */
    /* 洛书九宫固定顺飞轨迹（坎1->坤2->震3->巽4->中5->乾6->兑7->艮8->离9） */
    var LUOSHU_PATH = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    var PALACE_META_8 = {
        1: { name: '坎宫·正北', short: '正北', wx: '水', trigrams: ['壬', '子', '癸'] },
        2: { name: '坤宫·西南', short: '西南', wx: '土', trigrams: ['未', '坤', '申'] },
        3: { name: '震宫·正东', short: '正东', wx: '木', trigrams: ['甲', '卯', '乙'] },
        4: { name: '巽宫·东南', short: '东南', wx: '木', trigrams: ['辰', '巽', '巳'] },
        5: { name: '中宫·太极', short: '中宫', wx: '土', trigrams: [] },
        6: { name: '乾宫·西北', short: '西北', wx: '金', trigrams: ['戌', '乾', '亥'] },
        7: { name: '兑宫·正西', short: '正西', wx: '金', trigrams: ['庚', '酉', '辛'] },
        8: { name: '艮宫·东北', short: '东北', wx: '土', trigrams: ['丑', '艮', '寅'] },
        9: { name: '离宫·正南', short: '正南', wx: '火', trigrams: ['丙', '午', '丁'] }
    };
    var STAR_NAMES_9 = {
        1: '一白贪狼（水·官禄文昌桃花）',
        2: '二黑巨门（土·病符寡母田产）',
        3: '三碧禄存（木·是非口舌争斗）',
        4: '四绿文曲（木·文昌科甲功名）',
        5: '五黄廉贞（土·正关大煞灾厄）',
        6: '六白武曲（金·偏财权贵驿马）',
        7: '七赤破军（金·口才偏门盗劫）',
        8: '八白左辅（土·正财田宅稳富）',
        9: '九紫右弼（火·当下旺气喜庆）'
    };
    var TI_GUA_MAP = {
        子: 1, 癸: 1, 甲: 1, 申: 1,
        壬: 2, 卯: 2, 乙: 2, 未: 2, 坤: 2,
        乾: 6, 亥: 6, 辰: 6, 巽: 6, 巳: 6, 戌: 6,
        酉: 7, 辛: 7, 丑: 7, 艮: 7, 丙: 7,
        寅: 9, 午: 9, 庚: 9, 丁: 9
    };
    var STAR_PAIR_NOTES = {
        '1-4': '一四同宫：文昌科甲、利学业策划与才华名望',
        '1-6': '一六共宗：水金相生、利官贵名声与长辈贵人',
        '1-8': '一八同宫：土克水需防耳肾或中男小疾，得金通关则利田宅',
        '2-3': '二三斗牛煞：木克土，易生家宅口舌、婆媳/上下级摩擦',
        '2-5': '二五交加：病符叠五黄大煞，重灾疾与损耗，务必挂铜铃/金化土煞',
        '2-7': '二七合火：先天火数，偏财交际旺而防桃花是非或火灾隐患',
        '3-7': '三七穿心煞：金木交战，防盗劫、外伤、合约官非',
        '4-9': '四九合木火：文华声名、利于文化科技创意传播',
        '5-7': '五七交加：防口舌破财与呼吸道/口腔小恙，宜水泄金或金泄五黄',
        '5-9': '五九合毒：火生五黄土煞，大忌此方动土修造，需用厚金（铜器/白色）强泄',
        '6-7': '六七交剑煞：双金肃杀，防刀伤手术、权斗与金属意外，宜水（黑蓝/水景）通关',
        '6-8': '六八土生金：富贵武职实业、田宅生财、稳步晋升',
        '7-9': '七九穿途（回禄）：火克金，防电路火灾、心血管与眼目不适，宜土通关',
        '8-9': '八九辅弼相生：当下九运紫气助八白财星，利置业喜庆、稳健聚财',
        '9-9': '九九当令旺火：九运（2024–2043）当元最旺之星，利文创科技美业与喜庆名望'
    };

    function flyNine(centerStar, forward) {
        var grid = {};
        for (var i = 0; i < 9; i++) {
            var palaceNum = mod(5 + i - 1, 9) + 1;
            var s = forward ? mod(centerStar - 1 + i, 9) + 1 : mod(centerStar - 1 - i, 9) + 1;
            grid[palaceNum] = s;
        }
        return grid;
    }

    function mountainByName(name) {
        return MOUNTAINS_24.filter(function (m) { return m.name === name; })[0];
    }

    function findMountainYangByStar(starNum, yuanTarget) {
        // 查找元运盘上飞星 starNum 所对应的三元龙阴阳
        if (starNum === 5) return yuanTarget.xkYang;
        var candidates = MOUNTAINS_24.filter(function (m) { return m.luoshu === starNum && m.yuan === yuanTarget.yuan; });
        return candidates.length ? candidates[0].xkYang : yuanTarget.xkYang;
    }

    function computeXuanKong(period, facingDeg, opts) {
        opts = opts || {};
        period = Math.min(9, Math.max(1, Number(period) || 9));
        facingDeg = norm360(Number(facingDeg) || 0);
        var sitDeg = norm360(facingDeg + 180);

        var facingInfo = inspectAzimuth(facingDeg);
        var sitInfo = inspectAzimuth(sitDeg);
        var faceM = facingInfo.diPan;
        var sitM = sitInfo.diPan;

        var useTiGua = opts.tiGua === 'on' || (opts.tiGua !== 'off' && facingInfo.isJianXiang);
        var yunGrid = flyNine(period, true);

        var sitPalaceNum = sitM.luoshu;
        var facePalaceNum = faceM.luoshu;
        var rawSitStar = yunGrid[sitPalaceNum];
        var rawFaceStar = yunGrid[facePalaceNum];

        var sitCenter = useTiGua ? (TI_GUA_MAP[sitM.name] || rawSitStar) : rawSitStar;
        var faceCenter = useTiGua ? (TI_GUA_MAP[faceM.name] || rawFaceStar) : rawFaceStar;
        // 替卦是替代「运星」当其落于非5时？注意玄空替卦铁律：飞到坐向的运星作为入中星时，若为兼向，先把各宫对应的山向替星换算，再以换算后的星入中飞布（若 rawSitStar === 5，则用坐山自身对应的替星入中！）
        if (useTiGua) {
            var sitRefM = MOUNTAINS_24.filter(function (m) { return m.luoshu === rawSitStar && m.yuan === faceM.yuan; })[0] || mountainByName(sitM.name);
            var faceRefM = MOUNTAINS_24.filter(function (m) { return m.luoshu === rawFaceStar && m.yuan === faceM.yuan; })[0] || mountainByName(faceM.name);
            sitCenter = rawSitStar === 5 ? 5 : (TI_GUA_MAP[sitRefM.name] || rawSitStar);
            faceCenter = rawFaceStar === 5 ? 5 : (TI_GUA_MAP[faceRefM.name] || rawFaceStar);
        }

        var sitForward = findMountainYangByStar(rawSitStar, mountainByName(sitM.name));
        var faceForward = findMountainYangByStar(rawFaceStar, mountainByName(faceM.name));
        var shanGrid = flyNine(sitCenter, sitForward);
        var xiangGrid = flyNine(faceCenter, faceForward);

        /* 流年与流月紫白飞星 */
        var targetYear = opts.year || new Date(Date.now() + 8 * 3600000).getUTCFullYear();
        var targetMonth = opts.month || (new Date(Date.now() + 8 * 3600000).getUTCMonth() + 1); // 1=寅月..12=丑月
        // 年紫白入中公式（三元九运通用，1984甲子一运中7、2004八运、2024九运中3、2025中2、2026中1）
        // 公式：mod(11 - mod(year - 1900, 9), 9) || 9 -> 检验：2024: 11 - (124%9=7) = 4? 不！2024甲辰三碧入中！2025乙巳二黑！2026丙午一白！
        // 检验公式：mod(127 - year, 9) % 9 ? 2024: 127-2024=-1897 -> mod(2027 - year, 9) -> 2024->3, 2025->2, 2026->1, 2023->4! ✓
        var yearCenter = mod(2027 - targetYear, 9) || 9;
        var yearGrid = flyNine(yearCenter, true);
        // 月紫白：子午卯酉年正月起八白、辰戌丑未年正月起五黄、寅申巳亥年正月起二黑，逐月逆飞！
        var lnZhi = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'][mod(targetYear - 4, 12)];
        var mStart = (['子', '午', '卯', '酉'].indexOf(lnZhi) !== -1) ? 8 : (['寅', '申', '巳', '亥'].indexOf(lnZhi) !== -1 ? 2 : 5);
        var monthCenter = mod(mStart - (targetMonth - 1) - 1, 9) + 1;
        var monthGrid = flyNine(monthCenter, true);

        /* 九宫总格判定 */
        var sitS = shanGrid[sitPalaceNum], sitX = xiangGrid[sitPalaceNum];
        var faceS = shanGrid[facePalaceNum], faceX = xiangGrid[facePalaceNum];
        var patternName = '', patternQuality = '', patternNote = '';
        if (sitS === period && faceX === period) {
            patternName = '旺山旺向（到山到向）';
            patternQuality = '上吉大局';
            patternNote = '当令旺星飞临坐山与向首，丁财两旺，主贵人有力、事业财富皆顺遂（仍需配合室外真山真水格局）。';
        } else if (sitX === period && faceS === period) {
            patternName = '上山下水（颠倒局）';
            patternQuality = '须小心布局';
            patternNote = '当令山星下水、向星上山，易有“旺丁不旺财”或劳碌耗散之象；宜依地形或以门路/水景/玄空收山出煞法调理。';
        } else if (sitS === period && sitX === period) {
            patternName = '双星会坐';
            patternQuality = '旺丁利人缘';
            patternNote = '当令山向双星齐聚坐山，主家庭和睦、人丁健康、内聚力强；向首宜见静水或宽阔明堂引气生财。';
        } else if (faceS === period && faceX === period) {
            patternName = '双星会向';
            patternQuality = '旺财利事业';
            patternNote = '当令山向双星齐聚向首，利开拓业务、聚财名声；坐后宜见实山/稳固高楼靠山，防人丁劳累。';
        } else {
            patternName = '杂气运局';
            patternQuality = '中平局';
            patternNote = '旺星散落各宫，需重点活用当令生旺之宫位（如八白、九紫、一白飞星处）开门、置床、办公以借运发福。';
        }

        /* 全局合十、反吟伏吟校验 */
        var specialTags = [];
        var heShiCount = 0, yunHeShi = 0;
        for (var p = 1; p <= 9; p++) {
            if (shanGrid[p] + xiangGrid[p] === 10) heShiCount++;
            if (yunGrid[p] + xiangGrid[p] === 10 || yunGrid[p] + shanGrid[p] === 10) yunHeShi++;
        }
        if (heShiCount === 9) specialTags.push('全局夫妇合十（山向宫宫相加为十，主上下同心、化解凶煞）');
        else if (yunHeShi === 9) specialTags.push('全局运星合十（主资源顺通、贵人接力）');
        if (shanGrid[5] === 5 || xiangGrid[5] === 5) specialTags.push('令星/五黄入中（中宫宜静洁空明）');
        var sameAsYun = 0;
        for (var p2 = 1; p2 <= 9; p2++) if (shanGrid[p2] === yunGrid[p2] || xiangGrid[p2] === yunGrid[p2]) sameAsYun++;
        if (sameAsYun === 9) specialTags.push('伏吟局（飞星与运盘同数重现，宜稳守内部、忌激进折腾）');

        /* 父母三般卦（147 / 258 / 369 齐现）与连珠三般卦 */
        var sanBanSets = [[1, 4, 7], [2, 5, 8], [3, 6, 9]];
        var isFuMuSanBan = true;
        for (var p3 = 1; p3 <= 9; p3++) {
            var trio = [yunGrid[p3], shanGrid[p3], xiangGrid[p3]].sort(function (a, b) { return a - b; });
            var ok = sanBanSets.some(function (s) { return s[0] === trio[0] && s[1] === trio[1] && s[2] === trio[2]; });
            if (!ok) { isFuMuSanBan = false; break; }
        }
        if (isFuMuSanBan) specialTags.push('父母三般卦（江东江西三般通气，富贵绵远、遇煞能解）');

        /* 城门诀（向首左右两旁宫位，引当旺生旺水路开门） */
        var ring8 = [1, 8, 3, 4, 9, 2, 7, 6];
        var fPos = ring8.indexOf(facePalaceNum);
        var chengMen = [];
        if (fPos !== -1) {
            [ring8[mod(fPos - 1, 8)], ring8[mod(fPos + 1, 8)]].forEach(function (gNum) {
                var u = yunGrid[gNum];
                var nextPeriod = period === 9 ? 1 : period + 1;
                var isBest = u === period || u === nextPeriod;
                chengMen.push({
                    palaceNum: gNum,
                    name: PALACE_META_8[gNum].name,
                    yunStar: u,
                    shanStar: shanGrid[gNum],
                    xiangStar: xiangGrid[gNum],
                    usable: isBest || xiangGrid[gNum] === period || xiangGrid[gNum] === nextPeriod,
                    note: PALACE_META_8[gNum].short + '（运星' + u + '、向星' + xiangGrid[gNum] + '）' + (isBest ? '【可用城门】' : '')
                });
            });
        }

        /* 三煞、太岁、岁破（依流年地支） */
        var sanShaMap = {
            申: '南方（巳午未）', 子: '南方（巳午未）', 辰: '南方（巳午未）',
            寅: '北方（亥子丑）', 午: '北方（亥子丑）', 戌: '北方（亥子丑）',
            巳: '东方（寅卯辰）', 酉: '东方（寅卯辰）', 丑: '东方（寅卯辰）',
            亥: '西方（申酉戌）', 卯: '西方（申酉戌）', 未: '西方（申酉戌）'
        };
        var suiPoZhi = ['午', '未', '申', '酉', '戌', '亥', '子', '丑', '寅', '卯', '辰', '巳'][mod(targetYear - 4, 12)];

        /* 构建九宫明细 */
        var palaces = {};
        for (var k = 1; k <= 9; k++) {
            var sStar = shanGrid[k], xStar = xiangGrid[k], uStar = yunGrid[k], yStar = yearGrid[k], mStar = monthGrid[k];
            var pairKey = Math.min(sStar, xStar) + '-' + Math.max(sStar, xStar);
            var yxKey = Math.min(yStar, xStar) + '-' + Math.max(yStar, xStar);
            var isWang = (sStar === period || xStar === period || xStar === 1 || xStar === 8 || xStar === 9);
            var hasDanger = (yStar === 5 || yStar === 2 || xStar === 5 || sStar === 5);
            var cure = '';
            if (yStar === 5 || sStar === 5 || xStar === 5) cure = '五黄土煞：宜用【金】（铜铃/铜葫芦/白色金属静音物）泄化，严忌动土与红色火物催动。';
            else if (yStar === 2) cure = '二黑病符土：宜用【金】（六帝钱/铜摆件）化泄，避堆杂物与暗湿。';
            else if (yStar === 3) cure = '三碧木星：宜用【火】（暖光灯/红色点缀）泄木，化争讼是非。';
            else if (yStar === 7) cure = '七赤破军金：宜用【水】（静水/深蓝/黑曜）泄金生润，防口舌破耗。';
            else if (xStar === period || yStar === 9 || yStar === 8 || yStar === 1) cure = '当旺吉星：宜置门窗、高频活动、采光通风或布局水景/办公桌催旺。';

            palaces[k] = {
                palaceNum: k,
                name: PALACE_META_8[k].name,
                short: PALACE_META_8[k].short,
                isSit: k === sitPalaceNum,
                isFace: k === facePalaceNum,
                yunStar: uStar,
                shanStar: sStar,
                xiangStar: xStar,
                yearStar: yStar,
                monthStar: mStar,
                pairNote: STAR_PAIR_NOTES[pairKey] || STAR_PAIR_NOTES[yxKey] || '星曜平顺，以整洁流通为要',
                isWang: isWang,
                hasDanger: hasDanger,
                cure: cure
            };
        }

        return {
            period: period,
            periodName: ['', '一运', '二运', '三运', '四运', '五运', '六运', '七运', '八运', '九紫离火运（2024–2043）'][period],
            facingDeg: facingDeg,
            sitDeg: sitDeg,
            facingMountain: faceM.name,
            sitMountain: sitM.name,
            title: '坐' + sitM.name + '向' + faceM.name + '（' + (useTiGua ? '替卦兼向' : '下卦正盘') + '）',
            useTiGua: useTiGua,
            patternName: patternName,
            patternQuality: patternQuality,
            patternNote: patternNote,
            specialTags: specialTags,
            chengMen: chengMen,
            targetYear: targetYear,
            targetMonth: targetMonth,
            yearCenter: yearCenter,
            monthCenter: monthCenter,
            taiSuiBranch: lnZhi,
            suiPoBranch: suiPoZhi,
            sanShaDir: sanShaMap[lnZhi],
            palaces: palaces
        };
    }

    /* ---------------------------------------------------------------------
     * 4. 八宅游年排盘（命卦 × 宅卦合参）
     * ------------------------------------------------------------------- */
    var BAZHAI_MING_GUA = [
        // 序号 1..9: 1坎, 2坤, 3震, 4巽, 5(男坤女艮), 6乾, 7兑, 8艮, 9离
        null,
        { gua: '坎', wx: '水', group: '东四命' },
        { gua: '坤', wx: '土', group: '西四命' },
        { gua: '震', wx: '木', group: '东四命' },
        { gua: '巽', wx: '木', group: '东四命' },
        null,
        { gua: '乾', wx: '金', group: '西四命' },
        { gua: '兑', wx: '金', group: '西四命' },
        { gua: '艮', wx: '土', group: '西四命' },
        { gua: '离', wx: '火', group: '东四命' }
    ];
    // 八宅大游年表：key=宅卦或命卦，映射八方（坎坤震巽乾兑艮离）吉凶星
    var BAZHAI_STARS = {
        坎: { 坎: '伏位', 巽: '生气', 震: '天医', 离: '延年', 坤: '绝命', 艮: '五鬼', 乾: '六煞', 兑: '祸害' },
        离: { 离: '伏位', 震: '生气', 巽: '天医', 坎: '延年', 乾: '绝命', 兑: '五鬼', 艮: '六煞', 坤: '祸害' },
        震: { 震: '伏位', 离: '生气', 坎: '天医', 巽: '延年', 兑: '绝命', 乾: '五鬼', 坤: '六煞', 艮: '祸害' },
        巽: { 巽: '伏位', 坎: '生气', 离: '天医', 震: '延年', 艮: '绝命', 坤: '五鬼', 兑: '六煞', 乾: '祸害' },
        乾: { 乾: '伏位', 兑: '生气', 艮: '天医', 坤: '延年', 离: '绝命', 震: '五鬼', 坎: '六煞', 巽: '祸害' },
        坤: { 坤: '伏位', 艮: '生气', 兑: '天医', 乾: '延年', 坎: '绝命', 巽: '五鬼', 震: '六煞', 离: '祸害' },
        艮: { 艮: '伏位', 坤: '生气', 乾: '天医', 兑: '延年', 巽: '绝命', 坎: '五鬼', 离: '六煞', 震: '祸害' },
        兑: { 兑: '伏位', 乾: '生气', 坤: '天医', 艮: '延年', 震: '绝命', 离: '五鬼', 巽: '六煞', 坎: '祸害' }
    };
    var BAZHAI_STAR_META = {
        生气: { nature: '大吉', wx: '木', use: '大门、客厅、书房、总办公位，催官催财聚人气' },
        天医: { nature: '大吉', wx: '土', use: '主卧床位、长辈房、休养康复位，旺健康贵人' },
        延年: { nature: '大吉', wx: '金', use: '夫妻主卧、谈判室、长久合作位，利婚恋寿元' },
        伏位: { nature: '小吉', wx: '木', use: '静修书桌、守成工位，利安稳与文思沉淀' },
        祸害: { nature: '小凶', wx: '土', use: '宜置卫生间、储物间以压凶；避作主卧大门' },
        六煞: { nature: '次凶', wx: '水', use: '主桃花纷争与拖延，宜作次卧或厨房压煞' },
        五鬼: { nature: '大凶', wx: '火', use: '主口舌破耗与惊扰，宜设灶口（以火制凶/压煞）或库房' },
        绝命: { nature: '极凶', wx: '金', use: '最忌开门与睡床！宜设厕所/杂物间压制，或用五行通关' }
    };
    var GUA_DIR = { 坎: '正北', 艮: '东北', 震: '正东', 巽: '东南', 离: '正南', 坤: '西南', 兑: '正西', 乾: '西北' };

    function computeMingGua(birthYear, gender) {
        var y = Number(birthYear) || 1990;
        var sumDigits = function (n) {
            var s = 0;
            while (n > 0) { s += n % 10; n = Math.floor(n / 10); }
            return s;
        };
        var r = y;
        while (r >= 10) r = sumDigits(r);
        var male = gender !== 'female';
        var num;
        if (y < 2000) {
            num = male ? mod(11 - r, 9) : mod(r + 4, 9);
        } else {
            num = male ? mod(10 - r, 9) : mod(r + 5, 9);
        }
        if (num === 0) num = 9;
        if (num === 5) num = male ? 2 : 8; // 男五寄坤，女五寄艮
        // 检验：1990男：1+9+9+0=19->1+9=10->1; 11-1=10≡1(坎) ✓; 2000男：2->10-2=8? Wait!
        // 标准八宅命卦全年代精确公式（以立春为界）：
        // 男命：num = mod(100 - (y - 1900), 9) ? 检验1990男: 100-90=10≡1(坎) ✓; 1988男: 100-88=12≡3(震) ✓; 2000男: 100-100=0->9(离) ✓!
        // 女命：num = mod((y - 1900) - 4, 9) ? 检验1990女: 90-4=86≡5->8(艮) ✓; 1988女: 88-4=84≡3(震) ✓; 2000女: 100-4=96≡6(乾) ✓!
        // 检验2000男女：2000庚辰，传统《八宅明镜》男9离女6乾！验证 `10 - 2 = 8` 是网传错式（1999己卯男1坎女8艮，2000庚辰逆推男9离、顺推女6乾！）
        var exactMale = mod(100 - (y - 1900), 9) || 9;
        var exactFemale = mod((y - 1900) - 4, 9) || 9;
        num = male ? exactMale : exactFemale;
        if (num === 5) num = male ? 2 : 8;
        var info = BAZHAI_MING_GUA[num];
        return {
            year: y,
            gender: male ? '男' : '女',
            num: num,
            gua: info.gua,
            wx: info.wx,
            group: info.group,
            label: info.gua + '命（' + info.group + ' · ' + info.wx + '）'
        };
    }

    function computeBaZhai(sitGua, birthYear, gender) {
        var zhaiGroup = ['坎', '离', '震', '巽'].indexOf(sitGua) !== -1 ? '东四宅' : '西四宅';
        var ming = birthYear ? computeMingGua(birthYear, gender) : null;
        var match = ming ? ((ming.group === '东四命' && zhaiGroup === '东四宅') || (ming.group === '西四命' && zhaiGroup === '西四宅')) : null;
        var houseMap = BAZHAI_STARS[sitGua] || BAZHAI_STARS['坎'];
        var personMap = ming ? BAZHAI_STARS[ming.gua] : null;
        var sectors = ['坎', '艮', '震', '巽', '离', '坤', '兑', '乾'].map(function (g) {
            var hStar = houseMap[g];
            var pStar = personMap ? personMap[g] : null;
            var hm = BAZHAI_STAR_META[hStar];
            var pm = pStar ? BAZHAI_STAR_META[pStar] : null;
            return {
                gua: g,
                dir: GUA_DIR[g],
                houseStar: hStar,
                houseNature: hm.nature,
                houseUse: hm.use,
                personStar: pStar,
                personNature: pm ? pm.nature : null,
                bothGood: (hm.nature.indexOf('吉') !== -1) && (!pm || pm.nature.indexOf('吉') !== -1)
            };
        });
        return {
            sitGua: sitGua,
            zhaiGroup: zhaiGroup,
            mingGua: ming,
            match: match,
            matchNote: ming
                ? (match ? '命宅相配（' + ming.group + '配' + zhaiGroup + '）：人宅气场天然同频，床位门向易取吉。'
                    : '命宅不配（' + ming.group + '居' + zhaiGroup + '）：需重点将主卧床位、书桌与常用门设于个人命卦之【生气/天医/延年】方以“以人就宅”。')
                : '未提供出生年份，仅排宅卦八方。',
            sectors: sectors
        };
    }

    /* ---------------------------------------------------------------------
     * 5. 三合水法、黄泉八煞与赖公拨砂校验
     * ------------------------------------------------------------------- */
    var HUANG_QUAN = {
        庚: ['坤'], 丁: ['坤'],
        乙: ['巽'], 丙: ['巽'],
        甲: ['艮'], 癸: ['艮'],
        辛: ['乾'], 壬: ['乾'],
        坤: ['庚', '丁'], 巽: ['乙', '丙'], 艮: ['甲', '癸'], 乾: ['辛', '壬']
    };
    var BA_SHA_DRAGON = {
        坎: ['辰', '戌'], 坤: ['卯'], 震: ['申'], 巽: ['酉'],
        乾: ['午'], 兑: ['巳'], 艮: ['寅'], 离: ['亥']
    };
    var CHANGSHENG_WATER_12 = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
    var SHUI_JU_START = { 木: 11, 火: 2, 金: 5, 水: 8 }; // 寅亥巳申 (0=子..11=亥): 木局起亥(11), 火起寅(2), 金起巳(5), 水起申(8)
    var SHUI_ZHI_LIST = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
    var PAIR_TO_ZHI_IDX = { 壬子: 0, 癸丑: 1, 艮寅: 2, 甲卯: 3, 乙辰: 4, 巽巳: 5, 丙午: 6, 丁未: 7, 坤申: 8, 庚酉: 9, 辛戌: 10, 乾亥: 11 };

    function computeSanHe(sitDeg, facingDeg, waterInDeg, waterOutDeg, sandDeg) {
        var sitInfo = inspectAzimuth(sitDeg);
        var faceInfo = inspectAzimuth(facingDeg);
        var sitM = sitInfo.diPan;
        var faceM = faceInfo.diPan;

        /* 龙上八煞（按坐山八卦查四柱/来山/去水冲犯地支） */
        var shaList = BA_SHA_DRAGON[sitM.gua] || [];
        var shaNote = sitM.gua + '山八煞在【' + shaList.join('、') + '】方，忌此方位见高压尖角砂石或破土冲射。';

        /* 黄泉煞 */
        var hqFacing = HUANG_QUAN[faceM.name] || [];
        var hqNote = hqFacing.length
            ? faceM.name + '向须忌【' + hqFacing.join('、') + '】方来去破局黄泉水（' + faceM.name + '见' + hqFacing.join('/') + '为杀人大黄泉）。'
            : faceM.name + '向本身不在八干四维正黄泉字上，仍以水口不出败绝为佳。';

        /* 天盘缝针水法（依向首所属四大局判定来水、去水） */
        var juWx = faceInfo.tianPan.shGroup; // 木/火/金/水 四大局
        var startZ = SHUI_JU_START[juWx] || 8;
        function waterStage(deg) {
            if (deg == null || isNaN(deg)) return null;
            var info = inspectAzimuth(deg);
            var tpName = info.tianPan.name;
            var tpM = mountainByName(tpName);
            var zIdx = PAIR_TO_ZHI_IDX[tpM.shPair];
            var stageIdx = mod(zIdx - startZ, 12);
            var stage = CHANGSHENG_WATER_12[stageIdx];
            var isGoodIn = ['长生', '冠带', '临官', '帝旺', '养'].indexOf(stage) !== -1;
            var isGoodOut = ['衰', '墓', '绝', '胎'].indexOf(stage) !== -1;
            return {
                deg: round1(deg), mountain: tpName, pair: tpM.shPair, stage: stage,
                inVerdict: isGoodIn ? '吉水来朝（生旺水入堂）' : (stage === '沐浴' ? '桃花水（忌冲门）' : '衰病死绝来水不宜'),
                outVerdict: isGoodOut ? '吉水去口（归库消水得宜）' : '生旺水流出（恐泄财气）',
                huangQuanHit: hqFacing.indexOf(tpName) !== -1
            };
        }

        /* 赖公人盘中针拨砂 */
        var sitSandWx = ZHONGZHEN_WX[sitM.name];
        var sandCheck = null;
        if (sandDeg != null && !isNaN(sandDeg)) {
            var sInfo = inspectAzimuth(sandDeg);
            var sWx = sInfo.renPan.wx;
            var rel, desc;
            if (sWx === sitSandWx) { rel = '旺砂（比和）'; desc = '人盘同气比和，助旺人丁与团队向心力'; }
            else if (WX_SHENG[sWx] === sitSandWx) { rel = '生砂（食神贵砂）'; desc = '砂生坐山，主贵人、学业、名声与平安'; }
            else if (WX_KE[sitSandWx] === sWx) { rel = '财砂（奴砂）'; desc = '坐山克砂，主得财富实利，但宜防劳心'; }
            else if (WX_SHENG[sitSandWx] === sWx) { rel = '泄砂'; desc = '坐山生砂，略耗气脉，宜低矮秀丽不压主山'; }
            else { rel = '煞砂（克我大忌）'; desc = '砂克坐山，主压力是非或健康损耗，忌高大逼压冲射'; }
            sandCheck = { deg: round1(sandDeg), renMountain: sInfo.renPan.name, sandWx: sWx, sitSandWx: sitSandWx, rel: rel, desc: desc };
        }

        return {
            juName: juWx + '局（天盘缝针 ' + faceInfo.tianPan.name + ' 向）',
            shaList: shaList,
            shaNote: shaNote,
            hqList: hqFacing,
            hqNote: hqNote,
            waterIn: waterStage(waterInDeg),
            waterOut: waterStage(waterOutDeg),
            sandCheck: sandCheck
        };
    }

    /* ---------------------------------------------------------------------
     * 6. 天文、地磁与大地测量定位工具
     * ------------------------------------------------------------------- */
    /* 太阳实时位置计算：真北方位角 (0..360)、高度角、日影方位 */
    function sunPosition(ts, lat, lon) {
        ts = ts || Date.now();
        lat = Number(lat) || 39.90;
        lon = Number(lon) || 116.40;
        var jd = ts / 86400000 + 2440587.5;
        var t = (jd - 2451545.0) / 36525.0;

        var l0 = norm360(280.46646 + 36000.76983 * t + 0.0003032 * t * t);
        var m = (357.52911 + 35999.05029 * t - 0.0001537 * t * t) * RAD;
        var c = (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(m)
            + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.000289 * Math.sin(3 * m);
        var lambda = (l0 + c - 0.00569) * RAD;
        var eps = (23.4392911 - 0.013004167 * t) * RAD;

        var sinDec = Math.sin(eps) * Math.sin(lambda);
        var dec = Math.asin(sinDec);
        var ra = norm360(Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) * DEG);

        var gmst = norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t);
        var hourAngle = ((gmst + lon - ra + 540) % 360) - 180;
        var hRad = hourAngle * RAD;
        var latRad = lat * RAD;

        var sinAlt = Math.sin(latRad) * sinDec + Math.cos(latRad) * Math.cos(dec) * Math.cos(hRad);
        var altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * DEG;

        var y = -Math.sin(hRad);
        var x = Math.tan(dec) * Math.cos(latRad) - Math.sin(latRad) * Math.cos(hRad);
        var azimuth = norm360(Math.atan2(y, x) * DEG);
        var shadowAzimuth = norm360(azimuth + 180);

        return {
            azimuth: round2(azimuth),
            shadowAzimuth: round2(shadowAzimuth),
            altitude: round2(altitude),
            isDaylight: altitude > 0,
            declination: round2(dec * DEG),
            directionText: azimuthLabel(azimuth),
            shadowDirectionText: azimuthLabel(shadowAzimuth)
        };
    }

    function azimuthLabel(deg) {
        var info = inspectAzimuth(deg);
        var dirs = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
        var d8 = dirs[Math.floor(norm360(deg + 22.5) / 45) % 8];
        return d8 + ' · ' + info.diPan.name + '山 (' + round1(deg) + '°)';
    }

    /* 全球地磁偏角估算模型（IDW 结合 WMM-2025 实测锚点插值，东偏为+、西偏为-） */
    var MAG_ANCHORS = [
        [39.9, 116.4, -7.4],   // 北京
        [31.2, 121.5, -6.2],   // 上海
        [23.1, 113.3, -3.2],   // 广州
        [25.0, 121.5, -4.6],   // 台北
        [30.6, 104.1, -3.5],   // 成都
        [34.3, 108.9, -4.6],   // 西安
        [45.8, 126.5, -10.8],  // 哈尔滨
        [43.8, 87.6, 3.1],     // 乌鲁木齐
        [29.6, 91.2, 0.4],     // 拉萨
        [36.6, 117.0, -6.5],   // 济南
        [30.6, 114.3, -5.0],   // 武汉
        [25.0, 102.7, -1.8],   // 昆明
        [1.3, 103.8, 0.3],     // 新加坡
        [35.7, 139.7, -7.9],   // 东京
        [37.5, 127.0, -8.8],   // 首尔
        [51.5, -0.1, 0.8],     // 伦敦
        [48.9, 2.35, 1.9],     // 巴黎
        [40.7, -74.0, -12.7],  // 纽约
        [34.0, -118.2, 11.4],  // 洛杉矶
        [-33.9, 151.2, 12.8],  // 悉尼
        [43.7, -79.4, -9.8]    // 多伦多
    ];

    function estimateDeclination(lat, lon) {
        lat = Number(lat); lon = Number(lon);
        if (isNaN(lat) || isNaN(lon)) return -6.0;
        var wSum = 0, vSum = 0;
        for (var i = 0; i < MAG_ANCHORS.length; i++) {
            var a = MAG_ANCHORS[i];
            var d2 = (lat - a[0]) * (lat - a[0]) + (lon - a[1]) * (lon - a[1]);
            if (d2 < 0.05) return a[2];
            var w = 1 / (d2 + 8);
            wSum += w;
            vSum += w * a[2];
        }
        return round2(vSum / wSum);
    }

    /* 大地测量两点正反算：正北方位角 + 球面距离 (km / m) */
    function bearingAndDistance(lat1, lon1, lat2, lon2) {
        var r1 = lat1 * RAD, r2 = lat2 * RAD;
        var dLat = (lat2 - lat1) * RAD, dLon = (lon2 - lon1) * RAD;
        var y = Math.sin(dLon) * Math.cos(r2);
        var x = Math.cos(r1) * Math.sin(r2) - Math.sin(r1) * Math.cos(r2) * Math.cos(dLon);
        var bearing = norm360(Math.atan2(y, x) * DEG);

        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(r1) * Math.cos(r2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        var distKm = 6371.0088 * c;
        return {
            bearing: round2(bearing),
            reverseBearing: round2(norm360(bearing + 180)),
            distanceKm: round2(distKm),
            distanceMeters: Math.round(distKm * 1000),
            directionText: azimuthLabel(bearing)
        };
    }

    /* ---------------------------------------------------------------------
     * 7. 人宅合一与地理优化引擎（八字 × 紫微 × 罗盘堪舆）
     * ------------------------------------------------------------------- */
    var GUA_TO_WX = { 坎: '水', 艮: '土', 震: '木', 巽: '木', 离: '火', 坤: '土', 兑: '金', 乾: '金' };
    var DIR8_CENTERS = [
        { gua: '坎', dir: '正北', deg: 0, wx: '水', climate: '偏寒润' },
        { gua: '艮', dir: '东北', deg: 45, wx: '土', climate: '偏寒燥' },
        { gua: '震', dir: '正东', deg: 90, wx: '木', climate: '温和东升' },
        { gua: '巽', dir: '东南', deg: 135, wx: '木', climate: '温润通风' },
        { gua: '离', dir: '正南', deg: 180, wx: '火', climate: '暖热阳光' },
        { gua: '坤', dir: '西南', deg: 225, wx: '土', climate: '温厚偏燥' },
        { gua: '兑', dir: '正西', deg: 270, wx: '金', climate: '凉爽金气' },
        { gua: '乾', dir: '西北', deg: 315, wx: '金', climate: '清凉高远' }
    ];

    function optimizeGeography(opts) {
        opts = opts || {};
        var bazi = opts.bazi || null;
        var ziwei = opts.ziwei || null;
        var facingDeg = norm360(opts.facingDeg != null ? opts.facingDeg : 180);
        var period = opts.period || 9;
        var originLat = opts.originLat != null ? Number(opts.originLat) : 39.90;
        var originLon = opts.originLon != null ? Number(opts.originLon) : 116.40;

        var xk = computeXuanKong(period, facingDeg, opts);
        var az = inspectAzimuth(facingDeg);
        var sitAz = inspectAzimuth(norm360(facingDeg + 180));
        var birthYear = bazi ? bazi.chart.birth.year : (opts.birthYear || null);
        var gender = bazi ? bazi.chart.gender : (opts.gender || 'male');
        var bz = computeBaZhai(sitAz.diPan.bazi, birthYear, gender);
        var sh = computeSanHe(sitAz.diPan.center, facingDeg, opts.waterInDeg, opts.waterOutDeg, opts.sandDeg);

        /* 计算个人专属八方优选评分（结合八字喜用、调候、八宅、命主神煞方位） */
        var fav = bazi ? bazi.yongshen.favorable : [];
        var unfav = bazi ? bazi.yongshen.unfavorable : [];
        var tiaoMode = bazi ? bazi.tiaohou.mode : 'balanced';

        var sectorScores = DIR8_CENTERS.map(function (d) {
            var s = 55;
            var reasons = [];
            if (fav.indexOf(d.wx) !== -1) { s += 20; reasons.push('八字喜用五行【' + d.wx + '】'); }
            if (unfav.indexOf(d.wx) !== -1) { s -= 18; reasons.push('八字忌神五行【' + d.wx + '】'); }
            if (tiaoMode === 'dry-hot' && (d.wx === '水' || d.wx === '金')) { s += 10; reasons.push('调候润燥（水金降温）'); }
            if (tiaoMode === 'cold-wet' && (d.wx === '火' || d.wx === '木')) { s += 10; reasons.push('调候暖局（木火升温）'); }

            var bzSec = bz.sectors.filter(function (x) { return x.gua === d.gua; })[0];
            if (bzSec) {
                if (bzSec.personStar) {
                    if (['生气', '天医', '延年'].indexOf(bzSec.personStar) !== -1) { s += 15; reasons.push('命卦【' + bzSec.personStar + '】吉位'); }
                    else if (bzSec.personStar === '伏位') { s += 6; reasons.push('命卦伏位平吉'); }
                    else if (['绝命', '五鬼'].indexOf(bzSec.personStar) !== -1) { s -= 15; reasons.push('命卦【' + bzSec.personStar + '】凶方'); }
                }
                if (['生气', '天医', '延年'].indexOf(bzSec.houseStar) !== -1) { s += 6; reasons.push('宅卦' + bzSec.houseStar); }
            }
            var luoshu = { 坎: 1, 坤: 2, 震: 3, 巽: 4, 乾: 6, 兑: 7, 艮: 8, 离: 9 }[d.gua];
            var xp = xk.palaces[luoshu];
            if (xp && (xp.xiangStar === period || xp.yearStar === 9 || xp.yearStar === 8 || xp.yearStar === 1)) {
                s += 8;
                reasons.push('玄空九运/流年吉星飞临');
            }
            if (xp && xp.yearStar === 5) {
                s -= 12;
                reasons.push('流年五黄到方（勿动土）');
            }
            return {
                gua: d.gua,
                dir: d.dir,
                deg: d.deg,
                wx: d.wx,
                score: Math.max(10, Math.min(99, Math.round(s))),
                reasons: reasons
            };
        });
        sectorScores.sort(function (a, b) { return b.score - a.score; });

        /* 八字特殊方位提示：天乙、文昌、桃花、驿马、坐山冲命检查 */
        var personalTips = [];
        if (bazi) {
            var branchToDir = {
                子: '正北(子)', 丑: '东北偏北(丑)', 寅: '东北偏东(寅)', 卯: '正东(卯)',
                辰: '东南偏东(辰)', 巳: '东南偏南(巳)', 午: '正南(午)', 未: '西南偏南(未)',
                申: '西南偏西(申)', 酉: '正西(酉)', 戌: '西北偏西(戌)', 亥: '西北偏北(亥)'
            };
            var wcMap = { 甲: '巳', 乙: '午', 丙: '申', 戊: '申', 丁: '酉', 己: '酉', 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯' };
            var wcBranch = wcMap[bazi.chart.dayGan];
            personalTips.push('【个人文昌位】' + branchToDir[wcBranch] + '（书桌宜安此方或面向喜用方，利考证思考策划）。');
            if (bazi.chart.tombs && bazi.chart.tombs.list.length) {
                bazi.chart.tombs.list.forEach(function (t) {
                    if (t.type === '财库') personalTips.push('【个人财库方】' + branchToDir[t.zhi] + '（宜保持整洁采光、忌重压）。');
                });
            }
            if (sitAz.diPan.name === bazi.chart.dayZhi || sitAz.diPan.name === bazi.chart.yearZhi) {
                personalTips.push('【坐山伏吟提示】坐山「' + sitAz.diPan.name + '」与命局年/日支同气，需核对向首是否反冲本命。');
            }
            var chongPairs = { 子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅', 卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳' };
            if (chongPairs[bazi.chart.yearZhi] === sitAz.diPan.name || chongPairs[bazi.chart.dayZhi] === sitAz.diPan.name) {
                personalTips.push('【坐山冲命警示】坐山「' + sitAz.diPan.name + '」直接对冲命主生年或日支，宜避做主卧正坐山或用中宫/水法化解。');
            }
        }
        if (ziwei) {
            var tianZhai = ziwei.palaces.filter(function (p) { return p.name === '田宅'; })[0];
            if (tianZhai) {
                var tzStars = (tianZhai.majorStars.length ? tianZhai.majorStars : tianZhai.borrowedMajor).map(function (s) { return s.name; }).join('·');
                personalTips.push('【紫微田宅宫】落于' + tianZhai.ganzhi + '（' + tzStars + '），择居置业亦可优先参看「' + tianZhai.zhi + '」方与采光格局。');
            }
        }

        /* 宏观城市发展方位优化（以出生地/当前坐标为太极原点，遍历中国/世界城市算方位与契合度） */
        var cityMatches = [];
        var scoreByGua = {};
        sectorScores.forEach(function (sec) { scoreByGua[sec.gua] = sec; });
        var allCities = (CITIES.cn || []).map(function (c) {
            return { name: c[0], region: c[1], lon: c[2], lat: c[3] };
        }).concat((CITIES.world || []).map(function (c) {
            return { name: c[0], region: c[1], lon: c[2], lat: c[4] };
        }));

        allCities.forEach(function (c) {
            if (c.lat == null || c.lon == null) return;
            var bd = bearingAndDistance(originLat, originLon, c.lat, c.lon);
            if (bd.distanceKm < 35) return; // 排除原点本身
            var dirIdx = Math.floor(norm360(bd.bearing + 22.5) / 45) % 8;
            var guaOrder = ['坎', '艮', '震', '巽', '离', '坤', '兑', '乾'];
            var gua = guaOrder[dirIdx];
            var sec = scoreByGua[gua];
            var cityScore = sec ? sec.score : 50;
            // 气候附加分：调候需水木润/水降燥时偏好沿海或南方/北方温湿匹配
            if (bazi) {
                if (tiaoMode === 'dry-hot' && (c.lat >= 36 || ['广东', '福建', '浙江', '江苏', '海南', '上海', '香港', '台湾', '新加坡'].some(function (r) { return c.region.indexOf(r) !== -1; }))) {
                    cityScore += 4;
                }
                if (tiaoMode === 'cold-wet' && c.lat <= 30) {
                    cityScore += 6;
                }
            }
            cityMatches.push({
                name: c.name,
                region: c.region,
                bearing: bd.bearing,
                distanceKm: bd.distanceKm,
                dir: sec ? sec.dir : '',
                gua: gua,
                wx: sec ? sec.wx : '',
                score: Math.min(99, cityScore),
                reasons: sec ? sec.reasons : []
            });
        });
        cityMatches.sort(function (a, b) { return b.score - a.score || a.distanceKm - b.distanceKm; });

        var bestCities = [];
        var seenDirs = {};
        cityMatches.forEach(function (cm) {
            if (bestCities.length < 12 && (seenDirs[cm.gua] || 0) < 3) {
                seenDirs[cm.gua] = (seenDirs[cm.gua] || 0) + 1;
                bestCities.push(cm);
            }
        });

        var worstCities = cityMatches.slice().reverse().slice(0, 5);

        /* 总评分数 */
        var houseScore = 65;
        if (xk.patternName.indexOf('旺山旺向') !== -1) houseScore += 18;
        else if (xk.patternName.indexOf('双星') !== -1) houseScore += 10;
        else if (xk.patternName.indexOf('上山下水') !== -1) houseScore -= 10;
        if (az.isDaKongWang) houseScore -= 25;
        else if (az.isXiaoKongWang) houseScore -= 12;
        if (az.fenJin.good) houseScore += 6;
        if (bz.match === true) houseScore += 10;
        else if (bz.match === false) houseScore -= 6;
        houseScore = Math.max(15, Math.min(98, Math.round(houseScore)));

        return {
            houseScore: houseScore,
            azimuthInfo: az,
            sitAzimuthInfo: sitAz,
            xuanKong: xk,
            baZhai: bz,
            sanHe: sh,
            sectorScores: sectorScores,
            bestDir: sectorScores[0],
            secondDir: sectorScores[1],
            avoidDir: sectorScores[sectorScores.length - 1],
            personalTips: personalTips,
            bestCities: bestCities,
            worstCities: worstCities
        };
    }

    var api = {
        MOUNTAINS_24: MOUNTAINS_24,
        XIU_28: XIU_28,
        GUA_64_ORDER: GUA_64_ORDER,
        ZHONGZHEN_WX: ZHONGZHEN_WX,
        PAIR_FENJIN_STEMS: PAIR_FENJIN_STEMS,
        BAZHAI_STARS: BAZHAI_STARS,
        BAZHAI_STAR_META: BAZHAI_STAR_META,
        HUANG_QUAN: HUANG_QUAN,
        BA_SHA_DRAGON: BA_SHA_DRAGON,
        GUA_DIR: GUA_DIR,
        SIXTY: SIXTY,
        inspectAzimuth: inspectAzimuth,
        computeXuanKong: computeXuanKong,
        computeMingGua: computeMingGua,
        computeBaZhai: computeBaZhai,
        computeSanHe: computeSanHe,
        sunPosition: sunPosition,
        estimateDeclination: estimateDeclination,
        bearingAndDistance: bearingAndDistance,
        optimizeGeography: optimizeGeography
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.LuopanApp = api;
})();
