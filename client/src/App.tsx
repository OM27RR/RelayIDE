import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { WorkspacePage } from '@/pages/WorkspacePage';
import { DashboardPlaceholder } from '@/pages/DashboardPlaceholder';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<WorkspacePage />} />
        <Route path="/workspace/:projectId" element={<WorkspacePage />} />
        <Route path="/dashboard" element={<DashboardPlaceholder />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
