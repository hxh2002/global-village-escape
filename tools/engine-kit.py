"""Package the standalone engine after npm run build:engine. Only allowlisted files leave the repo."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
build = root / 'output' / 'engine'
target = root / 'output' / 'night-engine-kit.zip'
source = root / 'src' / 'engine'
manifest = json.loads((root / 'package.json').read_text(encoding='utf-8'))
lock = json.loads((root / 'package-lock.json').read_text(encoding='utf-8'))
kit = {
    'name': 'night-express-engine',
    'version': manifest['version'],
    'private': True,
    'type': 'module',
    'license': 'SEE LICENSE IN LICENSE',
    'main': './output/engine/index.js',
    'types': './output/engine/index.d.ts',
    'scripts': {
        'build': 'npm run build:engine',
        'test': 'npm run test:engine',
        **{s: manifest['scripts'][s] for s in ['build:engine', 'test:engine']},
    },
    'devDependencies': {
        name: lock['packages']['node_modules/' + name]['version']
        for name in ['typescript', 'esbuild']
    },
}
guide = """# 像素夜班车引擎

解压后可直接打开 [潮汐观测台](output/engine/engine-lab.html) 查看独立场景。点击材质按钮试听脚步，拖动滑块检查旋转和光照。

- 新游戏从 [示例源码](tools/engine-lab.ts) 起步。引擎只从 [公共入口](src/engine/index.ts) 导出。
- 用 Node.js 运行 `npm install` 后，执行 `npm test` 和 `npm run build`。产物含 ESM 模块、类型声明和离线示例。
- [引擎手册](docs/ENGINE.md) 同时说明原车站项目中的接法。本包只含通用引擎、示例和独立测试。带有 mini、lighting、voxels 的命令和浏览器集成检查在原游戏仓库运行。
- 使用条款见 [LICENSE](LICENSE)。
"""
files = [root / f for f in (
    'LICENSE', 'docs/ENGINE.md', 'tools/engine-lab.ts', 'tools/engine-lab.html',
    'tools/engine-test.ts', 'output/engine/index.js', 'output/engine/engine-lab.js',
    'output/engine/engine-lab.html',
)]
for ts in sorted(source.rglob('*.ts')):
    files.extend([ts, build / ts.relative_to(source).with_suffix('.d.ts')])
for path in files:
    if not path.is_file():
        raise SystemExit(f'Missing {path}. Run npm run build:engine first.')
stale = max(p.stat().st_mtime_ns for p in files if p.is_relative_to(source))
if stale > (build / 'index.js').stat().st_mtime_ns:
    raise SystemExit('Engine changed. Run npm run build:engine first.')
with ZipFile(target, 'w', ZIP_DEFLATED, compresslevel=9) as z:
    for path in files:
        z.write(path, path.relative_to(root).as_posix())
    z.writestr('README.md', guide)
    z.writestr('package.json', json.dumps(kit, indent=2) + '\n')
print(target.name, len(files) + 2, 'files,', target.stat().st_size, 'bytes')
