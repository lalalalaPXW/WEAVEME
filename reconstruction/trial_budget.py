import sqlite3, time
from contextlib import closing

WINDOW = 86400

class TrialBudget:
    def _quota(self, visitor, reserve=False):
        # Shared by processes on one host. Never hold the DB lock during HTTPS.
        self.db.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.db, timeout=2)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            db.execute('CREATE TABLE IF NOT EXISTS trials (visitor TEXT PRIMARY KEY, started REAL NOT NULL)')
            now = time.time()
            db.execute('DELETE FROM trials WHERE started <= ?', (now-WINDOW,))
            used = db.execute('SELECT started FROM trials WHERE visitor=?', (visitor,)).fetchone()
            if used:
                return 'used', used[0]+WINDOW
            count, first, last = db.execute('SELECT count(*),min(started),max(started) FROM trials').fetchone()
            if count >= self.cap:
                return 'full', first+WINDOW
            if last is not None and last+10 > now:
                return 'busy', last+10
            if reserve:
                db.execute('INSERT INTO trials VALUES (?,?)', (visitor, now))
            return 'ready', 0

