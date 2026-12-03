"""Envelope encryption: server keeps only the public key; recovery key stays off-host."""
import base64
import json
import os
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

AAD=b'career-note-backup-v1'
def encrypt(content, public_pem):
    key=AESGCM.generate_key(bit_length=256)
    nonce=os.urandom(12)
    public=serialization.load_pem_public_key(public_pem)
    wrapped=public.encrypt(key,padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None))
    enc=lambda value:base64.b64encode(value).decode('ascii')
    return json.dumps({'format':'career-note-encrypted-v1','key':enc(wrapped),'nonce':enc(nonce),'data':enc(AESGCM(key).encrypt(nonce,content,AAD))}).encode()

def decrypt(content, private_pem):
    envelope=json.loads(content)
    if envelope.get('format')!='career-note-encrypted-v1':raise ValueError('Unsupported backup format')
    dec=lambda field:base64.b64decode(envelope[field],validate=True)
    private=serialization.load_pem_private_key(private_pem,password=None)
    key=private.decrypt(dec('key'),padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None))
    return AESGCM(key).decrypt(dec('nonce'),dec('data'),AAD)
