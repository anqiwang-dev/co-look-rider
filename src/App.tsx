import { BrowserRouter, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Nav } from './components/Nav';
import { PlateSwitch } from './components/PlateSwitch';
import { RidesPage } from './pages/RidesPage';
import { ReportsPage } from './pages/ReportsPage';
import { NewsPage } from './pages/NewsPage';
import { StatsPage } from './pages/StatsPage';
import { HazardPage } from './pages/HazardPage';
import { LabPage } from './pages/LabPage';
import { MobileApp } from './mobile/MobileApp';
import { CityDash } from './pages/CityDash';
import { PlCity } from './pl/PlCity';
import { PlCover } from './pl/PlCover';
import { useEffect } from 'react';
import { frameKind, hrefFor } from './lib/hrefFor';

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const section = pathname.split('/')[1] || 'rides';
  return (
    <div>
      <Nav active={section} onNavigate={(s) => navigate('/' + s)} right={<PlateSwitch />} />
      <Outlet />
    </div>
  );
}

/** inside a device's frame, a link to the other end (the phone's "how the city sees it",
 *  the desk's "the riders' app") swaps the device: the page round the frame goes there */
function FrameEscape() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    const kind = frameKind();
    if (!kind) return;
    const fits = kind === 'phone' ? pathname.startsWith('/m') : pathname.startsWith('/city');
    if (fits) return;
    try {
      window.parent.location.href = hrefFor(pathname + search);
    } catch {
      /* the page round the frame is not ours: stay */
    }
  }, [pathname, search]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <FrameEscape />
      <Routes>
        {/* the phone app: its own shell, opening and sections (src/mobile) */}
        <Route path="/m/*" element={<MobileApp />} />
        {/* the city end: a planner's desktop screen, its own head, no rider nav */}
        {/* the city's end in the palantir version's structure (dec 14); the old dashboard,
            with every report and its filters, stays at /city/all */}
        <Route path="/city" element={<PlCity />} />
        <Route path="/city/all" element={<CityDash />} />
        <Route path="/" element={<PlCover />} />
        <Route element={<Shell />}>
          <Route path="/rides" element={<RidesPage />} />
          <Route path="/rides/:rideId" element={<RidesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/reports/:reportId" element={<ReportsPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/hazards/:hazardId" element={<HazardPage />} />
          <Route path="/lab" element={<LabPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
