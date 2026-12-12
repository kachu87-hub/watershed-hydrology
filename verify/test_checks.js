// 防呆檢核單元測試：node test_checks.js <index.html>
const fs = require('fs'), vm = require('vm');
const h = fs.readFileSync(process.argv[2] || 'index_new.html', 'utf8');
const cut = (a, b) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return h.slice(i, j); };
const src = cut('const TC_MIN_HR', 'function calcDimensionlessIntensity') + cut('let CHECKS = [];', 'function runFrequencyAndHydrology()');
const els = {};
const el = (id, v = '', checked = false) => (els[id] = { value: String(v), checked, style: {}, innerHTML: '' });
const ctx = { document: { getElementById: id => els[id] || null }, currentWatershedParams: null, CN_APPLIED: null,
  stationHasHourly: db => !!(db && db.h), stationHasDaily: db => !!(db && db.d), getStationDB: s => s.db, isWraStation: s => s.src === 'WRA',
  getCleanSettings: () => ({ on: true, gapH: 6, gapD: 3 }) };
vm.createContext(ctx); vm.runInContext(src, ctx);
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } else console.log('ok  ', m); };
const run = (wp, o = {}, list = [], horner = false, nC = list.length) => {
  el('input_overland_l', o.l ?? 300); el('input_overland_v', o.v ?? 0.5); el('input_df_theta', o.th ?? 8.5); el('input_df_phi', o.ph ?? 35); el('chkDebrisStream', '', !!o.df);
  el('input_CN', o.cn ?? ''); el('select_stormType', o.storm || 'SAMERANK');
  ctx.currentWatershedParams = wp; ctx.CN_APPLIED = o.cnApplied || null; vm.runInContext('dfThetaTouched = ' + (!!o.touched), ctx);
  vm.runInContext('chkReset()', ctx); ctx.__a = [nC, list, horner];
  vm.runInContext('chkPreRun(__a[0], __a[1], __a[2])', ctx);
  return vm.runInContext('CHECKS', ctx);
};
const has = (r, id, lv) => r.some(c => c.id === id && (!lv || c.lv === lv));
const wp = { L_m: 2000, H_m: 300, A_ha: 50 };
let r;
r = run({ L_m: 2000, H_m: 0, A_ha: 50 }); ok(has(r, 'tc-LH', 'block'), 'H<=0 阻斷');
r = run({ L_m: 0, H_m: 10, A_ha: 50 }); ok(has(r, 'tc-LH', 'block'), 'L<=0 阻斷');
r = run({ L_m: 300, H_m: 50, A_ha: 50 }, { l: 300 }); ok(has(r, 'tc-lL', 'block'), 'l>=L 阻斷');
r = run(wp, { l: 301 }); ok(has(r, 'tc-l300', 'warn') && !has(r, 'tc-lL'), 'l>300 警告');
r = run(wp, { l: 300 }); ok(!has(r, 'tc-l300'), 'l=300 不警告');
r = run({ L_m: 1000, H_m: 400, A_ha: 50 }); ok(has(r, 'tc-V', 'warn'), 'V>8 警告（坡降 40%）');
r = run({ L_m: 1000, H_m: 150, A_ha: 50 }); ok(has(r, 'tc-V', 'info'), '5<V≤8 提醒（坡降 15%）');
r = run({ L_m: 1000, H_m: 50, A_ha: 50 }); ok(!has(r, 'tc-V'), 'V≤5 無提示（坡降 5%）');
r = run({ L_m: 400, H_m: 20, A_ha: 5 }, { l: 20 }); ok(has(r, 'tc-short', 'info'), 'Tc<10 分提醒');
r = run(wp, { df: true, th: 36, ph: 35 }); ok(has(r, 'df-thphi', 'info') && !r.some(c => c.lv === 'block' && c.cat === '土石流'), 'θ>=φ 只提醒、不阻斷');
r = run(wp, { df: true, th: 25 }); ok(has(r, 'df-th20', 'warn'), '20<θ<φ 警告');
r = run(wp, { df: true, th: 8 }); ok(has(r, 'df-th10', 'info'), 'θ<10 提醒');
r = run(wp, { df: true, th: 15 }); ok(has(r, 'df-dem', 'info'), '未改 θ 提醒');
r = run(wp, { df: true, th: 15, touched: true }); ok(!has(r, 'df-dem'), '改過 θ 不提醒');
r = run(wp, { df: false, th: 40 }); ok(!r.some(c => c.cat === '土石流'), '未勾土石流不檢核');
r = run(wp, { cn: 24 }); ok(has(r, 'cn-range', 'block'), 'CN<25 阻斷');
r = run(wp, { cn: 25 }); ok(!has(r, 'cn-range'), 'CN=25 合法（表 4-2 森林 A）');
r = run(wp, { cn: 101 }); ok(has(r, 'cn-range', 'block'), 'CN>100 阻斷');
r = run(wp, { cn: 80 }); ok(has(r, 'cn-small', 'info'), 'A<1000 且填 CN 提醒');
r = run({ ...wp, A_ha: 2000 }, { cn: 80 }); ok(!has(r, 'cn-small'), 'A≥1000 不提醒');
r = run(wp, { cn: 70, cnApplied: { cn: 70, raw: 82.3, capped: true } }); ok(has(r, 'cn-cap70', 'info'), 'CN 截斷 70 提醒');
const S = (o) => Object.assign({ id: 'x', name: 'X', weight: 0.5, src: 'CODIS', db: { h: true } }, o);
r = run(wp, {}, [], false, 0); ok(has(r, 'st-none', 'block'), '無站阻斷');
r = run(wp, {}, [S({ weight: 0 })], false, 1); ok(has(r, 'st-none', 'block'), '權重和為 0 阻斷');
r = run(wp, {}, [], true, 0); ok(!has(r, 'st-none') && has(r, 'st-horner', 'info'), 'Horner 無站不阻斷、提醒');
r = run(wp, { storm: 'EVENT' }, [S({ db: { d: true } })]); ok(has(r, 'st-event', 'warn') && els.select_stormType.value === 'SAMERANK', '無時資料選實測雨型→自動切換');
r = run(wp, { storm: 'EVENT' }, [S()]); ok(!has(r, 'st-event') && els.select_stormType.value === 'EVENT', '有時資料不切換');
r = run(wp, {}, [S()]); ok(has(r, 'st-gap', 'info'), 'CODiS 站<2 補遺略過提醒');
r = run(wp, {}, [S({ id: 'a' }), S({ id: 'b' })]); ok(!has(r, 'st-gap'), 'CODiS 站≥2 無提醒');
// 後檢核
vm.runInContext('chkReset()', ctx);
ctx.__l = [S({ id: 'a', name: 'A', db: { h: true } }), S({ id: 'b', name: 'B', db: { d: true } })];
ctx.__f = [{ st: { id: 'a', name: 'A' }, sample: new Array(9) }, { st: { id: 'b', name: 'B' }, sample: new Array(10) }];
ctx.__df = { isDebris: true, CdState: 'high', CdRaw: 0.62, CD_MAX: 0.504, thetaDeg: 18 };
vm.runInContext('chkPostRun(__l, { convInfo: { factor: 1.15 } }, __f, __df, false)', ctx);
r = vm.runInContext('CHECKS', ctx);
ok(has(r, 'st-mix', 'info'), '混用站提醒'); ok(has(r, 'st-n-a', 'warn') && !has(r, 'st-n-b'), 'n<10 警告（9 年警告、10 年不警告）');
ok(has(r, 'df-cdcap', 'warn'), 'Cd 截斷警告');
// Tc 下限 5 分鐘
const rz = vm.runInContext('calcRzihaTc(100000, 1)', ctx); ok(rz.Tc_hr >= 0.083, 'Tc 下限 ≥ 5 分鐘');
// 報告 HTML
const html = vm.runInContext('chkReportHTML(CHECKS, "八")', ctx); ok(/<h3>八、檢核提示與備註<\/h3>/.test(html) && /<thead>/.test(html), '報告備註含標題與表頭');
console.log(fail ? `\n${fail} 項失敗` : '\n全部通過'); process.exit(fail ? 1 : 0);
