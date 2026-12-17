"""Independent analytical reference: regular polygon vertices in closed form.

The runtime walks the polygon step by step (cos/sin of the current heading in
src/world.c). Here vertex k comes from a geometric series instead:
  z_k = s * i * (1 - w**k) / (1 - w),  w = exp(-i * 2*pi/n),
starting at 0 facing +y and turning right by 360/n each time.
"""

import cmath
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bridge"))
from runner import ROOT, run_program

TOLERANCE = 1e-6


def vertex(n: int, side: float, k: int) -> complex:
    w = cmath.exp(-2j * math.pi / n)
    return side * 1j * (1 - w**k) / (1 - w)


def test_runtime_polygons_match_closed_form_vertices():
    source = (ROOT / "examples" / "polygon.c").read_text()
    for n in [3, 4, 5, 7, 12, 24]:
        moves = [e for e in run_program(source, {"sides": n})["events"] if e["op"] == "forward"]
        assert len(moves) == n
        for k, move in enumerate(moves, start=1):
            expected = vertex(n, 720.0 / n, k)
            got = complex(move["after"]["x"], move["after"]["y"])
            assert abs(got - expected) <= TOLERANCE, (n, k, got, expected)
        assert abs(vertex(n, 720.0 / n, n)) <= TOLERANCE  # the reference itself closes


def test_square_corners_are_exact_reference_points():
    events = run_program((ROOT / "examples" / "square.c").read_text(), {"size": 100})["events"]
    corners = [(e["after"]["x"], e["after"]["y"]) for e in events if e["op"] == "forward"]
    for got, want in zip(corners, [(0, 100), (100, 100), (100, 0), (0, 0)], strict=True):
        assert math.dist(got, want) <= TOLERANCE
