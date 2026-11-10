"""Durable shared-demo metadata, uploads, and vectors stored separately from blobs."""
import json
import re
import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path

PUBLIC_ROOT = 'https://u619798-ys2v-7eafc909.weste.seetacloud.com:8443/api/platform'

def defaults():
    """A fresh deployment starts empty; it never imports fabricated annotations."""
    return {'schema':1,'datasets':[],'images':[],'candidates':[],'histories':[], 'jobs':[],
            'settings':{'endpoint':PUBLIC_ROOT,'model':'Qwen3-VL-Embedding-2B · 9f2f7e7',
                        'threshold':0.6,'historyDays':30,'connections':[{'id':'connection-1',
                        'name':'标注平台测试存储','endpoint':PUBLIC_ROOT.split('/api/')[0],'bucket':'annotation-images',
                        'prefix':'road-images/','enabled':True}]}}

class Repository:
    """Serialize read-modify-write operations; WAL preserves state across restarts."""
    def __init__(self, root):
        """Create durable tables and recover jobs without exposing account recommendation state."""
        self.root = Path(root); self.root.mkdir(parents=True, exist_ok=True)
        (self.root/'uploads').mkdir(exist_ok=True)
        self.lock = threading.RLock()
        with self.connect() as db:
            db.executescript('CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS vectors(sample_id TEXT PRIMARY KEY, model TEXT NOT NULL, data BLOB NOT NULL);')
            # Recommendation attempts and snapshots survive restarts but stay out of /state.
            db.executescript('''
                CREATE TABLE IF NOT EXISTS recommendation_users(user_id TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS recommendation_batches(
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id TEXT NOT NULL, scope_key TEXT NOT NULL, phrases TEXT NOT NULL,
                    UNIQUE(user_id, scope_key));
            ''')
            db.execute('CREATE TABLE IF NOT EXISTS rerank_tasks(id TEXT PRIMARY KEY, task TEXT NOT NULL, config TEXT NOT NULL)')
            db.execute('INSERT OR IGNORE INTO state VALUES(1,?)',(json.dumps(defaults(),ensure_ascii=False),))
        def recover(state):
            # Migrate old settings in place without resetting imported files or vectors.
            from generation import generation_defaults
            state['settings'].setdefault('generation',generation_defaults())
            # New multimodal configuration starts disabled, without rewriting existing services.
            from multimodal import multimodal_defaults
            state['settings'].setdefault('multimodal',multimodal_defaults())
            for ds in state['datasets']:
                if ds['vectorState']=='running':
                    ds['vectorState']='partial' if ds['vectorIds'] else 'none'
            for job in state['jobs']:
                if job['status'] in ('queued','running'):
                    job.update(status='failed',error='服务重启，任务已中断，请重试')
        self.change(recover)
    @contextmanager
    def connect(self):
        db=sqlite3.connect(self.root/'platform.sqlite',timeout=30)
        db.execute('PRAGMA journal_mode=WAL')
        try:
            with db: yield db
        finally: db.close()
    def state(self):
        """Return a detached snapshot, never a mutable cached business collection."""
        with self.lock, self.connect() as db:
            return json.loads(db.execute('SELECT data FROM state WHERE id=1').fetchone()[0])
    def change(self, fn):
        """Persist only completed mutations; exceptions leave the prior snapshot intact."""
        with self.lock, self.connect() as db:
            state=json.loads(db.execute('SELECT data FROM state WHERE id=1').fetchone()[0])
            result=fn(state)
            db.execute('UPDATE state SET data=? WHERE id=1',(json.dumps(state,ensure_ascii=False),))
            return result
    def rerank_task(self, task_id):
        """Load the public task and its private pinned settings without exposing config in /state."""
        with self.lock, self.connect() as db:
            row = db.execute('SELECT task,config FROM rerank_tasks WHERE id=?', (task_id,)).fetchone()
            return (json.loads(row[0]), json.loads(row[1])) if row else (None, None)
    def change_rerank(self, task_id, fn):
        """Commit a task, pinned configuration and current history stage in one SQLite transaction."""
        with self.lock, self.connect() as db:
            state = json.loads(db.execute('SELECT data FROM state WHERE id=1').fetchone()[0])
            row = db.execute('SELECT task,config FROM rerank_tasks WHERE id=?', (task_id,)).fetchone()
            task, config = (json.loads(row[0]), json.loads(row[1])) if row else (None, None)
            task, config = fn(state, task, config)
            # Retain old tasks for polling without replacing a newer history stage.
            for snapshot in state['histories']:
                if snapshot['id'] == task['searchId'] and snapshot['userId'] == task['userId'] and snapshot.get('rerank', {}).get('id') == task_id:
                    snapshot['rerank'] = task
            db.execute('INSERT OR REPLACE INTO rerank_tasks VALUES(?,?,?)',
                       (task_id, json.dumps(task, ensure_ascii=False), json.dumps(config, ensure_ascii=False)))
            db.execute('UPDATE state SET data=? WHERE id=1', (json.dumps(state, ensure_ascii=False),))
            return task
    def recover_reranks(self):
        """A restarted API never invents progress or automatically repeats interrupted images."""
        with self.lock:
            with self.connect() as db:
                ids = [row[0] for row in db.execute('SELECT id FROM rerank_tasks')]
            for task_id in ids:
                def recover(state, task, config):
                    """Clear only in-flight state; scores, failures and pinned settings remain durable."""
                    if task['status'] in ('queued', 'running', 'pausing'):
                        task.update(status='paused', activeSampleId=None, error='服务重启，任务已暂停，可继续')
                    return task, config
                self.change_rerank(task_id, recover)
    def vector(self, sample, model):
        with self.connect() as db:
            row=db.execute('SELECT data FROM vectors WHERE sample_id=? AND model=?',(sample,model)).fetchone()
            return row[0] if row else None
    def put_vector(self, sample, model, vector):
        with self.connect() as db:
            db.execute('INSERT OR REPLACE INTO vectors VALUES(?,?,?)',(sample,model,vector))
    def recommendation_state(self, user, scope):
        """Read this account's first-use flag and exact scope's last batch; None means unsaved."""
        with self.connect() as db:
            row = db.execute('''
                SELECT b.phrases FROM recommendation_users u
                LEFT JOIN recommendation_batches b ON b.user_id=u.user_id AND b.scope_key=?
                WHERE u.user_id=?
            ''', (scope, user)).fetchone()
            return row is not None, json.loads(row[0]) if row and row[0] is not None else None
    def claim_recommendation(self, user):
        """Atomically consume first use before inference, including failed or empty attempts."""
        # The unique user key serializes claims even across independent service instances.
        with self.connect() as db:
            return db.execute('INSERT OR IGNORE INTO recommendation_users VALUES(?)', (user,)).rowcount == 1
    def save_recommendation(self, user, scope, phrases):
        """Replace a successful scoped batch and keep at most 64 saved scopes per account."""
        with self.connect() as db:
            db.execute('INSERT OR REPLACE INTO recommendation_batches(user_id,scope_key,phrases) VALUES(?,?,?)',
                       (user, scope, json.dumps(phrases, ensure_ascii=False)))
            # Saving again gives a scope a new sequence; eviction never resets first-use state.
            db.execute('''
                DELETE FROM recommendation_batches WHERE user_id=? AND id NOT IN (
                    SELECT id FROM recommendation_batches WHERE user_id=? ORDER BY id DESC LIMIT 64)
            ''', (user, user))
    def upload_path(self, upload_id):
        """Untrusted upload identities cannot escape the dedicated temporary directory."""
        if not re.fullmatch(r'[a-zA-Z0-9-]{1,80}',upload_id): raise ValueError('上传标识无效')
        return self.root/'uploads'/upload_id
    def upload_offset(self, upload_id):
        path=self.upload_path(upload_id)
        return path.stat().st_size if path.exists() else 0
