import { Link } from 'react-router-dom';

export default function AdminDashboard({ onLogout }) {
  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Painel do Administrador</h1>
          <p>Suba a planilha de serviços para todas as equipes.</p>
        </div>
        <div className="header-actions">
          <Link to="/import">Importar planilha</Link>
          <button onClick={onLogout}>Sair</button>
        </div>
      </header>
      <section className="card">
        <p>Somente o administrador pode enviar a planilha de ordens de serviço. As equipes só verão seus dados depois que as ordens forem lançadas.</p>
      </section>
    </main>
  );
}
