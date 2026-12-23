#!/usr/bin/env python3
"""data/roster/roster.csv -> data/roster/all.json

한 행 = 기사 1명의 하루 근무. 고친 뒤 python3 tools/build_roster.py 를 실행한다.
보관 규칙: roster.csv / all.json 에는 어제·오늘·미래 근무만 둔다. 더 오래된 날짜의 회사 전체 표는 지우고, 앱 사용자(data/roster/app_users.txt)의 근무만 data/roster/history/drivers/<이름>.json 에 2026-10-01부터 계속 쌓는다.
규칙: 근무하는 사람만 적는다. 그 날짜에 이름이 없는 기사는 앱이 자동으로 휴무로 처리한다. (휴무 행은 무시된다)
기사 전체 명단은 data/roster/drivers.txt (한 줄에 한 명). 새 기사가 근무표에 나오면 이 실행에서 자동으로 추가된다.
칸: 근무일자(YYYY-MM-DD), 기사명, 근무형태(정상/대타 등), 노선명, 차량번호, 순번, 근무시간(오전/오후)
all.json 모양: {"rev":..., "drivers":[이름...], "days":{"2026-10-04":{"이승국":{"workType":"정상","busNo":"2514","route":"202휴일(12대)","seq":"1순번","time":"오전"}}}}
(days 안의 값은 앱의 jpil_user_<이름>_sched_<날짜> 값과 같은 모양, 휴무자는 days에 없음)
"""
import csv, hashlib, json, os, sys, re, datetime

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'roster')
CSV = os.path.join(ROOT, 'roster.csv')
rows = list(csv.DictReader(open(CSV, encoding='utf-8-sig', newline='')))
# 보관 규칙: 어제, 오늘, 미래에 등록된 근무는 전부 보관하고 그보다 오래된 날짜는 지운다 (한국 시간 기준)
kst = datetime.datetime.utcnow() + datetime.timedelta(hours=9)
keep_from = (kst - datetime.timedelta(days=1)).strftime('%Y-%m-%d')
old = [r for r in rows if r['근무일자'].strip() < keep_from]
# 앱 사용자(data/roster/app_users.txt)의 개인 근무는 2026-10-01부터 모두 history/drivers/<이름>.json 에 둔다 (지난 날짜 + 어제·오늘·미래).
# 회사 전체 표(roster.csv, all.json)는 어제·오늘·미래만 남기고 오래된 날짜는 지운다. 개인 파일은 실행할 때마다 CSV의 내 근무를 합쳐 새로 쓴다.
HIST = os.path.join(ROOT, 'history'); DRVDIR = os.path.join(HIST, 'drivers'); os.makedirs(DRVDIR, exist_ok=True)
HIST_FROM = '2026-10-01'
users = [l.strip() for l in open(os.path.join(ROOT, 'app_users.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]
through = max([r['근무일자'].strip() for r in rows] + [HIST_FROM])
csv_dates = {r['근무일자'].strip() for r in rows if r['근무일자'].strip() >= HIST_FROM}
for n in users:
    fp = os.path.join(DRVDIR, n + '.json')
    old_f = json.load(open(fp, encoding='utf-8')) if os.path.exists(fp) else {}
    d = old_f.get('days', {})
    # reg = 근무표를 올린(등록한) 날짜. 등록된 날짜에 내 이름이 없으면 휴무, 등록 안 한 날짜는 미등록(아무것도 안 보임)
    reg = set(old_f['reg']) if 'reg' in old_f else set(d)   # 새 가입자는 지금 근무표에 있는 날짜(어제)부터 쌓는다 (재필씨 2026-12-23)
    reg |= csv_dates
    for r in rows:
        if r['기사명'].strip() == n and r['근무형태'].strip() != '휴무' and r['근무일자'].strip() >= HIST_FROM:
            d[r['근무일자'].strip()] = {'workType': r['근무형태'], 'busNo': r['차량번호'], 'route': r['노선명'], 'seq': r['순번'], 'time': r['근무시간']}
    open(fp, 'w', encoding='utf-8').write(json.dumps({'name': n, 'from': HIST_FROM, 'through': through, 'reg': sorted(reg), 'days': d}, ensure_ascii=False, sort_keys=True, separators=(',', ':')))
h = hashlib.md5(b''.join(open(os.path.join(DRVDIR, n + '.json'), 'rb').read() for n in sorted(users))).hexdigest()[:8]
open(os.path.join(HIST, 'index.json'), 'w', encoding='utf-8').write(json.dumps({'from': HIST_FROM, 'through': through, 'rev': h, 'users': users}, ensure_ascii=False, separators=(',', ':')))
if old:
    rows = [r for r in rows if r['근무일자'].strip() >= keep_from]
    with open(CSV, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
    print(f'{keep_from} 이전 {len(old)}행 삭제 (앱 사용자 {len(users)}명의 근무는 history/drivers/ 에 보관)')
days, bad, seen = {}, [], set()
FIX = os.path.join(ROOT, 'fixed_cars.txt')
fixed = dict(l.split()[:2] for l in open(FIX, encoding='utf-8') if l.strip() and not l.startswith('#')) if os.path.exists(FIX) else {}
for i, r in enumerate(rows, 2):
    d, n = r['근무일자'].strip(), r['기사명'].strip()
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', d) or not n: bad.append(f'{i}행: 날짜/이름 이상'); continue
    if (d, n) in seen: bad.append(f'{i}행: {d} {n} 중복'); continue
    seen.add((d, n))
    if n in fixed and r['근무형태'].strip() != '휴무' and r['차량번호'].strip() != fixed[n]: bad.append(f'{i}행: {d} {n}는 항상 {fixed[n]}번 차인데 {r["차량번호"]}번으로 적힘 (이름을 잘못 읽었는지 확인)'); continue
    if r['근무형태'].strip() == '휴무': continue  # 휴무는 적지 않는다 (이름이 없으면 휴무)
    days.setdefault(d, {})[n] = {'workType': r['근무형태'], 'busNo': r['차량번호'],
        'route': r['노선명'], 'seq': r['순번'], 'time': r['근무시간']}
if bad: print('\n'.join(bad)); sys.exit(1)
# 검사: 노선 이름의 종류(평일/휴일/방학)와 대수가 그날 실제 운행과 맞아야 한다 (시간표가 이것으로 정해진다)
# 지선 노선(시간표 없음). js/script_line.js 의 ybJiseonRoutes 와 같게 유지한다
JISEON = {'2201평일(6대)', '2201휴일(5대)', '2202평일(4대)', '2202휴일(3대)', '2251평일(1대)', '2251휴일(1대)',
          'e음13평일(3대)', 'e음13휴일(3대)', 'e음15평일(1대)', 'e음15휴일(1대)', 'e음16평일(1대)', 'e음16휴일(1대)'}
TT = json.load(open(os.path.join(ROOT, '..', 'timetable', 'all.json'), encoding='utf-8'))['tt']
by = {}
for i, r in enumerate(rows, 2):
    if r['근무형태'].strip() == '휴무': continue
    by.setdefault((r['근무일자'].strip(), r['노선명'].strip()), set()).add(re.sub(r'\D', '', r['순번']))
kinds = {}
for (d, label), seqs in sorted(by.items()):
    m = re.fullmatch(r'(\d+[A-Z]?|e음\d+)(평일|휴일|방학)\((\d+)대\)', label)
    if not m: bad.append(f'{d} 노선 이름 형식 이상: {label}'); continue
    # 지선(22xx·e음)은 아직 시간표가 없어 정해 둔 지선 노선 목록으로 검사한다 (2026-12-21)
    if label not in TT and label not in JISEON: bad.append(f'{d} {label}: 시간표에 없는 노선(종류/대수 확인)')
    if seqs != {str(k) for k in range(1, int(m.group(3)) + 1)}:
        bad.append(f'{d} {label}: 순번이 1~{m.group(3)}과 다름 ({len(seqs)}개: {sorted(map(int, seqs))})')
    # 방학은 평일의 한 종류(예: 202방학(15대) + 203평일(10대) 같은 날, 2026-12-23)
    if m.group(1) != '204': kinds.setdefault(d, set()).add('평일' if m.group(2) == '방학' else m.group(2))
for d, k in sorted(kinds.items()):
    if len(k) > 1: bad.append(f'{d}: 한 날짜에 평일/휴일/방학이 섞여 있음 {sorted(k)}')
if bad: print('\n'.join(bad)); sys.exit(1)

DRV = os.path.join(ROOT, 'drivers.txt')
drivers = [l.strip() for l in open(DRV, encoding='utf-8') if l.strip()]
new = sorted({n for d in days.values() for n in d} - set(drivers))
# 새 이름이 앱 사용자 이름과 한 글자만 다르면(예: 정윤하/정윤호) 사진을 잘못 읽었을 수 있으므로 멈춘다. 앱 사용자가 아닌 이름끼리는 검사하지 않는다.
# 진짜 새 사람이면 drivers.txt 에 직접 한 줄 추가한 뒤 다시 실행한다.
sus = [f'{n} ← 기존 {o} 와 한 글자만 다름(앱 사용자)' for n in new for o in set(l.strip() for l in open(os.path.join(ROOT, 'app_users.txt'), encoding='utf-8') if l.strip()) if len(n) == len(o) and sum(a != b for a, b in zip(n, o)) == 1]
if sus:
    print('[확인 필요] 비슷한 이름이 이미 있습니다. 오타인지 확인하세요:\n' + '\n'.join(sus)); sys.exit(1)
if new:
    drivers = sorted(set(drivers) | set(new))
    open(DRV, 'w', encoding='utf-8').write('\n'.join(drivers) + '\n')
    print('새 기사 명단에 추가:', ', '.join(new))
body = json.dumps(days, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
rev = hashlib.md5(body.encode()).hexdigest()[:8]
# 가입만 허용하는 예외 명단(운행은 안 하는 관리자 등). 근무표 휴무 처리에는 쓰지 않는다 (signup_extra.txt, 한 줄에 한 명)
EXTRA = os.path.join(ROOT, 'signup_extra.txt')
extra = [l.strip() for l in open(EXTRA, encoding='utf-8-sig') if l.strip() and not l.startswith('#')] if os.path.exists(EXTRA) else []
open(os.path.join(ROOT, 'all.json'), 'w', encoding='utf-8').write('{"rev":"%s","drivers":%s,"extra":%s,"days":%s}' % (rev, json.dumps(drivers, ensure_ascii=False, separators=(',', ':')), json.dumps(extra, ensure_ascii=False, separators=(',', ':')), body))
print('ok', len(days), '일', len(rows), '행', 'rev', rev)

