"""Erase the handwritten labels of the earthquake diagram, keep the drawing.

The labels are blue ballpoint, except "Faille" (dark grey). The printed answer
lines under them are neutral grey dots: they are protected, so the blank
diagram keeps its dotted lines like the worksheet before it was filled in.
"""
import sys

import cv2
import numpy as np

src, out = sys.argv[1], sys.argv[2]
img = cv2.imread(src)
H, W = img.shape[:2]
k = W / 2000.0  # coordinates below are measured on a 2000 px wide preview


def px(*coords):
    return [int(round(c * k)) for c in coords]


# (x0, y0, x1, y1) on the 2000 px preview: where the blue handwriting is.
BLUE_BOXES = {
    "titre": (750, 150, 1900, 262),
    "bloc_a": (830, 290, 1190, 375),
    "bloc_b": (1420, 390, 1800, 465),
    "epicentre": (1140, 575, 1440, 698),
    "contraintes": (1540, 645, 1860, 835),
    "deplacement": (50, 670, 460, 845),
    "ondes": (50, 1025, 350, 1240),
    "foyer": (940, 1330, 1120, 1455),
}
# "Faille", written in grey along the fault plane, above its dotted line.
FAILLE_POLY = np.array([px(1040, 560), px(1215, 418), px(1222, 495), px(1060, 628)], np.int32)

blur = cv2.GaussianBlur(img, (5, 5), 0).astype(np.int16)
b, g, r = blur[..., 0], blur[..., 1], blur[..., 2]
lum = ((b + g + r) / 3).astype(np.float32)
blueness = b - np.maximum(r, g)
# Local paper brightness: a closing wipes out every thin dark stroke.
paper = cv2.morphologyEx(lum, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, px(41, 41)))
depth = paper - lum  # how much darker than the paper around

box = np.zeros((H, W), np.uint8)
for x0, y0, x1, y1 in BLUE_BOXES.values():
    X0, Y0, X1, Y1 = px(x0, y0, x1, y1)
    box[Y0:Y1, X0:X1] = 255
faille = np.zeros((H, W), np.uint8)
cv2.fillPoly(faille, [FAILLE_POLY], 255)

seed_blue = (blueness >= 8) & (depth > 12) & (box > 0)
seed_grey = (depth > 35) & (faille > 0)
seed = (seed_blue | seed_grey).astype(np.uint8) * 255
# The strokes plus their soft edge: anything a bit darker than paper near them.
near = cv2.dilate(seed, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, px(9, 9)))
mask = ((near > 0) & (depth > 4) & ((box > 0) | (faille > 0))).astype(np.uint8) * 255
mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

# Printed dots under the blue writing: dark and neutral. Kept as they are.
printed = (depth > 40) & (blueness < 2) & (box > 0)
mask[printed] = 0

# Fill with the paper around: average of the nearby pixels that are plain
# paper (not ink, not print), a normalized convolution.
valid = ((mask == 0) & (depth < 15)).astype(np.float32)
sigma = 12 * k
num = cv2.GaussianBlur(img.astype(np.float32) * valid[..., None], (0, 0), sigma)
den = cv2.GaussianBlur(valid, (0, 0), sigma)[..., None]
background = np.clip(num / np.maximum(den, 1e-3), 0, 255).astype(np.uint8)
# Paper grain, so the patch does not look flat.
noise = np.random.default_rng(0).normal(0, 3, img.shape)
background = np.clip(background.astype(np.float32) + noise, 0, 255).astype(np.uint8)
clean = img.copy()
clean[mask > 0] = background[mask > 0]

# Crop: the pencil mark on the far left and the margins go.
cx0, cy0, cx1, cy1 = px(62, 105, 1995, 1480)
clean = clean[cy0:cy1, cx0:cx1]

# Paper to white, without touching the greys of the drawing too much.
lab = cv2.cvtColor(clean, cv2.COLOR_BGR2LAB)
L = lab[:, :, 0].astype(np.float32)
white = np.percentile(L, 90)
lab[:, :, 0] = np.clip(L * (255.0 / white), 0, 255).astype(np.uint8)
clean = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)

target_w = 1400
clean = cv2.resize(clean, (target_w, int(clean.shape[0] * target_w / clean.shape[1])), interpolation=cv2.INTER_AREA)
cv2.imwrite(out, clean, [cv2.IMWRITE_JPEG_QUALITY, 82])
print(out, clean.shape)
