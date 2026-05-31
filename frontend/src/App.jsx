import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Feed from './pages/Feed';
import MapView from './pages/MapView';
import Login from './pages/Login';
import CreatePost from './pages/CreatePost';
import IncidentDetail from './pages/IncidentDetail';
import Profile from './pages/Profile';
import EditProfile from './pages/EditProfile';
import AreaPage from './pages/AreaPage';
import Dashboard from './pages/Dashboard';
import About from './pages/About';
import Worklist from './pages/Worklist';
import GroupManagement from './pages/GroupManagement';
import RequestAccess from './pages/RequestAccess';
import AdminLogin from './pages/AdminLogin';
import TenantAdmin from './pages/TenantAdmin';
import Notifications from './pages/Notifications';
import FollowedIncidents from './pages/FollowedIncidents';
import './index.css';

function ProtectedRoute({ children }) {
  const { isLoggedIn, loading } = useAuth();
  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  return isLoggedIn ? children : <Navigate to="/login" />;
}

function AdminRoute({ children }) {
  const { isLoggedIn, user, loading } = useAuth();
  if (loading) return <div className="loading-center"><div className="spinner" /></div>;
  if (!isLoggedIn) return <Navigate to="/login" />;
  if (user?.role !== 'admin') return <Navigate to="/" />;
  return children;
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
          <Route path="/profile/edit" element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
          <Route path="/following" element={<ProtectedRoute><FollowedIncidents /></ProtectedRoute>} />
          <Route path="/worklist" element={<ProtectedRoute><Worklist /></ProtectedRoute>} />
          <Route path="/groups" element={<ProtectedRoute><GroupManagement /></ProtectedRoute>} />
          <Route path="/request-access" element={<RequestAccess />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/tenant" element={<AdminRoute><TenantAdmin /></AdminRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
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
