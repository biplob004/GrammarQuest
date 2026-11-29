"""Tests never depend on the local .env: these settings are fixed before the app loads it
(python-dotenv does not override variables that are already set, even to "")."""
import os

os.environ["LOGIN_PASS"] = ""                 # no password; tests that need one set it themselves
os.environ["COURSE_LOCK_ENABLED"] = "true"    # the normal unit locks
