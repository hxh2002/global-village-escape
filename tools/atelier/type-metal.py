"""Bake cast lettering from public Station Brush (SIL OFL) for Three.js.
Run with FontTools and Brotli. All points are in hundredths of an em.
"""
import json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

class Outline(BasePen):
    def __init__(self, glyphs, size):
        super().__init__(glyphs)
        self.step = 100 / size
        self.loops = []

    def _moveTo(self, pt):
        self.loops.append([])
        self._lineTo(pt)

    def _lineTo(self, pt):
        p = [round(v * self.step) for v in pt]
        if self.loops[-1][-2:] != p:
            self.loops[-1].extend(p)

    def _qCurveToOne(self, mid, end):
        start = self._getCurrentPoint()
        # Limit the sagitta of each chord to 0.8% of a glyph.
        flat = max(abs(a - 2*b + c) for a,b,c in zip(start,mid,end)) * self.step
        count = max(1, round((flat / 2.4)**.5))
        for k in range(1,count+1):
            u = k / count
            self._lineTo(tuple(a*(1-u)**2 + b*2*u*(1-u) + c*u*u for a,b,c in zip(start,mid,end)))

    def _closePath(self):
        pts = self.loops[-1]
        if pts[-2:] == pts[:2]:
            del pts[-2:]
        if len(pts)<6:
            self.loops.pop()

font = TTFont('public/assets/fonts/station-brush.woff2')
glyphs = font.getGlyphSet()
result = {}
for letter in dict.fromkeys('东楼档案室乙仓泵房转运站货车电报所南岸沿河路七号旧台'):
    pen = Outline(glyphs,font['head'].unitsPerEm)
    glyphs[font.getBestCmap()[ord(letter)]].draw(pen)
    result[letter] = pen.loops
Path('src/art/signs.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
