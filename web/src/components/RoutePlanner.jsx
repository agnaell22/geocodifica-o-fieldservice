import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function RoutePlanner() {
  const [orders, setOrders] = useState([]);
  const [route, setRoute] = useState([]);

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

    async function loadOrders() {
      const teamId = await getTeamId();
      if (!teamId) return;
      const { data } = await supabase
        .from('service_orders')
        .select('*')
        .eq('team_id', teamId)
        .order('scheduled_date', { ascending: true });
      setOrders(data || []);
      setRoute(data || []);
    }
    loadOrders();
  }, []);

  function buildAutomaticRoute() {
    const sorted = [...orders].sort((a, b) => {
      if (a.city < b.city) return -1;
      if (a.city > b.city) return 1;
      return 0;
    });
    setRoute(sorted);
  }

  return (
    <main className="page">
      <section className="card">
        <h1>Planejador de rota</h1>
        <p>Use a rota automática ou monte manualmente pela ordem das notas.</p>
        <button onClick={buildAutomaticRoute}>Gerar roteiro automático</button>
        <div className="route-list">
          {route.map((order, index) => (
            <div key={order.id} className="route-item">
              <strong>{index + 1}. {order.service_type || 'Serviço'}</strong>
              <p>{order.address}, {order.city}</p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(order.address + ', ' + order.city)}`}
                target="_blank"
                rel="noreferrer"
              >Abrir no Google Maps</a>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
