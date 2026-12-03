"""Verify a logical backup by restoring rows into session-only PostgreSQL tables.

Never writes to original tables. Does not prove whole-server/schema recovery.
Print counts only; do not print personal records or database error details.
"""
import hashlib
import json
import os
from pathlib import Path
import psycopg
from psycopg import sql
from backup import TABLES

def verify(path, private_key=None):
    content = path.read_bytes()
    if hashlib.sha256(content).hexdigest() != path.with_suffix('.sha256').read_text().strip():
        raise ValueError('checksum')
    if path.suffix == '.enc':
        if private_key is None: raise ValueError('Offline recovery key is required')
        from backup_crypto import decrypt
        content=decrypt(content,Path(private_key).read_bytes())
    data = json.loads(content)
    if data.get('format') != 1 or set(data['tables']) != set(TABLES):
        raise ValueError('table set')
    counts = {}
    canonical = lambda rows: sorted(json.dumps(row, sort_keys=True, ensure_ascii=False) for row in rows)
    with psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=20) as conn:
        try:
            conn.execute("set local statement_timeout = '60s'")
            for index, table in enumerate(TABLES):
                temp = sql.Identifier('restore_check_' + str(index))
                conn.execute(sql.SQL('create temp table {} (like {}) on commit drop').format(temp, sql.Identifier(*table.split('.'))))
                columns = conn.execute('select column_name, data_type, is_nullable from information_schema.columns where table_schema=%s and table_name=%s order by ordinal_position', tuple(table.split('.'))).fetchall()
                # PostgreSQL record population converts JSON null to SQL NULL.
                # For NOT NULL JSON columns the stored value can only be JSON null.
                values = [sql.SQL("coalesce({}, 'null'::{})").format(sql.Identifier(name), sql.SQL(kind))
                          if kind in ('json', 'jsonb') and nullable == 'NO' else sql.Identifier(name)
                          for name, kind, nullable in columns]
                conn.execute(sql.SQL('insert into {} select {} from jsonb_populate_recordset(null::{}, %s::jsonb)').format(temp, sql.SQL(', ').join(values), temp), (json.dumps(data['tables'][table]),))
                restored = conn.execute(sql.SQL("select coalesce(jsonb_agg(to_jsonb(t)), '[]') from {} t").format(temp)).fetchone()[0]
                if canonical(restored) != canonical(data['tables'][table]):
                    raise ValueError('row mismatch')
                counts[table] = len(restored)
        finally:
            conn.rollback()
    print(json.dumps({'status': 'temporary_restore_verified', 'rows': counts}))

if __name__ == '__main__':
    import sys
    try:
        target = Path(sys.argv[1])
        verify(target,sys.argv[2] if len(sys.argv)>2 else None)
    except Exception as error:
        diag = getattr(error, 'diag', None)
        print(json.dumps({'status': 'restore_verification_failed', 'error_type': type(error).__name__, 'sqlstate': getattr(error, 'sqlstate', None), 'table': getattr(diag, 'table_name', None), 'column': getattr(diag, 'column_name', None)}))
        sys.exit(1)
