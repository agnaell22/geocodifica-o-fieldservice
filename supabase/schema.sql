-- Supabase schema for daily service order routing app

create table teams (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  vehicle_plate text,
  coordinator text,
  utd text,
  registrations text,
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key,
  team_id uuid references teams(id) on delete set null,
  role text default 'team',
  created_at timestamptz default now()
);

create table service_orders (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references teams(id) on delete cascade,
  external_reference text,
  client_name text,
  service_type text,
  address text,
  neighborhood text,
  city text,
  state text,
  zip_code text,
  latitude numeric,
  longitude numeric,
  scheduled_date date,
  status text default 'não visitada',
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table service_returns (
  id uuid primary key default gen_random_uuid(),
  service_order_id uuid references service_orders(id) on delete cascade,
  team_id uuid references teams(id) on delete cascade,
  return_status text not null,
  performed_action text,
  recorded_at timestamptz default now()
);

create table price_catalog (
  id uuid primary key default gen_random_uuid(),
  service_type text not null,
  note_type text not null,
  price numeric not null,
  created_at timestamptz default now()
);

create index on profiles(team_id);
create index on service_orders(team_id);
create index on service_orders(status);
create index on service_orders(scheduled_date);
