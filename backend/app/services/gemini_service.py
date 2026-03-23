import os
import json
import time
from dotenv import load_dotenv
from PIL import Image
from google import genai
from google.genai import types

load_dotenv()

client = genai.Client(api_key=os.getenv("GOOGLE_API_KEY"))

MODEL_NAME = "gemini-2.5-flash"
#MODEL_NAME = "gemini-3-flash-preview"

TRANSIENT_MARKERS = (
    "429", "RESOURCE_EXHAUSTED",
    "500", "INTERNAL",
    "503", "UNAVAILABLE",
    "504", "DEADLINE_EXCEEDED",
    "timeout", "timed out",
    "Too Many Requests",
    "SERVICE_UNAVAILABLE",
)

NOT_FOUND_MARKERS = (
    "404", "NOT_FOUND"
)


def extract_titles_with_gemini(image_path: str) -> list[str]:
    image = Image.open(image_path)

    prompt = """
    Extract only the movie and TV show titles visible in this streaming homepage screenshot.
    Ignore UI labels such as Top 10, Continue Watching, categories, rankings, and navigation text.
    Return only a valid JSON array of strings.
    Example: ["Suits", "Manifest"]
    """

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=[prompt, image],
        config=types.GenerateContentConfig(
            response_mime_type="application/json"
        ),
    )

    text = (response.text or "").strip()
    data = json.loads(text)

    if not isinstance(data, list):
        return []

    cleaned = []
    seen = set()

    for item in data:
        title = str(item).strip()
        if title and title.lower() not in seen:
            cleaned.append(title)
            seen.add(title.lower())

    return cleaned


def extract_titles_with_retry(
    image_path: str,
    retries: int = 3,
    base_delay: float = 1.0
) -> list[str]:
    last_err = None

    for attempt in range(retries):
        try:
            return extract_titles_with_gemini(image_path)

        except Exception as e:
            last_err = e
            msg = str(e)

            # 404 / bad model / bad resource -> fail immediately
            if any(marker.lower() in msg.lower() for marker in NOT_FOUND_MARKERS):
                raise RuntimeError(
                    "Gemini returned 404. Check the model name, SDK setup, or referenced input."
                ) from e

            # Temporary server/quota issues -> retry with exponential backoff
            if any(marker.lower() in msg.lower() for marker in TRANSIENT_MARKERS):
                time.sleep(base_delay * (2 ** attempt))
                continue

            # Anything else -> fail immediately
            raise

    raise RuntimeError("Gemini temporarily unavailable. Please try again later.") from last_err