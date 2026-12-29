"""Render a silent, eight-second cast turntable directly from the playable rigs."""
import argparse
import base64
import os
from pathlib import Path
import subprocess
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def serve(route):
    p = urlparse(route.request.url).path
    if p == '/':
        route.fulfill(content_type='text/html', body='<link rel="icon" href="data:,">')
    elif Path(p).parent.as_posix() == '/assets/people' and p.endswith('.webp'):
        route.fulfill(content_type='image/webp', path='public' + p)
    else:
        route.abort()


def render(args):
    bundle = subprocess.check_output(['node', '-e',
        "process.stdout.write(require('esbuild').buildSync({entryPoints:[process.argv[1]],"
        "bundle:true,write:false,format:'iife'}).outputFiles[0].contents)", str(Path(__file__).with_suffix('.ts'))])
    args.out.parent.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=(
            ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if args.software else ['--enable-gpu']))
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route('**/*', serve)
        page.goto('http://127.0.0.1/')
        page.add_script_tag(content=bundle.decode())
        page.evaluate('()=>start()')
        command = [args.ffmpeg, '-hide_banner', '-loglevel', 'error', '-n', '-f', 'image2pipe',
                   '-framerate', '24', '-vcodec', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264',
                   '-threads', '3', '-pix_fmt', 'yuv420p', '-crf', '16', '-movflags', '+faststart', str(args.out)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
            for i in range(192):
                data = page.evaluate('i=>sample(i)', i)
                if errors:
                    raise RuntimeError(errors)
                process.stdin.write(base64.b64decode(data))
                if i % 24 == 23:
                    print(i+1, 'of 192 frames', flush=True)
        if process.returncode:
            raise RuntimeError(f'ffmpeg exited with {process.returncode}')
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out', type=Path)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--software', action='store_true')
    render(parser.parse_args())
