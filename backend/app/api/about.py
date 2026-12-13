from pathlib import Path
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/about", tags=["about"])
ABOUT_FILE = Path(__file__).resolve().parents[2] / "about.txt"

@router.get("")
def get_about():
    try:
        content = ABOUT_FILE.read_text(encoding="utf-8").strip()
    except OSError:
        raise HTTPException(500, "The about.txt content file could not be read")
    return {"content": content}
