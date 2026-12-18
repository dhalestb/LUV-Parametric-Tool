"""B2.1 critique-table test with the low team rail fixed (run before comparing the 1.8 ft rail shift, P2).
The table and its four chairs move together toward the street in the test grid only; the rail and bay wall stay as saved.
Clearance behind each chair back is measured on the 0.2 ft grid exactly as checks.py measures chairs. Writes b2-1/Table-test.json."""
import json
import numpy as np
import checks as C, pilot
from model import GROUND, OUT

def chair_clear(free, seats, dx):
    out = []
    for s in seats:
        fw = np.array([np.cos(s['facing']), np.sin(s['facing'])]); p = np.array([s['x'] + dx, s['z']]); dist = None
        for r in np.arange(1.25, 9, C.CELL / 2):
            c = C.ij(*(p - fw * r))
            if not (0 <= c[0] < C.NX and 0 <= c[1] < C.NZ) or not free[c]: dist = r; break
        out.append(dict(x=round(s['x'] + dx, 2), z=round(s['z'], 2), side='bay' if s['x'] > 1278.4 else 'street', clearBehindSeatBackFt=round(float(dist - .85), 2) if dist else 'open (no obstacle within 8 ft)'))
    return out

if __name__ == '__main__':
    seats = [s for s in pilot.saved_seats() if 'Critique table' in s['name'] and not s['bench'] and s['level'] == GROUND]
    pat = r'^N072 / Critique table / '          # table, legs and chairs; the 'Critique table detail / low team rail' is not matched
    n4 = json.loads((OUT / 'Checks.json').read_text())['doors']['N4']; n4p = tuple(np.array(n4['center']) - np.array(n4['outward']) * 2.5)
    pts = dict(critique=(1283.6, -1999.3), N4=n4p)          # the same points checks.py uses
    rows = []
    for d in (0.0, -0.6, -1.2, -1.8):
        floor, ob, free, clear = C.grids((d, 0.0), pat) if d else C.grids()
        rows.append(dict(tableShiftTowardStreetFt=-d, chairs=chair_clear(free, seats, d), critiqueToN4WidestFt=round(C.widest(clear, C.snap(clear, *pts['critique']), C.snap(clear, *pts['N4'])), 2)))
        print(rows[-1]['tableShiftTowardStreetFt'], [(c['side'], c['clearBehindSeatBackFt']) for c in rows[-1]['chairs']], rows[-1]['critiqueToN4WidestFt'])
    (OUT / 'Table-test.json').write_text(json.dumps(dict(rule=__doc__, seats=len(seats), rows=rows, status='test only; no proposal adopted'), indent=1))
