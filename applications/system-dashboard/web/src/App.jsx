import Services from "./pages/Services.jsx";
import { Route, Routes } from "react-router-dom";
import Navbar from "./components/layout/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Wiki from "./pages/Wiki.jsx";
import Networks from "./pages/Networks.jsx";
import NotFound from "./pages/NotFound.jsx";

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/services" element={<Services />} />
        <Route path="/networks" element={<Networks />} />
        <Route path="/docs" element={<Wiki />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
