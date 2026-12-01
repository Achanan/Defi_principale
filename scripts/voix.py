"""Génère la narration des cartels (voix d'homme, synthèse neuronale Piper, hors ligne).

    python -m venv .tts && .tts/bin/pip install piper-tts
    # voix : https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR/tom/medium
    .tts/bin/python scripts/voix.py chemin/fr_FR-tom-medium.onnx

Écrit public/voix/<id>.mp3 (et <id>-racine.mp3 pour les anticipations). Nécessite ffmpeg.
Ne régénère que les fichiers absents ou dont le texte a changé.
"""
import hashlib, json, re, subprocess, sys, tempfile, wave
from pathlib import Path
from piper import PiperVoice
from piper.config import SynthesisConfig

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / 'public' / 'voix'


def propre(t: str) -> str:
    t = re.sub(r'\[(\d{4})\]', r'(\1)', t)
    t = t.replace('—', ', ').replace('–', ', ').replace('«', '').replace('»', '').replace('’', "'")
    t = re.sub(r'\s*\(([^)]*)\)', r', \1,', t)
    t = re.sub(r'\s+', ' ', t).replace(' ,', ',').replace(',,', ',').replace(', .', '.')
    return t.strip()


def textes(it):
    if it['statut'] == 'anticipation':
        yield it['id'], f"Anticipation, {it['annee']}. {it['titre']}. {it['resume']}"
        if it.get('racine_reelle'):
            yield it['id'] + '-racine', f"Racine réelle en 2026 : {it['racine_reelle']}"
    else:
        yield it['id'], f"{it['annee']}. {it['titre']}. {it['resume']} Pourquoi c'est important : {it['impact']} Le saviez-vous ? {it['anecdote']}"


def main(modele: str):
    voix = PiperVoice.load(modele)
    cfg = SynthesisConfig(length_scale=1.08, noise_scale=0.6, noise_w_scale=0.75)
    donnees = json.loads((RACINE / 'public' / 'data' / 'musee_donnees.json').read_text())
    SORTIE.mkdir(parents=True, exist_ok=True)
    index_f = SORTIE / 'index.json'
    index = json.loads(index_f.read_text()) if index_f.exists() else {}
    for it in donnees['items']:
        for cle, brut in textes(it):
            texte = propre(brut)
            h = hashlib.sha1(texte.encode()).hexdigest()[:12]
            mp3 = SORTIE / f'{cle}.mp3'
            if index.get(cle) == h and mp3.exists():
                continue
            with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
                with wave.open(tmp.name, 'wb') as w:
                    voix.synthesize_wav(texte, w, syn_config=cfg)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-af', 'highpass=f=70,loudnorm=I=-17:TP=-1.5',
                                '-ac', '1', '-ar', '24000', '-b:a', '48k', str(mp3)], check=True)
            index[cle] = h
            print(cle, flush=True)
    index_f.write_text(json.dumps(index, indent=0, sort_keys=True))


if __name__ == '__main__':
    main(sys.argv[1])
