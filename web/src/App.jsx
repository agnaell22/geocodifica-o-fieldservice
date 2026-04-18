import { useEffect, useState } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { supabase } from './lib/supabaseClient';
import TeamDashboard from './components/TeamDashboard';
import ImportSheet from './components/ImportSheet';
import RoutePlanner from './components/RoutePlanner';
import AdminDashboard from './components/AdminDashboard';
import Unauthorized from './components/Unauthorized';

function LoginPage({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMessage(error.message);
    } else {
      onLogin(data.session);
    }
  }

  return (
    <main className="page">
      <h1>Login da Equipe</h1>
      <form onSubmit={handleSubmit} className="card">
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        </label>
        <label>
          Senha
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
        </label>
        <button type="submit">Entrar</button>
        {message && <p className="error">{message}</p>}
      </form>
    </main>
  );
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(undefined);

  useEffect(() => {
    async function loadSession() {
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
      if (!data.session?.user) {
        setProfile(null);
        return;
      }
      const { data: profileData } = await supabase
        .from('profiles')
        .select('role, team_id')
        .eq('id', data.session.user.id)
        .single();
      setProfile(profileData || null);
    }

    loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      loadSession();
    });

    return () => listener?.subscription?.unsubscribe();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  if (!session) {
    return <LoginPage onLogin={setSession} />;
  }

  if (profile === undefined) {
    return <main className="page"><p>Carregando perfil...</p></main>;
  }

  const router = createBrowserRouter([
    {
      path: '/',
      element: profile?.role === 'admin' ? (
        <AdminDashboard onLogout={handleLogout} />
      ) : profile?.role === 'team' ? (
        <TeamDashboard onLogout={handleLogout} />
      ) : (
        <Unauthorized />
      )
    },
    {
      path: '/import',
      element: profile?.role === 'admin' ? <ImportSheet /> : <Unauthorized />
    },
    {
      path: '/planos',
      element: profile?.role === 'team' ? <RoutePlanner /> : <Unauthorized />
    }
  ]);

  return <RouterProvider router={router} />;
}

export default App;
