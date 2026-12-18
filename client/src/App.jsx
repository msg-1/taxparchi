import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { usePlan } from './plan.jsx';
import { APP_NAME } from './ui.jsx';
import { Saathi } from './Slip.jsx';
import Landing from './pages/Landing.jsx';
import Start from './pages/Start.jsx';
import Plan from './pages/Plan.jsx';
import Ask from './pages/Ask.jsx';
import WhatsNew from './pages/WhatsNew.jsx';
import Guide from './pages/Guide.jsx';
import Desk from './pages/Desk.jsx';
import { Login, Signup, ForgotPassword, ResetPassword, VerifyEmail } from './pages/Auth.jsx';
import Billing from './pages/Billing.jsx';
import Settings from './pages/Settings.jsx';
import Admin from './pages/Admin.jsx';

function Protected({ children, roles }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/plan" replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user } = useAuth();
  return user ? <Navigate to="/plan" replace /> : children;
}

function Nav() {
  const { user, signOut } = useAuth();
  const { reset } = usePlan();
  const staff = user && ['ca', 'admin'].includes(user.role);
  return (
    <header className="nav">
      <Link to="/" className="brand"><Saathi size={30} /> {APP_NAME}</Link>
      <nav aria-label="Main">
        <NavLink to="/plan">My tax plan</NavLink>
        <NavLink to="/ask">Ask</NavLink>
        <NavLink to="/whats-new">What's new</NavLink>
        {staff && <NavLink to="/desk">CA desk</NavLink>}
        {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        {user ? (
          <>
            <NavLink to="/billing">Billing</NavLink>
            <NavLink to="/settings">Settings</NavLink>
            <button type="button" className="link" onClick={async () => { await signOut(); reset(); }}>Log out</button>
          </>
        ) : (
          <>
            <NavLink to="/login">Log in</NavLink>
            <Link to="/start" className="btn small">Start</Link>
          </>
        )}
      </nav>
    </header>
  );
}

export default function App() {
  const { ready } = useAuth();
  if (!ready) return <div className="center" role="status">Loading…</div>;
  return (
    <>
      <Nav />
      <main className="container">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/start" element={<Start />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/whats-new" element={<WhatsNew />} />
          <Route path="/dashboard" element={<Navigate to="/plan" replace />} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/guide" element={<Protected><Guide /></Protected>} />
          <Route path="/desk" element={<Protected roles={['ca', 'admin']}><Desk /></Protected>} />
          <Route path="/billing" element={<Protected><Billing /></Protected>} />
          <Route path="/settings" element={<Protected><Settings /></Protected>} />
          <Route path="/admin" element={<Protected roles={['admin']}><Admin /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
