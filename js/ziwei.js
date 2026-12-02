/* =========================================================================
 * 紫微斗数全盘 · 天地人三盘、四化飞星、三合星情与运限流转引擎
 * 纯前端零外部依赖（可独立运行于浏览器及 Node.js）。
 * 历法底座复用 BaziApp / BAZI_LUNAR（支持 1900–2100 公农历、真太阳时、早晚子时、闰月规则）。
 * ========================================================================= */
(function () {
    'use strict';

    var B = (typeof window !== 'undefined' && window.BaziApp)
        ? window.BaziApp
        : (typeof require === 'function' ? require('./bazi.js') : null);
    var BI = B ? B._internals : null;

    var GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
    var ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
    var YIN_START = { 甲: 2, 己: 2, 乙: 4, 庚: 4, 丙: 6, 辛: 6, 丁: 8, 壬: 8, 戊: 0, 癸: 0 };
    var GAN_YANG = { 甲: true, 乙: false, 丙: true, 丁: false, 戊: true, 己: false, 庚: true, 辛: false, 壬: true, 癸: false };
    var LU = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };

    var PALACE_NAMES = ['命宫', '兄弟', '夫妻', '子女', '财帛', '疾厄', '迁移', '交友', '官禄', '田宅', '福德', '父母'];
    var PALACE_DOMAINS = {
        命宫: '先天格局、个性气质、人生总纲与自我驱动',
        兄弟: '同胞手足、近身合伙人、资金周转与平辈助力',
        夫妻: '配偶画像、亲密关系模式、婚姻契约与情感合拍',
        子女: '子女缘分、下属门生、创造力与桃花欢愉',
        财帛: '求财方式、现金流运转、理财观念与进出损益',
        疾厄: '先天体质、潜意识压力、健康弱点与突发症结',
        迁移: '外出发展、社会形象、贵人机遇与变动适应力',
        交友: '人际圈层、众生缘、合作博弈与下属/客户关系',
        官禄: '事业方向、工作表现、权责地位与行业契合度',
        田宅: '不动产、家庭环境、祖产承继与库藏蓄财之力',
        福德: '精神世界、情绪品味、隐性福分与晚年心境',
        父母: '长辈缘分、上司考评、文书契约、学业与遗传底色'
    };
    var SIX_INNER = ['命宫', '财帛', '疾厄', '官禄', '田宅', '福德']; // 钦天四化六内宫（自力主位）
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
    var WUXING_JU_MAP = { 水: ['水二局', 2], 木: ['木三局', 3], 金: ['金四局', 4], 土: ['土五局', 5], 火: ['火六局', 6] };

    /* 十四主星 + 六吉 + 六煞 + 禄存 庙旺利陷表（索引 0=子 .. 11=亥） */
    var BRIGHTNESS_TABLE = {
        紫微: ['平', '庙', '旺', '旺', '得', '旺', '庙', '庙', '旺', '旺', '得', '旺'],
        天机: ['庙', '陷', '得', '旺', '利', '平', '庙', '陷', '得', '旺', '利', '平'],
        太阳: ['陷', '不', '旺', '庙', '旺', '旺', '庙', '得', '得', '平', '陷', '陷'],
        武曲: ['旺', '庙', '得', '利', '庙', '平', '旺', '庙', '得', '利', '庙', '平'],
        天同: ['旺', '不', '利', '平', '平', '庙', '陷', '不', '旺', '平', '平', '庙'],
        廉贞: ['平', '利', '庙', '平', '利', '陷', '平', '利', '庙', '平', '利', '陷'],
        天府: ['庙', '庙', '庙', '得', '庙', '得', '旺', '庙', '得', '旺', '庙', '得'],
        太阴: ['庙', '庙', '陷', '陷', '陷', '陷', '陷', '平', '利', '旺', '旺', '庙'],
        贪狼: ['旺', '庙', '平', '利', '庙', '陷', '旺', '庙', '平', '利', '庙', '陷'],
        巨门: ['旺', '不', '庙', '庙', '陷', '旺', '旺', '不', '庙', '庙', '陷', '旺'],
        天相: ['庙', '庙', '庙', '陷', '得', '得', '庙', '得', '庙', '陷', '得', '得'],
        天梁: ['庙', '旺', '庙', '庙', '旺', '陷', '庙', '旺', '陷', '得', '旺', '陷'],
        七杀: ['旺', '庙', '庙', '旺', '旺', '平', '旺', '庙', '庙', '利', '庙', '平'],
        破军: ['庙', '旺', '得', '陷', '旺', '平', '庙', '旺', '得', '陷', '旺', '平'],
        文昌: ['得', '庙', '陷', '利', '得', '庙', '陷', '利', '得', '庙', '陷', '利'],
        文曲: ['庙', '庙', '平', '旺', '得', '庙', '陷', '旺', '得', '庙', '陷', '利'],
        左辅: ['旺', '庙', '庙', '陷', '庙', '平', '旺', '庙', '平', '陷', '庙', '利'],
        右弼: ['庙', '庙', '旺', '陷', '庙', '平', '旺', '庙', '利', '陷', '庙', '平'],
        禄存: ['旺', '', '庙', '旺', '', '庙', '旺', '', '庙', '旺', '', '庙'],
        擎羊: ['陷', '庙', '', '陷', '庙', '', '平', '庙', '', '陷', '庙', ''],
        陀罗: ['', '庙', '陷', '', '庙', '陷', '', '庙', '陷', '', '庙', '陷'],
        火星: ['陷', '得', '庙', '利', '陷', '得', '庙', '利', '陷', '得', '庙', '陷'],
        铃星: ['陷', '陷', '庙', '利', '得', '利', '庙', '得', '陷', '陷', '庙', '陷'],
        地空: ['平', '陷', '陷', '平', '陷', '庙', '庙', '平', '庙', '陷', '陷', '陷'],
        地劫: ['陷', '陷', '平', '平', '陷', '利', '庙', '平', '庙', '平', '平', '旺']
    };

    /* 十天干四化表（支持三派切换） */
    var SIHUA_SCHOOLS = {
        mainstream: {
            label: '全书主流派',
            map: {
                甲: ['廉贞', '破军', '武曲', '太阳'],
                乙: ['天机', '天梁', '紫微', '太阴'],
                丙: ['天同', '天机', '文昌', '廉贞'],
                丁: ['太阴', '天同', '天机', '巨门'],
                戊: ['贪狼', '太阴', '右弼', '天机'],
                己: ['武曲', '贪狼', '天梁', '文曲'],
                庚: ['太阳', '武曲', '太阴', '天同'],
                辛: ['巨门', '太阳', '文曲', '文昌'],
                壬: ['天梁', '紫微', '左辅', '武曲'],
                癸: ['破军', '巨门', '太阴', '贪狼']
            }
        },
        zhongzhou: {
            label: '中州派（天府化科）',
            map: {
                甲: ['廉贞', '破军', '武曲', '太阳'],
                乙: ['天机', '天梁', '紫微', '太阴'],
                丙: ['天同', '天机', '文昌', '廉贞'],
                丁: ['太阴', '天同', '天机', '巨门'],
                戊: ['贪狼', '太阴', '右弼', '天机'],
                己: ['武曲', '贪狼', '天梁', '文曲'],
                庚: ['太阳', '武曲', '天府', '天同'],
                辛: ['巨门', '太阳', '文曲', '文昌'],
                壬: ['天梁', '紫微', '左辅', '武曲'],
                癸: ['破军', '巨门', '太阴', '贪狼']
            }
        },
        qintian: {
            label: '钦天飞星（庚相壬府）',
            map: {
                甲: ['廉贞', '破军', '武曲', '太阳'],
                乙: ['天机', '天梁', '紫微', '太阴'],
                丙: ['天同', '天机', '文昌', '廉贞'],
                丁: ['太阴', '天同', '天机', '巨门'],
                戊: ['贪狼', '太阴', '右弼', '天机'],
                己: ['武曲', '贪狼', '天梁', '文曲'],
                庚: ['太阳', '武曲', '天相', '天同'],
                辛: ['巨门', '太阳', '文曲', '文昌'],
                壬: ['天梁', '紫微', '天府', '武曲'],
                癸: ['破军', '巨门', '太阴', '贪狼']
            }
        }
    };
    var SIHUA_TYPES = ['禄', '权', '科', '忌'];

    /* 十二星曜神煞基础表 */
    var BOSHI_12 = ['博士', '力士', '青龙', '小耗', '将军', '奏书', '飞廉', '喜神', '病符', '大耗', '伏兵', '官府'];
    var CHANGSHENG_12 = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
    var TAISUI_12 = ['太岁', '晦气', '丧门', '贯索', '官符', '小耗', '大耗', '龙德', '白虎', '天德', '吊客', '病符'];
    var JIANGQIAN_12 = ['将星', '攀鞍', '岁驿', '息神', '华盖', '劫煞', '灾煞', '天煞', '指背', '咸池', '月煞', '亡神'];

    var STAR_INFO = {
        紫微: { wx: '土', yinYang: '阴', role: '帝星 · 尊贵统御', desc: '北斗主星，化气为尊，重威仪格局，得左辅右弼百官朝拱则成大器；无辅佐易孤高。' },
        天机: { wx: '木', yinYang: '阴', role: '谋星 · 智慧机变', desc: '南斗善星，主思维敏捷、策划研究与变动；利企划、技术、术数，忌化忌多思耗神。' },
        太阳: { wx: '火', yinYang: '阳', role: '官禄主 · 博爱光明', desc: '中天主星，化气为贵，喜昼生与寅卯辰巳午宫，主名望、公职、远行与付出奉献。' },
        武曲: { wx: '金', yinYang: '阴', role: '财帛主 · 刚毅实干', desc: '北斗财星，化气为财，主果决执行、金融财务与精密实业；喜逢禄存化禄，忌孤寡。' },
        天同: { wx: '水', yinYang: '阳', role: '福德主 · 温润享福', desc: '南斗福星，化气为福，主仁和享受、艺术协调与人缘；不喜见煞过安逸，逢化忌反激斗志。' },
        廉贞: { wx: '火', yinYang: '阴', role: '次桃花/官囚星', desc: '北斗星，亦刚亦柔，主律法规则、公关魅力与精密政治；遇吉为清白，遇煞忌防官非血光。' },
        天府: { wx: '土', yinYang: '阳', role: '令星/财库主', desc: '南斗主星，主稳健守成、库藏管理与统筹协调，逢禄存化禄为府库充盈。' },
        太阴: { wx: '水', yinYang: '阴', role: '田宅/富星', desc: '中天主星，主不动产、细腻情感、母系/女性贵人，喜夜生及申酉戌亥子宫。' },
        贪狼: { wx: '木/水', yinYang: '阳', role: '大桃花/欲望才艺星', desc: '北斗第一星，多才多艺、交际手腕强、擅长资源整合，逢火铃有突发机遇（火贪/铃贪）。' },
        巨门: { wx: '水/土', yinYang: '阴', role: '暗星/口才辨析', desc: '北斗暗星，主口才、法律、研究与深挖本质；庙旺则表达有力，陷地化忌防是非口舌。' },
        天相: { wx: '水', yinYang: '阳', role: '印星 · 辅佐契约', desc: '南斗印星，重仪表、协调与制度契约，逢化禄左右为佳；最畏刑囚夹印或火铃煞冲。' },
        天梁: { wx: '土', yinYang: '阳', role: '荫星 · 医药清贵', desc: '南斗荫星，主逢凶化吉、医疗审计、宗教哲理与长辈提携，忌与天机过多纠缠孤克。' },
        七杀: { wx: '金/火', yinYang: '阴', role: '将星 · 开创肃杀', desc: '南斗大将，果断独立、不喜受拘束，一生多大幅转折与开疆拓土；喜庙旺及紫微/禄存制化。' },
        破军: { wx: '水', yinYang: '阴', role: '耗星 · 先破后立', desc: '北斗先锋，主革新破坏与重塑格局，大破大立，不甘平庸，喜禄权稳其动能。' }
    };

    var MING_ZHU = { 子: '贪狼', 丑: '巨门', 寅: '禄存', 卯: '文曲', 辰: '廉贞', 巳: '武曲', 午: '破军', 未: '武曲', 申: '廉贞', 酉: '文曲', 戌: '禄存', 亥: '巨门' };
    var SHEN_ZHU = { 子: '火星', 丑: '天相', 寅: '天梁', 卯: '天同', 辰: '文昌', 巳: '天机', 午: '火星', 未: '天相', 申: '天梁', 酉: '天同', 戌: '文昌', 亥: '天机' };

    function mod(n, m) { return ((n % m) + m) % m; }
    function uniq(arr) {
        var s = {}, o = [];
        arr.forEach(function (x) { if (x && !s[x]) { s[x] = true; o.push(x); } });
        return o;
    }

    function sixtyIdx(gan, zhi) {
        var gi = GAN.indexOf(gan), zi = ZHI.indexOf(zhi);
        for (var i = 0; i < 60; i++) if (i % 10 === gi && i % 12 === zi) return i;
        return 0;
    }

    /* ---------------------------------------------------------------------
     * 1. 排盘核心：天地人十二宫与全星曜安星
     * ------------------------------------------------------------------- */
    function buildChart(birthInput, opts) {
        opts = opts || {};
        if (!B) throw new Error('未加载历法底座 BaziApp');
        var birth = typeof birthInput === 'string'
            ? B.parseBirthInput(birthInput, opts.shichen || '', opts)
            : birthInput;

        var gender = opts.gender || birth.gender || 'male';
        var male = gender !== 'female';
        var ziSchool = opts.ziSchool || birth.ziSchool || 'late';
        var leapRule = opts.leapRule || 'mid';          // 'mid' | 'prev' | 'next'
        var yearBoundary = opts.yearBoundary || 'lunar'; // 'lunar' | 'lichun'
        var siHuaSchool = opts.siHuaSchool || 'mainstream';
        var hourUnknown = !!birth.hourUnknown;

        /* 确定有效时间点（已含真太阳时与夏令时修正） */
        var ts = birth.solarTs || birth.ts;
        var tz = birth.tz == null ? 8 : birth.tz;
        var wall = new Date(ts + tz * 3600000);
        var hour = hourUnknown ? 0 : wall.getUTCHours();
        var minute = hourUnknown ? 0 : wall.getUTCMinutes();
        var hourZhiIdx = hourUnknown ? 0 : Math.floor((hour + 1) / 2) % 12;

        /* 晚子时 23:00–24:00 换日取次日农历日；早子时不换 */
        var lunarTs = ts;
        if (!hourUnknown && hour >= 23 && ziSchool === 'late') {
            lunarTs += 86400000;
        }
        var lunar = B.solarToLunar(lunarTs, tz);
        if (!lunar) throw new Error('农历转换失败（仅支持 1900–2100）');

        var effMonth = lunar.month;
        if (lunar.isLeap) {
            if (leapRule === 'next') effMonth = lunar.month === 12 ? 1 : lunar.month + 1;
            else if (leapRule === 'mid' && lunar.day > 15) effMonth = lunar.month === 12 ? 1 : lunar.month + 1;
        }

        /* 确定年干支（正月初一换年 vs 立春换年） */
        var yearGan, yearZhi, lunarYear = lunar.year;
        if (yearBoundary === 'lichun') {
            var wallYear = wall.getUTCFullYear();
            var lcTs = BI.solarTermTs(wallYear, 315);
            var solarY = ts < lcTs ? wallYear - 1 : wallYear;
            yearGan = GAN[mod(solarY - 4, 10)];
            yearZhi = ZHI[mod(solarY - 4, 12)];
        } else {
            yearGan = lunar.yearGanZhi.charAt(0);
            yearZhi = lunar.yearGanZhi.charAt(1);
        }
        var yearZhiIdx = ZHI.indexOf(yearZhi);
        var yearYang = !!GAN_YANG[yearGan];
        var clockwise = (yearYang && male) || (!yearYang && !male);

        /* 1. 命宫 & 身宫 */
        var mingIdx = mod(2 + (effMonth - 1) - hourZhiIdx, 12);
        var shenIdx = mod(2 + (effMonth - 1) + hourZhiIdx, 12);

        /* 2. 十二宫干支、名称与基础结构（按地支索引 0=子..11=亥 建立） */
        var yinGanStart = YIN_START[yearGan];
        var palaces = ZHI.map(function (zhi, bIdx) {
            var pOrder = mod(mingIdx - bIdx, 12); // 0=命宫, 1=兄弟 ...
            var gan = GAN[(yinGanStart + mod(bIdx - 2, 12)) % 10];
            var name = PALACE_NAMES[pOrder];
            return {
                index: bIdx,
                zhi: zhi,
                gan: gan,
                ganzhi: gan + zhi,
                order: pOrder,
                name: name,
                domain: PALACE_DOMAINS[name],
                isMing: bIdx === mingIdx,
                isShen: bIdx === shenIdx,
                isLaiYin: bIdx >= 2 && gan === yearGan,
                isSixInner: SIX_INNER.indexOf(name) !== -1,
                sanFang: [bIdx, mod(bIdx + 4, 12), mod(bIdx + 8, 12), mod(bIdx + 6, 12)],
                duiGongIdx: mod(bIdx + 6, 12),
                anHeIdx: mod(1 - bIdx, 12), // 子丑合(0+1=1), 寅亥合(2+11=13≡1), 卯戌合(3+10=13≡1)...
                majorStars: [],
                minorStars: [],
                miscStars: [],
                daXian: null,
                boShi: '',
                changSheng: '',
                taiSui: '',
                jiangQian: ''
            };
        });

        /* 修正地支六合（暗合宫）公式：0↔1(子丑), 2↔11(寅亥), 3↔10(卯戌), 4↔9(辰酉), 5↔8(巳申), 6↔7(午未) -> 和恒为 1 (mod 12) ✓ */
        var laiYinPalace = palaces.filter(function (p) { return p.isLaiYin; })[0] || palaces[mingIdx];

        /* 3. 命宫纳音五行局 */
        var mingGzIdx = sixtyIdx(palaces[mingIdx].gan, palaces[mingIdx].zhi);
        var mingNayin = NAYIN[Math.floor(mingGzIdx / 2)];
        var mingNayinWx = mingNayin.charAt(mingNayin.length - 1);
        var juInfo = WUXING_JU_MAP[mingNayinWx] || ['土五局', 5];
        var juName = juInfo[0], juNum = juInfo[1];

        /* 4. 大限起运年龄与排布（阳男阴女顺行、阴男阳女逆行） */
        for (var o = 0; o < 12; o++) {
            var pIdx = clockwise ? mod(mingIdx + o, 12) : mod(mingIdx - o, 12);
            var ageStart = juNum + o * 10;
            palaces[pIdx].daXian = {
                order: o + 1,
                ageStart: ageStart,
                ageEnd: ageStart + 9,
                label: ageStart + '–' + (ageStart + 9)
            };
        }

        /* 5. 安紫微、天府十四主星 */
        var d = lunar.day;
        var x = 0;
        while ((d + x) % juNum !== 0) x++;
        var q = (d + x) / juNum;
        var step = (x % 2 === 0) ? (q + x) : (q - x);
        var ziweiIdx = mod(2 + step - 1, 12);
        var tianfuIdx = mod(4 - ziweiIdx, 12);

        var siHuaMap = (SIHUA_SCHOOLS[siHuaSchool] || SIHUA_SCHOOLS.mainstream).map;
        var birthSiHua = siHuaMap[yearGan];

        function starSiHua(starName, gan) {
            var arr = siHuaMap[gan] || [];
            var idx = arr.indexOf(starName);
            return idx !== -1 ? SIHUA_TYPES[idx] : '';
        }
        function addStar(bIdx, name, category) {
            var bMap = BRIGHTNESS_TABLE[name];
            var bright = bMap ? bMap[bIdx] : '';
            var birthHua = starSiHua(name, yearGan);
            var selfHua = starSiHua(name, palaces[bIdx].gan);
            var obj = {
                name: name,
                category: category,
                brightness: bright,
                birthHua: birthHua,
                selfHua: selfHua
            };
            if (category === 'major') palaces[bIdx].majorStars.push(obj);
            else if (category === 'minor') palaces[bIdx].minorStars.push(obj);
            else palaces[bIdx].miscStars.push(obj);
        }

        var ziweiGroup = [
            ['紫微', 0], ['天机', -1], ['太阳', -3], ['武曲', -4], ['天同', -5], ['廉贞', -8]
        ];
        ziweiGroup.forEach(function (item) {
            addStar(mod(ziweiIdx + item[1], 12), item[0], 'major');
        });
        var tianfuGroup = [
            ['天府', 0], ['太阴', 1], ['贪狼', 2], ['巨门', 3], ['天相', 4], ['天梁', 5], ['七杀', 6], ['破军', 10]
        ];
        tianfuGroup.forEach(function (item) {
            addStar(mod(tianfuIdx + item[1], 12), item[0], 'major');
        });

        /* 6. 六吉星（左辅、右弼、文昌、文曲、天魁、天钺）与禄存、天马 */
        var zuofuIdx = mod(4 + effMonth - 1, 12);
        var youbiIdx = mod(10 - (effMonth - 1), 12);
        var wenchangIdx = mod(10 - hourZhiIdx, 12);
        var wenquIdx = mod(4 + hourZhiIdx, 12);
        addStar(zuofuIdx, '左辅', 'minor');
        addStar(youbiIdx, '右弼', 'minor');
        addStar(wenchangIdx, '文昌', 'minor');
        addStar(wenquIdx, '文曲', 'minor');

        var kuiYueMap = {
            甲: [1, 7], 戊: [1, 7], 庚: [1, 7],
            乙: [0, 8], 己: [0, 8],
            丙: [11, 9], 丁: [11, 9],
            壬: [3, 5], 癸: [3, 5],
            辛: [6, 2]
        };
        var ky = kuiYueMap[yearGan];
        addStar(ky[0], '天魁', 'minor');
        addStar(ky[1], '天钺', 'minor');

        var luIdx = ZHI.indexOf(LU[yearGan]);
        addStar(luIdx, '禄存', 'minor');
        // 严格校验天马：寅午戌(2,6,10)->申(8); 申子辰(8,0,4)->寅(2); 巳酉丑(5,9,1)->亥(11); 亥卯未(11,3,7)->巳(5)
        var tianMaMap = { 0: 2, 4: 2, 8: 2, 2: 8, 6: 8, 10: 8, 1: 11, 5: 11, 9: 11, 3: 5, 7: 5, 11: 5 };
        var maIdx = tianMaMap[yearZhiIdx];
        addStar(maIdx, '天马', 'minor');

        /* 7. 六煞星（擎羊、陀罗、火星、铃星、地空、地劫） */
        addStar(mod(luIdx + 1, 12), '擎羊', 'minor');
        addStar(mod(luIdx - 1, 12), '陀罗', 'minor');
        var huoStartMap = { 2: 1, 6: 1, 10: 1, 8: 2, 0: 2, 4: 2, 5: 3, 9: 3, 1: 3, 11: 9, 3: 9, 7: 9 };
        var lingStartMap = { 2: 3, 6: 3, 10: 3, 8: 10, 0: 10, 4: 10, 5: 10, 9: 10, 1: 10, 11: 10, 3: 10, 7: 10 };
        addStar(mod(huoStartMap[yearZhiIdx] + hourZhiIdx, 12), '火星', 'minor');
        addStar(mod(lingStartMap[yearZhiIdx] + hourZhiIdx, 12), '铃星', 'minor');
        addStar(mod(11 - hourZhiIdx, 12), '地空', 'minor');
        addStar(mod(11 + hourZhiIdx, 12), '地劫', 'minor');

        /* 8. 博士十二神、长生十二神、太岁十二神、将前十二神 */
        var csStart = { 2: 8, 5: 8, 3: 11, 4: 5, 6: 2 }[juNum];
        var jiangStart = { 2: 6, 6: 6, 10: 6, 8: 0, 0: 0, 4: 0, 5: 9, 9: 9, 1: 9, 11: 3, 3: 3, 7: 3 }[yearZhiIdx];
        for (var i = 0; i < 12; i++) {
            var bsIdx = clockwise ? mod(luIdx + i, 12) : mod(luIdx - i, 12);
            palaces[bsIdx].boShi = BOSHI_12[i];
            var csIdx = clockwise ? mod(csStart + i, 12) : mod(csStart - i, 12);
            palaces[csIdx].changSheng = CHANGSHENG_12[i];
            palaces[mod(yearZhiIdx + i, 12)].taiSui = TAISUI_12[i];
            palaces[mod(jiangStart + i, 12)].jiangQian = JIANGQIAN_12[i];
        }

        /* 9. 乙丙级杂曜全安 */
        var hongLuanIdx = mod(3 - yearZhiIdx, 12);
        addStar(hongLuanIdx, '红鸾', 'misc');
        addStar(mod(hongLuanIdx + 6, 12), '天喜', 'misc');
        addStar(mod(1 + effMonth - 1, 12), '天姚', 'misc');
        addStar(mod(9 + effMonth - 1, 12), '天刑', 'misc');
        var xianChiMap = { 8: 9, 0: 9, 4: 9, 2: 3, 6: 3, 10: 3, 5: 6, 9: 6, 1: 6, 11: 0, 3: 0, 7: 0 };
        addStar(xianChiMap[yearZhiIdx], '咸池', 'misc');
        addStar(mod(6 - yearZhiIdx, 12), '天哭', 'misc');
        addStar(mod(6 + yearZhiIdx, 12), '天虚', 'misc');
        addStar(mod(4 + yearZhiIdx, 12), '龙池', 'misc');
        addStar(mod(10 - yearZhiIdx, 12), '凤阁', 'misc');
        var guChenMap = { 11: 2, 0: 2, 1: 2, 2: 5, 3: 5, 4: 5, 5: 8, 6: 8, 7: 8, 8: 11, 9: 11, 10: 11 };
        var guaSuMap = { 11: 10, 0: 10, 1: 10, 2: 1, 3: 1, 4: 1, 5: 4, 6: 4, 7: 4, 8: 7, 9: 7, 10: 7 };
        addStar(guChenMap[yearZhiIdx], '孤辰', 'misc');
        addStar(guaSuMap[yearZhiIdx], '寡宿', 'misc');
        var feiLianMap = [8, 9, 10, 5, 6, 7, 2, 3, 4, 11, 0, 1];
        addStar(feiLianMap[yearZhiIdx], '蜚廉', 'misc');
        var poSuiMap = [5, 1, 9, 5, 1, 9, 5, 1, 9, 5, 1, 9];
        addStar(poSuiMap[yearZhiIdx], '破碎', 'misc');
        var huaGaiMap = { 8: 4, 0: 4, 4: 4, 2: 10, 6: 10, 10: 10, 5: 1, 9: 1, 1: 1, 11: 7, 3: 7, 7: 7 };
        addStar(huaGaiMap[yearZhiIdx], '华盖', 'misc');
        addStar([5, 8, 2, 11][(effMonth - 1) % 4], '天巫', 'misc');
        var tianYueArr = [10, 5, 4, 2, 7, 3, 11, 7, 2, 6, 10, 2];
        addStar(tianYueArr[(effMonth - 1) % 12], '天月', 'misc');
        var yinShaArr = [2, 0, 10, 8, 6, 4, 2, 0, 10, 8, 6, 4];
        addStar(yinShaArr[(effMonth - 1) % 12], '阴煞', 'misc');
        addStar(mod(10 - yearZhiIdx, 12), '年解', 'misc');
        addStar([8, 8, 10, 10, 0, 0, 2, 2, 4, 4, 6, 6][(effMonth - 1) % 12], '解神', 'misc');
        addStar(mod(zuofuIdx + d - 1, 12), '三台', 'misc');
        addStar(mod(youbiIdx - (d - 1), 12), '八座', 'misc');
        addStar(mod(wenchangIdx + d - 2, 12), '恩光', 'misc');
        addStar(mod(wenquIdx + d - 2, 12), '天贵', 'misc');
        addStar(mod(6 + hourZhiIdx, 12), '台辅', 'misc');
        addStar(mod(2 + hourZhiIdx, 12), '封诰', 'misc');
        addStar(mod(mingIdx + yearZhiIdx, 12), '天才', 'misc');
        addStar(mod(shenIdx + yearZhiIdx, 12), '天寿', 'misc');

        var jiaoYouIdx = mod(mingIdx - 7, 12);
        var jiEIdx = mod(mingIdx - 5, 12);
        addStar(jiaoYouIdx, '天伤', 'misc');
        addStar(jiEIdx, '天使', 'misc');

        var tianGuanMap = { 甲: 7, 乙: 4, 丙: 5, 丁: 2, 戊: 3, 己: 9, 庚: 11, 辛: 9, 壬: 10, 癸: 6 };
        var tianFuMap = { 甲: 9, 乙: 8, 丙: 0, 丁: 11, 戊: 3, 己: 2, 庚: 6, 辛: 5, 壬: 6, 癸: 5 };
        var tianChuMap = { 甲: 5, 乙: 6, 丙: 0, 丁: 5, 戊: 6, 己: 8, 庚: 2, 辛: 6, 壬: 9, 癸: 11 };
        addStar(tianGuanMap[yearGan], '天官', 'misc');
        addStar(tianFuMap[yearGan], '天福', 'misc');
        addStar(tianChuMap[yearGan], '天厨', 'misc');

        var jieKongMap = { 甲: [8, 9], 己: [8, 9], 乙: [6, 7], 庚: [6, 7], 丙: [4, 5], 辛: [4, 5], 丁: [2, 3], 壬: [2, 3], 戊: [0, 1], 癸: [0, 1] };
        var jk = jieKongMap[yearGan];
        addStar(jk[yearYang ? 0 : 1], '截空', 'misc');
        var yearSixty = sixtyIdx(yearGan, yearZhi);
        var xunStart = Math.floor(yearSixty / 10) * 10;
        var xunKongA = (xunStart + 10) % 12, xunKongB = (xunStart + 11) % 12;
        addStar(yearYang ? xunKongA : xunKongB, '旬空', 'misc');

        /* 10. 若命宫无主星，从对宫迁移借星参考（标注“借”） */
        palaces.forEach(function (p) {
            p.borrowedMajor = [];
            if (p.majorStars.length === 0) {
                var opp = palaces[p.duiGongIdx];
                p.borrowedMajor = opp.majorStars.map(function (st) {
                    return {
                        name: st.name, category: 'borrowed',
                        brightness: (BRIGHTNESS_TABLE[st.name] || [])[p.index] || '',
                        birthHua: st.birthHua, selfHua: '', borrowedFrom: opp.name
                    };
                });
            }
        });

        /* 11. 飞星四化矩阵（12宫 × 禄权科忌） */
        var starLocator = {};
        palaces.forEach(function (p) {
            p.majorStars.concat(p.minorStars).forEach(function (st) {
                starLocator[st.name] = p.index;
            });
        });
        palaces.forEach(function (p) {
            var arr = siHuaMap[p.gan] || [];
            p.flyOut = arr.map(function (starName, idx) {
                var huaType = SIHUA_TYPES[idx];
                var toIdx = starLocator[starName];
                var toPalace = toIdx != null ? palaces[toIdx] : null;
                var isSelf = toIdx === p.index;
                var isOppositeIn = toIdx === p.duiGongIdx; // 射入对宫 -> 冲回或照本宫
                return {
                    type: huaType,
                    star: starName,
                    fromIdx: p.index,
                    fromName: p.name,
                    toIdx: toIdx,
                    toName: toPalace ? toPalace.name : '未落',
                    isSelf: isSelf,
                    isOpposite: isOppositeIn,
                    chongIdx: toIdx != null ? mod(toIdx + 6, 12) : null,
                    chongName: toIdx != null ? palaces[mod(toIdx + 6, 12)].name : ''
                };
            });
            p.flyIn = [];
        });
        palaces.forEach(function (fromP) {
            fromP.flyOut.forEach(function (f) {
                if (f.toIdx != null) {
                    palaces[f.toIdx].flyIn.push(f);
                }
            });
        });

        /* 12. 构造天地人三盘 */
        var threePlates = computeThreePlates(palaces, mingIdx, shenIdx, laiYinPalace);

        var chart = {
            meta: {
                name: opts.name || birth.name || '未命名',
                gender: gender,
                genderText: male ? '男命' : '女命',
                birthDate: birth.dateText,
                birthTime: birth.timeText,
                solarDateText: birth.solarDateText,
                solarTimeText: birth.solarTimeText,
                lunarText: lunar.text,
                lunarYear: lunarYear,
                lunarMonth: lunar.month,
                lunarDay: lunar.day,
                effMonth: effMonth,
                isLeap: lunar.isLeap,
                leapRule: leapRule,
                yearBoundary: yearBoundary,
                ziSchool: ziSchool,
                siHuaSchool: siHuaSchool,
                siHuaSchoolLabel: (SIHUA_SCHOOLS[siHuaSchool] || SIHUA_SCHOOLS.mainstream).label,
                hourUnknown: hourUnknown,
                yearGan: yearGan,
                yearZhi: yearZhi,
                yearGanZhi: yearGan + yearZhi,
                hourZhi: ZHI[hourZhiIdx],
                hourZhiIdx: hourZhiIdx,
                clockwise: clockwise,
                juName: juName,
                juNum: juNum,
                mingNayin: mingNayin,
                mingZhi: palaces[mingIdx].zhi,
                shenZhi: palaces[shenIdx].zhi,
                mingZhu: MING_ZHU[palaces[mingIdx].zhi],
                shenZhu: SHEN_ZHU[yearZhi],
                laiYinName: laiYinPalace.name,
                laiYinZhi: laiYinPalace.zhi,
                birthSiHua: birthSiHua.map(function (st, i) { return st + '化' + SIHUA_TYPES[i]; }),
                birthSiHuaMap: (function () {
                    var m = {};
                    birthSiHua.forEach(function (st, i) { m[SIHUA_TYPES[i]] = st; });
                    return m;
                })(),
                warnings: hourUnknown ? ['时辰未知，紫微斗数按子时推演仅供参考（命身宫、昌曲空劫随生时变化极巨）。'] : (birth.warnings || [])
            },
            palaces: palaces,
            mingIdx: mingIdx,
            shenIdx: shenIdx,
            laiYinIdx: laiYinPalace.index,
            starLocator: starLocator,
            threePlates: threePlates
        };

        /* 13. 经典格局 + 三合星情 + 飞星四化 + 天地人分析 + 运限推演 */
        chart.patterns = detectPatterns(chart);
        chart.flyingAnalysis = analyzeFlyingStars(chart);
        chart.palaceReadings = analyzeAllPalaces(chart);
        chart.currentDynamic = computeDynamicPeriod(chart, {
            year: new Date(Date.now() + 8 * 3600000).getUTCFullYear()
        });
        chart.summary = buildOverallSummary(chart);

        return chart;
    }

    /* ---------------------------------------------------------------------
     * 2. 天地人三盘构造（天盘命宫 / 地盘身宫 / 人盘来因与运限）
     * ------------------------------------------------------------------- */
    function computeThreePlates(palaces, mingIdx, shenIdx, laiYinPalace) {
        var shenPalaceName = palaces[shenIdx].name;
        var shenMeaning = {
            命宫: '身命同宫：言行合一，主观意志强，靠自己白手起家、不易受他人左右，吉凶一体承担。',
            福德: '身居福德：重视精神体验、生活品质与内心感受，中年后重修心养性、偏好文化/审美/顾问路线。',
            官禄: '身居官禄：一生重心在事业、成就与社会位置，工作狂倾向明显，事业成败决定后半生状态。',
            迁移: '身居迁移：适合外地发展、跨城跨界或经常变动环境，愈动愈显才华，在家乡反易受限。',
            财帛: '身居财帛：务实敏锐，对资源变现与现金流有天然嗅觉，中年后一切行动围绕财务布局与资产增值。',
            夫妻: '身居夫妻：情感与伴侣关系是生命重要课题，易受配偶影响人生走向，选对伴侣即旺半生。'
        }[shenPalaceName] || '身宫主后天行动力与中年转折重心。';

        /* 地盘：以身宫立太极重排十二人事宫职 */
        var diPalaces = palaces.map(function (p) {
            var diOrder = mod(shenIdx - p.index, 12);
            return {
                zhi: p.zhi,
                ganzhi: p.ganzhi,
                tianName: p.name,
                diName: '身·' + PALACE_NAMES[diOrder],
                diOrder: diOrder,
                stars: p.majorStars.map(function (s) { return s.name; })
            };
        });

        /* 人盘：来因宫定因缘 + 运限流转 */
        var laiYinRole = laiYinPalace.isSixInner
            ? '来因宫（' + laiYinPalace.name + '）落于【六内宫】：命主人生主动力来自自身体用与内在积累，成败靠自己掌控较多。'
            : '来因宫（' + laiYinPalace.name + '）落于【六外宫】：人生重要机遇与课题多与外部关系（他宫/他人/大环境）联动，借势协作极关键。';

        return {
            tian: {
                title: '天盘（先天本命盘）',
                anchor: '命宫 · ' + palaces[mingIdx].ganzhi,
                desc: '以「命宫」立太极，统辖先天性格根基、格局高低与十二宫宿命结构。'
            },
            di: {
                title: '地盘（后天身宫盘）',
                anchor: shenPalaceName + '（' + palaces[shenIdx].ganzhi + '）',
                shenPalaceName: shenPalaceName,
                meaning: shenMeaning,
                map: diPalaces,
                desc: '以「身宫」重新立极布十二宫，揭示35岁后之后天行为习惯、实际着力点与归宿。'
            },
            ren: {
                title: '人盘（来因因果 × 岁运太极）',
                anchor: '来因宫 · ' + laiYinPalace.name + '（' + laiYinPalace.ganzhi + '）',
                laiYinRole: laiYinRole,
                desc: '融合钦天「来因宫」之因缘体用与「大限—流年太岁—流月斗君—流日流时」动态叠宫，判当下应事时机。'
            }
        };
    }

    /* ---------------------------------------------------------------------
     * 3. 经典格局自动识别（50+ 紫微格局）
     * ------------------------------------------------------------------- */
    function hasAny(names, targets) {
        return targets.some(function (t) { return names.indexOf(t) !== -1; });
    }
    function hasAll(names, targets) {
        return targets.every(function (t) { return names.indexOf(t) !== -1; });
    }

    function detectPatterns(chart) {
        var ming = chart.palaces[chart.mingIdx];
        var sfIdxs = ming.sanFang;
        var sfPalaces = sfIdxs.map(function (i) { return chart.palaces[i]; });
        var mingMajor = ming.majorStars.map(function (s) { return s.name; });
        var effMingMajor = mingMajor.length ? mingMajor : ming.borrowedMajor.map(function (s) { return s.name; });
        var sfMajors = [];
        var sfMinors = [];
        var sfAll = [];
        sfPalaces.forEach(function (p) {
            p.majorStars.forEach(function (s) { sfMajors.push(s.name); sfAll.push(s.name); });
            p.minorStars.forEach(function (s) { sfMinors.push(s.name); sfAll.push(s.name); });
        });
        if (!mingMajor.length) {
            ming.borrowedMajor.forEach(function (s) { sfMajors.push(s.name); sfAll.push(s.name); });
        }

        var prevIdx = mod(ming.index - 1, 12);
        var nextIdx = mod(ming.index + 1, 12);
        var adjStars = chart.palaces[prevIdx].minorStars.concat(chart.palaces[nextIdx].minorStars).map(function (s) { return s.name; });
        var adjMajors = chart.palaces[prevIdx].majorStars.concat(chart.palaces[nextIdx].majorStars).map(function (s) { return s.name; });
        var mingMinors = ming.minorStars.map(function (s) { return s.name; });
        var mingHua = ming.majorStars.concat(ming.minorStars).map(function (s) { return s.birthHua; }).filter(Boolean);
        var sfHua = [];
        sfPalaces.forEach(function (p) {
            p.majorStars.concat(p.minorStars).forEach(function (s) {
                if (s.birthHua) sfHua.push(s.birthHua);
            });
        });
        var shaCount = sfMinors.filter(function (n) { return ['擎羊', '陀罗', '火星', '铃星', '地空', '地劫'].indexOf(n) !== -1; }).length;
        var jiCount = sfMinors.filter(function (n) { return ['左辅', '右弼', '文昌', '文曲', '天魁', '天钺', '禄存'].indexOf(n) !== -1; }).length;

        var list = [];
        function add(name, nature, desc) {
            if (!list.some(function (x) { return x.name === name; })) {
                list.push({ name: name, nature: nature, desc: desc });
            }
        }

        /* 富贵吉格 */
        if (hasAll(effMingMajor, ['紫微', '天府']) && (ming.index === 2 || ming.index === 8)) {
            add('紫府同宫格', '吉', '紫微天府于寅申同宫坐命，帝库相逢，主稳健尊贵、资源统筹力强。');
        }
        if (hasAll(sfMajors, ['紫微', '天府']) && !hasAll(effMingMajor, ['紫微', '天府'])) {
            add('紫府朝垣格', '吉', '紫府于三方四正朝拱命宫，主格局稳重、衣食丰盈、得体制或大平台依托。');
        }
        if (hasAny(effMingMajor, ['紫微']) && hasAny(sfMinors, ['左辅', '右弼']) && (hasAny(sfMinors, ['文昌', '文曲']) || hasAny(sfMinors, ['天魁', '天钺']))) {
            add('君臣庆会格', '吉', '紫微坐命而百官（辅弼昌曲魁钺）朝拱，主领导统御极佳、团队得力。');
        }
        if (hasAll(sfMajors, ['天府', '天相'])) {
            add('府相朝垣格', '吉', '天府天相于三方朝拱，重信用契约、人缘和合，利公职、金融与稳健经营。');
        }
        if (hasAll(sfMajors, ['天机', '太阴', '天同', '天梁'])) {
            add('机月同梁格', '吉', '机月同梁汇于三方，主才思缜密、重规划与制度，利企划、幕僚、教育、医疗与公职。');
        }
        if (hasAny(effMingMajor, ['七杀', '破军', '贪狼']) && hasAll(sfMajors, ['七杀', '破军', '贪狼'])) {
            add('杀破狼格', '中性偏吉', '七杀破军贪狼会照，人生开创性强、变动幅大，宜在竞争或变革赛道成大功；遇吉星破局则大发。');
        }
        if (hasAll(effMingMajor, ['太阳', '太阴']) && (ming.index === 1 || ming.index === 7)) {
            add('日月同临格', '吉', '太阳太阴于丑未同宫安命，主博学多能、内外兼修；喜禄科辅弼同照。');
        }
        if (hasAll(effMingMajor, ['天机', '巨门']) && (ming.index === 3 || ming.index === 9)) {
            add('巨机同临格', '吉', '天机巨门于卯酉同宫，才思辩才出众，主规划研究与口舌立业；宜防过虑多变。');
        }
        if (hasAny(effMingMajor, ['太阴']) && ming.index === 0 && hasAny(sfHua, ['禄', '权', '科'])) {
            add('水澄桂萼格', '吉', '太阴居子入庙坐命逢吉化，主清贵聪慧、利文职、金融与公门清誉。');
        }
        if (hasAny(effMingMajor, ['破军']) && (ming.index === 0 || ming.index === 6)) {
            add('英星入庙格', '吉', '破军居子午入庙坐命，主果决魄力、离乡或革新大成。');
        }
        if (hasAny(effMingMajor, ['七杀']) && (ming.index === 2 || ming.index === 8 || ming.index === 0 || ming.index === 6)) {
            add('七杀朝斗 / 仰斗格', '吉', '七杀于寅申子午入庙坐命，独立果敢、开疆拓土，主武职或竞争行业建功。');
        }
        if (hasAny(effMingMajor, ['天梁']) && ming.index === 6) {
            add('寿星入庙格', '吉', '天梁居午入庙坐命，正直清高、逢凶化吉，利医律审察与长寿清名。');
        }
        if (hasAny(effMingMajor, ['廉贞']) && (ming.index === 2 || ming.index === 8)) {
            add('雄宿朝元格', '吉', '廉贞居寅申单守或入庙，行动力强、不畏竞争，利实业公关与法务。');
        }
        if (ming.index === 6 && hasAny(sfMinors, ['擎羊']) && (hasAny(effMingMajor, ['七杀']) || hasAny(effMingMajor, ['廉贞']) || hasAny(effMingMajor, ['贪狼']))) {
            add('马头带剑格', '中性偏吉', '午宫擎羊同会七杀/廉贪等将星，有权威魄力，早年历练后威服众人，须防刚折。');
        }
        if (hasAll(effMingMajor, ['太阳', '巨门']) && (ming.index === 2 || ming.index === 8)) {
            add('巨日同宫格', '吉', '巨门太阳同坐寅申，太阳驱散巨门之暗，主口才、外事、学术与国际视野出众。');
        }
        var taiYangP = chart.palaces[chart.starLocator['太阳']];
        var taiYinP = chart.palaces[chart.starLocator['太阴']];
        if (taiYangP && taiYinP && [3, 4, 5, 6].indexOf(taiYangP.index) !== -1 && [9, 10, 11, 0].indexOf(taiYinP.index) !== -1) {
            if (sfMajors.indexOf('太阳') !== -1 || sfMajors.indexOf('太阴') !== -1) {
                add('日月并明格', '吉', '太阳居旺宫、太阴居旺宫并汇三方，主早年得助、才德兼备、光明磊落。');
            }
        }
        if (!mingMajor.length && ming.index === 7 && taiYinP && taiYinP.index === 11 && taiYangP && taiYangP.index === 3) {
            add('明珠出海格', '吉', '未宫安命无正曜，卯日亥月并明来朝，主学业声望与中晚年大展宏图。');
        }
        if (hasAny(effMingMajor, ['太阳']) && ming.index === 3 && hasAny(effMingMajor, ['天梁'])) {
            add('日照雷门格', '吉', '日梁同宫居卯，早年发越迅猛，主正气禀然、利法律、传媒与公职。');
        }
        if (hasAny(effMingMajor, ['巨门']) && (ming.index === 0 || ming.index === 6) && hasAny(sfHua, ['禄', '权', '科'])) {
            add('石中隐玉格', '吉', '巨门居子午遇吉化，大器晚成、厚积薄发，忌过于锋芒毕露。');
        }
        if (hasAll(effMingMajor, ['天同', '天梁']) && (ming.index === 2 || ming.index === 8)) {
            add('善荫朝纲格', '吉', '天同天梁居寅申，仁厚清高，主文化、医药、公益、咨询顾问之清贵。');
        }
        if (hasAll(sfMinors, ['禄存', '天马'])) {
            add('禄马交驰格', '吉', '禄存与天马会照三方，主动态生财，愈奔波外出、跨界贸易越见丰盈。');
        }
        if (sfMinors.indexOf('禄存') !== -1 && sfHua.indexOf('禄') !== -1) {
            add('双禄交流格', '吉', '化禄与禄存同入三方四正，财气厚重，主富足稳健。');
        }
        if (hasAll(sfHua, ['禄', '权', '科'])) {
            add('三奇嘉会格', '吉', '生年禄权科三奇会聚命宫三方四正，主才运名位兼得，遇事逢凶化吉。');
        }
        if (hasAny(effMingMajor, ['贪狼']) && (hasAny(mingMinors, ['火星']) || hasAny(mingMinors, ['铃星']))) {
            add('火贪 / 铃贪格', '吉', '贪狼同宫遇火星或铃星，主突发暴发之机遇与魄力；若再逢空劫则防成败反复。');
        }
        if (hasAll(sfMinors, ['左辅', '右弼']) || hasAll(adjStars, ['左辅', '右弼'])) {
            add('左右拱夹格', '吉', '左辅右弼会照或夹命，主贵人臂助强、人缘和顺。');
        }
        if (hasAll(sfMinors, ['天魁', '天钺']) || hasAll(adjStars, ['天魁', '天钺'])) {
            add('坐贵向贵 / 魁钺夹命', '吉', '天魁天钺显化，一生多遇长辈、上司或权威贵人关键扶助。');
        }
        if (hasAll(sfMinors, ['文昌', '文曲']) || hasAll(adjStars, ['文昌', '文曲'])) {
            add('文桂文华格', '吉', '文昌文曲会照或夹命，主聪慧文雅、利学术考试、策划与艺术。');
        }

        /* 特殊 / 警示格局 */
        if (mingMajor.length === 0) {
            add('命无正曜（借星看盘）', '中性', '命宫无十四主星，借对宫迁移星曜参看；主可塑性强、早年易迁徙或随环境而变。');
        }
        if (hasAll(adjStars, ['擎羊', '陀罗']) && (mingHua.indexOf('忌') !== -1 || sfMinors.indexOf('禄存') !== -1)) {
            add('羊陀夹忌 / 羊陀夹命', '防', '擎羊陀罗分夹命宫且命有化忌或禄存，主自身原则强而外在掣肘多，宜借外力、避孤注一掷。');
        }
        if (hasAll(adjStars, ['地空', '地劫'])) {
            add('空劫夹命', '防', '地空地劫夹命，思路超脱独特而务实根基偏弱，利创意哲学宗教，理财忌高风险。');
        }
        if (hasAll(adjStars, ['火星', '铃星'])) {
            add('火铃夹命', '防', '火星铃星夹命，行动力爆发猛烈但性情易急，防冲动决策与突发性内耗。');
        }
        if (hasAll(sfMajors, ['廉贞', '天相']) && hasAny(sfMinors, ['擎羊']) && sfPalaces.some(function (p) { return p.miscStars.some(function (s) { return s.name === '天刑'; }); })) {
            add('刑囚夹印格', '防', '廉贞（囚）、天相（印）会擎羊或天刑，易遇规则约束或契约官非，宜严守法规底线。');
        }
        if (hasAll(sfMinors, ['铃星', '文昌', '陀罗']) && hasAny(sfMajors, ['武曲'])) {
            add('铃昌陀武格', '防', '铃星文昌陀罗武曲交会，防决策失误、财务周转突发阻滞，凡事三思后行。');
        }
        if (shaCount >= 3 && jiCount <= 1) {
            add('煞重吉少', '防', '命宫三方四正煞星较多而吉辅略轻，早年多历磨砺，宜以专业壁垒破局、稳扎稳打。');
        }

        if (!list.length) {
            add('正曜中和格', '中性', '三方四正正曜平衡，未偏极吉极凶，人生走势主要随大限流年四化飞动而定。');
        }
        return list;
    }

    /* ---------------------------------------------------------------------
     * 4. 四化飞星分析（河洛钦天飞星）
     * ------------------------------------------------------------------- */
    function analyzeFlyingStars(chart) {
        var palaces = chart.palaces;
        var ming = palaces[chart.mingIdx];
        var cai = palaces.filter(function (p) { return p.name === '财帛'; })[0];
        var guan = palaces.filter(function (p) { return p.name === '官禄'; })[0];
        var fuqi = palaces.filter(function (p) { return p.name === '夫妻'; })[0];
        var qianyi = palaces.filter(function (p) { return p.name === '迁移'; })[0];

        var highlights = [];
        function scanFly(p, label) {
            p.flyOut.forEach(function (f) {
                if (f.isSelf) {
                    highlights.push({
                        tag: '离心自化' + f.type,
                        text: p.name + '（干' + p.gan + '）使本宫' + f.star + '自化' + f.type + '：'
                            + (f.type === '忌' ? '该宫事务易自我消耗或执念过重，宜学会适时放下'
                                : (f.type === '禄' ? '该宫主动付出或财来财去、大方不留蓄' : '该宫表现欲强、自发变动明显')) + '。'
                    });
                }
                if (f.type === '禄' && (f.toName === '命宫' || f.toName === '财帛' || f.toName === '官禄' || f.toName === '田宅')) {
                    highlights.push({
                        tag: p.name + '飞禄入' + f.toName,
                        text: p.name + '飞禄（' + f.star + '）入' + f.toName + '，主' + p.name + '对' + f.toName + '有滋养与实质增益之缘。'
                    });
                }
                if (f.type === '忌' && (f.chongName === '命宫' || f.chongName === '夫妻' || f.chongName === '财帛' || f.chongName === '官禄')) {
                    highlights.push({
                        tag: p.name + '忌冲' + f.chongName,
                        text: p.name + '化忌（' + f.star + '）落' + f.toName + '对冲' + f.chongName + '，主' + p.name + '领域压力容易牵动冲击' + f.chongName + '。'
                    });
                }
            });
        }
        [ming, cai, guan, fuqi, qianyi].forEach(function (p) { if (p) scanFly(p); });

        /* 生年四化落宫总结 */
        var birthHuaLocations = [];
        palaces.forEach(function (p) {
            p.majorStars.concat(p.minorStars).forEach(function (st) {
                if (st.birthHua) {
                    birthHuaLocations.push({
                        type: st.birthHua,
                        star: st.name,
                        palaceName: p.name,
                        zhi: p.zhi,
                        isInner: p.isSixInner,
                        text: '生年化' + st.birthHua + '（' + st.name + '）坐【' + p.name + '】' + (p.isSixInner ? '（六内自力宫）' : '（六外人际宫）')
                    });
                }
            });
        });
        var huaOrder = { 禄: 0, 权: 1, 科: 2, 忌: 3 };
        birthHuaLocations.sort(function (a, b) { return huaOrder[a.type] - huaOrder[b.type]; });

        return {
            birthHuaLocations: birthHuaLocations,
            highlights: highlights.slice(0, 12)
        };
    }

    /* ---------------------------------------------------------------------
     * 5. 十二宫深度星情分析
     * ------------------------------------------------------------------- */
    function analyzeAllPalaces(chart) {
        return chart.palaces.slice().sort(function (a, b) { return a.order - b.order; }).map(function (p) {
            var stars = p.majorStars.length ? p.majorStars : p.borrowedMajor;
            var isBorrowed = p.majorStars.length === 0;
            var starNames = stars.map(function (s) { return s.name; });
            var goodMinors = p.minorStars.filter(function (s) { return ['左辅', '右弼', '文昌', '文曲', '天魁', '天钺', '禄存', '天马'].indexOf(s.name) !== -1; });
            var badMinors = p.minorStars.filter(function (s) { return ['擎羊', '陀罗', '火星', '铃星', '地空', '地劫'].indexOf(s.name) !== -1; });
            var huas = p.majorStars.concat(p.minorStars).filter(function (s) { return s.birthHua; }).map(function (s) { return s.name + '化' + s.birthHua; });

            var brightScore = 0;
            stars.forEach(function (s) {
                brightScore += { 庙: 25, 旺: 20, 得: 12, 利: 8, 平: 2, 不: -10, 陷: -18 }[s.brightness] || 0;
            });
            brightScore += goodMinors.length * 10 - badMinors.length * 10;
            if (huas.some(function (h) { return h.indexOf('化禄') !== -1 || h.indexOf('化科') !== -1 || h.indexOf('化权') !== -1; })) brightScore += 12;
            if (huas.some(function (h) { return h.indexOf('化忌') !== -1; })) brightScore -= 12;
            var score = Math.max(20, Math.min(98, Math.round(62 + brightScore * 0.5)));
            var grade = score >= 78 ? '上佳' : (score >= 60 ? '稳健' : '需修');

            var desc = p.name + '（' + p.ganzhi + '）' + (isBorrowed ? '无正曜，借对宫' + stars.map(function (s) { return s.name; }).join('·') + '参看' : '坐' + stars.map(function (s) { return s.name + (s.brightness ? '[' + s.brightness + ']' : ''); }).join('·')) + '。';
            if (stars.length && STAR_INFO[stars[0].name]) {
                desc += STAR_INFO[stars[0].name].desc;
            }
            if (goodMinors.length) desc += ' 得' + goodMinors.map(function (s) { return s.name; }).join('、') + '加会助势。';
            if (badMinors.length) desc += ' 见' + badMinors.map(function (s) { return s.name; }).join('、') + '同度，需防摩擦消耗或波折。';
            if (huas.length) desc += ' 带生年【' + huas.join('、') + '】引动。';

            return {
                index: p.index,
                order: p.order,
                name: p.name,
                ganzhi: p.ganzhi,
                domain: p.domain,
                starsText: (isBorrowed ? '借 ' : '') + stars.map(function (s) { return s.name + (s.brightness ? '(' + s.brightness + ')' : ''); }).join('、'),
                huasText: huas.join('、') || '—',
                score: score,
                grade: grade,
                reading: desc
            };
        });
    }

    /* ---------------------------------------------------------------------
     * 6. 运限流转引擎：大限 × 小限 × 流年 × 流月(斗君) × 流日 × 流时
     * ------------------------------------------------------------------- */
    function computeDynamicPeriod(chart, opts) {
        opts = opts || {};
        var year = opts.year || new Date(Date.now() + 8 * 3600000).getUTCFullYear();
        var month = opts.month || (new Date(Date.now() + 8 * 3600000).getUTCMonth() + 1); // 农历或序数月 1..12
        var day = opts.day || new Date(Date.now() + 8 * 3600000).getUTCDate();
        var hourZhiIdx = opts.hourZhiIdx != null ? opts.hourZhiIdx : 6; // 默认午时

        var nominalAge = Math.max(1, year - chart.meta.lunarYear + 1);
        var daXianPalace = null;
        chart.palaces.forEach(function (p) {
            if (p.daXian && nominalAge >= p.daXian.ageStart && nominalAge <= p.daXian.ageEnd) {
                daXianPalace = p;
            }
        });
        if (!daXianPalace) {
            // 未进一大限（童限）：一命二财三疾四岁五福六官
            var tongOrder = [0, 4, 5, 11, 10, 8][Math.min(5, nominalAge - 1)] || 0;
            daXianPalace = chart.palaces.filter(function (p) { return p.order === tongOrder; })[0];
        }

        /* 小限：寅午戌起辰(4)、申子辰起戌(10)、亥卯未起未(7)、巳酉丑起丑(1)，男顺女逆 */
        var yearZhiIdx = ZHI.indexOf(chart.meta.yearZhi);
        var xiaoStart = { 2: 4, 6: 4, 10: 4, 8: 10, 0: 10, 4: 10, 11: 7, 3: 7, 7: 7, 5: 1, 9: 1, 1: 1 }[yearZhiIdx];
        var male = chart.meta.gender === 'male';
        var xiaoXianIdx = male ? mod(xiaoStart + nominalAge - 1, 12) : mod(xiaoStart - (nominalAge - 1), 12);

        /* 流年太岁宫 */
        var lnGan = GAN[mod(year - 4, 10)];
        var lnZhi = ZHI[mod(year - 4, 12)];
        var liuNianIdx = ZHI.indexOf(lnZhi);

        /* 流年斗君（太岁起正月逆生月、再起子顺生时）与流月、流日、流时 */
        var douJunIdx = mod(liuNianIdx - (chart.meta.effMonth - 1) + chart.meta.hourZhiIdx, 12);
        var liuYueIdx = mod(douJunIdx + (month - 1), 12);
        var liuYueGan = GAN[(YIN_START[lnGan] + mod(month - 1, 12)) % 10];
        var liuRiIdx = mod(liuYueIdx + (day - 1), 12);
        var liuShiIdx = mod(liuRiIdx + hourZhiIdx, 12);

        /* 运限四化（大限干 + 流年干 + 流月干） */
        var siHuaMap = (SIHUA_SCHOOLS[chart.meta.siHuaSchool] || SIHUA_SCHOOLS.mainstream).map;
        function huaList(gan, prefix) {
            return (siHuaMap[gan] || []).map(function (st, i) {
                var pIdx = chart.starLocator[st];
                return {
                    label: prefix + SIHUA_TYPES[i],
                    type: SIHUA_TYPES[i],
                    star: st,
                    palaceIdx: pIdx,
                    palaceName: pIdx != null ? chart.palaces[pIdx].name : '—',
                    zhi: pIdx != null ? chart.palaces[pIdx].zhi : '—'
                };
            });
        }
        var dxHua = huaList(daXianPalace.gan, '限');
        var lnHua = huaList(lnGan, '年');
        var lyHua = huaList(liuYueGan, '月');

        /* 流年运限流曜（流禄、流羊、流陀、流魁、流钺、流马、流鸾、流喜） */
        var lnLuIdx = ZHI.indexOf(LU[lnGan]);
        var lnMaIdx = { 0: 2, 4: 2, 8: 2, 2: 8, 6: 8, 10: 8, 1: 11, 5: 11, 9: 11, 3: 5, 7: 5, 11: 5 }[liuNianIdx];
        var lnLuanIdx = mod(3 - liuNianIdx, 12);
        var liuYao = [
            { name: '流禄', zhi: ZHI[lnLuIdx], palaceName: chart.palaces[lnLuIdx].name },
            { name: '流羊', zhi: ZHI[mod(lnLuIdx + 1, 12)], palaceName: chart.palaces[mod(lnLuIdx + 1, 12)].name },
            { name: '流陀', zhi: ZHI[mod(lnLuIdx - 1, 12)], palaceName: chart.palaces[mod(lnLuIdx - 1, 12)].name },
            { name: '流马', zhi: ZHI[lnMaIdx], palaceName: chart.palaces[lnMaIdx].name },
            { name: '流鸾', zhi: ZHI[lnLuanIdx], palaceName: chart.palaces[lnLuanIdx].name },
            { name: '流喜', zhi: ZHI[mod(lnLuanIdx + 6, 12)], palaceName: chart.palaces[mod(lnLuanIdx + 6, 12)].name }
        ];

        /* 三盘叠宫碰撞分析 */
        var alerts = [];
        var lnPalace = chart.palaces[liuNianIdx];
        var dxSf = daXianPalace.sanFang;
        var lnSf = lnPalace.sanFang;
        var score = 64;

        dxHua.concat(lnHua).forEach(function (h) {
            if (h.palaceIdx == null) return;
            if (h.type === '禄' && (dxSf.indexOf(h.palaceIdx) !== -1 || lnSf.indexOf(h.palaceIdx) !== -1)) {
                score += 9;
                alerts.push(h.label + '（' + h.star + '）入运限三方（本命' + h.palaceName + '），资源与机会增旺。');
            }
            if (h.type === '权' && (dxSf.indexOf(h.palaceIdx) !== -1 || lnSf.indexOf(h.palaceIdx) !== -1)) {
                score += 6;
                alerts.push(h.label + '（' + h.star + '）照会运限三方，主导权与执行力增强。');
            }
            if (h.type === '科' && (dxSf.indexOf(h.palaceIdx) !== -1 || lnSf.indexOf(h.palaceIdx) !== -1)) {
                score += 6;
                alerts.push(h.label + '（' + h.star + '）入照，利声誉、考证与贵人化解。');
            }
            if (h.type === '忌' && h.palaceIdx === liuNianIdx) {
                score -= 12;
                alerts.push(h.label + '（' + h.star + '）直坐流年命宫（' + lnPalace.name + '），事多波折执着，忌盲目冒进。');
            } else if (h.type === '忌' && h.palaceIdx === mod(liuNianIdx + 6, 12)) {
                score -= 14;
                alerts.push(h.label + '（' + h.star + '）落对宫冲破流年命宫，防变动冲击与人际摩擦。');
            } else if (h.type === '忌' && h.palaceIdx === mod(daXianPalace.index + 6, 12)) {
                score -= 10;
                alerts.push(h.label + '（' + h.star + '）冲大限命宫，大运层面承压。');
            }
        });
        if (lnLuIdx === liuNianIdx || dxSf.indexOf(lnLuIdx) !== -1) {
            score += 6;
            alerts.push('流年禄存会入三方，有实质进财或稳固托底。');
        }
        if (mod(lnLuIdx + 1, 12) === liuNianIdx || mod(lnLuIdx - 1, 12) === liuNianIdx) {
            score -= 6;
            alerts.push('流羊/流陀入流年命宫，做事须防急躁与意外细节失误。');
        }
        if (lnLuanIdx === liuNianIdx || mod(lnLuanIdx + 6, 12) === liuNianIdx || lnLuanIdx === mod(liuNianIdx - 2, 12)) {
            alerts.push('流年红鸾/天喜引动流年命或夫妻宫，利喜庆人缘与感情互动。');
        }

        score = Math.max(15, Math.min(98, Math.round(score)));
        var level = score >= 76 ? '上吉' : (score >= 60 ? '稳吉' : (score >= 46 ? '平中藏动' : '承压防守'));

        return {
            year: year,
            month: month,
            day: day,
            hourZhi: ZHI[hourZhiIdx],
            nominalAge: nominalAge,
            liuNianGanZhi: lnGan + lnZhi,
            liuYueGanZhi: liuYueGan + ZHI[liuYueIdx],
            daXian: {
                palaceIdx: daXianPalace.index,
                palaceName: daXianPalace.name,
                ganzhi: daXianPalace.ganzhi,
                range: daXianPalace.daXian ? daXianPalace.daXian.label + '岁' : '童限'
            },
            xiaoXian: { palaceIdx: xiaoXianIdx, palaceName: chart.palaces[xiaoXianIdx].name, zhi: ZHI[xiaoXianIdx] },
            liuNian: { palaceIdx: liuNianIdx, palaceName: lnPalace.name, zhi: lnZhi },
            douJun: { palaceIdx: douJunIdx, palaceName: chart.palaces[douJunIdx].name, zhi: ZHI[douJunIdx] },
            liuYue: { palaceIdx: liuYueIdx, palaceName: chart.palaces[liuYueIdx].name, zhi: ZHI[liuYueIdx] },
            liuRi: { palaceIdx: liuRiIdx, palaceName: chart.palaces[liuRiIdx].name, zhi: ZHI[liuRiIdx] },
            liuShi: { palaceIdx: liuShiIdx, palaceName: chart.palaces[liuShiIdx].name, zhi: ZHI[liuShiIdx] },
            dxHua: dxHua,
            lnHua: lnHua,
            lyHua: lyHua,
            liuYao: liuYao,
            alerts: uniq(alerts),
            score: score,
            level: level
        };
    }

    function buildOverallSummary(chart) {
        var m = chart.meta;
        var mingP = chart.palaces[chart.mingIdx];
        var stars = mingP.majorStars.length ? mingP.majorStars : mingP.borrowedMajor;
        var patNames = chart.patterns.map(function (p) { return p.name; }).join('、');
        return '命主' + m.genderText + '，' + m.lunarText + '，五行局【' + m.juName + '】。'
            + '天盘命宫在' + mingP.ganzhi + '（' + (mingP.majorStars.length ? '坐' : '借对宫')
            + stars.map(function (s) { return s.name; }).join('·') + '），地盘身宫居' + chart.threePlates.di.shenPalaceName
            + '，来因宫落' + m.laiYinName + '。生年四化：' + m.birthSiHua.join('、')
            + '。主成格局：' + patNames + '。';
    }

    var api = {
        buildChart: buildChart,
        computeDynamicPeriod: computeDynamicPeriod,
        SIHUA_SCHOOLS: SIHUA_SCHOOLS,
        PALACE_NAMES: PALACE_NAMES,
        ZHI: ZHI,
        GAN: GAN
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.ZiweiApp = api;
})();
