"""Subset Ma Shan Zheng (SIL OFL) for the signs and chapter titles only.

python tools/atelier/sign-paint.py MaShanZheng.ttf
Use the original with its OFL, not the subset, when adding characters.
"""
from fontTools import subset
from fontTools.ttLib import TTFont
from pathlib import Path
import sys

sample = """
第一二三四五六七八九十章 夜班车 逃离地球村 东塔夜市 南岸 旧站台
寻人单 借书证 注销申请 归还 亲签 刘师傅上了哪班车？ 分头找
先去哪儿 赶在封站前 问个明白 书留到礼拜一 第三十七页
林秋 玛拉 戴维斯 陈守时 伊莱亚斯 科斯塔 校长 刘建平 姐姐 老师
转运站 东楼二层 乙仓 地下泵房 南街 西闸 东闸 站区 夜行手记 周三周五
档案室 货车交接单 学校电报所 名册 雨季来信 沿河路七号 天亮以前
回家 天亮了 药包 图书室窗边 留书 再查一次 送出去 清晨 寻人手记
南岸医务室 值班室 回执 封存 一封电报 空白的回程票 未归 站外
缺车次 退回 寻人启事 我在这里等你 第七示范村 回信 留到星期一
"""
font = TTFont(sys.argv[1], recalcTimestamp=False)
name = font['name']
for number, text in [(1,'Station Brush'),(2,'Regular'),(4,'Station Brush Regular'),(6,'StationBrush-Regular')]:
    name.removeNames(nameID=number)
    name.setName(text,number,3,1,1033)
options = subset.Options()
options.name_IDs = [0,1,2,3,4,5,6,8,9,13,14]
options.name_languages = ['*']
options.layout_features = []
trim = subset.Subsetter(options=options)
trim.populate(text=sample)
trim.subset(font)
font.flavor = 'woff2'
font.save(Path('public/assets/fonts/station-brush.woff2'))
missing = set(''.join(sample.split())) - {chr(n) for n in font.getBestCmap()}
print('glyphs',len(font.getBestCmap()),'missing',''.join(sorted(missing)))
