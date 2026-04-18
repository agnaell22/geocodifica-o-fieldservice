import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Link } from 'react-router-dom';

const statusOptions = {
  'não visitada': 'Não visitada',
  completa: 'Completa',
  incompleta: 'Incompleta',
  executada: 'Executada'
};

export default function TeamDashboard({ onLogout }) {
  const [orders, setOrders] = useState([]);
  const [team, setTeam] = useState(null);

  useEffect(() => {
    async function getTeamId() {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return null;
      const { data: profile } = await supabase
        .from('profiles')
        .select('team_id')
        .eq('id', user.user.id)
        .single();
      return profile?.team_id || null;
    }

    async function loadTeamData() {
      const teamId = await getTeamId();
      if (!teamId) return;
      const { data: teamData } = await supabase
        .from('teams')
        .select('*')
        .eq('id', teamId)
        .single();
      setTeam(teamData);
    }

    async function loadOrders() {
      const teamId = await getTeamId();
      if (!teamId) return;
      const { data } = await supabase
        .from('service_orders')
        .select('*')
        .eq('team_id', teamId)
        .order('scheduled_date', { ascending: true });
      setOrders(data || []);
    }

    loadTeamData();
    loadOrders();
  }, []);

  async function updateStatus(orderId, status) {
    await supabase
      .from('service_orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', orderId);
    setOrders((prev) => prev.map((order) => (order.id === orderId ? { ...order, status } : order)));
  }

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Roteirização de Equipe</h1>
          {team && <p>{team.code} • {team.name}</p>}
        </div>
        <div className="header-actions">
          <Link to="/planos">Roteiro</Link>
          <button onClick={onLogout}>Sair</button>
        </div>
      </header>

      <section className="card">
        <h2>Ordens de serviço atribuídas</h2>
        <div className="order-list">
          {orders.length === 0 ? (
            <p>Nenhum serviço encontrado para sua equipe.</p>
          ) : (
            orders.map((order) => (
              <article key={order.id} className="order-card">
                <div>
                  <strong>{order.service_type || 'Serviço'}</strong>
                  <p>{order.client_name || order.address}</p>
                  <p>{order.address}, {order.neighborhood}, {order.city}</p>
                  <span className={`status status-${order.status.replace(/\s+/g, '-')}`}>
                    {statusOptions[order.status] || order.status}
                  </span>
                </div>
                <div className="order-actions">
                  <select value={order.status} onChange={(e) => updateStatus(order.id, e.target.value)}>
                    {Object.entries(statusOptions).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(order.address + ', ' + order.city)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Navegar
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
