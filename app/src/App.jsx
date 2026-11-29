import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './lib/auth.jsx';
import { TopBar, Header, Footer, ToTop } from './components/Chrome.jsx';
import { ScrollToTop } from './components/ScrollToTop.jsx';
import Home from './pages/Home.jsx';
import { VolunteersDirectory, VolunteerProfile } from './pages/Volunteers.jsx';
import { SignIn, SignUp } from './pages/Auth.jsx';
import MyProfile from './pages/MyProfile.jsx';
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
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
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
