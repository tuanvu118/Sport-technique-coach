"""Makes the recordings in public/voice and their list src/core/voice.json. Only missing or changed sentences are made.

Needs `pip install soundfile numpy`, Node, and the key of an Azure Speech resource in SPEECH_KEY (region in SPEECH_REGION).
Run from web/:  python -X utf8 scripts/make_voice.py
"""
import array, concurrent.futures, hashlib, http.client, json, math, os, pathlib, re, subprocess, sys, tempfile, threading, time
import urllib.error, urllib.request
from html import escape

import numpy
import soundfile

VOICE = 'vi-VN-HoaiMy:DragonLatestNeural'
COMMA_PAUSE = 160
RATE = 24000
LOUDNESS = 0.11
# Hundredths of a second kept before the first sound.
LEAD = 12
WEB = pathlib.Path(__file__).resolve().parent.parent
OUT, INDEX = WEB / 'public/voice', WEB / 'src/core/voice.json'

# What is said where the written sentence sounds stiff. The screen keeps the written one.
SAY = {
    'Bắt đầu': 'Bắt đầu!',
    'Tốt!': 'Tốt lắm!',
    'Tốt.': 'Tốt rồi.',
    'Tốt, tiếp tục giữ yên.': 'Tốt lắm, cứ giữ yên như vậy nhé.',
    'Đã chấm xong.': 'Xong rồi!',
    'Cần sửa:': 'Bạn cần sửa mấy điểm sau.',
    'Không thấy lỗi cần sửa.': 'Không có lỗi nào cần sửa.',
    'Vào vị trí.': 'Vào vị trí nhé.',
    'Chưa thấy người tập.': 'Chưa thấy bạn trong hình.',
    'Hãy đứng vào giữa khung hình.': 'Bạn đứng vào giữa khung hình nhé.',
    'Chưa thấy bàn chân.': 'Chưa thấy bàn chân của bạn.',
    'Hãy lùi ra xa hơn.': 'Bạn lùi ra xa hơn nhé.',
    'Bạn hãy bắt đầu tập.': 'Bạn bắt đầu tập đi nhé.',
    'Khuỵu gối sâu hơn và hạ thấp trọng tâm.': 'Gập gối sâu hơn, hạ thấp người xuống nhé.',
    'Khuỵu gối thấp trước khi nâng tay.': 'Gập gối thấp xuống, rồi mới nâng tay nhé.',
    'Khuỵu gối để lấy lực từ chân.': 'Gập gối xuống, để lấy lực từ chân nhé.',
    'Hơi gập thân trên về phía trước.': 'Hơi gập người về phía trước nhé.',
    'Co khuỷu tay lại tự nhiên.': 'Co khuỷu tay lại, thả lỏng tự nhiên nhé.',
    'Đưa hai bàn tay lên trước ngực.': 'Đưa hai bàn tay lên trước ngực nhé.',
    'Đưa một chân lên trước.': 'Đưa một chân lên trước nhé.',
    'Đẩy tay thẳng về hướng chuyền.': 'Đẩy tay thẳng ra, về hướng chuyền nhé.',
    'Duỗi thẳng hai tay và nâng bằng bả vai.': 'Duỗi thẳng hai tay, và nâng bằng bả vai nhé.',
    'Đạp chân sau và dồn người về trước khi chuyền.': 'Khi chuyền, đạp chân sau và dồn người về trước nhé.',
    'Chắp hai bàn tay lại.': 'Ghép hai bàn tay lại với nhau nhé.',
    'Độ gập gối đã đúng.': 'Gối gập đúng rồi.',
    'Chân trước, chân sau đã đúng.': 'Hai chân đặt đúng rồi.',
    'Thân hơi gập về trước đã đúng.': 'Thân người gập đúng rồi.',
    'Khuỷu tay co tự nhiên đã đúng.': 'Khuỷu tay co đúng rồi.',
    'Bàn tay trước ngực đã đúng.': 'Hai bàn tay để đúng rồi.',
    'Hai chân rộng bằng vai đã đúng.': 'Hai chân mở rộng đúng rồi.',
    'Hai tay duỗi thẳng đã đúng.': 'Hai tay duỗi thẳng đúng rồi.',
    'Tay gần song song mặt sân đã đúng.': 'Tay nâng đúng tầm rồi.',
    'Tầm tay giữa bụng và ngực đã đúng.': 'Tầm đón bóng đúng rồi.',
    'Khuỵu gối thấp đã đúng.': 'Gối gập đúng rồi.',
    'Bước chân dài đã đúng.': 'Bước chân đúng rồi.',
    'Hai bàn tay chắp lại đã đúng.': 'Hai bàn tay ghép đúng rồi.',
    'Khuỵu gối khi chuẩn bị đã đúng.': 'Gối gập đúng rồi.',
    'Tay ở trước bụng trên đã đúng.': 'Tay chuẩn bị đúng rồi.',
    'Duỗi thẳng tay khi chuyền đã đúng.': 'Tay duỗi thẳng đúng rồi.',
    'Tay đẩy về hướng chuyền đã đúng.': 'Hướng đẩy tay đúng rồi.',
    'Dồn trọng tâm về trước đã đúng.': 'Dồn người về trước đúng rồi.',
    'Khuỵu gối, tay co trước ngực, giữ yên.': 'Gập gối, tay co trước ngực, rồi giữ yên.',
    'Khuỵu gối thấp.': 'Gập gối thấp xuống.',
    'Khuỵu gối, tay trước bụng.': 'Gập gối, tay để trước bụng.',
    'Tay còn chúc xuống.': 'Tay còn hướng xuống đất.',
    'Tay đẩy chúc xuống.': 'Tay đẩy xuống thấp quá.',
    'Muốn chấm thêm mục Hai chân rộng bằng vai, hãy quay thêm một lần đứng chéo 45 độ.': 'Muốn chấm cả độ rộng của hai chân, bạn đứng chéo 45 độ, rồi quay thêm một lần nhé.',
    'Muốn chấm thêm mục Hai bàn tay chắp lại, hãy quay thêm một lần đứng chéo 45 độ.': 'Muốn chấm cả hai bàn tay, bạn đứng chéo 45 độ, rồi quay thêm một lần nhé.',
}


def written_sentences() -> list[str]:
    bundle = pathlib.Path(tempfile.gettempdir()) / 'spoken.mjs'
    shell = os.name == 'nt'
    subprocess.run(['npx', 'rolldown', 'src/core/spoken.ts', '--format', 'esm', '--file', str(bundle)], cwd=WEB, shell=shell, check=True, capture_output=True)
    code = f"import('{bundle.as_uri()}').then((m) => process.stdout.write(JSON.stringify(m.allSentences())))"
    return json.loads(subprocess.run(['node', '-e', code], check=True, capture_output=True).stdout)


def synthesize(text: str) -> array.array:
    body = re.sub(r',\s+', f', <break time="{COMMA_PAUSE}ms"/>', escape(text))
    ssml = f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="vi-VN"><voice name="{VOICE}">{body}</voice></speak>'
    request = urllib.request.Request(
        f"https://{os.environ.get('SPEECH_REGION', 'eastasia')}.tts.speech.microsoft.com/cognitiveservices/v1", ssml.encode(),
        {'Ocp-Apim-Subscription-Key': os.environ['SPEECH_KEY'], 'Content-Type': 'application/ssml+xml',
         'X-Microsoft-OutputFormat': 'raw-24khz-16bit-mono-pcm', 'User-Agent': 'make-voice'})
    for attempt in range(8):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return array.array('h', response.read())
        except urllib.error.HTTPError as error:
            if error.code != 429 and error.code < 500:
                raise
        except (urllib.error.URLError, http.client.HTTPException, TimeoutError):
            pass  # The connection broke off.
        time.sleep(5 + 5 * attempt)  # The free tier allows 20 requests a minute.
    raise RuntimeError(f'No answer for: {text}')


def clean(pcm: array.array) -> array.array:
    """Cuts the silence at both ends and gives every sentence the same loudness."""
    size = RATE // 100
    level = [math.sqrt(sum(v * v for v in pcm[i:i + size]) / size) / 32768 for i in range(0, len(pcm) - size, size)]
    loud = [i for i, v in enumerate(level) if v > 0.004]
    # First consonants such as s and h are almost silent, so leave room for them.
    pcm = pcm[max(0, loud[0] - LEAD) * size:(loud[-1] + 8) * size]
    voiced = [v for v in level if v > 0.02]
    gain = LOUDNESS / math.sqrt(sum(v * v for v in voiced) / len(voiced))
    gain = min(gain, 0.97 * 32767 / max(abs(v) for v in pcm))
    return array.array('h', (int(v * gain) for v in pcm))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    index, lock, todo = {}, threading.Lock(), {}
    if not INDEX.exists():
        INDEX.write_text('{}\n', 'utf-8')
    old = {v[0]: v for v in json.loads(INDEX.read_text('utf-8')).values()}
    for written in written_sentences():
        said = SAY.get(written, written)
        name = hashlib.sha1(f'{VOICE}|{COMMA_PAUSE}|{LEAD}|{said}'.encode()).hexdigest()[:10]
        if name in old and (OUT / f'{name}.mp3').exists() and name not in sys.argv:
            index[written] = old[name]
        else:
            todo.setdefault((name, said), []).append(written)

    def make(item):
        (name, said), places = item
        pcm = clean(synthesize(said))
        soundfile.write(OUT / f'{name}.mp3', numpy.array(pcm, numpy.int16), RATE, compression_level=0.6)
        with lock:
            for written in places:
                index[written] = [name, round(len(pcm) / RATE, 2)]
            INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=1, sort_keys=True) + '\n', 'utf-8', newline='\n')

    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        list(pool.map(make, todo.items()))
    INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=1, sort_keys=True) + '\n', 'utf-8', newline='\n')
    used = {v[0] for v in index.values()}
    for file in OUT.glob('*.mp3'):
        if file.stem not in used:
            file.unlink()
    print(f'{len(index)} sentences, {len(used)} files, {len(todo)} new, {sum(f.stat().st_size for f in OUT.glob("*.mp3")) // 1024} KB')


main()
