"""Edit the original 22 s stereo Sound effects reel for Web Audio.

Usage: python tools/atelier/cut-room-tone.py source.wav public/sound [ffmpeg]
Requires numpy and ffmpeg with libmp3lame. Never edits the recording.
"""
from pathlib import Path
import subprocess
import sys
import wave

import numpy as np


def cut(audio, rate, first, last, loop, gain_db):
    samples = audio[round(first * rate):round(last * rate)].copy()
    if loop:
        # Equal-power crossfade both channels with the same weights. The join
        # follows consecutive samples, no extra fade to silence at the seam.
        n = round(rate * 0.21)
        t = np.linspace(0, np.pi / 2, n)[:, None]
        samples[-n:] = samples[-n:] * np.cos(t) + samples[:n] * np.sin(t)
        samples = samples[n:]
    else:
        n = round(rate * 0.23)
        samples[:n] *= np.linspace(0, 1, n)[:, None]
        samples[-n:] *= np.linspace(1, 0, n)[:, None]
    # A few individual drops are far louder than the room. Round their peaks.
    return 0.83 * np.tanh(samples * 10 ** (gain_db / 20) / 0.83)


def main(source, out, ffmpeg="ffmpeg"):
    output = Path(out)
    output.mkdir(parents=True, exist_ok=True)
    with wave.open(source, 'rb') as wav:
        rate = wav.getframerate()
        assert wav.getnchannels() == 2 and wav.getsampwidth() == 2
        assert wav.getnframes() == 22 * rate
        frames = wav.readframes(wav.getnframes())
    stereo = np.frombuffer(frames, dtype='<i2').reshape(-1, 2) / 32768
    for name, start, end, loop, gain in [
        ("library", 0.37, 6.88, True, 34),
        # The clapper at the change of location must not repeat with the rain.
        ("canopy", 7.29, 13.45, True, 18),
        ("arrival", 13.65, 22, False, 10),
    ]:
        samples = cut(stereo, rate, start, end, loop, gain)
        path = output / f"{name}.mp3"
        subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-n",
                        "-f", "f32le", "-ar", str(rate), "-ac", "2", "-i", "-",
                        "-map_metadata", "-1", "-ar", "44100", "-codec:a",
                        "libmp3lame", "-q:a", "2", str(path)],
                       input=samples.astype('<f4').tobytes(), check=True)
        decoded = subprocess.check_output([ffmpeg, "-loglevel", "error", "-i", str(path),
                                           "-ac", "2", "-ar", str(rate), "-f", "f32le", "-"])
        check = np.frombuffer(decoded, dtype="<f4").reshape(-1, 2)
        assert abs(len(check) - len(samples)) <= round(rate * 0.025)
        assert np.isfinite(check).all() and np.abs(check).max() < 1
        rms = 10 * np.log10(np.mean(check ** 2))
        print(name, f"{len(check) / rate:.2f} s, {rms:.1f} dBFS RMS", path.stat().st_size)


if __name__ == "__main__":
    main(*sys.argv[1:])
