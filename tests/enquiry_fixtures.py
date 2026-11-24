"""Local historical records for testing the team and approval flows after the site split."""
from contextlib import closing
from time import time
from urllib.parse import urlsplit
from uuid import uuid4
import sqlite3

DIGITAL_SERVICES = ('websites','social','seo','software','ai','video')

def fixture_enquiry(api, base, fields, database):
    if fields['service'] not in DIGITAL_SERVICES:
        response=api.post(base+'/api/enquiries',multipart=fields)
        assert response.status==201,response.text()
        return response.json()['id']
    assert database and urlsplit(base).hostname=='127.0.0.1' and fields['email'].endswith('@example.invalid')
    reference=str(uuid4())
    with closing(sqlite3.connect(database,timeout=10)) as db,db:
        db.execute("""INSERT INTO enquiries (id,name,email,service,details,language,design,status,notes,created_at)
            VALUES (?,?,?,?,?,?,?,'new','',?)""",(reference,fields['name'],fields['email'],fields['service'],
            fields['details'],fields['language'],fields['design'],int(time()*1000)))
    return reference
