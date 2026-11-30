#!/usr/bin/env python3
"""Krypterer bildene og tekstene til mappen "kryptert" med et passord.

Kjør:  python3 lag.py
Kjør på nytt hver gang du endrer tekster eller bilder i data.js / bilder/.
"""
import base64, getpass, json, os, re, sys
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROT = os.path.dirname(os.path.abspath(__file__))
UT = os.path.join(ROT, "kryptert")
RUNDER = 250_000


def les_luker():
    src = open(os.path.join(ROT, "data.js"), encoding="utf-8").read()
    m = re.search(r"const LUKER = (\{.*\});", src, re.S)
    return json.loads(m.group(1))


def main():
    pw = getpass.getpass("Velg passord: ")
    if len(pw) < 4:
        sys.exit("Passordet må ha minst 4 tegn.")
    if getpass.getpass("Gjenta passord: ") != pw:
        sys.exit("Passordene var ikke like. Prøv igjen.")

    salt = os.urandom(16)
    nokkel = PBKDF2HMAC(hashes.SHA256(), 32, salt, RUNDER).derive(pw.encode())
    aes = AESGCM(nokkel)

    def krypter(data: bytes) -> bytes:
        iv = os.urandom(12)
        return iv + aes.encrypt(iv, data, None)

    os.makedirs(UT, exist_ok=True)
    for f in os.listdir(UT):
        os.remove(os.path.join(UT, f))

    with open(os.path.join(UT, "oppsett.json"), "w") as f:
        json.dump({"salt": base64.b64encode(salt).decode(), "runder": RUNDER}, f)
    with open(os.path.join(UT, "sjekk.bin"), "wb") as f:
        f.write(krypter(b"ok"))

    for dag, luke in les_luker().items():
        bilde = None
        if luke.get("bilde"):
            raw = open(os.path.join(ROT, "bilder", luke["bilde"]), "rb").read()
            bilde = "data:image/jpeg;base64," + base64.b64encode(raw).decode()
        innhold = json.dumps({"gate": luke.get("gate", ""), "svar": luke.get("svar", ""), "bilde": bilde}).encode()
        with open(os.path.join(UT, f"luke-{int(dag):02d}.bin"), "wb") as f:
            f.write(krypter(innhold))

    print(f"Ferdig! {len(os.listdir(UT))} filer i mappen kryptert/")


if __name__ == "__main__":
    main()
