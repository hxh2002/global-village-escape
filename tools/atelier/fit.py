"""Fixed-view fit test. Run from project root. See docs/CHARACTERS.md."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import urlparse

import cv2 as cv
import numpy as np
from playwright.sync_api import sync_playwright

CAST = ('lin', 'mara', 'chen', 'elias', 'guard')
ANGLES = {'front': (0, 0, 0), 'quarter': (45, 0, 0), 'side': (90, 0, 0), 'back': (180, 0, 0)}
RESERVE = {'low': (-32, -14, 1), 'rear': (138, 19, 2), 'high': (-119, 48, 3)}
CAMERA = Path(__file__).with_name('fit-camera.ts')
W, H = 768, 1024


def read(path):
    return cv.imdecode(np.fromfile(path, np.uint8), cv.IMREAD_UNCHANGED)


def save(path, img):
    cv.imencode(path.suffix, img)[1].tofile(path)


def capture(who, dest, reserve, six, candidate):
    js = subprocess.check_output(['node', '-e',
        "process.stdout.write(require('esbuild').buildSync({entryPoints:[process.argv[1]],"
        "bundle:true,write:false,format:'iife'}).outputFiles[0].contents)", str(CAMERA)])
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),
            args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)

        def serve(route):
            p = urlparse(route.request.url).path
            if p == '/':
                route.fulfill(content_type='text/html', body='<link rel="icon" href="data:,">')
            elif Path(p).parent.as_posix() == '/assets/people' and p.endswith('.webp'):
                route.fulfill(content_type='image/webp', path='public' + p)
            else:
                route.abort()

        page.route('**/*', serve)
        page.goto('http://127.0.0.1/')
        page.add_script_tag(content=js.decode())
        index = CAST.index(who)
        page.evaluate('a=>fit(...a)', [index, six and candidate])
        for view, args in (ANGLES | RESERVE if reserve else ANGLES).items():
            data = page.evaluate('a=>capture(...a)', args)
            (dest / f'{view}.png').write_bytes(base64.b64decode(data))
        if six:
            for step, angle in enumerate([65, 96, -35, 36]):
                page.evaluate('a=>motion(...a)', [index, step])
                data = page.evaluate('a=>capture(a, 0, 0)', angle)
                (dest / f'move-{step}.png').write_bytes(base64.b64decode(data))
            ref = page.evaluate('i=>reference(i)', index)
        browser.close()
        if errors:
            raise RuntimeError(errors)
        if six:
            return ref


def pixel_plate(img, ref, direction):
    # Draw occupied cells of the original pixel engine, independently of the
    # story mesher. Keep the old body plate, replacing only the head band.
    line = round(864 - ref['chin'] * 320)
    img[:line] = 0
    for x, y, z, col in sorted(ref['cells'], key=lambda c: direction*c[2]):
        u = 384 + direction*x*320*ref['width']
        v = 864 - (ref['center']+y*ref['unit'])*320
        w, h = ref['width']*160, ref['unit']*160
        img[round(v-h):round(v+h), round(u-w):round(u+w)] = (col & 255, col >> 8 & 255, col >> 16 & 255, 255)
    return img


# extents and edge comparison adapted from dollkit views.py / compare.py,
# commit 43263be. MIT, see dollkit-LICENSE.txt. Include inner edges and
# measure distances in both directions, so missing pieces count as well.
def extents(mask, x0, x1, rows):
    out = []
    for row in rows:
        k = np.where(mask[row, x0:x1])[0]
        out.append((np.nan, np.nan) if not len(k) else (x0 + k[0], x0 + k[-1] + 1))
    return np.array(out, float)


def boundary(m):
    edge = cv.morphologyEx(m.astype(np.uint8), cv.MORPH_GRADIENT, np.ones((3, 3), np.uint8))
    return edge > 0, cv.distanceTransform((edge == 0).astype(np.uint8), cv.DIST_L2, 5)


def iou(a, b):
    return round(float((a & b).sum() / max(1, (a | b).sum())), 5)


def compare(a, b):
    ea, da = boundary(a)
    eb, db = boundary(b)
    dev = np.concatenate((da[eb], db[ea]))
    heat = np.zeros((H, W, 3), np.uint8)
    heat[a & b] = (67, 60, 48)
    for diff, mask, color in [(a & ~b, b, [1, .85, .23]), (b & ~a, a, [.2, .38, 1])]:
        d = cv.distanceTransform((~mask).astype(np.uint8), cv.DIST_L2, 5)
        heat[diff] = np.minimum(255, 90 + d[diff, None] * 9) * color
    return dict(iou=iou(a, b), mean_px=round(float(dev.mean()), 3),
                p95_px=round(float(np.percentile(dev, 95)), 3)), heat


def label(im, text):
    im = im.copy()
    cv.rectangle(im, (0, 0), (im.shape[1], 23), (35, 25, 19), -1)
    cv.putText(im, text, (6, 16), cv.FONT_HERSHEY_SIMPLEX, .45, (220, 237, 255), 1, cv.LINE_AA)
    return im


def show(im):
    return np.where(im[..., 3:] > 127, im[..., :3], np.array([54, 42, 32], np.uint8))


def sheet(images, scale):
    return np.hstack([label(cv.resize(im, None, fx=scale, fy=scale, interpolation=cv.INTER_AREA), title)
                      for title, im in images])


def mask(img):
    m = img[:, :, 3] > 127
    if not m.any() or m[[0, -1]].any() or m[:, [0, -1]].any():
        raise ValueError('Empty or clipped silhouette')
    return m


def zoom(ref, old, new, heat, diff, name):
    # Highest density of disagreement per region, same square on all plates.
    rows = []
    for lo, hi in [(86, 360), (360, 585), (585, 850)]:
        d = cv.boxFilter(diff.astype(np.float32), -1, (106, 106))
        y, x = np.unravel_index(d[lo:hi].argmax(), d[lo:hi].shape)
        y += lo
        x = max(64, min(W - 64, int(x)))
        rows.append(sheet([(name+' '+tag, a[y-64:y+64, x-64:x+64])
                           for tag, a in zip(['art', 'previous', 'current', 'error'], [ref, old, new, heat])], 1.45))
    return np.vstack(rows)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('actor', choices=CAST)
    p.add_argument('out', type=Path)
    p.add_argument('--baseline', type=Path)
    p.add_argument('--previous', type=Path)
    p.add_argument('--final', action='store_true')
    p.add_argument('--six', action='store_true')
    p.add_argument('--note', required=True)
    a = p.parse_args()
    dest, baseline = a.out, a.baseline or a.out
    if (a.final or a.previous) and not a.baseline:
        p.error('comparison needs --baseline')
    plates = {v: Path(f'public/assets/people/{a.actor}-{v}.webp') for v in ['front', 'back']}
    fingerprint = hashlib.sha256(CAMERA.read_bytes() + Path(__file__).read_bytes()
        + (b''.join(Path(x).read_bytes() for x in ['src/art/Proportions.ts', 'src/engine/model/heads.ts',
            'src/engine/model/joint.ts', 'src/engine/model/volume.ts']) if a.six else b'')
        + b''.join(src.read_bytes() for src in plates.values())).hexdigest()
    if a.baseline:
        prev = json.loads((baseline/'report.json').read_text())
        if prev['setup'] != fingerprint:
            raise ValueError('Do not change framing, measurement or source plates between trials')
    dest.mkdir(exist_ok=False, parents=True)
    ref = capture(a.actor, dest, not a.baseline or a.final, a.six, bool(a.baseline))
    report = dict(actor=a.actor, setup=fingerprint, note=a.note, views={})
    sheets, details, refs, validation = [], [], {}, []
    for v in (ANGLES | RESERVE if a.final else ANGLES):
        new = read(dest/f'{v}.png')
        old = read((baseline if v in RESERVE else a.previous or baseline)/f'{v}.png')
        m, before = mask(new), mask(old)
        save(dest/f'{v}-mask.png', m.astype(np.uint8)*255)
        delta, change = compare(before, m)
        prior, current = show(old), show(new)
        info = dict(vs_previous=delta, pixels=int(m.sum()))
        report['views'][v] = info
        if v in RESERVE:
            validation.append(sheet([(v+' base', prior), ('candidate', current),
                                     ('change %.3f' % delta['iou'], change)], .31))
            continue
        if v in plates:
            if not a.baseline:
                # Fixed at baseline. Never refit an individual iteration.
                img = read(plates[v])
                _, top, _, height = cv.boundingRect((img[:, :, 3] > 127).astype(np.uint8))
                _, y, _, h = cv.boundingRect(m.astype(np.uint8))
                s = h / height
                mat = np.float32([[s, 0, W/2-img.shape[1]*s/2], [0, s, y-top*s]])
                img = cv.warpAffine(img, mat, (W, H))
                if a.six:
                    img = pixel_plate(img, ref, 1 if v == 'front' else -1)
                save(dest/f'{v}-art.png', img)
            art = read(baseline/f'{v}-art.png')
            r = refs[v] = mask(art)
            score, heat = compare(r, m)
            info['vs_art'] = score
            if a.six:
                line = round(864 - ref['chin'] * 320)
                info['head_iou'] = iou(r[:line], m[:line])
            save(dest/f'{v}-heat.png', heat)
            # Flag candidate small voids and sudden changes inside the outline.
            holes = cv.morphologyEx(m.astype(np.uint8), cv.MORPH_CLOSE, np.ones((7, 7), np.uint8)) > 0
            suspicion = holes & ~m & r
            heat[suspicion] = (80, 245, 245)
            info['possible_void_px'] = int(suspicion.sum())
            save(dest/f'{v}-art-mask.png', r.astype(np.uint8)*255)
            samples = np.arange(0, H, 8)
            np.savetxt(dest/f'{v}-width.csv', np.column_stack([samples, extents(r,0,W,samples), extents(m,0,W,samples)]),
                       fmt='%.0f', delimiter=',', header='row,art_left,art_right,model_left,model_right')
            details.append(zoom(show(art), prior, current, heat, (r ^ m) | suspicion, v))
            sheets.append(sheet([(v+' art', show(art)), ('previous', prior), ('current', current),
                                 ('IoU %.3f / %.1f px' % (score['iou'],score['mean_px']), heat)], .30))
        else:
            sheets.append(sheet([(v+' previous', prior), ('current', current),
                                 ('change %.3f' % delta['iou'], change), ('silhouette', cv.cvtColor(m.astype(np.uint8)*255, cv.COLOR_GRAY2BGR))], .30))
    report['art_mirror_iou'] = iou(refs['front'], refs['back'][:, ::-1])
    save(dest/'review.png', np.vstack([np.hstack(sheets[:2]), np.hstack(sheets[2:])]))
    save(dest/'details.png', np.hstack(details))
    if a.six:
        rows = [sheet([(str(i), show(read(folder/f'move-{i}.png'))) for i in range(4)], .45)
                for folder in [a.previous or baseline, dest]]
        save(dest/'motion.png', np.vstack(rows))
    if validation:
        save(dest/'reserve.png', np.hstack(validation))
    raw = json.dumps(report, indent=2, ensure_ascii=False)
    (dest/'report.json').write_text(raw, encoding='utf8')
    print(a.actor, [(v, d.get('vs_art',d['vs_previous'])) for v,d in report['views'].items()], report['art_mirror_iou'])


if __name__ == '__main__':
    main()
