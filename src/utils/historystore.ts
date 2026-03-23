export type HistoryItem = {
  uploadId: string;
  savedFilename: string;
  titles: string[];
  count: number;
  createdAt: string; // ISO string
};

const KEY = "moviesnap_history_v1";

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveToHistory(item: Omit<HistoryItem, "createdAt">) {
  const existing = loadHistory();

  // newest first, dedupe by uploadId
  const next: HistoryItem[] = [
    { ...item, createdAt: new Date().toISOString() },
    ...existing.filter((x) => x.uploadId !== item.uploadId),
  ];

  localStorage.setItem(KEY, JSON.stringify(next));
}

export function deleteHistoryItem(uploadId: string) {
  const existing = loadHistory();
  const next = existing.filter((x) => x.uploadId !== uploadId);
  localStorage.setItem(KEY, JSON.stringify(next));
}

export function clearHistory() {
  localStorage.removeItem(KEY);
}