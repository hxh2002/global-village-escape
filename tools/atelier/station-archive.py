"""Archive the fixed-camera rounds. Run from the project root after fit.py."""
import json
from pathlib import Path
import runpy

import cv2 as cv
import numpy as np

CAST = ('lin', 'mara', 'chen', 'elias', 'guard')
ROUNDS = ('base', 'classic', '1', '2', '3', '4', '5', 'final')
masks = runpy.run_path(str(Path(__file__).with_name('small-mask.py')))
out = Path('docs/atelier/station')
out.mkdir(exist_ok=True, parents=True)


def read(path):
    return cv.imdecode(np.fromfile(path, np.uint8), cv.IMREAD_UNCHANGED)


def save(path, img, quality=91):
    cv.imencode('.webp', img, [cv.IMWRITE_WEBP_QUALITY, quality])[1].tofile(path)


def tile(folder, name, detail=False):
    raw = read(folder / (name + '.png'))
    alpha = raw[:, :, 3:] / 255
    pic = (alpha * raw[:, :, :3] + (1-alpha) * (50, 35, 21)).astype(np.uint8)
    if detail:
        y = 63 if 'guard' in folder.name else 205
        return cv.resize(pic[y:y+225, 245:523], (334, 270), interpolation=cv.INTER_CUBIC)
    return cv.resize(pic, (288, 384), interpolation=cv.INTER_AREA)


near, lineup, moves, review, holdout = [], [], [], [], []
for actor in CAST:
    paths = {r: Path(f'.sim/v8-{actor}-{r}') for r in ROUNDS}
    records = {r: json.loads((p/'report.json').read_text(encoding='utf8')) for r,p in paths.items()}
    assert len({r['setup'] for r in records.values()}) == 1
    base, final = paths['base'], paths['final']
    for v in ('front', 'back'):
        old, new = (records[r]['views'][v] for r in ('base', 'final'))
        assert new['head_iou'] > old['head_iou']
        assert new['vs_art']['iou'] > old['vs_art']['iou']
        assert new['vs_art']['mean_px'] < old['vs_art']['mean_px']
        assert new['mean_lab_distance'] < old['mean_lab_distance']
    small = masks['check'](masks['pack'](base, final))
    remote = final/'small-amax.json'
    if remote.exists():
        assert json.loads(json.dumps(small)) == json.loads(remote.read_text())
    for side in small.values():
        for score in side.values():
            assert score['after'] > score['before']
    records['small'] = small
    dest = out / actor
    dest.mkdir(exist_ok=True)
    (dest/'report.json').write_text(json.dumps(records, indent=2)+'\n', encoding='utf8', newline='\n')
    for r in ROUNDS[2:]:
        for name in ('review', 'details'):
            save(dest / f'{r}-{name}.webp', read(paths[r]/(name+'.png')), 83)
    save(dest/'reserve.webp', read(final/'reserve.png'))
    near.append(np.hstack([tile(d, name, True) for d,name in [
        (base, 'front-art'), (base, 'front'), (final, 'front'), (final, 'quarter'), (final, 'side')]]))
    lineup.append(np.hstack([tile(final, v) for v in ('front', 'quarter', 'side', 'back')]))
    moves.append(np.hstack([tile(final, 'move-'+str(i)) for i in range(4)]))
    review.append(np.hstack([cv.resize(read(final/(v+'-heat.png')), (192,256), interpolation=cv.INTER_AREA)
                             for v in ('front', 'back')]))
    holdout.append(np.hstack([tile(d, v) for v in ('low','rear','high') for d in (base,final)]))

save(out/'portraits.webp', np.vstack(near), 95)
save(out/'lineup.webp', np.vstack(lineup))
save(out/'motion.webp', np.vstack(moves))
save(out/'holdout.webp', np.vstack(holdout))
save(out/'deviation.webp', np.vstack(review))
print('Passed full-size and play-size checks for all five actors.')
