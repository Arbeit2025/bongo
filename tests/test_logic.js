'use strict';
// index.html 内の LOGIC-START..LOGIC-END を抽出して純粋ロジックを検証する
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/\/\/ LOGIC-START([\s\S]*?)\/\/ LOGIC-END/);
if (!m) { console.error('FAIL: LOGIC block not found'); process.exit(1); }
const api = new Function(m[1] +
  '; return { classifyZone, drumParams, judgeTiming, beatToMs, playbackSchedule,' +
  ' recordingDurationMs, scoreHits, PATTERNS, BONGO_BASE_FREQ };')();
const { classifyZone, drumParams, judgeTiming, beatToMs, playbackSchedule,
  recordingDurationMs, scoreHits, PATTERNS, BONGO_BASE_FREQ } = api;

let failures = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) console.log('ok - ' + label);
  else { failures++; console.error(`FAIL - ${label}: got ${a}, want ${e}`); }
}
function near(actual, expected, label) {
  if (Math.abs(actual - expected) < 1e-9) console.log('ok - ' + label);
  else { failures++; console.error(`FAIL - ${label}: got ${actual}, want ${expected}`); }
}

// 位置判定
eq(classifyZone(0), 'center', '中心は center');
eq(classifyZone(0.55), 'center', '0.55 は center');
eq(classifyZone(0.56), 'edge', '0.56 は edge');
eq(classifyZone(1), 'edge', '縁は edge');

// 音パラメータ
near(drumParams('macho', 'center', 0).freq, 180, 'マチョ中心の基本周波数');
near(drumParams('hembra', 'center', 0).freq, 260, 'ヘンブラ中心の基本周波数');
near(drumParams('hembra', 'edge', 0).freq, 468, 'ヘンブラ縁は 1.8 倍');
near(drumParams('macho', 'center', 10).freq, 198, 'チューニング +10%');
eq(drumParams('macho', 'edge', 0).type, 'slap', '縁は slap');
if (drumParams('macho', 'center', 0).decay > drumParams('macho', 'edge', 0).decay)
  console.log('ok - 中心は縁より減衰が長い'); else { failures++; console.error('FAIL - decay'); }

// タイミング判定
eq(judgeTiming(0), 'Perfect', '0ms は Perfect');
eq(judgeTiming(50), 'Perfect', '50ms は Perfect');
eq(judgeTiming(-51), 'Good', '-51ms は Good');
eq(judgeTiming(120), 'Good', '120ms は Good');
eq(judgeTiming(121), 'Miss', '121ms は Miss');

// 拍→ms、再生スケジュール、録音の長さ、スコア
near(beatToMs(1, 100), 600, 'BPM100 で 1 拍 = 600ms');
near(beatToMs(2, 120), 1000, 'BPM120 で 2 拍 = 1000ms');
const evs = [{ t: 100, drum: 'macho', zone: 'center' }, { t: 400, drum: 'hembra', zone: 'edge' }];
eq(playbackSchedule(evs, 2).map(e => e.t), [50, 200], '2x 再生で時刻は半分');
eq(playbackSchedule(evs, 0.5).map(e => e.t), [200, 800], '0.5x 再生で時刻は 2 倍');
eq(recordingDurationMs(evs), 400, '録音の長さは最後のヒット時刻');
eq(recordingDurationMs([]), 0, '空の録音は 0');
eq(scoreHits(['Perfect', 'Good', 'Miss']), 150, 'スコア計算');

// パターン定義
for (const [key, pat] of Object.entries(PATTERNS)) {
  if (!pat.events.length) { failures++; console.error('FAIL - empty pattern ' + key); }
  for (const e of pat.events) {
    if (!BONGO_BASE_FREQ[e.drum] || !['center', 'edge'].includes(e.zone)) {
      failures++; console.error(`FAIL - bad event in ${key}: ${JSON.stringify(e)}`);
    }
  }
  console.log(`ok - pattern ${key} (${pat.events.length} events)`);
}

if (failures) { console.error(failures + ' test(s) failed'); process.exit(1); }
console.log('All tests passed');
