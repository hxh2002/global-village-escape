import sherpa_onnx as st
import numpy as np,sys
import lameenc
from pathlib import Path
def start(folder):
    model=st.OfflineTtsKokoroModelConfig(model=f'{folder}/model.onnx', voices=f'{folder}/voices.bin', tokens=f'{folder}/tokens.txt',lexicon=f'{folder}/lexicon-zh.txt',dict_dir=f'{folder}/dict',data_dir=f'{folder}/espeak-ng-data',lang='zh')
    return st.OfflineTts(st.OfflineTtsConfig(model=st.OfflineTtsModelConfig(kokoro=model,num_threads=3),silence_scale=.6))
def samples(tts,line,sid,speed=1):
    audio=tts.generate(line,sid=sid,speed=speed)
    pcm=np.array(audio.samples,dtype='float32')
    edges=np.where(abs(pcm)>.012)[0]
    return pcm[max(0,edges[0]-1300):edges[-1]+3000]

if __name__ == '__main__':
    import json, wave
    tts = start(sys.argv[1])
    lines = json.loads(Path(sys.argv[2]).read_text())
    out = Path('public/voice')
    out.mkdir(exist_ok=True,parents=True)
    cast = {'刘先生': 97, '刘老师': 30, '林秋': 5, '玛拉': 49, '陈守时': 88, '伊莱亚斯': 77}
    for key,shot in lines.items():
        if len(sys.argv)>3 and key not in sys.argv[3:]:
            continue
        speaker = shot['who'].split(' · ')[0]
        sid = cast.get(speaker,65)
        line = shot['text'].replace('0719','零七一九').replace('……','，')
        speed = {'lift':.93,'proof':1.10,'portrait':1.1,'parcel':1.02,'address':1.13,'book':1.09,'station-2':1.12,'station-0':1.08,'reserve':1.1,'message':1.1}.get(key,1.08 if sid==65 else 1.02)
        a = samples(tts,line,sid,speed)
        rate = tts.sample_rate
        # Level-match active speech and leave peak headroom for room tone.
        active = a[abs(a)>.016]
        a *= min(.93/abs(a).max(), .178/np.sqrt(np.mean(active**2)))
        a[:480] *= np.linspace(0,1,480)
        a[-960:] *= np.linspace(1,0,960)
        pcm = (a*32767).astype('<i2').tobytes()
        with wave.open(str(Path(sys.argv[2]).parent/(key+'.wav')),'wb') as f:
            f.setparams((1,2,rate,0,'NONE',''))
            f.writeframes(pcm)
        mp3 = lameenc.Encoder()
        mp3.set_bit_rate(80)
        mp3.set_in_sample_rate(rate)
        mp3.set_channels(1)
        mp3.set_quality(2)
        (out/(key+'.mp3')).write_bytes(mp3.encode(pcm)+mp3.flush())
        print(key, sid, round(len(a)/rate,2), shot['seconds'],flush=True)
