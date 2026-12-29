"""Archive six-head fit rounds and export the wardrobe contact sheet from accepted renders."""
import json
from pathlib import Path
import runpy
import cv2 as cv
import numpy as np

CAST = ('lin', 'mara', 'chen', 'elias', 'guard')
ROUNDS = ('base', '1', '2', 'final')
tools = runpy.run_path(str(Path(__file__).with_name('small-mask.py')))
out = Path('docs/atelier/six')
out.mkdir(exist_ok=True, parents=True)


def webp(path, img):
    cv.imencode('.webp', img, [cv.IMWRITE_WEBP_QUALITY, 92])[1].tofile(path)


def read(path):
    return cv.imdecode(np.fromfile(path, np.uint8), cv.IMREAD_UNCHANGED)


def strip(folder, names):
    tiles = []
    for name in names:
        img = read(folder / (name + '.png'))
        a = img[:, :, 3:] / 255
        img = (a * img[:, :, :3] + (1-a) * (47, 34, 20)).astype(np.uint8)
        tiles.append(cv.resize(img, (288,384), interpolation=cv.INTER_AREA))
    return np.hstack(tiles)


portraits, lineup, runs = [], [], []
for actor in CAST:
    folders = {r: Path(f'.sim/six-{actor}-{r}') for r in ROUNDS}
    records = {r: json.loads((d/'report.json').read_text(encoding='utf8')) for r,d in folders.items()}
    assert len({r['setup'] for r in records.values()}) == 1
    for view in ('front', 'back'):
        old, new = (records[r]['views'][view] for r in ('base', 'final'))
        assert new['head_iou'] > old['head_iou'] and new['vs_art']['iou'] > old['vs_art']['iou']
        assert new['vs_art']['mean_px'] < old['vs_art']['mean_px']
    small = tools['check'](tools['pack'](folders['base'],folders['final']))
    remote = folders['final'] / 'small-amax.json'
    if remote.exists():
        assert json.loads(json.dumps(small)) == json.loads(remote.read_text())
    for side in small.values():
        for score in side.values():
            assert score['after'] > score['before']
    records['small'] = small
    dest = out / actor
    dest.mkdir(exist_ok=True)
    (dest/'report.json').write_text(json.dumps(records, indent=2)+'\n', encoding='utf8',newline='\n')
    for r in ROUNDS[1:]:
        d = folders[r]
        for sheet in ('review', 'details', 'motion'):
            webp(dest / f'{r}-{sheet}.webp', read(d / (sheet+'.png')))
    webp(dest / 'reserve.webp', read(folders['final'] / 'reserve.png'))
    lineup.append(strip(folders['final'], ['front', 'quarter', 'side', 'back']))
    runs.append(strip(folders['final'], [f'move-{n}' for n in range(4)]))
    if actor != 'guard':
        # Same scale and horizontal registration for all four. Use the opaque
        # top landmark so both the nurse's cap and the fringe stay in frame.
        img = read(folders['final'] / 'front.png')
        y = cv.boundingRect(img[:,:,3])[1]-15
        portraits.append(img[y:y+192,288:480])

webp(Path('src/art/plates/fittings.webp'), np.vstack([np.hstack(portraits[:2]),np.hstack(portraits[2:])]))
webp(out/'lineup.webp', np.vstack(lineup))
webp(out/'motion.webp', np.vstack(runs))
