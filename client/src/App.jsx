import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ChatPage from './pages/ChatPage';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import './index.css';

const AuthLoader = () => (
  <div
    style={{
      height: '100vh',
      width: '100vw',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0d1420',
      color: '#ffffff',
      fontSize: '0.95rem',
      letterSpacing: '0.05em'
    }}
  >
    Restoring session...
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { currentUser, authLoading } = useAuth();
  if (authLoading) return <AuthLoader />;
  if (!currentUser) return <Navigate to="/" replace />;
  return children;
};

const PublicOnlyRoute = ({ children }) => {
  const { currentUser, authLoading } = useAuth();
  if (authLoading) return <AuthLoader />;
  if (currentUser) return <Navigate to="/chat" replace />;
  return children;
};

const AdminRoute = ({ children }) => {
  const { currentUser, isAdmin, authLoading } = useAuth();
  if (authLoading) return <AuthLoader />;
  if (!currentUser) return <Navigate to="/" replace />;
  if (!isAdmin) return <Navigate to="/chat" replace />;
  return children;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="app-container">
          <Routes>
            <Route
              path="/"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/chat"
              element={
                <ProtectedRoute>
                  <ChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminPage />
                </AdminRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
