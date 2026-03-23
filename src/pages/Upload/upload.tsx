import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./upload.css";

interface UploadResponse {
  uploadId: string;
  savedFilename: string;
  titles: string[];
  count: number;
}

export default function Upload() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  function openPicker() {
    if (isUploading) return;
    inputRef.current?.click();
  }

  async function uploadFile(file: File) {
    setIsUploading(true);
    setFileName(file.name);
    setErrorMsg("");

    const formData = new FormData();
    // MUST match FastAPI field name shown in Swagger: "file"
    formData.append("file", file);

    console.log("Uploading:", file.name, file.size);

    try {
      const response = await fetch("http://127.0.0.1:8000/api/upload-gemini", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        let detail = "Upload failed";
        try {
          const error = await response.json();
          detail = error.detail || detail;
        } catch { 
        }
        throw new Error(detail);
      }

      const data: UploadResponse = await response.json();

      // Store result in localStorage for Results page
      localStorage.setItem("latestResult", JSON.stringify(data));

      // Navigate to results page
      navigate("/results");
    } catch (error) {
      console.error("Upload error:", error);
      setErrorMsg(error instanceof Error ? error.message : "Upload failed");
      setIsUploading(false);
      setFileName("");
    }
  }

  function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f || isUploading) return;
    uploadFile(f);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    if (isUploading) return;

    const f = e.dataTransfer.files?.[0];
    if (!f) return;

    uploadFile(f);
  }

  return (
    <div className="uploadPage">
      <div className="uploadWrap">
        <div className="heroPill">
          <span className="heroPillDot">✦</span>
          <span>AI-Powered Movie Identification</span>
        </div>

        <h1 className="uploadTitle">
          <span> Get movie recommendations from your favourite streaming homepage screenshot</span>
        </h1>

        <p className="uploadSubtitle">
          Upload a screenshot of streaming homepages (Netflix, Disney+, Amazon Prime etc.) and get extracted titles.
        </p>

        <div
          className={`dropzone ${dragOver ? "dropzone--active" : ""} ${isUploading ? "dropzone--disabled" : ""}`}
          onClick={openPicker}
          onDragEnter={() => !isUploading && setDragOver(true)}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isUploading) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={isUploading ? -1 : 0}
          onKeyDown={(e) => {
            if (!isUploading && (e.key === "Enter" || e.key === " ")) openPicker();
          }}
        >
          <input
            ref={inputRef}
            className="hiddenInput"
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp"
            onChange={handlePick}
            disabled={isUploading}
          />

          <div className="dropzoneInner">
            <div className="iconTile" aria-hidden="true">
              {/* image icon */}
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M8 10.5c.828 0 1.5-.672 1.5-1.5S8.828 7.5 8 7.5 6.5 8.172 6.5 9 7.172 10.5 8 10.5Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M4.5 19.5h15a2 2 0 0 0 2-2v-11a2 2 0 0 0-2-2h-15a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M7 17l4-4 3 3 2-2 3 3"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="dropzoneHeadline">{isUploading ? "Uploading..." : "Drop your screenshot here"}</div>
            <div className="dropzoneSubtext">{isUploading ? "Please wait..." : "or click to browse • PNG, JPG up to 10MB"}</div>

            <button
              type="button"
              className="selectButton"
              disabled={isUploading}
              onClick={(e) => {
                e.stopPropagation();
                openPicker();
              }}
            >
              {/* upload icon */}
              <svg className="btnIcon" viewBox="0 0 24 24" fill="none">
                <path d="M12 3v12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <path
                  d="M8 7l4-4 4 4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M5 21h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              Browse Files
            </button>

            <div className="supportText">Supports: JPG, PNG, WebP</div>

            {fileName ? <div className="filePicked">Selected: {fileName}</div> : null}

            {errorMsg ? <div className="uploadError">{errorMsg}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}