import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {clearHistory,deleteHistoryItem,loadHistory,type HistoryItem} from "../../utils/historystore";
import "./history.css";

export default function History() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HistoryItem[]>([]);

  const refresh = () => setItems(loadHistory()); 

  useEffect(() => {
    refresh();
  }, []);

  const openItem = (item: HistoryItem) => {
    navigate("/results", { state: { historyItem: item } });
  };

  return (
    <div className="historyPage">
      <div className="historyContainer">
        <div className="historyHeader">
          <h1 className="historyTitle">History</h1>

          <button
            className="historyClearBtn"
            onClick={() => {
              clearHistory();
              refresh();
            }}
            disabled={items.length === 0}
            title="Remove all saved history"
          >
            Clear all
          </button>
        </div>

        {items.length === 0 ? (
          <div className="historyEmpty">
            <p className="historyEmptyText">No uploads yet.</p>
            <button
              className="historyPrimaryBtn"
              onClick={() => navigate("/upload")}
            >
              Upload a screenshot
            </button>
          </div>
        ) : (
          <div className="historyGrid">
            {items.map((item) => (
              <div key={item.uploadId} className="historyCard">
                <div className="historyMetaRow">
                  <div className="historyMeta">
                    <div className="historyMetaLabel">Date</div>
                    <div className="historyMetaValue">
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="historyMeta">
                    <div className="historyMetaLabel">Titles</div>
                    <div className="historyMetaValue">{item.count}</div>
                  </div>
                </div>

                <div className="historyChips">
                  {item.titles.slice(0, 6).map((t, idx) => (
                    <span key={idx} className="historyChip" title={t}>
                      {t}
                    </span>
                  ))}
                  {item.titles.length > 6 && (
                    <span className="historyChip muted">
                      +{item.titles.length - 6} more
                    </span>
                  )}
                </div>

                <div className="historyActions">
                  <button
                    className="historyOpenBtn"
                    onClick={() => openItem(item)}
                  >
                    Open
                  </button>

                  <button
                    className="historyDeleteBtn"
                    onClick={() => {
                      deleteHistoryItem(item.uploadId);
                      refresh();
                    }}
                    title="Remove this entry"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}