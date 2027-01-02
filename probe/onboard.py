"""Marks the first start as done in a copy of the app's database, as "Los geht's" to its end would."""
import json, sqlite3, sys, time
db = sqlite3.connect(sys.argv[1])
device = db.execute("SELECT value FROM device_value WHERE key = 'deviceId'").fetchone()
value = {"studyStart": "WS 2025/26", "track": "open", "leaveSemesters": [], "onboarded": True}
print("before:", db.execute("SELECT value FROM user_row WHERE kind = 'profile'").fetchall())
db.execute("INSERT OR REPLACE INTO user_row (kind, key, value, deleted, updated_at, updated_by) VALUES ('profile', 'profile', ?, 0, ?, ?)",
           (json.dumps(value), int(time.time() * 1000), json.loads(device[0]) if device else ""))
db.commit()
db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
db.execute("PRAGMA journal_mode = DELETE")
