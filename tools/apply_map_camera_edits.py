#!/usr/bin/env python3
"""map_draw.html 의 [복사 (클로드에게 붙여 넣기)] 글(JSON)을 반영한다. (도로선 + 카메라를 한 번에)
사용: python3 tools/apply_map_camera_edits.py '<붙여 넣은 JSON>'   또는   python3 tools/apply_map_camera_edits.py 파일.json
 - map: data/map/<노선>.json 의 draw 를 고치고(구간별 nodes / 정류장 점 stops·stopk), 선(segs)을 node 로 다시 계산해 저장한다.
        full 이면 draw 전체를 그대로 쓴다.
 - camera: tools/apply_camera_edits.py 와 같은 방식으로 data/camera/cameras.json 에 반영한다.
"""
import json, os, subprocess, sys, tempfile, time
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def apply_map(m):
    route = m['route']
    path = os.path.join(ROOT, 'data', 'map', route + '.json')
    old = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    if m.get('full'):
        draw = m['draw']
    else:
        draw = old.get('draw')
        if not draw: raise SystemExit('저장된 draw 가 없어 구간별 변경을 합칠 수 없어요(full 필요).')
        ch = m['changes']
        for i, v in ch.get('nodes', {}).items(): draw['nodes'][int(i)] = v
        for i, v in ch.get('stops', {}).items(): draw['stops'][int(i)] = v
        for i, v in ch.get('stopk', {}).items(): draw['stopk'][int(i)] = v
    n = m['n']
    if len(draw['stops']) != n or len(draw['nodes']) != n - 1:
        raise SystemExit('정류장 수(%d)와 그리기 정보가 안 맞아요.' % n)
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(draw, f, ensure_ascii=False); tmp = f.name
    try:
        segs = json.loads(subprocess.check_output(['node', os.path.join(ROOT, 'tools', 'resolve_map_draw.js'), tmp]))
    finally:
        os.unlink(tmp)
    for i, sg in enumerate(segs):   # 검사: 선이 정류장 점에서 시작·끝나야 함(굽기·곡선 점은 가까이만)
        if len(sg) < 2: raise SystemExit('구간 %d 선이 비었어요.' % (i + 1))
    out = {'v': 1, 'route': route, 'n': n, 'savedAt': int(time.time() * 1000), 'segs': segs, 'draw': draw}
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('도로선 %s: 구간 %d개, 점 %d개 저장' % (route, len(segs), sum(len(s) for s in segs)))

def main():
    arg = sys.argv[1]
    txt = open(arg, encoding='utf-8').read() if os.path.exists(arg) else arg
    e = json.loads(txt)
    if e.get('map'): apply_map(e['map'])
    if e.get('camera'):
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump(e['camera'], f, ensure_ascii=False); tmp = f.name
        try:
            subprocess.check_call([sys.executable, os.path.join(ROOT, 'tools', 'apply_camera_edits.py'), tmp])
        finally:
            os.unlink(tmp)

if __name__ == '__main__':
    main()
