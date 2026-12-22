#!/usr/bin/env python3
"""체험 계정(홍간선·홍지선, 구글 심사·앱 시험용 가상 인물)의 근무표를 만든다.

실제 근무표(roster.csv, all.json)는 건드리지 않는다. 4일 근무 + 2일 휴무, 근무 묶음마다 오전/오후가 바뀐다.
만드는 파일: data/roster/history/drivers/<이름>.json (앱·위젯), data/roster/demo/all.json·index.json (체험 계정의 구차장·모든 사용자 화면)
UNTIL 이 지나면 근무표가 비므로 그 전에 UNTIL 과 HOLIDAYS 를 늘려 다시 실행한다: python3 tools/build_demo_roster.py
"""
import csv, datetime as D, hashlib, json, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'roster')
FROM, UNTIL = D.date(2026, 12, 1), D.date(2027, 6, 30)
# 토·일이 아닌 공휴일(대체공휴일 포함)
HOLIDAYS = {'2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13'}
# 이름: (평일 노선, 평일 대수, 휴일 노선, 휴일 대수, 그 노선의 실제 차량들, 근무 시작 어긋남)
# 차량: roster.csv 에 있는 날짜는 실제 배차 그대로(기사 이름은 쓰지 않음), 그 밖의 날짜는 실제와 같은 규칙(차가 매일 한 순번씩 돎)으로 채운다
PEOPLE = {'홍간선': ('282평일(6대)', 6, '282휴일(5대)', 5, ['1335', '1336', '1337', '1338', '1339', '1340'], 9), '홍지선': ('2201평일(6대)', 6, '2201휴일(5대)', 5, ['1320', '1321', '1322', '1323', '1324', '1325'], 2)}
TT = json.load(open(os.path.join(R, '..', 'timetable', 'all.json'), encoding='utf-8'))['tt']
REAL = {(r['근무일자'].strip(), r['노선명'].strip(), r['순번'].strip(), r['근무시간'].strip()): r['차량번호'].strip()
        for r in csv.DictReader(open(os.path.join(R, 'roster.csv'), encoding='utf-8-sig', newline=''))}
BASE = D.date(2026, 12, 22)   # 이날 282번 3순번 = 1335, 2201번 4순번 = 1320
BASE_SEQ = {'홍간선': 3, '홍지선': 4}
def dump(p, o):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8', newline='\n').write(json.dumps(o, ensure_ascii=False, sort_keys=True, separators=(',', ':')))
dates = [FROM + D.timedelta(i) for i in range((UNTIL - FROM).days + 1)]
reg = [d.isoformat() for d in dates]
alldays = {d: {} for d in reg}
for name, (wr, wn, hr, hn, cars, off) in PEOPLE.items():
    days = {}
    for i, d in enumerate(dates):
        k = i + off
        if k % 6 >= 4: continue
        hol = d.weekday() >= 5 or d.isoformat() in HOLIDAYS
        route, n = (hr, hn) if hol else (wr, wn)
        seq = k % n + 1
        assert TT[route][str(seq)], (route, seq)
        shift = '오후' if (k // 6) % 2 else '오전'
        bus = REAL.get((d.isoformat(), route, f'{seq}순번', shift)) or cars[(seq - BASE_SEQ[name] - (d - BASE).days) % len(cars)]
        days[d.isoformat()] = {'workType': '정상', 'busNo': bus, 'route': route, 'seq': f'{seq}순번', 'time': shift}
        alldays[d.isoformat()][name] = days[d.isoformat()]
    dump(os.path.join(R, 'history', 'drivers', name + '.json'), {'name': name, 'from': reg[0], 'through': reg[-1], 'reg': reg, 'days': days})
rev = hashlib.md5(json.dumps(alldays, sort_keys=True).encode()).hexdigest()[:8]
dump(os.path.join(R, 'demo', 'all.json'), {'rev': rev, 'drivers': list(PEOPLE), 'extra': [], 'days': alldays})
dump(os.path.join(R, 'demo', 'index.json'), {'from': reg[0], 'through': reg[-1], 'rev': rev, 'users': list(PEOPLE)})
print('ok', rev, reg[0], '~', reg[-1])
