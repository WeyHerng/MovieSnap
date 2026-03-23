import "./App.css";
import { Routes, Route, useLocation } from "react-router-dom";

import Navbar from "./Navbar/navbar";
import Upload from "./pages/Upload/upload";
import Results from "./pages/Results/results";
import History from "./pages/History/history";

function App() {
  const { pathname } = useLocation();

  const isFullBleed = pathname === "/" || pathname === "/history" || pathname === "/results";

  return (
    <div className="app">
      <Navbar />
      <div className={isFullBleed ? "pageFull" : "container"}>
        <Routes>
          <Route path="/" element={<Upload />} />
          <Route path="/results" element={<Results />} />
          <Route path="/history" element={<History />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
