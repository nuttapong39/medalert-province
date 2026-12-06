create table if not exists hospitals (
  hospcode text primary key,
  name text not null,
  province text not null default '55',
  amphoe text,
  joined_at date not null default current_date,
  active boolean not null default true
);
create table if not exists report_keys (
  id serial primary key,
  hospcode text not null references hospitals(hospcode),
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create table if not exists monthly_counts (
  hospcode text not null references hospitals(hospcode),
  ym char(7) not null,
  dim text not null,
  value text not null,
  n integer not null check (n > 0),
  primary key (hospcode, ym, dim, value)
);
create table if not exists submissions (
  id serial primary key,
  hospcode text not null,
  received_at timestamptz not null default now(),
  from_ym char(7) not null,
  to_ym char(7) not null,
  definition text not null,
  medalert_version text,
  rows integer not null
);
create index if not exists submissions_hosp_time on submissions (hospcode, received_at);
create table if not exists amphoes (
  code text primary key,
  name text not null,
  province text not null default '55'
);
create table if not exists icd_names (
  code text primary key,
  name_th text,
  name_en text
);
create table if not exists pcu_names (
  hospcode text primary key,
  name text not null,
  amphoe text
);
