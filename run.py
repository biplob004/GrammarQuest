"""Start the grammar course: builds the frontend if needed, runs the server, opens the browser."""
import os
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONT = ROOT / "frontend"


def main():
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
    port = int(os.getenv("APP_PORT", "8000"))
    if "--build" in sys.argv or not (FRONT / "dist" / "index.html").exists():
        if not (FRONT / "node_modules").exists():
            subprocess.run(["npm", "install"], cwd=FRONT, check=True)
        subprocess.run(["npm", "run", "build"], cwd=FRONT, check=True)
    if "--no-browser" not in sys.argv:
        threading.Timer(1.5, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    import uvicorn
    uvicorn.run("backend.main:app", host="127.0.0.1", port=port)


if __name__ == "__main__":
    main()
