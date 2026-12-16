#!/usr/bin/env python3
"""
circuits.py - Draws the circuits of the physique-chimie 4e exercises (séquence 1,
intensité du courant) as SVG files, in data/physiquechimie/circuits/.

    python3 data/_sources/physiquechimie/circuits.py

Re-run after any change here, then python3 tools/build_site.py. The files are
published as they are: no photo of the notebook goes on the site.

Symbols of the notebook (IMG_6418, IMG_6422): générateur = circle with G and its
+ / − signs, lampe = circle with a cross, moteur = circle with M, ampèremètre =
circle with A and its terminals A and COM, fusible = rectangle on the wire with
its rating, nœud = filled dot.

THE AMMETER RULE (checked by hand for every drawing below): the current leaves
the generator by its + terminal, goes round the circuit and comes back by −; it
must enter the ammeter by A and leave by COM. `a_side` names the side of the
ammeter where the A terminal is ("left", "right", "top", "bottom").

Each circuit is a function of this file; `DRAWINGS` lists them with their file
name. The schema to label (intensite_schema.svg) is drawn without its labels:
`SCHEMA_PINS` gives where the numbers go, copied into intensite_schema.json.

Standard library only.
"""

from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "physiquechimie" / "circuits"
INK = "#111"
RED = "#b3261e"
BLUE = "#1a4a8a"
R = 16          # radius of the round symbols
FONT = "font-family=\"Helvetica, Arial, sans-serif\""


def esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def rich(text: str) -> str:
    """'I_G = 0,3 A' -> I with a subscript G: one character after '_', or '_{pile}'."""
    out, i = [], 0
    while i < len(text):
        if text[i] == "_" and i + 1 < len(text):
            end = text.index("}", i) if text[i + 1] == "{" else i + 1
            sub = text[i + 2:end] if text[i + 1] == "{" else text[i + 1]
            out.append(f'<tspan baseline-shift="sub" font-size="75%">{esc(sub)}</tspan>')
            i = end + 1
        else:
            out.append(esc(text[i]))
            i += 1
    return "".join(out)


class Drawing:
    def __init__(self, width=360, height=240):
        self.width, self.height = width, height
        self.wires, self.parts = [], []

    # -- wires and texts ----------------------------------------------------
    def wire(self, *points):
        pts = " ".join(f"{x},{y}" for x, y in points)
        self.wires.append(f'<polyline points="{pts}" fill="none" stroke="{INK}" stroke-width="2.5" stroke-linejoin="round"/>')

    def node(self, x, y):
        self.parts.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{INK}"/>')

    def text(self, x, y, s, size=15, anchor="middle", color=INK, weight="normal"):
        self.parts.append(f'<text x="{x}" y="{y}" {FONT} font-size="{size}" font-weight="{weight}" '
                          f'text-anchor="{anchor}" dominant-baseline="middle" fill="{color}">{rich(s)}</text>')

    def arrow(self, x, y, direction, label="", dx=0, dy=0, anchor="middle", color=RED):
        """A current arrow on the wire at (x, y) pointing right/left/up/down, and its label."""
        s = 7
        tips = {
            "right": f"{x + s},{y} {x - s},{y - s} {x - s},{y + s}",
            "left": f"{x - s},{y} {x + s},{y - s} {x + s},{y + s}",
            "down": f"{x},{y + s} {x - s},{y - s} {x + s},{y - s}",
            "up": f"{x},{y - s} {x - s},{y + s} {x + s},{y + s}",
        }
        self.parts.append(f'<polygon points="{tips[direction]}" fill="{color}"/>')
        if label:
            self.text(x + dx, y + dy, label, size=15, anchor=anchor, color=color, weight="bold")

    # -- components ---------------------------------------------------------
    def _round(self, x, y, inner):
        self.parts.append(f'<circle cx="{x}" cy="{y}" r="{R}" fill="#fff" stroke="{INK}" stroke-width="2.5"/>{inner}')

    def _letter(self, x, y, letter):
        return (f'<text x="{x}" y="{y + 1}" {FONT} font-size="17" font-weight="bold" text-anchor="middle" '
                f'dominant-baseline="middle" fill="{INK}">{letter}</text>')

    def lamp(self, x, y, label="", label_side="right"):
        d = R * 0.7
        self._round(x, y, f'<path d="M{x - d},{y - d} L{x + d},{y + d} M{x - d},{y + d} L{x + d},{y - d}" '
                          f'stroke="{INK}" stroke-width="2.5"/>')
        if label:
            if label_side == "right":
                self.text(x + R + 8, y, label, anchor="start")
            else:
                self.text(x - R - 8, y, label, anchor="end")

    def motor(self, x, y):
        self._round(x, y, self._letter(x, y, "M"))

    def generator(self, x, y, orient, plus_side):
        """orient 'h' (on a horizontal wire) or 'v'; plus_side: where the + terminal is."""
        self._round(x, y, self._letter(x, y, "G"))
        off = R + 9
        pos = {"left": (x - off, y - 14), "right": (x + off, y - 14), "top": (x + 16, y - off), "bottom": (x + 16, y + off)}
        neg = {"left": "right", "right": "left", "top": "bottom", "bottom": "top"}[plus_side]
        for side, sign in ((plus_side, "+"), (neg, "−")):
            px, py = pos[side]
            self.text(px, py, sign, size=19, weight="bold")

    def ammeter(self, x, y, orient, a_side, terminals=True, label_side="right"):
        """terminals=False: only the two terminal dots (the schema asks for their names)."""
        self._round(x, y, self._letter(x, y, "A"))
        ends = {"left": (x - R, y), "right": (x + R, y), "top": (x, y - R), "bottom": (x, y + R)}
        sides = ("left", "right") if orient == "h" else ("top", "bottom")
        for side in sides:
            ex, ey = ends[side]
            self.parts.append(f'<circle cx="{ex}" cy="{ey}" r="3.5" fill="{INK}"/>')
        if not terminals:
            return
        com_side = sides[1] if a_side == sides[0] else sides[0]
        for side, name in ((a_side, "A"), (com_side, "COM")):
            if orient == "h":
                tx = x - R - 4 if side == "left" else x + R + 4
                self.text(tx, y - 15, name, size=13, anchor="end" if side == "left" else "start", color=BLUE, weight="bold")
            else:
                ty = y - R - 7 if side == "top" else y + R + 7
                if label_side == "right":
                    self.text(x + 12, ty, name, size=13, anchor="start", color=BLUE, weight="bold")
                else:
                    self.text(x - 12, ty, name, size=13, anchor="end", color=BLUE, weight="bold")

    def fuse(self, x, y, orient, rating=""):
        w, h = (34, 14) if orient == "h" else (14, 34)
        self.parts.append(f'<rect x="{x - w / 2}" y="{y - h / 2}" width="{w}" height="{h}" fill="#fff" stroke="{INK}" stroke-width="2.5"/>')
        if orient == "h":
            self.parts.append(f'<line x1="{x - w / 2}" y1="{y}" x2="{x + w / 2}" y2="{y}" stroke="{INK}" stroke-width="2"/>')
            if rating:
                self.text(x, y - 20, rating, size=15, weight="bold")
        else:
            self.parts.append(f'<line x1="{x}" y1="{y - h / 2}" x2="{x}" y2="{y + h / 2}" stroke="{INK}" stroke-width="2"/>')
            if rating:
                self.text(x - 14, y, rating, size=15, anchor="end", weight="bold")

    def switch(self, x, y, orient, closed=True):
        g = 15
        if orient == "h":
            self.parts.append(f'<rect x="{x - g}" y="{y - 4}" width="{2 * g}" height="8" fill="#fff"/>')
            end = (x + g, y) if closed else (x + g - 4, y - 14)
            a, b = (x - g, y), (x + g, y)
        else:
            self.parts.append(f'<rect x="{x - 4}" y="{y - g}" width="8" height="{2 * g}" fill="#fff"/>')
            end = (x, y + g) if closed else (x + 14, y + g - 4)
            a, b = (x, y - g), (x, y + g)
        self.parts.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{end[0]}" y2="{end[1]}" stroke="{INK}" stroke-width="2.5"/>')
        # Hollow terminals: a filled dot would look like a node.
        for px, py in (a, b):
            self.parts.append(f'<circle cx="{px}" cy="{py}" r="4" fill="#fff" stroke="{INK}" stroke-width="2"/>')

    def box(self, x, y, w, h, label):
        self.parts.append(f'<rect x="{x - w / 2}" y="{y - h / 2}" width="{w}" height="{h}" rx="4" fill="#fff" stroke="{INK}" stroke-width="2.5"/>')
        lines = label.split("\n")
        for i, line in enumerate(lines):
            self.text(x, y + (i - (len(lines) - 1) / 2) * 16, line, size=14)

    def svg(self, title):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.width} {self.height}" '
                f'width="{self.width}" height="{self.height}" role="img">\n<title>{esc(title)}</title>\n'
                f'<rect width="100%" height="100%" fill="#fff"/>\n'
                + "\n".join(self.wires + self.parts) + "\n</svg>\n")


# ---------------------------------------------------------------------------
# Series loop: corners (100,40) (320,40) (320,200) (100,200), G at the top,
# + on the left. The current goes LEFT along the top, DOWN the left side,
# RIGHT along the bottom, UP the right side.
# ---------------------------------------------------------------------------

L, T, Rt, B = 100, 40, 320, 200


def series_frame(d):
    d.wire((L, T), (Rt, T), (Rt, B), (L, B), (L, T))
    d.generator(210, T, "h", "left")


def series_ammeter_next_to_lamp_ok():
    d = Drawing()
    series_frame(d)
    d.ammeter(L, 85, "v", a_side="top")      # left side, current going down: enters at the top
    d.lamp(L, 150, "L")
    d.switch(210, B, "h")
    return d


def series_ammeter_next_to_lamp_inverted():
    d = Drawing()
    series_frame(d)
    d.ammeter(L, 85, "v", a_side="bottom")   # wrong: the current enters by COM
    d.lamp(L, 150, "L")
    d.switch(210, B, "h")
    return d


def series_ammeter_far_ok():
    d = Drawing()
    series_frame(d)
    d.lamp(L, 120, "L")
    d.switch(210, B, "h")
    d.ammeter(Rt, 120, "v", a_side="bottom", label_side="left")  # right side, current going up: enters at the bottom
    return d


def series_ammeter_parallel():
    d = Drawing()
    series_frame(d)
    d.lamp(L, 120, "")
    d.text(L + R + 8, 120, "L", anchor="start")
    d.wire((L, 75), (40, 75), (40, 165), (L, 165))
    d.node(L, 75)
    d.node(L, 165)
    d.ammeter(40, 120, "v", a_side="top")     # in parallel with the lamp: wrong
    d.switch(210, B, "h")
    return d


def series_two_lamps():
    d = Drawing()
    series_frame(d)
    d.lamp(L, 120, "L_1")
    d.lamp(Rt, 120, "L_2", label_side="left")
    d.switch(210, B, "h")
    return d


def series_lamp_motor_switch():
    d = Drawing()
    series_frame(d)
    d.lamp(L, 120, "L")
    d.motor(210, B)
    d.switch(Rt, 120, "v")
    return d


def series_values_same_unit():
    d = Drawing()
    series_frame(d)
    d.lamp(L, 120, "L")
    d.motor(210, B)
    d.arrow(150, T, "left", "I_1 = 0,3 A", dy=20)
    d.arrow(Rt, 120, "up", "I_2 = ?", dx=-12, anchor="end")
    return d


def series_values_convert():
    d = Drawing()
    series_frame(d)
    d.lamp(L, 120, "L_1")
    d.lamp(Rt, 120, "L_2", label_side="left")
    d.arrow(150, T, "left", "I_1 = 120 mA", dy=20)
    d.arrow(210, B, "right", "I_2 = ? (en A)", dy=20)
    return d


# ---------------------------------------------------------------------------
# Derivation: G on the left side (+ at the top), the lamp branch at x=200,
# the motor branch at x=320, nodes at (200,30) and (200,230). The current goes
# UP through G, RIGHT along the top, DOWN each branch, LEFT along the bottom.
# ---------------------------------------------------------------------------

DL, DT, DB, XL, XM = 50, 30, 230, 200, 320


def derivation_frame(d, lamp_y=150, motor_y=150, lamp=True, motor=True):
    d.wire((DL, DT), (XM, DT), (XM, DB), (DL, DB), (DL, DT))
    d.wire((XL, DT), (XL, DB))
    d.node(XL, DT)
    d.node(XL, DB)
    d.generator(DL, 130, "v", "top")
    if lamp:
        d.lamp(XL, lamp_y, "L")
    if motor:
        d.motor(XM, motor_y)


def derivation_plain():
    d = Drawing(360, 260)
    derivation_frame(d, 130, 130)
    return d


def derivation_ammeter_main():
    d = Drawing(360, 260)
    derivation_frame(d)
    d.ammeter(125, DT, "h", a_side="left")    # top wire, current going right: enters on the left
    return d


def derivation_ammeter_lamp():
    d = Drawing(360, 260)
    derivation_frame(d)
    d.ammeter(XL, 80, "v", a_side="top")      # lamp branch, current going down
    return d


def derivation_ammeter_motor():
    d = Drawing(360, 260)
    derivation_frame(d)
    d.ammeter(XM, 80, "v", a_side="top", label_side="left")      # motor branch, current going down
    return d


def derivation_ammeter_motor_inverted():
    d = Drawing(360, 260)
    derivation_frame(d)
    d.ammeter(XM, 80, "v", a_side="bottom", label_side="left")   # wrong: enters by COM
    return d


def derivation_three_lamps():
    d = Drawing(360, 260)
    xs = (150, 235, 320)
    d.wire((DL, DT), (xs[2], DT), (xs[2], DB), (DL, DB), (DL, DT))
    for x in xs[:2]:
        d.wire((x, DT), (x, DB))
        d.node(x, DT)
        d.node(x, DB)
    d.generator(DL, 130, "v", "top")
    for i, x in enumerate(xs, start=1):
        d.lamp(x, 130, f"L_{i}", label_side="left" if x == xs[2] else "right")
    return d


def derivation_values():
    d = Drawing(360, 260)
    derivation_frame(d)
    d.arrow(125, DT, "right", "I_G = 380 mA", dy=-18)
    d.arrow(XL, 85, "down", "I_L = 0,15 A", dx=-12, anchor="end")
    d.arrow(XM, 85, "down", "I_M = ?", dx=-12, anchor="end")
    return d


def derivation_two_lamps_book():
    """QCM p. 133, question 10: a pile, L1 and L2 in derivation, 0,5 A in L1."""
    d = Drawing(360, 260)
    d.wire((DL, DT), (XM, DT), (XM, DB), (DL, DB), (DL, DT))
    d.wire((XL, DT), (XL, DB))
    d.node(XL, DT)
    d.node(XL, DB)
    d.generator(DL, 130, "v", "top")
    d.lamp(XL, 150, "L_1")
    d.lamp(XM, 150, "L_2", label_side="left")
    d.arrow(XL, 85, "down", "0,5 A", dx=-12, anchor="end")
    d.arrow(125, DT, "right", "I_{pile} = ?", dy=-18)
    return d


# ---------------------------------------------------------------------------
# Fuses (activité p. 129): G, a fuse, the motherboard that stands 1 A at most.
# ---------------------------------------------------------------------------

def fuse_circuit(rating):
    def draw():
        d = Drawing()
        series_frame(d)
        d.fuse(L, 120, "v", rating)
        d.box(Rt, 120, 76, 44, "carte\nmère")
        d.text(Rt - 12, 162, "1 A max", size=14, anchor="end", color=BLUE, weight="bold")
        return d
    return draw


# ---------------------------------------------------------------------------
# Single symbols, to recognise.
# ---------------------------------------------------------------------------

def symbol(kind):
    def draw():
        d = Drawing(240, 100)
        d.wire((20, 55), (220, 55))
        if kind == "lamp":
            d.lamp(120, 55)
        elif kind == "motor":
            d.motor(120, 55)
        elif kind == "generator":
            d.generator(120, 55, "h", "left")
        elif kind == "ammeter":
            d.ammeter(120, 55, "h", a_side="left")
        elif kind == "fuse":
            d.fuse(120, 55, "h", "2 A")
        return d
    return draw


# ---------------------------------------------------------------------------
# The schema to label: G, a fuse and the ammeter in the main branch, the lamp
# and the motor in derivation. No names: the numbers of SCHEMA_PINS go there.
# ---------------------------------------------------------------------------

SCHEMA_W, SCHEMA_H = 400, 300
SCHEMA_PINS = {}   # number -> (x, y) in pixels, turned into fractions by main()


def schema():
    d = Drawing(SCHEMA_W, SCHEMA_H)
    left, top, bottom, xl, xm = 90, 50, 250, 240, 350
    d.wire((left, top), (xm, top), (xm, bottom), (left, bottom), (left, top))
    d.wire((xl, top), (xl, bottom))
    d.node(xl, top)
    d.node(xl, bottom)
    d.generator(left, 150, "v", "top")
    d.fuse(165, top, "h")
    d.ammeter(165, bottom, "h", a_side="right", terminals=False)   # bottom wire, current going left
    d.lamp(xl, 150)
    d.motor(xm, 150)
    # Where the numbers go (the app draws them): next to what they name.
    SCHEMA_PINS.update({
        "1": (left - 42, 150),        # générateur
        "2": (165, top - 30),         # fusible
        "3": (165, bottom + 32),      # ampèremètre
        "4": (165 + R + 4, bottom - 24),  # borne A (right terminal: current comes from the right)
        "5": (165 - R - 4, bottom - 24),  # borne COM
        "6": (xl - 40, 150),          # lampe
        "7": (xm + 0, 150 - 44),      # moteur
        "8": (xl + 22, top - 22),     # nœud
        "9": (left - 30, 80),         # branche principale (left wire)
        "10": (xm + 28, 210),         # branche dérivée (motor branch)
    })
    return d


DRAWINGS = {
    "serie_amperemetre_lampe_ok.svg": (series_ammeter_next_to_lamp_ok, "Circuit en série : générateur, ampèremètre, lampe, interrupteur ; ampèremètre en série, borne A en haut côté +"),
    "serie_amperemetre_lampe_inverse.svg": (series_ammeter_next_to_lamp_inverted, "Circuit en série : ampèremètre à côté de la lampe, borne COM du côté du +"),
    "serie_amperemetre_loin_ok.svg": (series_ammeter_far_ok, "Circuit en série : l'ampèremètre est de l'autre côté de la boucle, loin de la lampe, borne A côté +"),
    "serie_amperemetre_derivation.svg": (series_ammeter_parallel, "Circuit : l'ampèremètre est branché en dérivation aux bornes de la lampe"),
    "serie_deux_lampes.svg": (series_two_lamps, "Circuit : générateur, lampe L1, interrupteur, lampe L2, une seule boucle"),
    "serie_lampe_moteur.svg": (series_lamp_motor_switch, "Circuit : générateur, lampe, moteur, interrupteur, une seule boucle"),
    "serie_valeurs.svg": (series_values_same_unit, "Circuit en série avec une lampe et un moteur : I1 = 0,3 A, I2 = ?"),
    "serie_valeurs_conversion.svg": (series_values_convert, "Circuit en série avec deux lampes : I1 = 120 mA, I2 = ? en ampères"),
    "derivation.svg": (derivation_plain, "Circuit : générateur dans la branche principale, lampe et moteur chacun dans une branche dérivée"),
    "derivation_amperemetre_principale.svg": (derivation_ammeter_main, "Circuit en dérivation : l'ampèremètre est dans la branche principale, à côté du générateur"),
    "derivation_amperemetre_lampe.svg": (derivation_ammeter_lamp, "Circuit en dérivation : l'ampèremètre est dans la branche de la lampe"),
    "derivation_amperemetre_moteur.svg": (derivation_ammeter_motor, "Circuit en dérivation : l'ampèremètre est dans la branche du moteur, borne A en haut"),
    "derivation_amperemetre_moteur_inverse.svg": (derivation_ammeter_motor_inverted, "Circuit en dérivation : l'ampèremètre est dans la branche du moteur, borne COM en haut"),
    "derivation_trois_lampes.svg": (derivation_three_lamps, "Circuit : générateur et trois lampes, chacune dans sa branche"),
    "derivation_valeurs.svg": (derivation_values, "Circuit en dérivation : IG = 380 mA, IL = 0,15 A, IM = ?"),
    "derivation_qcm10.svg": (derivation_two_lamps_book, "Pile, lampes L1 et L2 en dérivation, 0,5 A dans L1"),
    "fusible_2_5A.svg": (fuse_circuit("2,5 A"), "Circuit en série : générateur, fusible de 2,5 A, carte mère qui supporte 1 A au maximum"),
    "fusible_1A.svg": (fuse_circuit("1 A"), "Circuit en série : générateur, fusible de 1 A, carte mère qui supporte 1 A au maximum"),
    "symbole_lampe.svg": (symbol("lamp"), "Un symbole normalisé sur un fil"),
    "symbole_moteur.svg": (symbol("motor"), "Un symbole normalisé sur un fil"),
    "symbole_generateur.svg": (symbol("generator"), "Un symbole normalisé sur un fil"),
    "symbole_amperemetre.svg": (symbol("ammeter"), "Un symbole normalisé sur un fil"),
    "symbole_fusible.svg": (symbol("fuse"), "Un symbole normalisé sur un fil"),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (draw, title) in DRAWINGS.items():
        (OUT / name).write_text(draw().svg(title), encoding="utf-8")
    schema_file = OUT.parent / "intensite_schema.svg"
    schema_file.write_text(schema().svg("Circuit en dérivation à légender"), encoding="utf-8")
    print(f"{len(DRAWINGS)} circuits dans {OUT}, et {schema_file.name}.")
    print("Numéros du schéma (x, y en fraction, à recopier dans intensite_schema.json) :")
    for number, (x, y) in SCHEMA_PINS.items():
        print(f"  {number}: x={x / SCHEMA_W:.3f}, y={y / SCHEMA_H:.3f}")


if __name__ == "__main__":
    main()
