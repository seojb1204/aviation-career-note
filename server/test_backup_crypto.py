import json
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization
from server.backup_crypto import encrypt,decrypt

def pair():
    private=rsa.generate_private_key(public_exponent=65537,key_size=2048)
    return (private.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()),private.public_key().public_bytes(serialization.Encoding.PEM,serialization.PublicFormat.SubjectPublicKeyInfo))

def test_backup_roundtrip_and_tamper_rejection():
    private,public=pair()
    original=b'{"synthetic":"student data"}'
    encrypted=encrypt(original,public)
    assert original not in encrypted
    assert decrypt(encrypted,private)==original
    modified=json.loads(encrypted);modified['data']='AAAA'+modified['data'][4:]
    with pytest.raises(Exception):decrypt(json.dumps(modified).encode(),private)
    wrong,_=pair()
    with pytest.raises(Exception):decrypt(encrypted,wrong)
