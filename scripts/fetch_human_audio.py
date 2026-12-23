"""Download verified real human Urdu & shared Hindustani recordings from Wikimedia Commons / Lingua Libre.

Removes all synthetic TTS MP3 files and replaces them strictly with human-recorded CC0 / CC BY-SA audio,
converted via ffmpeg to trimmed, loudness-normalized mono MP3 (iOS Safari + Android Chrome compatible).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, "public", "audio")
RAW_DIR = os.path.join(ROOT, "data-src", "raw_human_audio")
MANIFEST_PATH = os.path.join(ROOT, "public", "audio-manifest.json")
CREDITS_PATH = os.path.join(ROOT, "AUDIO_CREDITS.md")
HEADERS = {"User-Agent": "DusraZabaan/2.0 (https://github.com/MusaAliHassan/dusrazabaan)"}

# Speakers to avoid in Hindi fallback when native South Asian recordings are preferred
PREFERRED_HIN_SKIP = {"ATallSteve"}


def api_get(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def download_file(url: str, dest: str) -> None:
    last_err = None
    for attempt in range(1, 5):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=40) as r, open(dest, "wb") as f:
                shutil.copyfileobj(r, f)
            return
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code == 429:
                ra = exc.headers.get("Retry-After")
                wait_s = int(ra) + 2 if (ra and ra.isdigit()) else (12 * attempt)
                wait_s = min(wait_s, 45)
                print(f"  429 backoff {wait_s}s for {os.path.basename(dest)}...", flush=True)
                time.sleep(wait_s)
            else:
                raise
    raise last_err


def norm_ur(s: str) -> str:
    s = re.sub(r"[\u064B-\u065F\u0670\u0656\u0654\u0655\u06D6-\u06ED\u200C\u200D]", "", s)
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ۃ", "ہ").replace("ؤ", "و").replace("أ", "ا").replace("إ", "ا").replace("ۂ", "ہ")
    s = re.sub(r"[۔،؟!,.:\-\(\)\"']+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def norm_plain(s: str) -> str:
    s = s.lower().replace("'", "").replace("’", "").replace("‘", "").replace("ʻ", "")
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", norm_plain(s)).strip("_")


# Curated everyday words shared between Urdu & Hindustani (exact same spoken pronunciation; NO q/kh/gh/z/f divergence)
SAFE_HIN_MAP: dict[str, str] = {
    "aap": "आप",
    "tum": "तुम",
    "tu": "तू",
    "hum": "हम",
    "main": "मैं",
    "ye": "यह",
    "wo": "वह",
    "ghar": "घर",
    "chai": "चाय",
    "doodh": "दूध",
    "roti": "रोटी",
    "chawal": "चावल",
    "daal": "दाल",
    "pani": "पानी",
    "phal": "फल",
    "namak": "नमक",
    "mirch": "मिर्च",
    "meethi": "मीठी",
    "meetha": "मीठा",
    "garam": "गरम",
    "thanda": "ठंडा",
    "thandi": "ठंडी",
    "khatta": "खट्टा",
    "namkeen": "नमकीन",
    "pet": "पेट",
    "kya": "क्या",
    "kahan": "कहाँ",
    "kab": "कब",
    "kaun": "कौन",
    "kyon": "क्यों",
    "kaisa": "कैसा",
    "kaise": "कैसे",
    "kaisi": "कैसी",
    "hai": "है",
    "hain": "हैं",
    "hoon": "हूँ",
    "ho": "हो",
    "tha": "था",
    "thi": "थी",
    "the": "थे",
    "aur": "और",
    "ya": "या",
    "bhi": "भी",
    "par": "पर",
    "se": "से",
    "ko": "को",
    "tak": "तक",
    "ka": "का",
    "ki": "की",
    "ke": "के",
    "ab": "अब",
    "abhi": "अभी",
    "kal": "कल",
    "aaj": "आज",
    "parson": "परसों",
    "phir": "फिर",
    "bahut": "बहुत",
    "kam": "कम",
    "thora": "थोड़ा",
    "sab": "सब",
    "kuchh": "कुछ",
    "koi": "कोई",
    "yahan": "यहाँ",
    "wahan": "वहाँ",
    "idhar": "इधर",
    "udhar": "उधर",
    "andar": "अंदर",
    "bahar": "बाहर",
    "upar": "ऊपर",
    "neeche": "नीचे",
    "aage": "आगे",
    "peeche": "पीछे",
    "saamne": "सामने",
    "saath": "साथ",
    "seedha": "सीधा",
    "seedhe": "सीधे",
    "ulta": "उल्टा",
    "ulti": "उल्टी",
    "sach": "सच",
    "jhoot": "झूठ",
    "achha": "अच्छा",
    "achhi": "अच्छी",
    "achhe": "अच्छे",
    "bura": "बुरा",
    "buri": "बुरी",
    "bara": "बड़ा",
    "bari": "बड़ी",
    "chhota": "छोटा",
    "chhoti": "छोटी",
    "theek": "ठीक",
    "sahi": "सही",
    "haan": "हाँ",
    "nahin": "नहीं",
    "mat": "मत",
    "naam": "नाम",
    "mera": "मेरा",
    "meri": "मेरी",
    "mere": "मेरे",
    "apna": "अपना",
    "apni": "अपनी",
    "apne": "अपने",
    "tumhara": "तुम्हारा",
    "tumhari": "तुम्हारी",
    "hamara": "हमारा",
    "hamari": "हमारी",
    "hamare": "हमारे",
    "mujhe": "मुझे",
    "tumhein": "तुम्हें",
    "hamein": "हमें",
    "beta": "बेटा",
    "beti": "बेटी",
    "bhai": "भाई",
    "behan": "बहन",
    "dada": "दादा",
    "dadi": "दादी",
    "nana": "नाना",
    "nani": "नानी",
    "ammi": "अम्मी",
    "chachu": "चाचू",
    "bache": "बच्चे",
    "bacha": "बच्चा",
    "bachi": "बच्ची",
    "log": "लोग",
    "parosi": "पड़ोसी",
    "ji": "जी",
    "baat": "बात",
    "kaam": "काम",
    "din": "दिन",
    "raat": "रात",
    "shaam": "शाम",
    "dopahar": "दोपहर",
    "aankh": "आँख",
    "aankhein": "आँखें",
    "haath": "हाथ",
    "sir": "सिर",
    "munh": "मुँह",
    "daant": "दाँत",
    "baal": "बाल",
    "paon": "पाँव",
    "chot": "चोट",
    "dard": "दर्द",
    "chand": "चाँद",
    "phool": "फूल",
    "kanta": "काँटा",
    "barish": "बारिश",
    "dhoop": "धूप",
    "hawa": "हवा",
    "badal": "बादल",
    "tare": "तारे",
    "andhera": "अंधेरा",
    "chhatri": "छतरी",
    "kapra": "कपड़ा",
    "kapre": "कपड़े",
    "joote": "जूते",
    "kanghi": "कंघी",
    "tauliya": "तौलिया",
    "sabun": "साबुन",
    "nal": "नल",
    "bistar": "बिस्तर",
    "takiya": "तकिया",
    "chadar": "चादर",
    "batti": "बत्ती",
    "chabi": "चाबी",
    "kitab": "किताब",
    "mez": "मेज़",
    "kahani": "कहानी",
    "karo": "करो",
    "bolo": "बोलो",
    "suno": "सुनो",
    "dekho": "देखो",
    "khao": "खाओ",
    "piyo": "पियो",
    "aao": "आओ",
    "jao": "जाओ",
    "chalo": "चलो",
    "baitho": "बैठो",
    "rakho": "रखो",
    "lo": "लो",
    "do": "दो",
    "khelo": "खेलो",
    "parho": "पढ़ो",
    "mil": "मिल",
    "kar": "कर",
    "bol": "बोल",
    "de": "दे",
    "khelna": "खेलना",
    "larna": "लड़ना",
    "chalna": "चलना",
    "garmi": "गर्मी",
    "sardi": "सर्दी",
    "haar": "हार",
    "jeet": "जीत",
    "pyaar": "प्यार",
    "samajh": "समझ",
    "bhoolo": "भूलो",
    "daro": "डरो",
    "shor": "शोर",
    "aansu": "आँसू",
    "saya": "साया",
    "jab": "जब",
    "jo": "जो",
    "to": "तो",
    "agar": "अगर",
    "lekin": "लेकिन",
    "magar": "मगर",
    "kyonki": "क्योंकि",
    "aasan": "आसान",
    "kathin": "कठिन",
    "lamba": "लम्बा",
    "lambi": "लम्बी",
    "naya": "नया",
    "parinda": "परिंदा",
    "chhupa": "छुपा",
    "gaya": "गया",
    "gayi": "गई",
    "gaye": "गए",
    "kiya": "किया",
    "kahi": "कही",
    "aaya": "आया",
    "aayi": "आई",
    "mila": "मिला",
    "hua": "हुआ",
    "hui": "हुई",
    "hue": "हुए",
    "diya": "दिया",
    "liya": "लिया",
    "raha": "रहा",
    "rahi": "रही",
    "rahe": "रहे",
    "kaho": "कहो",
    "dawa": "दवा",
    "khansi": "खाँसी",
    "kashti": "कश्ती",
    "beech": "बीच",
    "bari": "बारी",
    "aaram": "आराम",
    "roshni": "रोशनी",
    "aawaz": "आवाज़",
    "dil": "दिल",
    "yaad": "याद",
    "neend": "नींद",
    "pyaas": "प्यास",
    "bhook": "भूख",
}

# Urdu script spellings for matching both full vocab entries AND individual words inside multi-word chunks
EXTRA_UR_MAP: dict[str, str] = {
    "aap": "آپ",
    "tum": "تم",
    "tu": "تو",
    "hum": "ہم",
    "main": "میں",
    "ye": "یہ",
    "wo": "وہ",
    "aur": "اور",
    "ya": "یا",
    "bhi": "بھی",
    "par": "پر",
    "se": "سے",
    "ko": "کو",
    "ka": "کا",
    "ki": "کی",
    "ke": "کے",
    "mein": "میں",
    "hai": "ہے",
    "hain": "ہیں",
    "hoon": "ہوں",
    "ho": "ہو",
    "tha": "تھا",
    "thi": "تھی",
    "the": "تھے",
    "khuda hafiz": "خدا حافظ",
    "allah hafiz": "اللہ حافظ",
    "shab bakhair": "شب بخیر",
    "subah bakhair": "صبح بخیر",
    "shaam bakhair": "شام بخیر",
    "jazakallah": "جزاک اللہ",
    "assalamu alaikum": "السلام علیکم",
    "be wafa": "بے وفا",
    "ba wafa": "باوفا",
    "gham": "غم",
    "wafa": "وفا",
    "subah": "صبح",
    "shab": "شب",
    "sahr": "سحر",
    "mohabbat": "محبت",
    "ishq": "عشق",
    "dil": "دل",
    "ashk": "اشک",
    "aansu": "آنسو",
    "haqiqat": "حقیقت",
    "naam": "نام",
    "shukriya": "شکریہ",
    "meharbani": "مہربانی",
    "khairiyat": "خیریت",
    "dua": "دعا",
    "khushi": "خوشی",
    "mujhe": "مجھے",
    "baat": "بات",
    "nahin": "نہیں",
    "zaroor": "ضرور",
    "khuda": "خدا",
    "yaad": "یاد",
    "aahista": "آہستہ",
    "matlab": "مطلب",
    "samajh": "سمجھ",
    "kitab": "کتاب",
    "kab": "کب",
    "urdu": "اردو",
    "kal": "کل",
    "khana": "کھانا",
    "pani": "پانی",
    "agar": "اگر",
    "khush": "خوش",
    "bahar": "باہر",
    "munh": "منہ",
    "haath": "ہاتھ",
    "namaz": "نماز",
    "khirki": "کھڑکی",
    "aaj": "آج",
    "neend": "نیند",
    "baal": "بال",
    "thanda": "ٹھنڈا",
    "kamra": "کمرہ",
    "cheez": "چیز",
    "kapra": "کپڑا",
    "darwaza": "دروازہ",
    "sir": "سر",
    "chadar": "چادر",
    "kahani": "کہانی",
    "baghair": "بغیر",
    "thora": "تھوڑا",
    "hamesha": "ہمیشہ",
    "zid": "ضد",
    "ghalti": "غلطی",
    "khandan": "خاندان",
    "dopahar": "دوپہر",
    "shaam": "شام",
    "raat": "رات",
    "masjid": "مسجد",
    "maghrib": "مغرب",
    "aawaz": "آواز",
    "tasveer": "تصویر",
    "chand": "چاند",
    "khud": "خود",
    "qalam": "قلم",
    "jawab": "جواب",
    "zaroori": "ضروری",
    "dhoop": "دھوپ",
    "behtar": "بہتر",
    "kam": "کم",
    "yani": "یعنی",
    "imtehan": "امتحان",
    "waqia": "واقعہ",
    "yaqeen": "یقین",
    "insan": "انسان",
    "ishara": "اشارہ",
    "wazeh": "واضح",
    "mahaul": "ماحول",
    "lamha": "لمحہ",
    "paigham": "پیغام",
    "qissa": "قصہ",
    "zalim": "ظالم",
    "anjam": "انجام",
    "duniya": "دنیا",
    "tamanna": "تمنا",
    "magar": "مگر",
    "zamana": "زمانہ",
    "qareeb": "قریب",
    "khush amdeed": "خوش آمدید",
    "barah e meharbani": "براہ مہربانی",
    "zindagi": "زندگی",
    "maut": "موت",
    "sabr": "صبر",
    "shukr": "شکر",
    "izzat": "عزت",
    "khidmat": "خدمت",
    "neki": "نیکی",
    "waqt": "وقت",
    "madad": "مدد",
    "mehmaan": "مہمان",
    "bazaar": "بازار",
    "salan": "سالن",
    "mirch": "مرچ",
    "cheeni": "چینی",
    "sabzi": "سبزی",
    "nashta": "ناشتہ",
    "dawa": "دوا",
    "sehat": "صحت",
    "shifa": "شفا",
    "dard": "درد",
    "bukhar": "بخار",
    "qurbani": "قربانی",
    "shahadat": "شہادت",
    "ibadat": "عبادت",
    "majlis": "مجلس",
    "hidayat": "ہدایت",
    "maghfirat": "مغفرت",
    "faryad": "فریاد",
    "matam": "ماتم",
    "pursa": "پرسہ",
    "noha": "نوحہ",
    "marsiya": "مرثیہ",
    "ghurbat": "غربت",
    "tanhai": "تنہائی",
    "himmat": "ہمت",
    "zulm": "ظلم",
    "sitam": "ستم",
    "safar": "سفر",
    "manzil": "منزل",
    "khwab": "خواب",
    "taqdeer": "تقدیر",
    "naseeb": "نصیب",
    "shair": "شاعر",
    "jahan": "جہاں",
    "sukoon": "سکون",
    "noor": "نور",
    "rooh": "روح",
    "qalb": "قلب",
}


def resolve_commons_info(titles: list[str]) -> dict[str, dict]:
    """Batch fetch real file URLs and license metadata from Wikimedia Commons API."""
    info: dict[str, dict] = {}
    unique = list(dict.fromkeys(titles))
    for i in range(0, len(unique), 40):
        batch = unique[i : i + 40]
        joined = "|".join(batch)
        url = (
            "https://commons.wikimedia.org/w/api.php?action=query"
            f"&titles={urllib.parse.quote(joined)}"
            "&prop=imageinfo&iiprop=url|extmetadata|mime&format=json"
        )
        d = api_get(url)
        for p in d.get("query", {}).get("pages", {}).values():
            title = p.get("title", "")
            ii = (p.get("imageinfo") or [{}])[0]
            if not ii.get("url"):
                continue
            em = ii.get("extmetadata") or {}
            artist_raw = em.get("Artist", {}).get("value", "")
            artist = re.sub(r"<[^>]+>", "", artist_raw).strip()[:80]
            lic = em.get("LicenseShortName", {}).get("value", "CC")
            info[title] = {"url": ii["url"], "license": lic, "artist": artist or "Wikimedia contributor"}
        time.sleep(0.15)
    return info


def convert_to_mp3(src_path: str, dst_path: str) -> bool:
    """Convert WAV/OGG to clean trimmed loudness-normalized mono MP3."""
    tmp = dst_path + ".tmp.mp3"
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", src_path,
        "-af", "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.08,areverse,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ac", "1", "-ar", "24000", "-b:a", "48k",
        tmp,
    ]
    res = subprocess.run(cmd, capture_output=True)
    if res.returncode == 0 and os.path.exists(tmp) and os.path.getsize(tmp) > 800:
        os.replace(tmp, dst_path)
        return True
    # Fallback without silenceremove in case a very quiet clip got stripped
    cmd2 = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", src_path,
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ac", "1", "-ar", "24000", "-b:a", "48k",
        tmp,
    ]
    res2 = subprocess.run(cmd2, capture_output=True)
    if res2.returncode == 0 and os.path.exists(tmp) and os.path.getsize(tmp) > 400:
        os.replace(tmp, dst_path)
        return True
    if os.path.exists(tmp):
        os.remove(tmp)
    return False


def main() -> None:
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg not found on PATH")

    with open(os.path.join(ROOT, "data-src", "ur_commons_all.json"), encoding="utf-8") as f:
        ur = json.load(f)
    with open(os.path.join(ROOT, "data-src", "ll_pan_hin.json"), encoding="utf-8") as f:
        ph = json.load(f)
    with open(os.path.join(ROOT, "src", "data", "curriculum.json"), encoding="utf-8") as f:
        curr = json.load(f)

    # Index Commons Urdu LL files
    ur_ll_map: dict[str, str] = {}
    for title in ur["ll_urd"]:
        m = re.match(r"^File:LL-Q1617 \(urd\)-[^-]+-(.+)\.(wav|ogg|mp3|flac)$", title, re.I)
        if m:
            lemma = m.group(1).strip()
            if re.search(r"[\u0600-\u06FF]", lemma):
                ur_ll_map.setdefault(norm_ur(lemma), title)

    ur_pref_map: dict[str, str] = {}
    for title in ur["ur_prefix"]:
        m = re.match(r"^File:Ur-(.+)\.(ogg|oga|wav|mp3|flac)$", title, re.I)
        if m:
            lemma = m.group(1).strip()
            if re.search(r"[\u0600-\u06FF]", lemma):
                ur_pref_map.setdefault(norm_ur(lemma), title)

    hin_map: dict[str, str] = {}
    for title in ph["hin"]:
        m = re.match(r"^File:LL-Q1568 \(hin\)-([^-]+)-(.+)\.(wav|ogg|mp3|flac)$", title, re.I)
        if m:
            speaker, lemma = m.group(1).strip(), m.group(2).strip()
            if speaker in PREFERRED_HIN_SKIP and lemma in hin_map:
                continue
            if lemma not in hin_map or speaker not in PREFERRED_HIN_SKIP:
                # Only replace if existing is skipped
                if lemma in hin_map:
                    em = re.match(r"^File:LL-Q1568 \(hin\)-([^-]+)-", hin_map[lemma])
                    if em and em.group(1).strip() in PREFERRED_HIN_SKIP and speaker not in PREFERRED_HIN_SKIP:
                        hin_map[lemma] = title
                else:
                    if speaker not in PREFERRED_HIN_SKIP:
                        hin_map[lemma] = title

    # Collect every candidate word/phrase key appearing in curriculum (both full chunks & individual words inside chunks!)
    candidate_keys: set[str] = set()
    for s in curr["sentences"].values():
        candidate_keys.add(norm_plain(s["plain"]))
        for tok in s["breakdown"]:
            pk = norm_plain(tok["plain"])
            if pk:
                candidate_keys.add(pk)
            for part in pk.split():
                if len(part) >= 2:
                    candidate_keys.add(part)
    for v in curr["vocab"]:
        pk = norm_plain(v["plain"])
        if pk:
            candidate_keys.add(pk)

    # Match each candidate key against verified real human recordings
    plan: dict[str, dict] = {}  # plain_key -> {audioId, source, commonsTitle}
    for pk in sorted(candidate_keys):
        title = None
        source = None
        if pk in EXTRA_UR_MAP:
            ku = norm_ur(EXTRA_UR_MAP[pk])
            if ku in ur_ll_map:
                source, title = "Lingua Libre Urdu", ur_ll_map[ku]
            elif ku in ur_pref_map:
                source, title = "Wikimedia Commons Urdu", ur_pref_map[ku]
        if not title and pk in SAFE_HIN_MAP:
            hv = SAFE_HIN_MAP[pk]
            if hv in hin_map:
                source, title = "Lingua Libre Hindustani (shared word)", hin_map[hv]
        if title and source:
            aid = f"h_{slugify(pk)}"
            if aid != "h_":
                plan[pk] = {"audioId": aid, "source": source, "commonsTitle": title, "label": pk}

    # Explicit sentence-level human matches
    sent_plan: dict[str, str] = {}
    for s in curr["sentences"].values():
        pk = norm_plain(s["plain"])
        if pk in plan:
            sent_plan[s["id"]] = plan[pk]["audioId"]

    print(f"Found {len(plan)} unique human-recorded words/phrases, {len(sent_plan)} full-sentence matches.")

    # Resolve download URLs & license info
    titles = [v["commonsTitle"] for v in plan.values()]
    meta = resolve_commons_info(titles)
    print(f"Resolved {len(meta)}/{len(set(titles))} Commons URLs.")

    # Clear old synthetic TTS MP3s completely!
    os.makedirs(RAW_DIR, exist_ok=True)
    os.makedirs(AUDIO_DIR, exist_ok=True)
    removed = 0
    for name in os.listdir(AUDIO_DIR):
        if name.endswith(".mp3") and not name.startswith("h_"):
            os.remove(os.path.join(AUDIO_DIR, name))
            removed += 1
    print(f"Removed {removed} old synthetic TTS MP3 files.")

    # Download & convert each clip cleanly
    word_map: dict[str, str] = {}
    credits: list[dict] = []
    seen_ids: set[str] = set()
    ok = 0
    failed = 0
    total_bytes = 0

    for idx, (pk, entry) in enumerate(sorted(plan.items()), start=1):
        title = entry["commonsTitle"]
        aid = entry["audioId"]
        if title not in meta:
            failed += 1
            continue
        info = meta[title]
        ext = os.path.splitext(urllib.parse.urlparse(info["url"]).path)[1].lower() or ".wav"
        raw_path = os.path.join(RAW_DIR, f"{aid}{ext}")
        mp3_path = os.path.join(AUDIO_DIR, f"{aid}.mp3")

        try:
            if not os.path.exists(raw_path) or os.path.getsize(raw_path) < 200:
                download_file(info["url"], raw_path)
                time.sleep(1.8)
            if convert_to_mp3(raw_path, mp3_path):
                word_map[pk] = aid
                if aid not in seen_ids:
                    seen_ids.add(aid)
                    total_bytes += os.path.getsize(mp3_path)
                    credits.append({
                        "audioId": aid,
                        "word": pk,
                        "source": entry["source"],
                        "commonsFile": title,
                        "artist": info["artist"],
                        "license": info["license"],
                    })
                ok += 1
            else:
                failed += 1
                print(f"  ffmpeg failed: {pk} ({title})", flush=True)
        except Exception as exc:
            failed += 1
            print(f"  download failed: {pk} ({title}): {exc}", flush=True)

        if idx % 25 == 0:
            print(f"  progress: {idx}/{len(plan)} (ok={ok}, failed={failed})", flush=True)

    # Filter sentence map to clips that succeeded
    final_sent_map = {sid: aid for sid, aid in sent_plan.items() if aid in seen_ids}

    # Build unit-grouped clip IDs for offline download in Profile
    units_map: dict[str, list[str]] = {}
    for s in curr["sentences"].values():
        ids = set()
        if s["id"] in final_sent_map:
            ids.add(final_sent_map[s["id"]])
        for tok in s["breakdown"]:
            pk = norm_plain(tok["plain"])
            if pk in word_map:
                ids.add(word_map[pk])
            for part in pk.split():
                if part in word_map:
                    ids.add(word_map[part])
        if ids:
            units_map.setdefault(s["unitId"], [])
            for aid in ids:
                if aid not in units_map[s["unitId"]]:
                    units_map[s["unitId"]].append(aid)

    manifest = {
        "sourceType": "human-recordings",
        "attribution": "Real human speakers via Wikimedia Commons & Lingua Libre (CC0 / CC BY-SA)",
        "totalFiles": len(seen_ids),
        "totalBytes": total_bytes,
        "units": units_map,
        "wordClips": sorted(seen_ids),
        "wordMap": word_map,
        "sentenceMap": final_sent_map,
    }
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, separators=(",", ":"))

    # Write proper human-readable attribution file
    lines = [
        "# Audio Credits",
        "",
        "All audio clips in `public/audio/` are real human recordings sourced from Wikimedia Commons and Lingua Libre under CC0 or CC BY-SA licenses. No synthetic text-to-speech is used.",
        "",
        f"Total clips: {len(seen_ids)} ({total_bytes / (1024 * 1024):.2f} MB)",
        "",
        "| Word / Phrase | Source | Commons File | Speaker / Contributor | License |",
        "| --- | --- | --- | --- | --- |",
    ]
    for c in credits:
        lines.append(
            f"| {c['word']} | {c['source']} | {c['commonsFile']} | {c['artist']} | {c['license']} |"
        )
    with open(CREDITS_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(
        f"\nDONE: {ok} human clips saved ({len(seen_ids)} unique MP3s, "
        f"{total_bytes / (1024 * 1024):.2f} MB), {failed} failed. "
        f"Full sentences with human audio: {len(final_sent_map)}."
    )


if __name__ == "__main__":
    main()
