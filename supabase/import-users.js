import fs from 'fs/promises';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import xlsx from 'xlsx';

function loadEnv(filePath) {
  return fs.readFile(filePath, 'utf8').then((content) => {
    const env = {};
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const [key, ...rest] = trimmed.split('=');
      env[key.trim()] = rest.join('=').trim();
    }
    return env;
  });
}

function parseXlsx(filePath) {
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  return xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' }).map((row) => {
    return Object.entries(row).reduce((normalized, [key, value]) => {
      normalized[String(key).toLowerCase().trim()] = String(value ?? '').trim();
      return normalized;
    }, {});
  });
}

async function parseInputFile(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  if (extension === '.csv') {
    const csvText = await fs.readFile(filePath, 'utf8');
    return parseCsv(csvText);
  }
  if (extension === '.xlsx' || extension === '.xls') {
    return parseXlsx(filePath);
  }
  throw new Error(`Extensão não suportada: ${extension}`);
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function parseCsvLine(line, delimiter = ',') {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result.map((field) => field.trim());
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length === 0) return [];
  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const headers = parseCsvLine(firstLine, delimiter).map((header) => header.toLowerCase().trim());
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line, delimiter);
    return headers.reduce((row, header, index) => {
      row[header] = values[index] ?? '';
      return row;
    }, {});
  });
}

function normalizeTeamEmail(row) {
  const rawEmail = row.email || row['team email'] || row['email da equipe'] || row['e-mail'];
  if (rawEmail) return rawEmail.trim().toLowerCase();
  const teamCode = row['team_code'] || row.equipe || row.team || row['nome da equipe'] || row['codigo'] || '';
  return `${teamCode.trim().toLowerCase()}@tellus.tec.br`;
}

function normalizeTeamCode(row) {
  return (row['team_code'] || row.equipe || row.team || row['nome da equipe'] || row['codigo'] || '').trim();
}

function normalizeTeamName(row) {
  return (row['team_name'] || row['nome da equipe'] || row.equipe || row.team || '').trim();
}

function normalizeMatricula(row) {
  return (row.matricula || row['matricula'] || row.registration || row['registro'] || '').trim();
}

function normalizeName(row) {
  return (row.name || row.nome || row['nome'] || row['colaborador'] || '').trim();
}

function buildPassword(matricula) {
  return `Tellus@${matricula}`;
}

async function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error('Uso: node supabase/import-users.js <arquivo.xlsx|arquivo.csv>');
    process.exit(1);
  }

  const envPath = path.join(process.cwd(), 'supabase', '.env');
  const env = await loadEnv(envPath);
  const supabaseUrl = env.SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Erro: configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em supabase/.env');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  if (!(await fileExists(csvPath))) {
    console.error(`Erro: arquivo não encontrado em ${csvPath}. Verifique o caminho e tente novamente.`);
    process.exit(1);
  }

  const rows = await parseInputFile(csvPath);

  if (rows.length === 0) {
    console.error('Arquivo vazio ou inválido. Verifique se a planilha contém registros no formato correto.');
    process.exit(1);
  }

  console.log(`Importando ${rows.length} usuários...`);

  for (const row of rows) {
    const teamCode = normalizeTeamCode(row);
    const teamName = normalizeTeamName(row) || teamCode;
    const email = normalizeTeamEmail(row);
    const matricula = normalizeMatricula(row);
    const displayName = normalizeName(row) || teamCode;
    const password = buildPassword(matricula);

    if (!teamCode || !matricula || !email) {
      console.warn(`Linha ignorada: campos obrigatórios ausentes (team_code, matricula, email) -> ${JSON.stringify(row)}`);
      continue;
    }

    const { data: existingTeam } = await supabase
      .from('teams')
      .select('id')
      .eq('code', teamCode)
      .limit(1)
      .single();

    let teamId = existingTeam?.id;
    if (!teamId) {
      const { data: newTeam, error: newTeamError } = await supabase
        .from('teams')
        .insert({ code: teamCode, name: teamName, registrations: matricula })
        .select()
        .single();
      if (newTeamError) {
        console.error(`Falha ao criar equipe ${teamCode}:`, newTeamError.message);
        continue;
      }
      teamId = newTeam.id;
      console.log(`Criada equipe ${teamCode}`);
    }

    let userId = null;
    const { data: createData, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: displayName, matricula, team_code: teamCode, team_name: teamName }
    });

    if (createError) {
      console.warn(`Não foi possível criar usuário ${email}: ${createError.message}`);
      const { data: listData, error: listError } = await supabase.auth.admin.listUsers({ query: email });
      if (listError) {
        console.error(`Falha ao consultar usuário existente ${email}: ${listError.message}`);
        continue;
      }
      const existingUser = listData?.users?.[0];
      if (!existingUser) {
        continue;
      }
      userId = existingUser.id;
    } else {
      userId = createData.user.id;
      console.log(`Usuário criado: ${email}`);
    }

    if (!userId) {
      console.warn(`Usuário não obtido para ${email}.`);
      continue;
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({ id: userId, team_id: teamId, role: 'team' });

    if (profileError) {
      console.error(`Falha ao criar perfil para ${email}:`, profileError.message);
      continue;
    }

    console.log(`Perfil vinculado: ${email} -> equipe ${teamCode}`);
  }

  console.log('Importação de usuários concluída.');
}

main().catch((error) => {
  console.error('Erro inesperado:', error.message || error);
  process.exit(1);
});
