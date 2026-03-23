import uuid #generate a unique ID for every uploaded image
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException
from typing import Dict, Any

from PIL import Image

from app.services.ocr import extract_text_and_titles
from app.services.gemini_service import extract_titles_with_retry

router = APIRouter()

# Ensure uploads directory exists
UPLOADS_DIR = Path(__file__).parent.parent.parent / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

# Allowed file extensions
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def validate_file_extension(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Allowed: {', '.join(ALLOWED_EXTENSIONS)}"
        )
    return ext


def downscale_image_in_place(path: str, max_side: int = 1400) -> None:
    img = Image.open(path)
    w, h = img.size

    scale = max(w, h) / max_side
    if scale <= 1:
        return

    new_size = (int(w / scale), int(h / scale))
    img = img.resize(new_size)
    img.save(path, quality=85, optimize=True)


@router.post("/api/upload-gemini")
async def upload_and_gemini(file: UploadFile = File(...)) -> Dict[str, Any]:
    ext = validate_file_extension(file.filename or "")
    upload_id = str(uuid.uuid4())
    saved_filename = f"{upload_id}{ext}"
    file_path = UPLOADS_DIR / saved_filename

    # Save file
    try:
        contents = await file.read()
        with open(file_path, "wb") as f:
            f.write(contents)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}")

    # Resize image before Gemini (faster processing)
    try:
        downscale_image_in_place(str(file_path), max_side=1400)
    except Exception:
        pass

    # Call Gemini with retry
    try:
        titles = extract_titles_with_retry(str(file_path))
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Gemini failed: {str(e)}")

    return {
        "uploadId": upload_id,
        "savedFilename": saved_filename,
        "titles": titles,
        "count": len(titles),
    }