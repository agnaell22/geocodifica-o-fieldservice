import { useEffect, useState } from 'react';
import Papa from 'papaparse';
import { supabase } from '../lib/supabaseClient';

function getRowValue(row, keys) {
  for (const key of keys) {
    if (row[key] != null && String(row[key]).trim() !== '') {
      return String(row[key]).trim();
    }
  }
  return '';
}

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export default function ImportSheet() {
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(null);

  useEffect(() => {
    async function loadProfile() {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) {
        setIsAdmin(false);
        return;
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.user.id)
        .single();
      setIsAdmin(profile?.role === 'admin');
    }
    loadProfile();
  }, []);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage('Processando planilha...');
    setLoading(true);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data;
        const { data: user } = await supabase.auth.getUser();
        if (!user.user) {
          setMessage('Usuário não autenticado.');
          setLoading(false);
          return;
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.user.id)
          .single();

        if (profile?.role !== 'admin') {
          setMessage('Apenas administradores podem importar planilhas de serviços.');
          setLoading(false);
          return;
        }

        let imported = 0;
        let skipped = 0;
        let createdTeams = 0;
        let errors = 0;

        for (const row of rows) {
          const teamCode = getRowValue(row, ['team_code', 'codigo', 'equipe', 'team', 'nome da equipe']);
          if (!teamCode) {
            skipped += 1;
            continue;
          }

          const teamName = getRowValue(row, ['team_name', 'nome da equipe', 'equipe', 'team', 'codigo']) || teamCode;
          const externalReference = getRowValue(row, ['nota', 'ordem', 'referencia', 'servico_id']);
          const clientName = getRowValue(row, ['cliente', 'razao social', 'nome_cliente', 'nome do cliente']);
          const serviceType = getRowValue(row, ['tipo de serviço', 'servico', 'serviço', 'tipo']);
          const address = getRowValue(row, ['endereço', 'endereco', 'logradouro', 'rua']);
          const neighborhood = getRowValue(row, ['bairro']);
          const city = getRowValue(row, ['cidade']);
          const state = getRowValue(row, ['estado', 'uf']);
          const zipCode = getRowValue(row, ['cep', 'zip']);
          const scheduledDate = parseDate(getRowValue(row, ['data agendada', 'scheduled_date', 'data']));
          const notes = getRowValue(row, ['notas', 'observacoes', 'observações', 'note']);

          const { data: existingTeam, error: teamError } = await supabase
            .from('teams')
            .select('id')
            .eq('code', teamCode)
            .maybeSingle();

          if (teamError) {
            console.warn(`Erro ao buscar equipe ${teamCode}: ${teamError.message}`);
            errors += 1;
            continue;
          }

          let teamId = existingTeam?.id;
          if (!teamId) {
            const { data: newTeam, error: newTeamError } = await supabase
              .from('teams')
              .insert({ code: teamCode, name: teamName })
              .select()
              .single();
            if (newTeamError) {
              console.warn(`Falha ao criar equipe ${teamCode}: ${newTeamError.message}`);
              errors += 1;
              continue;
            }
            teamId = newTeam.id;
            createdTeams += 1;
          }

          const mapped = {
            team_id: teamId,
            external_reference: externalReference || null,
            client_name: clientName || null,
            service_type: serviceType || null,
            address: address || null,
            neighborhood: neighborhood || null,
            city: city || null,
            state: state || null,
            zip_code: zipCode || null,
            scheduled_date: scheduledDate,
            status: 'não visitada',
            notes: notes || null
          };

          const result = externalReference
            ? await supabase.from('service_orders').upsert(mapped, { onConflict: ['external_reference', 'team_id'] })
            : await supabase.from('service_orders').insert(mapped);

          if (result.error) {
            console.warn(`Erro ao importar linha da equipe ${teamCode}: ${result.error.message}`);
            errors += 1;
            continue;
          }

          imported += 1;
        }

        setMessage(`Importação concluída: ${imported} itens importados, ${skipped} ignorados, ${createdTeams} equipes criadas, ${errors} erros.`);
        setLoading(false);
      },
      error: (error) => {
        setMessage('Erro ao ler arquivo: ' + error.message);
        setLoading(false);
      }
    });
  }

  if (isAdmin === false) {
    return (
      <main className="page">
        <section className="card">
          <h1>Acesso negado</h1>
          <p>Somente administradores podem subir a planilha de serviços.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <section className="card">
        <h1>Importar planilha de ordens</h1>
        <p>Como administrador, faça o upload da planilha de serviços para todas as equipes.</p>
        <input type="file" accept=".csv, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={handleFile} />
        {loading && <p>Importando...</p>}
        <p>{message}</p>
      </section>
    </main>
  );
}
