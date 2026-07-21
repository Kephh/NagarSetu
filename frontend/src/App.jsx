import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/Navbar';
import Feed from './pages/Feed';
import MapView from './pages/MapView';
import Login from './pages/Login';
import CreatePost from './pages/CreatePost';
import IncidentDetail from './pages/IncidentDetail';
import Profile from './pages/Profile';
import AreaPage from './pages/AreaPage';
import Dashboard from './pages/Dashboard';
import About from './pages/About';
import Worklist from './pages/Worklist';
import GroupManagement from './pages/GroupManagement';
import RequestAccess from './pages/RequestAccess';
import AdminLogin from './pages/AdminLogin';
import AccessRequestsAdmin from './pages/AccessRequestsAdmin';
import './index.css';

function ProtectedRoute({ children }) {
  const { isLoggedIn, loading } = useAuth();
  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  return isLoggedIn ? children : <Navigate to="/login" />;
}

function AdminRoute({ children }) {
  const { isLoggedIn, loading, user } = useAuth();
  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  if (!isLoggedIn) return <Navigate to="/admin/login" />;
  return user?.role === 'admin' ? children : <Navigate to="/" />;
}

// OfficialRoute — only NGO, authority, and admin accounts may access this route.
// Citizens who type the URL directly are silently redirected to the feed.
function OfficialRoute({ children }) {
  const { isLoggedIn, loading, user } = useAuth();
  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  if (!isLoggedIn) return <Navigate to="/login" />;
  return ['ngo', 'authority', 'admin'].includes(user?.role)
    ? children
    : <Navigate to="/" />;
}

function AppRoutes() {
  return (
    <div className="app-layout">
      <Navbar />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Feed />} />
          <Route path="/map" element={<MapView />} />
          <Route path="/login" element={<Login />} />
          <Route path="/post" element={<ProtectedRoute><CreatePost /></ProtectedRoute>} />
          <Route path="/incident/:id" element={<IncidentDetail />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/worklist" element={<ProtectedRoute><Worklist /></ProtectedRoute>} />
          <Route path="/groups" element={<ProtectedRoute><GroupManagement /></ProtectedRoute>} />
          <Route path="/request-access" element={<RequestAccess />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/access-requests" element={<AdminRoute><AccessRequestsAdmin /></AdminRoute>} />
          <Route path="/dashboard" element={<OfficialRoute><Dashboard /></OfficialRoute>} />
          <Route path="/area/:name" element={<AreaPage />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
