import { Route, Routes } from "react-router-dom";
import Navbar from "./components/layout/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Wiki from "./pages/Wiki.jsx";
import Networks from "./pages/Networks.jsx";
import Renders from "./pages/Renders.jsx";
import NotFound from "./pages/NotFound.jsx";

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/networks" element={<Networks />} />
        <Route path="/renders" element={<Renders />} />
        <Route path="/docs" element={<Wiki />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
