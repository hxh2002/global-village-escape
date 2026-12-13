"""Render the Night Shift cast locally. Inputs are the exported script and
a Qwen3-TTS-12Hz-1.7B-CustomVoice model in mlx-audio format.
Never send game dialogue to a hosted service. Output is staged for audition.
"""
import argparse
import hashlib
import json
import time
import wave
from pathlib import Path

import lameenc
import mlx.core as mx
import numpy as np
from mlx_audio.tts.utils import load_model

CAST = {
    "林秋": ("serena", "年轻女图书管理员，清澈自然，语气安静，像贴近耳边轻声说话。"),
    "刘先生": ("dylan", "三十多岁的平凡男工人，随和亲切，语气自然。"),
    "刘老师": ("vivian", "成熟女教师，声线略低，担心失踪的弟弟，竭力平静地说话。"),
    "玛拉": ("sohee", "三十岁女电报员，咬字清楚，机敏干练。"),
    "陈守时": ("aiden", "年长的修表匠，平静又笃定，带一点沙哑的低音。"),
    "伊莱亚斯": ("ryan", "成年男医务员，低沉温和，富有同理心。"),
    "旁白": ("uncle_fu", "低沉温暖的男声，像在清晨读一封旧信。语速适中，有克制的叙事感。")
}
DIRECTION = {
    "book": "刚还了一本书，提起水渍时有些不好意思，后一句带一点笑意。",
    "portrait": "先唤她名字，迟疑片刻，再小心求证，最后是真切的疑问。",
    "lift": "很轻地反问，难以置信，尾音微微上扬。",
    "align": "像忽然想起一件事，稍快地低声说。",
    "proof": "强调周三和周五，两个日期之间稍停。说到水渍时恍然，平静坚定。",
    "parcel": "依依不舍地轻声嘱咐，先吃饭再吃药，声音略微颤抖。",
    "reels": "在暗处压着声音，把注意力引到第二封电报。",
    "address": "压低音调，保持成年女性自然的中低音，读清四位数字，严肃而警惕。",
    "station": "在雨中催促同伴，语气果断，略快。",
    "delivery": "平实地讲述，句子之间留短暂的停顿。",
    "message": "留下告别的录音，藏住不安，轻声说出最后一句。",
    "again": "成年女性自然的中低音，感到失落，最后又下定决心。",
    "reserve": "成年女性自然的中低音，平静郑重，像在写下自己的承诺。"
}
SEEDS = {"address": 29, "reserve": 29, "again": 29, "station-2": 29}


def prepare(samples, rate):
    a = np.asarray(samples, dtype=np.float32).flatten().copy()
    if not np.isfinite(a).all():
        raise ValueError("Non-finite samples")
    edges = np.flatnonzero(abs(a) > .012)
    if not len(edges):
        raise ValueError("Silent take")
    a = a[max(0, edges[0]-rate//12):edges[-1]+rate//7]
    active = a[abs(a) > .016]
    if len(active) < rate//20:
        raise ValueError("Too little speech")
    a *= min(.92 / abs(a).max(), .168 / np.sqrt(np.mean(active**2)))
    a[:240] *= np.linspace(0, 1, 240)
    a[-480:] *= np.linspace(1, 0, 480)
    return (a * 32767).astype('<i2').tobytes()


def write(base, rate, pcm):
    with wave.open(str(base.with_suffix('.wav')), 'wb') as f:
        f.setparams((1, 2, rate, 0, 'NONE', ''))
        f.writeframes(pcm)
    enc = lameenc.Encoder()
    enc.set_bit_rate(112)
    enc.set_in_sample_rate(rate)
    enc.set_channels(1)
    enc.set_quality(2)
    base.with_suffix('.mp3').write_bytes(enc.encode(pcm) + enc.flush())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    parser.add_argument('script', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('lines', nargs='*')
    parser.add_argument('--seed', type=int)
    args = parser.parse_args()
    script = json.loads(args.script.read_text())
    args.out.mkdir(exist_ok=True, parents=True)
    model = load_model(str(args.model.resolve()))
    for key in args.lines or script:
        shot = script[key]
        actor = '旁白' if shot['cut']=='delivery' else shot['who'].split(' · ')[0]
        voice, bio = CAST[actor]
        style = bio + DIRECTION.get(key, DIRECTION.get(shot['cut'], '')) + '普通话，正常对话音量，不要背景音乐。'
        seed = args.seed if args.seed is not None else SEEDS.get(key, int(hashlib.sha256(key.encode()).hexdigest()[:7], 16))
        mx.random.seed(seed)
        text = shot['text'].replace('0719', '零七一九')
        start = time.time()
        results = list(model.generate(text=text, lang_code='chinese', voice=voice, instruct=style,
                                      max_tokens=145, temperature=.74, top_k=40, top_p=.92))
        pcm = prepare(np.concatenate([np.asarray(r.audio).ravel() for r in results]), model.sample_rate)
        duration = len(pcm) / (2 * model.sample_rate)
        write(args.out/key, model.sample_rate, pcm)
        print(key, voice, seed, round(duration,2), '/', shot['seconds'], 'render', round(time.time()-start,2), flush=True)
        mx.clear_cache()


if __name__ == '__main__':
    main()
