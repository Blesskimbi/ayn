import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './lib/auth.jsx';
import { TopBar, Header, Footer, ToTop } from './components/Chrome.jsx';
import { ScrollToTop } from './components/ScrollToTop.jsx';
import Home from './pages/Home.jsx';
import { VolunteersDirectory, VolunteerProfile } from './pages/Volunteers.jsx';
import {
  SignIn,
  SignUp,
  AuthCallback,
  ForgotPassword,
  UpdatePassword,
} from './pages/Auth.jsx';
import MyProfile from './pages/MyProfile.jsx';
import Join from './pages/Join.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <TopBar />
        <Header />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/volunteers" element={<VolunteersDirectory />} />
            <Route path="/volunteers/:id" element={<VolunteerProfile />} />
            <Route path="/join" element={<Join />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            {/* Where every link Supabase emails lands. Must also be listed
                under Authentication → URL Configuration → Redirect URLs. */}
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/update-password" element={<UpdatePassword />} />
            <Route path="/profile" element={<MyProfile />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Footer />
        <ToTop />
      </AuthProvider>
    </BrowserRouter>
  );
}
