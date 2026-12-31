-- PM 2026-12-31: "Age group is not set" on the Profile screen although the
-- question is asked in onboarding. gender / age_band / marital_status are
-- private answer keys: rule 3 keeps them out of onboarding_answers, and
-- they were never written anywhere else, so they survived only in the lambda
-- that ran the confirm - every other lambda showed "not set". They now live
-- in their own table, written strictly at confirm, read only by hydration
-- for the same user, never selected into a response about anyone.
create table if not exists private_attributes (
  user_id uuid primary key references users(id),
  gender text,
  age_band text,
  marital_status text,
  updated_at timestamptz not null default now()
);
alter table private_attributes enable row level security;
