import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './lib/auth.jsx';
import { TopBar, Header, Footer, ToTop } from './components/Chrome.jsx';
import { ScrollToTop } from './components/ScrollToTop.jsx';
import { Analytics } from './components/Analytics.jsx';
import Home from './pages/Home.jsx';
import { VolunteersDirectory, VolunteerProfile } from './pages/Volunteers.jsx';
import MembersDirectory from './pages/Members.jsx';
import AmbassadorsPage from './pages/Ambassadors.jsx';
import FounderPage from './pages/Founder.jsx';
import { BlogIndex, BlogArticle } from './pages/Blog.jsx';
import { AboutPage, ProgrammesPage, ContactPage } from './pages/Organisation.jsx';
import Join from './pages/Join.jsx';
import NotFound from './pages/NotFound.jsx';

/**
 * Routing lives in the entry files, not here: main.jsx wraps this in a
 * BrowserRouter, and entry-server.jsx wraps it in a StaticRouter so the same
 * tree can be prerendered to HTML at build time.
 *
 * Which routes are lazy is an SEO decision as much as a bundle-size one.
 * renderToString cannot wait on a lazy chunk, so a lazy route prerenders as
 * its Suspense fallback, fine for the signed-in surface, useless for a page
 * that has to arrive as crawlable HTML. So every public page is imported
 * eagerly and the account/admin screens, which are the bulk of the code and
 * are noindex anyway, are split out.
 */
const SignIn = lazy(() => import('./pages/Auth.jsx').then((m) => ({ default: m.SignIn })));
const SignUp = lazy(() => import('./pages/Auth.jsx').then((m) => ({ default: m.SignUp })));
const AuthCallback = lazy(() => import('./pages/Auth.jsx').then((m) => ({ default: m.AuthCallback })));
const ForgotPassword = lazy(() => import('./pages/Auth.jsx').then((m) => ({ default: m.ForgotPassword })));
const UpdatePassword = lazy(() => import('./pages/Auth.jsx').then((m) => ({ default: m.UpdatePassword })));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const MyProfile = lazy(() => import('./pages/MyProfile.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));

/** Height-holding placeholder, so a chunk arriving does not shift the page. */
function RouteFallback() {
  return <div className="route-fallback" aria-busy="true" />;
}

export default function App() {
  return (
    <AuthProvider>
      <ScrollToTop />
      <Analytics />
      <TopBar />
      <Header />
      <main>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/programmes" element={<ProgrammesPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/members" element={<MembersDirectory />} />
            <Route path="/ambassadors" element={<AmbassadorsPage />} />
            {/* The founder's profile, linked from her card in the Board of
                Directors section. A fixed route, not /volunteers/:id: it is
                written content, not a published member row. */}
            <Route path="/founder" element={<FounderPage />} />
            <Route path="/volunteers" element={<VolunteersDirectory />} />
            <Route path="/volunteers/:id" element={<VolunteerProfile />} />
            <Route path="/blog" element={<BlogIndex />} />
            <Route path="/blog/:slug" element={<BlogArticle />} />
            <Route path="/join" element={<Join />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            {/* Where every link Supabase emails lands. Must also be listed
                under Authentication → URL Configuration → Redirect URLs. */}
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/update-password" element={<UpdatePassword />} />
            {/* /profile is the account's home: which of the three tiers
                it holds (free community, paid membership, volunteering).
                The ambassador form it used to open directly now sits one
                level down, because volunteering requires paid membership. */}
            <Route path="/profile" element={<Dashboard />} />
            <Route path="/profile/ambassador" element={<MyProfile />} />
            <Route path="/admin" element={<Admin />} />
            {/* Was a redirect to "/", which answered every mistyped URL with
                a 200 and the home page, a soft 404. Search engines treat
                that as duplicate content; a visitor just gets confused. */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <ToTop />
    </AuthProvider>
  );
}
